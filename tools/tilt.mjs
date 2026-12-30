import {LiveHeap,ready} from '../dist/sim.js';
import {unpack} from '../dist/recipe.js';
import {readFileSync} from 'node:fs';
await ready;
for(const n of process.argv.slice(2)){
 const parts=unpack(JSON.parse(readFileSync('dist/bowls/'+n+'.json')),0),sim=new LiveHeap(parts);
 const cx=()=>parts.reduce((a,p)=>a+p.x,0)/parts.length;
 const ref=cx();
 let max=0,awake=0;
 for(const x of [1,0,-1,0]){
   sim.tilt(x,0);
   const t=performance.now(),last=cx(),snapshot=parts.map(p=>p.x);
   for(let j=0;j<60;j++){
     if(sim.moving)sim.advance();
     max=Math.max(max,...parts.map(p=>p.z));
     awake=Math.max(awake,sim.active.size);
   }
   const mean=(performance.now()-t)/60;
   console.log(n,x,'dX:',(cx()-last).toFixed(2),'avg:',(cx()-ref).toFixed(2),'n moved >3',parts.filter((p,j)=>Math.abs(p.x-snapshot[j])>3).length,'peak Z',max.toFixed(1),'active',sim.active.size,'peak',awake,'ms/step',mean.toFixed(1));
 }
 sim.free();
}
