import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {LiveHeap,ready} from '../dist/sim.js';
import {pose,unpack,Surface,piece} from '../dist/recipe.js';
import {projectBowl,EYE,boardPoint,motionVector} from '../dist/tilt.js';
import {locate} from '../dist/food.js';
import {levels} from '../dist/rounds.js';
await ready;
const parts=()=>unpack(JSON.parse(fs.readFileSync(new URL('../dist/bowls/1.json',import.meta.url))),0);
test('a full swipe raises both sides and part of each bank returns to the trench',()=>{
 const sim=new LiveHeap(parts());
 // Estimate sectional volume from representative line samples. All three
 // adjacent strips have the same width. Include only the middle of the pass.
 function volume(){
   const v=[0,0,0];
   for(const p of sim.pieces)for(const q of p.line){
     if(Math.abs(q.x)>12||Math.abs(q.y)>=12)continue;
     v[Math.floor((q.y+12)/8)]+=p.radius*p.radius/p.line.length;
   }
   return v;
 }
 const before=volume();
 let peak=before;
 for(let n=1;n<=110;n++){
   if(n<=32)sim.push(-30+n*1.875,0,1.875,0,5.65);
   sim.advance();
   if(n>21){
     const now=volume();
     if(now[1]<peak[1])peak=now;
   }
 }
 const after=volume(),loss=before[1]-peak[1];
 assert.ok(peak[0]>before[0]&&peak[2]>before[2]);
 assert.ok(loss>before[1]*.20);
 assert.ok(after[1]-peak[1]>loss*.17);
 assert.ok(after[1]<before[1]-.1);
 assert.equal(sim.active.size,0);sim.free();
});
test('tilt displaces grains downhill, reverses, stays contained and returns to rest',()=>{
 const sim=new LiveHeap(parts());
 const centroid=()=>sim.pieces.reduce((sum,p)=>sum+p.x,0)/sim.pieces.length;
 const first=centroid();
 sim.tilt(3,0);
 for(let i=0;i<57;i++)sim.advance();
 const right=centroid();
 assert.ok(right-first>1.25);
 assert.ok(Math.abs(sim.gravity.x**2+sim.gravity.y**2+sim.gravity.z**2-455**2)<1);
 sim.tilt(-1,0);
 for(let i=0;i<63;i++)sim.advance();
 assert.ok(centroid()<right-1.5);
 sim.tilt(0,0);
 for(let i=0;i<210&&sim.moving;i++)sim.advance();
 assert.equal(sim.moving,false);assert.equal(sim.gravity.z,-455);
 assert.ok(sim.pieces.every(p=>p.z>0&&p.z<26&&p.line.every(q=>Math.hypot(q.x,q.y)+p.radius<44.55)));
 sim.free();
});
test('touch projection follows the tilted brass rim and raised strands',()=>{
 for(const [x,y] of [[0,0],[1,0],[0,-.7],[-.6,.8]]){
   const pose2=projectBowl(x,y),{u,v,cos,sin}=pose2;
   for(const [a,b] of [[-380,85],[80,361],[130,275],[-33,-198]]){
     const dot=u*a+v*b,den=1+dot*sin/EYE;
     const p=boardPoint({x:(a+u*dot*(cos-1))/den,y:(b+v*dot*(cos-1))/den},pose2);
     assert.ok(Math.hypot(p.x-a,p.y-b)<.00001);
   }
 }
 const target=parts().find(p=>p.kind==='target'),r=target.rot;
 target.index=0;
 const s=new Surface(320);
 for(const d of [.396,-.396,0]){
   pose(target,0,0,14,r.x,r.y,r.z,r.w,d,0);
   s.build([target]);
   assert.equal(locate([target],s,target.x,target.y,1).match,target);
   assert.ok(Math.abs(target.x-6*d)<1e-5);
 }
});
test('motion input is neutral at the grip, filters small movements and rotates with the screen',()=>{
 const origin={gamma:0,beta:0},input={gamma:32,beta:0};
 const v=(sample,angle=0)=>motionVector(origin,sample,angle);
 assert.equal(Math.hypot(...Object.values(v({gamma:2,beta:2}))),0);
 const upright=motionVector({gamma:89,beta:89},{gamma:-89,beta:91},0);
 assert.equal(Math.hypot(upright.x,upright.y),0);
 assert.equal(v(input).x,1);
 assert.equal(v(input,90).y,1);
 assert.equal(v(input,270).y,-1);
 assert.equal(v({gamma:0,beta:60}).y,-1);
 assert.equal(v({gamma:0,beta:60},90).x,1);
})

test('settled and moving targets retain each level’s roast and brightness',async()=>{
 const {Fallback}=await import('../dist/fallback.js');
 const size=320,view=new Surface(size);
 let pixels;
 const canvas={width:size,height:size,getContext:()=>({
   createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
   putImageData:image=>{pixels=image.data.slice()}
 })};
 const renderer=new Fallback(canvas);
 for(const l of levels){
   const p=piece('target',l.shape,437,l.scale,l.index);
   p.index=0;pose(p,0,0,8,0,0,0,1);view.build([p]);
   for(const moving of [false,true]){
     // Compare identical geometry and seasoning at neutral and target roast.
     p.brightness=1;renderer.draw([p],moving,view);
     const original=pixels;
     p.brightness=l.brightness;renderer.draw([p],moving,view);
     const light=moving?l.brightness:Math.round(l.brightness*255)/255;
     const factors=[light,light*(1-.98*(1-light)),light*(1-1.22*(1-light))];
     let count=0;
     for(let i=0;i<pixels.length;i+=4)if(original[i+3]===255){
       count++;
       assert.equal(pixels[i+3],255);
       for(let c=0;c<3;c++)assert.ok(Math.abs(pixels[i+c]-factors[c]*original[i+c])<=1);
     }
     assert.ok(count>90);
   }
 }
});
