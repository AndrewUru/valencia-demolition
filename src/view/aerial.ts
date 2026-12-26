import * as T from 'three'
import { toSite } from '../geo/sector.ts'
import type { Survey } from '../geo/survey.ts'

export function aerialView(renderer: T.WebGLRenderer, scene: T.Scene) {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 1500)
  const backdrop = scene.children.filter((m) => m.name === 'sky' || m.name === 'hills')
  const perimeter = scene.getObjectByName('perimeter')
  const bg = new T.Color(0x192327)
  return (v: Survey) => {
    const x = v.width / (2 * v.scale),
      z = v.height / (2 * v.scale)
    camera.left = -x
    camera.right = x
    camera.top = z
    camera.bottom = -z
    camera.updateProjectionMatrix()
    const [ex, ez] = toSite([v.cx, v.cz + 330])
    const [tx, tz] = toSite([v.cx, v.cz])
    camera.position.set(ex, 330 * Math.sqrt(3), ez)
    camera.lookAt(tx, 0, tz)
    const { fog, background } = scene
    try {
      if (perimeter) perimeter.visible = true
      for (const m of backdrop) m.visible = false
      scene.fog = null
      scene.background = bg
      renderer.render(scene, camera)
    } finally {
      if (perimeter) perimeter.visible = false
      for (const m of backdrop) m.visible = true
      scene.fog = fog
      scene.background = background
    }
  }
}
