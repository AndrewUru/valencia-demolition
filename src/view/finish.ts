import * as T from 'three'
import { compositeMist, Mist, mistFragment } from './mist.ts'

const vertexShader = 'varying vec2 at; void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }'
const plain = (fragmentShader: string, uniforms: Record<string, T.IUniform>, more: T.ShaderMaterialParameters = {}) =>
  new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more })
const target = (type: T.TextureDataType = T.HalfFloatType) => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false })
const STEPS = 5

/**
 * Last touches to each image: contact shadows worked out from the depth, a halo
 * around what shines, tone, colour and a little grain. The scene is drawn once.
 */
export class Finish {
  /** Contact shadows are the dearest part. */
  contact = false
  private renderer: T.WebGLRenderer
  private scene?: T.WebGLRenderTarget
  private shade = target(T.UnsignedByteType)
  private mist: Mist
  private scatter: T.ShaderMaterial
  private volume = target()
  private halo = Array.from({ length: STEPS }, () => target())
  private quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  private stage = new T.Scene()
  private eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private samples = -1
  private size = new T.Vector2()
  private corner = plain(`
    varying vec2 at; uniform sampler2D depth; uniform mat4 lens, back; uniform vec2 pixel;
    // Always the middle of a texel: between two of them the slope of the ground would look like steps.
    vec3 place(vec2 p){ p=(floor(p/pixel+.25)+.5)*pixel; vec4 v=back*vec4(vec3(p,texture2D(depth,p).r)*2.-1.,1.); return v.xyz/v.w; }
    void main(){
      vec3 p=place(at); float far=-p.z;
      if(far>140.){ gl_FragColor=vec4(1.); return; }
      // The side with the smaller jump gives a normal free of the edges of other objects.
      vec3 r=place(at+vec2(pixel.x,0.))-p, l=p-place(at-vec2(pixel.x,0.)), u=place(at+vec2(0.,pixel.y))-p, d=p-place(at-vec2(0.,pixel.y));
      vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
      float reach=clamp(far*.05,.5,1.5), turn=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283, sum=0.;
      for(int i=0;i<10;i++){
        float k=(float(i)+.5)/10., a=turn+float(i)*2.4;
        vec2 q=at+vec2(cos(a),sin(a))*vec2(lens[0][0],lens[1][1])*.5*reach*k/far;
        vec3 v=place(q)-p; float len=length(v);
        sum+=max(0.,dot(v,n)/(len+.001)-.16-far*.0012)*smoothstep(reach*1.6,reach*.3,len);
      }
      gl_FragColor=vec4(vec3(mix(1.-min(.8,sum*.17),1.,smoothstep(70.,140.,far))),1.);
    }`, { depth: { value: null }, lens: { value: new T.Matrix4() }, back: { value: new T.Matrix4() }, pixel: { value: new T.Vector2() } })
  private bright = plain(`
    varying vec2 at; uniform sampler2D map; uniform vec2 pixel;
    void main(){
      vec3 c=vec3(0.);
      for(int i=0;i<4;i++){ vec3 s=min(texture2D(map,at+pixel*(vec2(i&1,i>>1)*2.-1.)).rgb,vec3(9.)); c+=s/(1.+max(s.r,max(s.g,s.b))); }
      c*=.25; c/=max(.08,1.-max(c.r,max(c.g,c.b)));
      float m=max(c.r,max(c.g,c.b));
      gl_FragColor=vec4(c*smoothstep(1.5,4.,m),1.);
    }`, { map: { value: null }, pixel: { value: new T.Vector2() } })
  private soften = plain(`
    varying vec2 at; uniform sampler2D map; uniform vec2 pixel; uniform float gain;
    void main(){
      vec3 c=texture2D(map,at).rgb*4.;
      for(int i=0;i<4;i++) c+=texture2D(map,at+pixel*(vec2(i&1,i>>1)*2.-1.)).rgb;
      gl_FragColor=vec4(c*.125*gain,1.);
    }`, { map: { value: null }, pixel: { value: new T.Vector2() }, gain: { value: 1 } })
  private add = this.soften.clone()
  private last = plain(`
    varying vec2 at; uniform sampler2D map, halo, shade; uniform float contact, dark; uniform vec2 pixel;
    #include <common>
    ${compositeMist}
    void main(){
      vec3 c=texture2D(map,at).rgb;
      if(contact>.5){
        float s=0.; for(int i=0;i<4;i++) s+=texture2D(shade,at+pixel*(vec2(i&1,i>>1)*2.-1.)*1.5).r;
        // Lights are not dimmed by what surrounds them.
        c*=mix(s*.25,1.,smoothstep(1.,2.,max(c.r,max(c.g,c.b))));
      }
      if (mistOn > .5) c = fogged(c, at);
      c+=texture2D(halo,at).rgb*mix(.28,.8,dark);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      c=gl_FragColor.rgb;
      // Mediterranean light: warm highlights, slightly blue shadows and a little more colour.
      float y=dot(c,vec3(.2126,.7152,.0722));
      c=mix(vec3(y),c,1.04);
      c*=mix(vec3(.95,.985,1.06),vec3(1.035,1.005,.955),smoothstep(.04,.6,y));
      c=max(c,0.);
      vec2 e=at-.5; c*=1.-dot(e,e)*mix(.26,.36,dark);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
    }`, { map: { value: null }, halo: { value: null }, shade: { value: null }, contact: { value: 0 }, dark: { value: 0 }, pixel: { value: new T.Vector2() } }, { toneMapped: true })
  constructor(renderer: T.WebGLRenderer, sun: T.DirectionalLight, headlamp: T.SpotLight) {
    this.renderer = renderer
    this.mist = new Mist(sun, headlamp)
    this.scatter = plain(mistFragment, this.mist.uniforms)
    this.mist.composite.mistMap.value = this.volume.texture
    Object.assign(this.last.uniforms, this.mist.composite)
    this.add.blending = T.AdditiveBlending
    this.add.transparent = true
    this.quad.frustumCulled = false
    this.stage.add(this.quad)
  }
  private fit(samples: number) {
    const s = this.renderer.getDrawingBufferSize(new T.Vector2())
    if (s.equals(this.size) && samples === this.samples) return
    this.size.copy(s)
    this.samples = samples
    this.scene?.dispose()
    this.scene = new T.WebGLRenderTarget(s.x, s.y, { type: T.HalfFloatType, samples, depthTexture: new T.DepthTexture(s.x, s.y) })
    this.shade.setSize(Math.ceil(s.x / 2), Math.ceil(s.y / 2))
    this.volume.setSize(Math.ceil(s.x / 3), Math.ceil(s.y / 3))
    this.halo.forEach((h, i) => h.setSize(Math.max(1, Math.ceil(s.x / 2 ** (i + 1))), Math.max(1, Math.ceil(s.y / 2 ** (i + 1)))))
  }
  private pass(mat: T.ShaderMaterial, to: T.WebGLRenderTarget | null) {
    this.quad.material = mat
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.stage, this.eye)
  }
  /** `dark` is how much of a night it is. */
  render(scene: T.Scene, camera: T.PerspectiveCamera, samples: number, dark: number, steps: number) {
    this.fit(samples)
    const r = this.renderer, from = this.scene!, clear = r.autoClear
    r.setRenderTarget(from)
    r.render(scene, camera)
    if (this.mist.prepare(scene, camera, from.depthTexture, steps, dark)) this.pass(this.scatter, this.volume)
    if (this.contact) {
      const u = this.corner.uniforms
      u.depth.value = from.depthTexture; u.lens.value.copy(camera.projectionMatrix); u.back.value.copy(camera.projectionMatrixInverse); u.pixel.value.set(1 / this.size.x, 1 / this.size.y)
      this.pass(this.corner, this.shade)
    }
    this.bright.uniforms.map.value = from.texture
    this.bright.uniforms.pixel.value.set(0.5 / this.size.x, 0.5 / this.size.y)
    this.pass(this.bright, this.halo[0])
    for (let i = 1; i < STEPS; i++) {
      const a = this.halo[i - 1]
      this.soften.uniforms.map.value = a.texture
      this.soften.uniforms.pixel.value.set(1 / a.width, 1 / a.height)
      this.pass(this.soften, this.halo[i])
    }
    r.autoClear = false
    for (let i = STEPS - 1; i > 0; i--) {
      const a = this.halo[i]
      this.add.uniforms.map.value = a.texture
      this.add.uniforms.pixel.value.set(1 / a.width, 1 / a.height)
      this.add.uniforms.gain.value = 0.72
      this.pass(this.add, this.halo[i - 1])
    }
    r.autoClear = clear
    const u = this.last.uniforms
    u.map.value = from.texture; u.halo.value = this.halo[0].texture; u.shade.value = this.shade.texture
    u.contact.value = Number(this.contact); u.dark.value = dark; u.pixel.value.set(1 / this.shade.width, 1 / this.shade.height)
    this.pass(this.last, null)
  }
}
