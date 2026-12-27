import R from '@dimforge/rapier3d-compat'
import { VARA } from '../src/mission/site.ts'
import { PLACEMENTS } from '../src/mission/complex.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { attached } from '../src/physics/structure.ts'
import { CRAFT_IDS, idle } from '../src/physics/arsenal.ts'
await R.init()
const which=process.argv[2], site=which==='vara'?VARA:PLACEMENTS.find(p=>p.id===which).site
for(const id of CRAFT_IDS){
 const s=new Simulation(site);s.select(id);const a=s.arsenal,c=a.craft
 let t0=Date.now(),worst=0,marks=[]
 for(let i=0;i<60*90&&s.structure.progress<100&&Date.now()-t0<8000;i++){
  if(i%30===0){const n=s.structure.parts.filter(attached).sort((p,q)=>Math.hypot(p.pos.x-a.x,p.pos.z-a.z)-Math.hypot(q.pos.x-a.x,q.pos.z-a.z))[0];a.aim=n&&{...n.pos}}
  const ang=a.aim?Math.atan2(a.aim.z-a.z,a.x-a.aim.x)-a.heading:0,e=Math.atan2(Math.sin(ang),Math.cos(ang)),d=a.aim?Math.hypot(a.aim.x-a.x,a.aim.z-a.z):0
  const jet=c.mode==='jet'
  const p={...idle,steer:jet&&d<90?0:Math.max(-1,Math.min(1,e*2)),throttle:jet?0:(d>35?1:0),fire:Math.abs(e)<1,special:jet?(c.id==='jet'?a.aim&&Math.hypot(a.impactPoint.x-a.aim.x,a.impactPoint.z-a.aim.z)<25:Math.abs(e)<.5):true}
  const t=performance.now();s.step(undefined,undefined,p);s.drain();worst=Math.max(worst,performance.now()-t)
  if(i%600===599)marks.push(s.structure.progress)
 }
 console.log(which,id.padEnd(7),marks.join(' '),'| shots',a.count,'pos',a.x.toFixed(0),a.y.toFixed(0),a.z.toFixed(0),'worst ms',worst.toFixed(0),'real',((Date.now()-t0)/1000).toFixed(1),[a.x,a.y,a.z].every(Number.isFinite))
 s.dispose()}
