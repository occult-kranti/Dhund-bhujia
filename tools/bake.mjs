import {Heap,ready} from '../dist/sim.js';
import {Surface,piece,pose} from '../dist/recipe.js';
import {random,levels,shapes} from '../dist/rounds.js';
import fs from 'node:fs';
await ready;
function make(level,seed,N,top){
 const rng=random(seed),sim=new Heap(),now=performance.now();
 const next=()=>Math.floor(rng()*1e8);
 const all=Object.keys(shapes).filter(s=>s!==level.shape);
 let high=0;
 function layer(items,spacing){
   const occupied=[];
   const z=high+2.4;
   for(const p of items){
     for(let attempt=0;attempt<400;attempt++){
       const r=Math.sqrt(rng())*(p.kind==='aloo'?42:33.9),q=rng()*Math.PI*2,a=rng()*Math.PI*2;
       const x=r*Math.cos(q),y=r*Math.sin(q);
       pose(p,x,y,z+.25*rng(),0,0,Math.sin(a/2),Math.cos(a/2));
       if(p.line.some(k=>Math.hypot(k.x,k.y)>42.25))continue;
       if(occupied.some(o=>{
         const d=Math.hypot(o.x-x,o.y-y);
         if(d>16)return false;
         if(d<spacing)return true;
         for(const c of o.line)for(const k of p.line)if((c.x-k.x)**2+(c.y-k.y)**2<4.7)return true;
         return false;
       }))continue;
       occupied.push(p);sim.spawn(p);break;
     }
   }
   high+=2.25;
 }
 const addSnacks=count=>{
   while(count>0){
     const n=Math.min(count,69);
     layer(Array.from({length:n},()=>piece('aloo',null,next())),2.5);
     count-=n;
   }
 };
 addSnacks(N-top);
 const special=[];
 for(let i=0;i<level.count;i++)special.push(piece('target',level.shape,next(),level.scale,level.index));
 for(let i=0;i<level.impostors;i++)special.push(piece('fake',all[Math.floor(rng()*all.length)],next(),level.scale));
 layer(special,13.1);
 addSnacks(top);
 const before=performance.now();
 for(let i=0;i<95;i++)sim.world.step();
 const after=performance.now();
 const data=sim.dump().map(row=>row[0]===1?[...row,level.index]:row),surface=new Surface(380).build(sim.pieces);
 const vis=sim.pieces.filter(p=>p.kind==='target').map(p=>surface.exposed(p));
 const coverage=surface.owner.reduce((a,b)=>a+Number(b>=0),0)/surface.owner.length/.594;
 const height=Math.max(...data.map(p=>p[6]));
 const vMax=Math.max(...sim.pieces.map(p=>{let v=p.body.linvel();return Math.hypot(v.x,v.y,v.z)}));
 console.log('bowl',level.index+1,'seed',seed,'count',data.length,'visible',vis.map(v=>Math.round(v*100)).join(','),'filled',coverage.toFixed(3),'maxHeight',height.toFixed(1),'speed',vMax.toFixed(1),'buildMs',(before-now).toFixed(0),'stepMs',((after-before)/95).toFixed(1));
 sim.free();
 return {data,vis,coverage,height};
}
for(const arg of process.argv.slice(2)){
 const [l,variant,tries]=arg.split('/').map(Number),level=levels[l-1];
 let best=Infinity;
 const file='dist/bowls/'+l+(variant?'-b':'')+'.json';
 for(let i=0;i<(tries||11);i++){
   const n=888+Math.floor(8.3*l);
   const result=make(level,1003+(l-1)*931+(variant?82717:0)+197*i,n,Math.round(375*(1-level.reveal)/.78));
   const targets=result.data.filter(p=>p[0]===1);
   const goal=level.reveal;
   const penalty=result.vis.reduce((e,v)=>e+(v-goal)**2+(v<.065?2:0)+(v>goal+.28?2:0),0)
     +targets.reduce((e,p)=>e+(1-2*(p[7]**2+p[8]**2)<.81?2:0),0);
   if(targets.length===level.count&&penalty<best){
     fs.writeFileSync(file,JSON.stringify(result.data));
     best=penalty;
     if(best<level.count*.018)break;
   }
 }
 console.log('baked',file,best);
}
