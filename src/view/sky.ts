import * as T from 'three'
import { random } from '../config.ts'

export function daylight(scene: T.Scene) {
  scene.background = new T.Color(0xaccfe4)
  scene.fog = new T.Fog(0xf1dbc3, 41, 171)
  const sky = new T.Mesh(
    new T.SphereGeometry(290, 48, 28),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 v;
      void main(){
        v=position-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 v;
      float hash(vec2 p){return fract(sin(dot(p,vec2(57.21,132.54)))*43617.2321);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(v);
        float h=clamp(d.y,0.,1.);
        vec3 sun=normalize(vec3(-.84,.32,.49));
        float a=max(0.,dot(d,sun));
        vec3 col=mix(vec3(1.,.82,.64),vec3(.135,.485,.86),smoothstep(-.04,.215,h));
        col=mix(col,vec3(.045,.23,.47),smoothstep(.14,.72,h));
        vec2 p=d.xz*1.52/(h+.04);
        float n=noise(p)*.51+noise(p*2.1)*.26+noise(p*4.3)*.14+noise(p*8.6)*.07+noise(p*18.)*.03;
        col=mix(col,vec3(1.,.918,.788),smoothstep(.53,.78,n)*smoothstep(.025,.16,h)*.82);
        col+=vec3(1.,.61,.3)*(.5*pow(a,9.)+pow(a,40.)+2.*pow(a,450.));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.name = 'sky'
  sky.renderOrder = -2
  scene.add(sky)
  const rnd = random(742)
  for (let k = 0; k < 2; k++) {
    const points: number[] = []
    for (let i = 0; i <= 220; i++) {
      const a = (i / 220) * Math.PI * 2
      const x = Math.sin(a) * (180 - k * 40),
        z = Math.cos(a) * (180 - k * 40)
      const y = 14 + 4 * Math.sin(a * 6 + k) + Math.sin(a * 22) * 2 + rnd() * 2 - k * 3
      points.push(x, -1, z, x, y, z)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    const indices: number[] = []
    for (let i = 0; i < 440; i += 2) indices.push(i, i + 1, i + 2, i + 1, i + 2, i + 3)
    geo.setIndex(indices)
    const hills = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ side: T.DoubleSide, color: k ? 0xaca6a3 : 0xcbc1b6, fog: false }),
    )
    hills.name = 'hills'
    scene.add(hills)
  }
  scene.add(new T.HemisphereLight(0xdceeff, 0xe1b496, 1.72))
  const sun = new T.DirectionalLight(0xffdcab, 3.55)
  sun.position.set(-23, 32, 31)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -28, right: 28, bottom: -23, top: 25, near: 1, far: 106 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00022
  sun.shadow.normalBias = 0.027
  sun.shadow.radius = 2
  scene.add(sun)
  const rim = new T.DirectionalLight(0xffdfae, 0.86)
  rim.position.set(6, 5, -12)
  scene.add(rim)
}
