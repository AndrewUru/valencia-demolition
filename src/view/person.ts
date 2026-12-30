import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { V3 } from './batch.ts'
import { both, Kit, matt } from './kit.ts'

export type Look = {
  skin: number; top: number; legs: number; hair: number
  apron?: number; coat?: number; bun?: boolean; cap?: number; tie?: number; stout?: number
}

/** One skinned draw per person. Positions below are in metres in the rest pose,
 * facing -X. Names are stable for AnimationClip tracks, e.g. Head.quaternion. */
export function person(o: Look, riding = false) {
  const bones: T.Bone[] = [], parts: T.BufferGeometry[] = []
  const s = o.stout ?? 1, top = o.coat ?? o.top, hipY = riding ? 1 : 0.9
  function joint(name: string, parent: T.Bone | null, at: V3) {
    const b = new T.Bone()
    b.name = name
    b.position.fromArray(at)
    if (parent) {
      b.position.sub(parent.getWorldPosition(new T.Vector3()))
      parent.add(b)
    }
    bones.push(b)
    return b
  }
  const hips = joint('Hips', null, [0, hipY, 0])
  const spine = joint('Spine', hips, [0, hipY + 0.06, 0])
  const head = joint('Head', spine, [0, 1.56, 0])
  function skin(bone: T.Bone, kit: Kit) {
    const g = (kit.build(new T.Group()).children[0] as T.Mesh).geometry
    const p = g.getAttribute('position'), index = bones.indexOf(bone)
    const indices = new Uint16Array(p.count * 4), weights = new Float32Array(p.count * 4)
    for (let i = 0; i < p.count; i++) {
      // The waist blends into the pelvis. Boots, helmet and hands stay rigid.
      const w = bone === spine ? T.MathUtils.smoothstep(p.getY(i), hipY - 0.07, hipY + 0.17) : 1
      indices[4 * i] = index
      weights[4 * i] = w
      weights[4 * i + 1] = 1 - w
    }
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
    parts.push(g)
  }

  const body = new Kit(matt)
  body.rod(top, [0, o.coat ? 0.62 : hipY - 0.04, 0], [0, 1.14, 0], 0.17 * s, matt, 0.155 * s, 10)
    .rod(top, [0, 1.14, 0], [0, 1.435, 0], 0.155 * s, matt, 0.19 * s, 10)
    .rod(top, [0, 1.435, 0], [0, 1.515, 0], 0.19 * s, matt, 0.09, 10)
    .rod(o.skin, [0, 1.5, 0], [0, 1.63, 0], 0.06, matt, 0.055, 8)
  if (o.coat) body.chip(o.top, -0.17 * s, 1.26, 0, 0.03, 0.36, 0.12)
  if (o.tie) body.chip(o.tie, -0.19 * s, 1.26, 0, 0.02, 0.34, 0.045)
  if (o.apron) body.block(o.apron, -0.135 * s, 0.95, 0, 0.1, 0.72, 0.27)
  if (riding) {
    body.block(0xf0a800, 0.36, 1.31, 0, 0.36, 0.44, 0.44)
      .chip(0x23282b, 0.36, 1.53, 0, 0.36, 0.023, 0.44)
      .chip(0xfff8dd, 0.542, 1.33, 0, 0.008, 0.07, 0.42)
    for (const e of both) body.chip(0x233138, 0.54, 1.31, e * 0.145, 0.015, 0.42, 0.028)
      .rod(0x233138, [0.2, 1.46, e * 0.13], [-0.12, 1.47, e * 0.13], 0.024)
  }
  skin(spine, body)
  const face = new Kit(matt)
  face.ball(o.skin, -0.012, 1.684, 0, 0.113).ball(o.hair, 0.025, 1.721, 0, 0.114)
    .chip(o.skin, -0.125, 1.675, 0, 0.03, 0.035, 0.026)
  for (const e of both) face.chip(0x291e18, -0.118, 1.697, e * 0.04, 0.012, 0.016, 0.013)
  if (o.bun) face.ball(o.hair, 0.12, 1.77, 0, 0.058)
  if (o.cap) face.ball(o.cap, 0.005, 1.765, 0, 0.12).chip(o.cap, -0.15, 1.756, 0, 0.12, 0.018, 0.15)
  if (riding) face.ball(0xf4f4ee, 0, 1.761, 0, 0.14).chip(0x222a2e, -0.123, 1.705, 0, 0.04, 0.03, 0.2)
  skin(head, face)

  const arms = both.map((e) => {
    const side = e < 0 ? 'Right' : 'Left', z = e * 0.2 * s
    const shoulder: V3 = [0, 1.42, z], elbow: V3 = [0, 1.12, z], hand: V3 = [0, 0.82, z]
    const upper = joint(side + 'Arm', spine, shoulder), lower = joint(side + 'ForeArm', upper, elbow)
    const wrist = joint(side + 'Hand', lower, hand)
    skin(upper, new Kit(matt).ball(top, ...shoulder, 0.072).rod(top, shoulder, elbow, 0.066, matt, 0.05, 8))
    skin(lower, new Kit(matt).ball(top, ...elbow, 0.052).rod(top, elbow, hand, 0.051, matt, 0.039, 8))
    skin(wrist, new Kit(matt).ball(o.skin, ...hand, 0.052))

    const x = riding ? (e > 0 ? -0.14 : 0.2) : 0
    const hip: V3 = [0, hipY, e * 0.09], knee: V3 = [x * 0.5 - 0.03, riding ? 0.62 : 0.5, e * 0.09]
    const ankle: V3 = [x, riding ? 0.27 : 0.08, e * (riding ? 0.052 : 0.1)]
    const thigh = joint(side + 'UpLeg', hips, hip), shin = joint(side + 'Leg', thigh, knee)
    const foot = joint(side + 'Foot', shin, ankle)
    skin(thigh, new Kit(matt).rod(o.legs, hip, knee, 0.095 * s, matt, 0.076, 8))
    skin(shin, new Kit(matt).rod(o.legs, knee, ankle, 0.077, matt, 0.062, 8))
    skin(foot, new Kit(matt).block(riding ? 0xe9e9e4 : 0x1c1c1d, x - 0.04, ankle[1] - 0.035, ankle[2], 0.27, 0.09, 0.105))
    return { upper, lower, wrist, e }
  })
  const mesh = new T.SkinnedMesh(mergeGeometries(parts)!, matt)
  mesh.add(hips)
  mesh.bind(new T.Skeleton(bones))
  mesh.castShadow = mesh.receiveShadow = true
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.3)

  const down = new T.Vector3(0, -1, 0), target = new T.Vector3(), pole = new T.Vector3()
  const elbow = new T.Vector3(), undo = new T.Quaternion(), pivot = new T.Vector3(0, hipY + 0.06, 0)
  /** Two equal 30 cm links. Solve in torso space so the grips stay put while leaning. */
  function ride(wheel: number, speed: number, time: number) {
    const lean = Math.min(1, Math.abs(speed) / 12)
    spine.rotation.set(0, 0, 0.04 + lean * 0.12 + Math.sin(time * 2.4) * 0.009)
    head.rotation.set(0, wheel * 0.75, -spine.rotation.z * 0.8)
    undo.copy(spine.quaternion).invert()
    for (const { upper, lower, e } of arms) {
      const c = Math.cos(wheel), s = Math.sin(wheel)
      target.set(-0.5 + 0.13 * c + e * 0.22 * s, 1.135, -0.13 * s + e * 0.22 * c)
        .sub(pivot).applyQuaternion(undo).sub(upper.position)
      const length = Math.min(0.5999, target.length())
      target.normalize()
      pole.set(0.4, -1, e * 0.44)
      pole.addScaledVector(target, -pole.dot(target)).normalize()
      elbow.copy(target).multiplyScalar(length / 2).addScaledVector(pole, Math.sqrt(0.09 - length ** 2 / 4))
      target.multiplyScalar(length).sub(elbow).normalize()
      upper.quaternion.setFromUnitVectors(down, elbow.normalize())
      lower.quaternion.copy(upper.quaternion).invert().multiply(undoArm.setFromUnitVectors(down, target))
    }
  }
  const undoArm = new T.Quaternion()
  let raised = 0
  function stand(t: number, dt: number, wave: boolean, look: number) {
    raised += (Number(wave) - raised) * (1 - Math.exp(-dt * 6))
    spine.rotation.z = Math.sin(t * 1.6) * 0.021
    head.rotation.set(0, T.MathUtils.clamp(look, -0.55, 0.55), 0.04 * Math.sin(t * 1.9))
    for (const { upper, lower, wrist, e } of arms) {
      const k = e < 0 ? raised : 0
      upper.rotation.set(-e * 0.2 + k * 1.48, 0, -0.12 - 0.31 * k)
      lower.rotation.set(k * (1.07 + 0.3 * Math.sin(t * 7)), 0, -0.19)
      wrist.rotation.z = k * 0.35 * Math.sin(t * 7)
    }
  }
  if (riding) ride(0, 0, 0)
  else stand(0, 0, false, 0)
  return { mesh, ride, stand }
}
