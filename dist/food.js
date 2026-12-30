import {Display} from './draw.js';
import {pose,unpack,Surface,piece} from './recipe.js';
import {Fallback} from './fallback.js';

export function locate(pieces,surface,x,y,tolerance){
  const owner=surface.at(x,y);
  let distance=Infinity,nearest=null,covered=false;
  for(const p of pieces){
    if(p.collected||p.kind!=='target'||(p.x-x)**2+(p.y-y)**2>135)continue;
    let d=owner===p.index?0:Infinity;
    const fraction=surface.exposed(p);
    for(const q of p.line){
      if(surface.at(q.x,q.y)!==p.index)continue;
      d=Math.min(d,Math.hypot(q.x-x,q.y-y));
    }
    if(fraction>=.55)d=Math.min(d,Math.hypot(x-p.x,y-p.y)-1.55);
    if(d<tolerance+p.radius){
      if(fraction<.5){covered=true;continue}
      if(d<distance){distance=d;nearest=p}
    }
  }
  return {match:nearest,covered:!nearest&&covered,owner};
}
const pool=new Map();
function fetchBoard(file){
  if(!pool.has(file))pool.set(file,fetch(file).then(response=>{
    if(!response.ok)throw Error('Bowl unavailable');
    return response.json()
  }).catch(e=>{pool.delete(file);throw e}));
  return pool.get(file);
}
export class Bowl{
  constructor(el){
    this.el=el;this.motion=matchMedia('(prefers-reduced-motion: reduce)');
    this.display=new Display(el);this.surface=new Surface(this.display.mobile?320:416);this.pieces=[];
    this.worker=new Worker(new URL('./physics-worker.js',import.meta.url),{type:'module'});
    this.worker.onmessage=e=>this.receive(e.data);
    this.worker.onerror=e=>{console.error('Physics worker unavailable',e.message);this.failed=true;this.onError?.()};
    this.zoom=1;this.board=0;this.last=-1;
  }
  send(type,values={}){
    this.worker.postMessage({type,board:this.board,...values});
  }
  async load(level,seed){
    const board=++this.board;
    this.live=false;
    this.display.dx=this.display.dy=0;this.display.setTilt(0,0);this.onIncline?.(0,0);
    const angle=seed*.001%6.2831853;
    const alt=this.last===level.index?!this.alt:((seed&1)&&level.index>0);
    this.last=level.index;this.alt=alt;
    const data=await fetchBoard('bowls/'+(level.index+1)+(alt?'-b':'')+'.json');
    if(board!==this.board)return;
    this.send('load',{data,angle});
    this.pieces=unpack(data,angle);
    this.display.setup(this.pieces,this.surface);
    this.draw(false);this.drawSample(level);
  }
  receive(m){
    if(m.board!==this.board)return;
    if(m.ready){this.live=true;this.onReady?.();return}
    const {buffer,board,x:motionX,y:motionY}=m;
    requestAnimationFrame(()=>{
      if(board!==this.board)return;
      const amount=Math.hypot(motionX,motionY);
      const shear=amount?Math.tan(amount*(this.motion.matches ? .105 : .384))/amount:0;
      const sx=this.display.dx=motionX*shear,sy=this.display.dy=motionY*shear;
      for(const p of this.pieces){
        if(p.collected)continue;
        const i=7*p.index;
        pose(p,buffer[i],buffer[i+1],buffer[i+2],buffer[i+3],buffer[i+4],buffer[i+5],buffer[i+6],sx,sy);
      }
      this.worker.postMessage({type:'recycle',board,buffer},[buffer.buffer]);
      this.display.setTilt(m.x,m.y);this.onIncline?.(m.x,m.y);
      this.draw(!m.final);
    });
  }
  sharpen(){
    clearTimeout(this.refresh);
    this.refresh=setTimeout(()=>{
      if(this.live&&!this.moving)this.display.draw(false,this.zoom);
    },190);
  }
  draw(moving){
    this.moving=moving;
    this.surface.build(this.pieces);
    this.display.draw(moving,this.zoom);
    this.onMove?.();
  }
  drawSample(level){
    const p=piece('target',level.shape,437,level.scale,level.index);
    // Fit the complete reference including the tips. Use the same physical proportions as this bowl.
    const extent=p.local.reduce((m,q)=>Math.max(m,Math.abs(q.x)*.76,Math.abs(q.y)),0);
    const scale=Math.min(6.4,28/(extent+p.radius));
    for(const q of p.local){q.x*=scale;q.y*=scale;q.z*=scale}
    p.radius*=scale;p.toast=.43;p.index=0;
    pose(p,0,0,9,0,0,0,1);
    const c=document.createElement('canvas');c.width=c.height=496;
    new Fallback(c).draw([p],false);
    const ctx=document.querySelector('#sample').getContext('2d');
    ctx.clearRect(0,0,420,320);ctx.drawImage(c,-38,-88);
  }
  remaining(){return this.pieces.filter(p=>p.kind==='target'&&!p.collected)}
  pick(x,y,tolerance){return locate(this.pieces,this.surface,x,y,tolerance)}
  take(p){
    p.collected=true;
    this.send('remove',{index:p.index});this.draw(true);
  }
  closest(x,y){
    const id=this.surface.at(x,y);if(id>=0)return id;
    for(const r of [.5,1,1.5,2])for(let i=0;i<8;i++){
      const o=this.surface.at(x+Math.cos(i*.785)*r,y+Math.sin(i*.785)*r);
      if(o>=0)return o;
    }
    return -1;
  }
}
