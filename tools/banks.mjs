// Run from project root: node tools/banks.mjs 1 4 8 12
// A fast finger traverses the bowl horizontally from x=-30 to x=+30.
// Compare projected solid volume per unit area in three equal strips near
// the middle. Integrated centerline length × area plus a cap allowance is
// less sensitive to airborne pieces or overlaps than the top envelope.
import {readFileSync} from 'node:fs';
import {LiveHeap,ready} from '../dist/sim.js';
import {unpack} from '../dist/recipe.js';
await ready;
const levels=process.argv.slice(2), half=12, w=4;
const fmt=n=>+n.toFixed(2);
function profile(pieces){
  const v=[0,0,0];
  for(const p of pieces){
    if(Math.abs(p.x)>half+10||Math.abs(p.y)>3*w+10)continue;
    const line=p.line;
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y;
      const volume=Math.PI*p.radius**2*(Math.hypot(dx,dy,b.z-a.z)+4*p.radius/(3*(line.length-1)));
      // Clip a segment parametrically to each sampling window.
      const ax=(-half-a.x)/(dx||1e-10),bx=(half-a.x)/(dx||1e-10);
      const lo=Math.max(0,Math.min(ax,bx)),hi=Math.min(1,Math.max(ax,bx));
      if(lo>=hi)continue;
      for(let j=0;j<3;j++){
        const ay=((2*j-3)*w-a.y)/(dy||1e-10),by=((2*j-1)*w-a.y)/(dy||1e-10);
        const inside=Math.min(hi,Math.max(ay,by))-Math.max(lo,Math.min(ay,by));
        if(inside>0)v[j]+=inside*volume;
      }
    }
  }
  return v.map(n=>n/(4*half*w));
}
function average(xs){return xs.reduce((s,x)=>s+x,0)/xs.length}
const rows=[];
for(const level of levels.length?levels:['1','4','8','12']){
  const data=JSON.parse(readFileSync('dist/bowls/'+level+'.json'));
  const sim=new LiveHeap(unpack(data,0));
  const frames=[profile(sim.pieces)],cost=[];
  let active=0;
  const steps=32,dx=60/steps;
  for(let n=1;n<=steps+220;n++){
    const t=performance.now();
    if(n<=steps)sim.push(-30+n*dx,0,dx,0,5.65);
    sim.advance();
    cost.push(performance.now()-t);
    active=Math.max(active,sim.active.size);
    frames.push(profile(sim.pieces));
    if(n>=steps&&!sim.active.size)break;
  }
  const initial=frames[0],settled=frames.at(-1);
  // Evaluate both banks in the SAME frame, at maximum groove depletion
  // after the finger reaches x=+12. Never add separate bank maxima.
  const peak=frames.slice(Math.ceil((30+half)/dx)).reduce((a,b)=>a[1]<b[1]?a:b);
  const groove=initial[1]-peak[1],returned=settled[1]-peak[1];
  const rel=(row,i)=>fmt(100*(row[i]/initial[i]-1));
  const row={level,peakFrame:frames.indexOf(peak),'left%':rel(peak,0),'groove%':rel(peak,1),'right%':rel(peak,2),
    'final groove%':rel(settled,1),'refill%':groove>.02?fmt(100*returned/groove):null,
    peakAwake:active,frames:cost.length,stillAwake:sim.active.size,
    'swipe ms/step':fmt(average(cost.slice(0,steps))),'settle ms/step':fmt(average(cost.slice(steps)))};
  rows.push(row);
  if(process.env.TRACE){
    const trace=frames.map(([left,center,right],i)=>({frame:i,left:fmt(left),center:fmt(center),right:fmt(right)}));
    console.table(trace.filter(({frame:i})=>i%4===0||i===frames.length-1));
  }
  sim.free();
}
console.table(rows);
