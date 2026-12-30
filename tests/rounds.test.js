import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {levels} from '../dist/rounds.js';
import {Surface,unpack,piece,pose} from '../dist/recipe.js';
import {Heap,LiveHeap,ready} from '../dist/sim.js';
import {locate} from '../dist/food.js';

await ready;
const data=n=>JSON.parse(fs.readFileSync(new URL('../dist/bowls/'+n+'.json',import.meta.url)));
const surface=new Surface(416);
test('the thicker, darker sev approaches the ordinary bhujia with every level, including its collision shape',()=>{
 const heap=new Heap();
 try{
  assert.deepEqual([levels[0].width,levels[0].brightness],[1.42,.69]);
  assert.deepEqual([levels.at(-1).width,levels.at(-1).brightness],[1.12,.85]);
  for(const l of levels){
   const previous=levels[l.index-1];
   if(previous){
    assert.ok(l.width<previous.width);
    assert.ok(l.brightness>previous.brightness);
    assert.ok(l.reveal<previous.reveal);
   }
   const target=piece('target',l.shape,437,l.scale,l.index);
   const other=piece('fake',l.shape,437,l.scale,l.index);
   assert.equal(target.radius,.875*l.width);
   assert.equal(target.brightness,l.brightness);
   assert.equal(other.brightness,1);
   assert.ok(other.radius<target.radius);
   assert.deepEqual(target.local,other.local);
   const body=heap.spawn(pose(target,0,0,4+4*l.index,0,0,0,1)).body;
   assert.equal(body.numColliders(),target.path.length-1);
   for(let i=0;i<body.numColliders();i++)assert.ok(Math.abs(body.collider(i).radius()-.99*target.radius)<1e-6);
  }
 }finally{heap.free()}
});
test('both pours of every level retain their target shape, width, roast and bowl containment',()=>{
 for(const l of levels)for(const extra of ['','-b']){
  const name=(l.index+1)+extra;
  const parts=unpack(data(name),l.index*.1234);
  assert.ok(parts.length>=875&&parts.length<1040,name);
  assert.equal(parts.filter(p=>p.kind==='target').length,l.count,name);
  assert.ok(parts.every(p=>p.kind!=='fake'||p.shape!==l.shape),name);
  for(const p of parts){
    assert.ok(p.toast>.1&&p.toast<.96,name);
    if(p.kind==='target'){
      assert.equal(p.shape,l.shape,name);
      assert.equal(p.scale,l.scale,name);
      assert.equal(p.radius,.875*l.width,name);
      assert.equal(p.brightness,l.brightness,name);
    }else{
      assert.ok(p.radius>=.69&&p.radius<=.93,name);
      assert.equal(p.brightness,1,name);
    }
    assert.ok(p.line.every(q=>Number.isFinite(q.z)&&Math.hypot(q.x,q.y)+p.radius<44.5),name);
  }
 }
});
test('as more bhujia covers the sev, less can be seen or tapped on phone and desktop',()=>{
 const depth=levels.map(()=>0);
 for(const size of [320,416])for(const extra of ['','-b']){
  const view=new Surface(size);
  let previousExposure=Infinity,previousHeight=Infinity;
  for(const l of levels){
   const name=(l.index+1)+extra;
   const parts=unpack(data(name),l.index*.1234+(size===320 ? .72 : 0));
   view.build(parts);
   const targets=parts.filter(p=>p.kind==='target');
   const height=targets.reduce((sum,p)=>sum+p.z,0)/targets.length;
   assert.ok(height<previousHeight,'target height in bowl '+name);
   previousHeight=height;
   const visible=targets.map(p=>{
    const fraction=view.exposed(p);
    // Thickness above the crest, averaged over the centerline of each
    // target, both pours and both viewport resolutions.
    for(const v of p.line){
     const k=Math.floor((v.y/100+.5)*size)*size+Math.floor((v.x/100+.5)*size);
     if(view.owner[k]!==p.index)depth[l.index]+=Math.max(0,view.top[k]-v.z-p.radius)/(4*targets.length*p.line.length);
    }
    const q=p.line.find(q=>view.at(q.x,q.y)===p.index)??p;
    const match=locate(parts,view,q.x,q.y,1).match;
    assert.equal(match===p,fraction>=.5,'tap eligibility in bowl '+name);
    if(l.index===0)assert.ok(fraction>=.5,'intro target in bowl '+name);
    return fraction;
   });
   const average=visible.reduce((a,b)=>a+b)/visible.length;
   if(l.index===0)assert.ok(average>=.81&&average<=.9&&Math.min(...visible)<.8,'first search in bowl '+name);
   if(l.index===1)assert.ok(Math.min(...visible)<.68,'partly buried hook in bowl '+name);
   if(l.index===2)assert.ok(Math.min(...visible)<.5,'buried spiral in bowl '+name);
   assert.ok(Math.abs(average-l.reveal)<.06,'bowl '+name+' exposure '+average);
   assert.ok(average<previousExposure,'exposure progression '+size+' bowl '+name);
   previousExposure=average;
  }
 }
 for(let i=1;i<levels.length;i++)assert.ok(depth[i]>depth[i-1],'physical cover '+depth);
 assert.ok(depth[0]>.1&&depth[0]<.4&&depth.at(-1)>1.5,'physical cover '+depth);
});
test('swipe changes coverage, hidden picks are blocked, exposed targets collect and nearby bodies settle',()=>{
 const parts=unpack(data(8),0);
 surface.build(parts);
 const target=parts.find(p=>p.kind==='target'&&surface.exposed(p)<.5);
 assert.ok(target,'a buried target should require sifting');
 const sim=new LiveHeap(parts);
 const original=parts.map(p=>[p.x,p.y,p.z]);
 assert.ok(surface.exposed(target)<.5);
 assert.equal(locate(parts,surface,target.x,target.y,2).match,null);
 for(let n=0;n<5&&surface.exposed(target)<.5;n++){
  const x=target.x,y=target.y;
  for(let i=0;i<75;i++){
   if(i<15)sim.push(x+(i-7)*1.7*Math.cos(n*1.58),y+(i-7)*1.7*Math.sin(n*1.58),Math.cos(n*1.58)*1.7,Math.sin(n*1.58)*1.7,5.65);
   sim.advance();
  }
  surface.build(parts);
 }
 assert.ok(surface.exposed(target)>=.5);
 const q=target.line.find(pt=>surface.at(pt.x,pt.y)===target.index);
 assert.equal(locate(parts,surface,q.x,q.y,1).match,target);
 assert.ok(parts.filter((p,i)=>Math.hypot(p.x-original[i][0],p.y-original[i][1])>1.5).length>20);
 const bodies=sim.world.bodies.len();
 sim.remove(target.index);
 assert.equal(sim.world.bodies.len(),bodies-1);
 for(let i=0;i<180&&sim.active.size;i++)sim.advance();
 assert.equal(sim.active.size,0);
 surface.build(parts);
 assert.notEqual(locate(parts,surface,q.x,q.y,1).match,target);
 sim.free();
});
test('a held strand lifts, is carried to a new place and drops under gravity',()=>{
 const parts=unpack(data(1),0),sim=new LiveHeap(parts);
 surface.build(parts);
 const p=parts[surface.at(0,0)],x=p.x,y=p.y;
 sim.hold(p.index,x,y);
 for(let i=0;i<45;i++){sim.grab.x=x+Math.min(18,i*.8);sim.advance()}
 const z=p.z;assert.ok(z>11);
 assert.ok(p.x-x>13);
 sim.grab=null;
 for(let i=0;i<100;i++)sim.advance();
 assert.ok(p.z<z-1);sim.free();
});
test('fast repeated sweeps against the rim stay within the bowl',()=>{
 const parts=unpack(data(12),.33),sim=new LiveHeap(parts);
 for(let n=0;n<4;n++){
   for(let i=0;i<26;i++){
    if(i<15)sim.push(15+i*2.1,n*1.7,2.1,0,5.65);
    sim.advance();
   }
 }
 for(let i=0;i<125&&sim.active.size;i++)sim.advance();
 const all=parts.flatMap(p=>p.line.map(q=>Math.hypot(q.x,q.y)+p.radius));
 assert.ok(Math.max(...all)<44.6);
 assert.ok(parts.every(p=>p.z>0&&p.z<23));
 sim.free();
});
