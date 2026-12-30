import {LiveHeap,ready} from '../dist/sim.js';
import {unpack,Surface} from '../dist/recipe.js';
import fs from 'node:fs';
await ready;
const s=new Surface(416);
for (const level of process.argv.slice(2)){
 const initial=JSON.parse(fs.readFileSync('dist/bowls/'+level+'.json'));
 const sim=new LiveHeap(unpack(initial,0));
 const target=sim.pieces.filter(p=>p.kind==='target');s.build(sim.pieces);
 const start=target.map(p=>Math.round(s.exposed(p)*100));
 const now=performance.now();
 let strokes=0;
 for(const p of target){
   let vis=s.exposed(p);
   let seen=[Math.round(vis*100)];
   for(let n=0;n<4&&vis<.58;n++){
    const sx=p.x,sy=p.y;
    const dx=Math.cos(n*1.58),dy=Math.sin(n*1.58);
    const pos=sim.pieces.map(a=>[a.x,a.y,a.z]);
    for(let i=0;i<60;i++){
      if(i<15)sim.push(sx+dx*(i-7)*1.7,sy+dy*(i-7)*1.7,dx*1.7,dy*1.7,5.65);
      sim.advance();
    }
    strokes++;
    s.build(sim.pieces);vis=s.exposed(p);
    const swept=sim.pieces.filter((o,i)=>Math.hypot(o.x-pos[i][0],o.y-pos[i][1])>4).length;
    seen.push(Math.round(vis*100)+'% @'+swept);
   }
   console.log(level,'id',p.index,seen.join(', '));
 }
 const end=target.map(p=>Math.round(s.exposed(p)*100));
 console.log(level,'vis%',start.join('/'),'after',end.join('/'),'strokes',strokes,Math.round((performance.now()-now)/(60*strokes)*10)/10,'ms per step','maxRad',Math.max(...sim.pieces.flatMap(p=>p.line.map(q=>Math.hypot(q.x,q.y)+p.radius))).toFixed(2));
 sim.free();
}
