import R from '@dimforge/rapier3d-compat'
import { museuSite } from 'file:///C:/Users/Andres/Documents/GitHub/valencia-demolition/src/mission/museu.ts'
import { Simulation } from 'file:///C:/Users/Andres/Documents/GitHub/valencia-demolition/src/physics/simulation.ts'
import { attached } from 'file:///C:/Users/Andres/Documents/GitHub/valencia-demolition/src/physics/structure.ts'
import { demolish } from 'file:///C:/Users/Andres/Documents/GitHub/valencia-demolition/tests/support/models.mjs'
await R.init(); const shock=+process.argv[2]; const s=new Simulation({...museuSite,shock})
const t=Date.now();let n=0;const st=s.step.bind(s);s.step=(...a)=>{n++;return st(...a)}
let e='';try{demolish(s,60*1000)}catch(x){e=x.message}
console.log(shock,'game s',n/60|0,'prog',s.structure.progress,'contacts',s.contacts,(Date.now()-t)/1000|0,'s',e,s.structure.parts.filter(attached).slice(0,12).map(p=>p.id+p.kind+'@'+[p.pos.x,p.pos.y,p.pos.z].map(Math.round)).join(' '))
