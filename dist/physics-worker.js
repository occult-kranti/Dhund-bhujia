import {LiveHeap,ready} from './sim.js';
import {unpack,STRIDE,DT} from './recipe.js';

let sim,board,timer,paused=false,finger=null,stroke=[],buffer,waiting=false,pressed=false;
function send(final){
  if(!buffer||!sim)return;
  let off=0;
  for(const p of sim.pieces){
    buffer[off++]=p.x;buffer[off++]=p.y;buffer[off++]=p.z;
    buffer[off++]=p.rot.x;buffer[off++]=p.rot.y;buffer[off++]=p.rot.z;buffer[off++]=p.rot.w;
  }
  postMessage({board,buffer,final,x:sim.tiltX,y:sim.tiltY},[buffer.buffer]);buffer=null;
}
function run(){
  if(timer||paused||!sim)return;
  timer=setTimeout(step,0);
}
function trace(){
  // Merge sub-pixel input, retaining corners. A fast fling sweeps a full
  // segment per fixed step instead of building a backlog of touch events.
  if(!stroke.length||!finger)return;
  const end=stroke.at(-1);
  const lead=Math.hypot(end.x-finger.x,end.y-finger.y);
  const span=Math.min(4.25,Math.max(2.12,lead*.35));
  while(stroke.length>1){
    const next=stroke[1];
    if(Math.hypot(next.x-finger.x,next.y-finger.y)>span)break;
    stroke.shift();
  }
  const to=stroke[0],dx=to.x-finger.x,dy=to.y-finger.y;
  const k=Math.min(1,span/Math.max(.001,Math.hypot(dx,dy)));
  const x=finger.x+dx*k,y=finger.y+dy*k;
  sim.push(x,y,dx*k,dy*k,to.width);finger={x,y};
  if(k===1)stroke.shift();
}
function step(){
  timer=null;
  if(!sim||paused)return;
  const before=performance.now();
  trace();
  sim.advance(pressed);
  const live=sim.moving||stroke.length>0;
  if(buffer)send(!live);
  else if(!live)waiting=true;
  if(live)timer=setTimeout(step,Math.max(0,DT*1000-(performance.now()-before)));
}
function receive({data:m}){
  if(m.type==='load'){
    if(timer)clearTimeout(timer);timer=null;
    sim?.free();board=m.board;paused=false;waiting=false;finger=null;stroke=[];pressed=false;
    const pieces=unpack(m.data,m.angle);
    sim=new LiveHeap(pieces);
    buffer=new Float32Array(pieces.length*STRIDE);
    postMessage({board,ready:true});return;
  }
  if(!sim||m.board!==board)return;
  if(m.type==='recycle'){buffer=m.buffer;if(waiting){waiting=false;send(true)}return}
  if(m.type==='pause'){
    paused=m.paused;sim.grab=null;stroke=[];pressed=false;finger=null;
    sim.tilt(0,0);
    if(!paused&&sim.moving)run();
    return;
  }
  if(m.type==='tilt')sim.tilt(m.x,m.y);
  if(m.type==='remove')sim.remove(m.index);
  if(m.type==='hold'){stroke=[];pressed=false;sim.hold(m.index,m.x,m.y)}
  if(m.type==='move'&&sim.grab){sim.grab.x=m.x;sim.grab.y=m.y}
  if(m.type==='release')sim.grab=null;
  if(m.type==='end'){
    pressed=false;
    if(finger&&!stroke.length){
      sim.wake(finger.x,finger.y,9,true);
      sim.lastInput=sim.frame;
    }
  }
  if(m.type==='sweep'){
    if(m.start){stroke.length=0;finger=m.start;sim.lastTouch=-999}
    if(!finger)finger=m;
    if(stroke.length>=4)stroke.splice(1,2);
    pressed=!!m.pressed;
    stroke.push(m);
  }
  waiting=false;run();
}
const queue=[];
self.onmessage=e=>queue.push(e);
ready.then(()=>{self.onmessage=receive;queue.forEach(receive);queue.length=0});
