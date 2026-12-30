/* Measure exact centreline coverage during a local brush and a whole-bowl tilt.
   Run with node tools/surface.mjs [heightmap resolution]. */
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {Surface, unpack, pose} from '../dist/recipe.js';
const data=JSON.parse(readFileSync(new URL('../dist/bowls/12.json',import.meta.url)));
const size=+process.argv[2]||416;
class Reference{
  constructor(size){
    this.size=size;this.top=new Float32Array(size*size);this.owner=new Int16Array(size*size);
  }
  build(pieces){
    const {top,owner,size}=this;
    const scale=size/100,half=size*.5-.5;
    top.fill(0);owner.fill(-1);
    for(const p of pieces){
      if(p.collected)continue;
      const r=p.radius*scale,r2=r*r;
      for(let i=1;i<p.line.length;i++){
        const a=p.line[i-1],b=p.line[i],x=a.x*scale+half,y=a.y*scale+half;
        const dx=(b.x-a.x)*scale,dy=(b.y-a.y)*scale,dz=b.z-a.z,inv=1/(dx*dx+dy*dy+1e-8);
        const left=Math.max(0,Math.ceil(x+Math.min(dx,0)-r)),right=Math.min(size-1,x+Math.max(dx,0)+r);
        const bottom=Math.max(0,Math.ceil(y+Math.min(dy,0)-r)),edge=Math.min(size-1,y+Math.max(dy,0)+r);
        for(let k=bottom;k<=edge;k++){
          const v=k-y;
          for(let j=left;j<=right;j++){
            const u=j-x,t=Math.max(0,Math.min(1,(u*dx+v*dy)*inv));
            const d=r2-(u-dx*t)**2-(v-dy*t)**2;
            if(d<0)continue;
            const h=a.z+t*dz+Math.sqrt(d)/scale,o=k*size+j;
            if(h>top[o]){top[o]=h;owner[o]=p.index}
          }
        }
      }
    }
  }
}
function report(arr){
  arr.sort((a,b)=>a-b);return [arr[arr.length>>1],arr[Math.floor(arr.length*.90)]].map(x=>x.toFixed(2)).join('/');
}
for(const mode of ['sweep','tilt','all']){
 const base=new Reference(size),fast=new Surface(size);
 let pieces=unpack(data,.3);
 const before=[],after=[];
 for(let frame=0;frame<64;frame++){
   if(frame===33)pieces=unpack(data,.5);
   const x=29*Math.sin(frame*.12),y=12*Math.cos(frame*.16);
   for(const p of pieces){
     if(mode==='all'||(mode==='tilt'?p.index%3===0:(p.x-x)**2+(p.y-y)**2<16**2)){
       const q=p.rot;
       pose(p,p.x+.18*Math.cos(frame*.2),p.y+.07*Math.sin(frame*.12),p.z+.047*Math.cos(frame*.3),q.x,q.y,q.z,q.w);
     }
   }
   if(frame===17)pieces[880].collected=true;
   if(frame===22)pieces[880].collected=false;
   const t0=performance.now();base.build(pieces);
   const t1=performance.now();fast.build(pieces);
   const t2=performance.now();
   if(frame>10){before.push(t1-t0);after.push(t2-t1)}
   assert.deepEqual(fast.top,base.top);assert.deepEqual(fast.owner,base.owner);
 }
 console.log(mode,size,'ms per build (median/p90), reference',report(before),'current',report(after));
}

