import {LiveHeap,ready} from '../dist/sim.js';
import {Surface,unpack} from '../dist/recipe.js';
import fs from 'node:fs';
await ready;
const level=process.argv[2]||1;
const plan=JSON.parse(fs.readFileSync('dist/bowls/'+level+'.json'));
const start=performance.now(),pile=new LiveHeap(unpack(plan,0));
const surface=new Surface(),targets=pile.pieces.filter(p=>p.kind==='target');
function info(){
 surface.build(pile.pieces);
 const vis=targets.map(p=>[p.x.toFixed(1),p.y.toFixed(1),p.z.toFixed(1),Math.round(surface.exposed(p)*100)+'%']);
 console.log('targets',vis);
}
console.log('init',performance.now()-start);info();
const p=targets[0],sx=p.x,sy=p.y;
for(let n=0;n<3;n++){
 let now=performance.now(),time=0,peak=0;
 for(let i=0;i<80;i++){
   if(i<17)pile.push(sx-13+i*1.6,sy+n*3-2,1.6,0);
   if(pile.active.size){
     peak=Math.max(peak,pile.active.size);time++;
     pile.advance()
   }
 }
 console.log('ms/step',(performance.now()-now)/time,'peak',peak,'left',pile.active.size);info();
}
console.log('range',Math.max(...pile.pieces.flatMap(p=>p.line.map(q=>Math.hypot(q.x,q.y)+p.radius))),Math.min(...pile.pieces.map(p=>p.z)));
pile.free()
