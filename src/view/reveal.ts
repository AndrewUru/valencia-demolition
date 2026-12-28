import * as T from 'three'

/** Machine in view coordinates and radius of the clearing opened around the line of sight. */
export const focus = { value: new T.Vector4(0, 0, 0, 0) }
/** Leaves between the camera and the machine give way in a fine pattern, so they never hide it. */
export function reveal(material: T.Material) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (s, renderer) => {
    before.call(material, s, renderer)
    s.uniforms.focus = focus
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSeen;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSeen = mvPosition.xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSeen; uniform vec4 focus;')
      .replace('void main() {', `void main() {
        float along = dot(vSeen, focus.xyz) / max(1., dot(focus.xyz, focus.xyz));
        if (focus.w > 0. && along < .97) {
          float aside = length(vSeen - focus.xyz * along) / (focus.w * (.35 + .65 * along));
          vec2 cell = mod(gl_FragCoord.xy, 2.);
          if (aside < .8 + .1 * (cell.x + 2. * cell.y)) discard;
        }`)
  }
  material.customProgramCacheKey = () => before.toString() + 'reveal'
  return material
}
