import R from '@dimforge/rapier3d-compat'
import { PLACEMENTS } from '../src/mission/landmarks.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { demolish } from './support/models.mjs'
await R.init()
for (const id of [process.argv[2]]) {
  const sim = new Simulation(PLACEMENTS.find(p=>p.id===id).site)
  for (let k = 0; k < 8; k++) {
    demolish(sim, 60*40)
    const f = sim.structure.parts.filter(p=>p.state==='falling'||p.state==='rubble')
    let gone=0, stay=0, low=0, up=[]
    for (const p of f) { const b=sim.bodies[p.id]; if(!b){gone++;continue} const t=b.translation(); low=Math.min(low,t.y); if(Math.hypot(t.x-p.pos.x,t.y-p.pos.y,t.z-p.pos.z)<1.5&&p.pos.y>5){stay++;up.push(p.id+p.kind)} }
    console.log(id,(k+1)*40+'s','sueltas',f.length,'polvo',gone,'casi en su sitio',stay,'más baja',low.toFixed(2),'despiertas',sim.awake,'cima',Math.max(...f.map(p=>sim.bodies[p.id]?.translation().y??0)).toFixed(1),up.slice(0,8).join(' '))
  }
  sim.dispose()
}
