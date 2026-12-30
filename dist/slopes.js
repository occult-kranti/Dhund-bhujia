// Coarse free surface used for the angle of repose, never for collisions.
// 2.25 units per cell, with a halo outside the lip for centered differences.
const N=48, index=(x,y)=>Math.floor(24+x/2.25)+N*Math.floor(24+y/2.25);
export class Slopes {
  constructor(){
    this.raw=new Float32Array(N*N);
    this.h=new Float32Array(N*N);
  }
  scan(pieces){
    const raw=this.raw,h=this.h;
    raw.fill(0);
    for(const p of pieces){
      if(p.collected)continue;
      for(let j=0;j<p.line.length;j++){
        const q=p.line[j],i=index(q.x,q.y);
        if(raw[i]<q.z+p.radius)raw[i]=q.z+p.radius;
      }
    }
    // Weighted average over the occupied cells only. The outside of the
    // plate must not pull food into the wall.
    for(let i=N+1;i<raw.length-N-1;i++){
      const a=raw[i-N-1],b=raw[i-N],c=raw[i-N+1],d=raw[i-1],e=raw[i],
        f=raw[i+1],g=raw[i+N-1],j=raw[i+N],k=raw[i+N+1];
      const w=!!a+!!c+!!g+!!k+2*(!!b+!!d+!!f+!!j)+4*!!e;
      h[i]=w?(a+c+g+k+2*(b+d+f+j)+4*e)/w:0;
    }
  }
  depth(p){return this.h[index(p.x,p.y)]-p.z-p.radius}
  slide(p,t,frame){
    const h=this.h,i=index(p.x,p.y);
    // Only the loose surface rolls. Interlocked layers support it.
    const loose=Math.min(1,(p.z+p.radius+2.2-h[i])*.5);
    if(loose<=0||frame-p.pushed<5||t.z < -30)return;
    const x=h[i-2]&&h[i+2]?(h[i-2]-h[i+2])/9:0;
    const y=h[i-2*N]&&h[i+2*N]?(h[i-2*N]-h[i+2*N])/9:0;
    const slope=Math.sqrt(x*x+y*y);
    if(slope<.31)return;
    const along=(x*t.x+y*t.y)/slope;
    // Local downslope stress breaks static friction on a steep face.
    // Actual slip, rolling and rest are resolved by the capsule contacts.
    const impulse=Math.min(6.6,(slope-.31)*14,24-along)*loose;
    if(impulse<=0)return;
    const k=p.mass*impulse/slope;
    p.body.applyImpulse({x:k*x,y:k*y,z:0},true);
  }
}
