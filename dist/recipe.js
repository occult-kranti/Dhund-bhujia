// The same centerlines drive collision hulls, rendering, and visibility tests.
// Dimensions are hundredths of the diameter of the plate. Z is height.
import {shapes,random,levels} from './rounds.js';
// Shared by the live heap, picking geometry, in-game clue and both renderers.
export const RIM=43.45, STRIDE=7, DT=1/60;
export function samplePath(path, subdivisions=3) {
  const result=[];
  for(let i=0;i<path.length-1;i++){
    const a=path[Math.max(0,i-1)],b=path[i],c=path[i+1],d=path[Math.min(path.length-1,i+2)];
    for(let j=0;j<subdivisions;j++){
      const t=j/subdivisions;
      const val=k=>b[k]+.5*t*((c[k]-a[k])+t*((2*a[k]-5*b[k]+4*c[k]-d[k])+t*(3*b[k]-3*c[k]+d[k]-a[k])));
      result.push({x:val('x'),y:val('y'),z:val('z')});
    }
  }
  result.push({...path.at(-1)});
  return result;
}
export function piece(kind,shape,seed,scale=1,stage=0) {
  const r=random(seed);
  let path, radius, length, bend, brightness=1;
  const seasoning=.13+.79*r();
  // Keep the toasted clue and target aligned across pours.
  const toast=kind==='target'?.43:seasoning;
  if(kind==='aloo'){
    length=4.2+Math.pow(r(),.72)*10.2;
    radius=.70+.22*r();
    bend=(r()-.5)*length*.43;
    const wave=(r()-.5)*.35;
    path=[{x:-length/2,y:-bend*.55,z:0},{x:0,y:bend*.45,z:wave},{x:length/2,y:-bend*.55,z:0}];
    if(Math.abs(bend)<.45)path.splice(1,1);
  }else{
    radius=.85+.043*r();
    if(kind==='target'){
      radius=.875*levels[stage].width;
      brightness=levels[stage].brightness;
    }
    const weight=scale*(1.02+.04*r());
    path=shapes[shape].map(([x,y],i)=>({x:x*.089*weight,y:y*.089*weight,z:shape==='loop'?(i<=3?.94:-.94):0}));
  }
  const local=samplePath(path,kind==='aloo'?(path.length===2?5:3):4);
  return {kind,shape,seed,scale,toast,radius,brightness,path,local,line:local.map(q=>({...q})),collected:false};
}
export function pose(p,x,y,z,a,b,c,d,sx=0,sy=0){
  // The worker returns all transforms, including the sleeping majority.
  if(p.wx===x&&p.wy===y&&p.sx===sx&&p.sy===sy&&p.z===z&&p.rot?.x===a&&p.rot.y===b&&p.rot.z===c&&p.rot.w===d)return p;
  p.version=(p.version||0)+1;
  p.wx=x;p.wy=y;p.sx=sx;p.sy=sy;
  // The rim masks the bottom edge. Reduce depth parallax in the lip
  // so short curls can never disappear behind that mask.
  const parallax=p.parallax=(sx||sy)?Math.min(1,Math.max(0,(43-Math.sqrt(x*x+y*y))*.129)):1;
  sx*=parallax;sy*=parallax;
  p.x=x+sx*(z-8);p.y=y+sy*(z-8);p.z=z;
  const rot=p.rot||(p.rot={});
  rot.x=a;rot.y=b;rot.z=c;rot.w=d;
  const xx=1-2*(b*b+c*c),xy=2*(a*b-c*d),xz=2*(a*c+b*d);
  const yx=2*(a*b+c*d),yy=1-2*(a*a+c*c),yz=2*(b*c-a*d);
  const zx=2*(a*c-b*d),zy=2*(b*c+a*d),zz=1-2*(a*a+b*b);
  for(let i=0;i<p.local.length;i++){
    const v=p.local[i],u=p.line[i];
    u.x=x+xx*v.x+xy*v.y+xz*v.z;
    u.y=y+yx*v.x+yy*v.y+yz*v.z;
    u.z=z+zx*v.x+zy*v.y+zz*v.z;
    u.x+=sx*(u.z-8);u.y+=sy*(u.z-8);
  }
  return p;
}
export function unpack(data,angle) {
  const cs=Math.cos(angle),sn=Math.sin(angle),ch=Math.cos(angle*.5),sh=Math.sin(angle*.5);
  return data.map(([kind,s,seed,scale,x,y,z,a,b,c,d,stage=0],index)=>{
    const p=piece(['aloo','target','fake'][kind],s,seed,scale,stage);
    p.index=index;
    return pose(p,x*cs-y*sn,x*sn+y*cs,z,a*ch-b*sh,b*ch+a*sh,c*ch+d*sh,d*ch-c*sh);
  });
}
// Orthographic surface ownership. Each fragment is tested against the upper
// envelopes of all tubes, so hidden pieces cannot be tapped through the heap.
export class Surface {
  constructor(size=384){
    this.size=size;this.top=new Float32Array(size*size);this.owner=new Int16Array(size*size);
    this.dirtyL=new Int32Array(size);this.dirtyR=new Int32Array(size);
    this.history=[];
  }
  invalidate(h){
    const {dirtyL,dirtyR}=this;
    for(let k=h.bottom;k<=h.edge;k++){
      if(h.left<dirtyL[k])dirtyL[k]=h.left;
      if(h.right>dirtyR[k])dirtyR[k]=h.right;
    }
  }
  // Only the moving pieces and anything they uncover need new depth values.
  // Invalidate old and new footprints, then clip every tube to the
  // affected scanlines. Never reuse a buried fragment for a revealed one.
  build(pieces){
    const {top,owner,size,dirtyL,dirtyR,history}=this;
    const scale=size/100,half=size*.5-.5;
    let count=0;
    const reset=this.pieces!==pieces||history.length!==pieces.length;
    if(reset){this.pieces=pieces;history.length=0}
    dirtyL.fill(size);dirtyR.fill(-1);
    for(let i=0;i<pieces.length;i++){
      const p=pieces[i],old=history[i];
      if(old?.piece===p&&old.version===p.version&&old.collected===p.collected)continue;
      count++;
      if(old&&!old.collected)this.invalidate(old);
      const h=old||(history[i]={});
      h.piece=p;h.version=p.version;h.collected=p.collected;
      if(p.collected)continue;
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
      for(const v of p.line){
        x0=Math.min(x0,v.x);x1=Math.max(x1,v.x);
        y0=Math.min(y0,v.y);y1=Math.max(y1,v.y);
      }
      h.left=Math.max(0,Math.floor((x0-p.radius)*scale+half));
      h.right=Math.min(size-1,Math.ceil((x1+p.radius)*scale+half));
      h.bottom=Math.max(0,Math.floor((y0-p.radius)*scale+half));
      h.edge=Math.min(size-1,Math.ceil((y1+p.radius)*scale+half));
      if(!reset)this.invalidate(h);
    }
    if(!count&&!reset)return this;
    let x0=size,x1=-1,y0=size,y1=-1;
    if(reset||count>.5*pieces.length){
      top.fill(0);owner.fill(-1);
      dirtyL.fill(0);dirtyR.fill(size-1);x0=y0=0;x1=y1=size-1;
    }else for(let y=0;y<size;y++){
      const l=dirtyL[y],r=dirtyR[y];
      if(l>r)continue;
      x0=Math.min(x0,l);x1=Math.max(x1,r);y0=Math.min(y0,y);y1=y;
      top.fill(0,y*size+l,y*size+r+1);owner.fill(-1,y*size+l,y*size+r+1);
    }
    // Last-poured pieces are usually on top. Visiting them first lets us
    // reject buried pixels by the segment’s maximum possible height.
    for(let id=history.length-1;id>=0;id--){
      const h=history[id];
      if(h.collected||h.left>x1||h.right<x0||h.bottom>y1||h.edge<y0)continue;
      const p=h.piece;
      const r=p.radius*scale,r2=r*r;
      for(let i=1;i<p.line.length;i++){
        const a=p.line[i-1],b=p.line[i],x=a.x*scale+half,y=a.y*scale+half;
        const dx=(b.x-a.x)*scale,dy=(b.y-a.y)*scale,dz=b.z-a.z,inv=1/(dx*dx+dy*dy+1e-8);
        const left=Math.ceil(x+Math.min(dx,0)-r),right=Math.floor(x+Math.max(dx,0)+r);
        const bottom=Math.max(y0,Math.ceil(y+Math.min(dy,0)-r)),edge=Math.min(y1,Math.floor(y+Math.max(dy,0)+r));
        const zHigh=Math.max(a.z,b.z)+p.radius+.0001;
        for(let k=bottom;k<=edge;k++){
          const v=k-y,row=k*size,hi=Math.min(dirtyR[k],right),vd=v*dy;
          for(let j=Math.max(left,dirtyL[k]);j<=hi;j++){
            if(top[row+j]>=zHigh)continue;
            const u=j-x,t=Math.max(0,Math.min(1,(u*dx+vd)*inv));
            const du=u-dx*t,dv=v-dy*t,d=r2-du*du-dv*dv;
            if(d<0)continue;
            const h=a.z+t*dz+Math.sqrt(d)/scale,o=row+j;
            if(h>top[o]){top[o]=h;owner[o]=p.index}
          }
        }
      }
    }
    return this;
  }
  exposed(p){
    let count=0;
    for(const q of p.line){
      const u=(Math.floor((q.y/100+.5)*this.size)*this.size)+Math.floor((q.x/100+.5)*this.size);
      if(this.owner[u]===p.index)count++;
    }
    return count/p.line.length;
  }
  at(x,y){return this.owner[Math.floor((y/100+.5)*this.size)*this.size+Math.floor((x/100+.5)*this.size)]}
}
