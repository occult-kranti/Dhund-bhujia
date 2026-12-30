import {Slopes} from './slopes.js';
import R from './lib/rapier.js';
import {RIM,DT,pose} from './recipe.js';
export const ready=R.init();
const turn=a=>({x:0,y:0,z:Math.sin(a/2),w:Math.cos(a/2)});
export class Heap{
  constructor(){
    this.world=new R.World({x:0,y:0,z:-455});
    const w=this.world;
    w.timestep=DT;w.lengthUnit=12;
    w.numSolverIterations=4;
    const plate=w.createRigidBody(R.RigidBodyDesc.fixed());
    w.createCollider(R.ColliderDesc.cuboid(53,53,2).setTranslation(0,0,-2).setFriction(.72),plate);
    const sides=56;
    for(let i=0;i<sides;i++){
      const a=i*Math.PI*2/sides;
      w.createCollider(R.ColliderDesc.cuboid(2,2.74,22).setTranslation((RIM+2)*Math.cos(a),(RIM+2)*Math.sin(a),19).setRotation(turn(a)).setFriction(.51),plate);
    }
    this.pieces=[];
  }
  spawn(p,sleep=false){
    const b=R.RigidBodyDesc.dynamic().setTranslation(p.x,p.y,p.z)
       .setRotation(p.rot).setLinearDamping(1.5).setAngularDamping(2.6).setSleeping(sleep);
    const body=this.world.createRigidBody(b);
    p.index=this.pieces.length;p.body=body;this.pieces.push(p);
    for(let i=1;i<p.path.length;i++){
      const a=p.path[i-1],b=p.path[i],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
      const len=Math.hypot(dx,dy,dz);
      const h=dy/len+1,k=Math.sqrt(2*h);
      const q=k<1e-6?{x:1,y:0,z:0,w:0}:{x:dz/(len*k),y:0,z:-dx/(len*k),w:k*.5};
      const c=R.ColliderDesc.capsule(len/2,p.radius*.99).setRotation(q)
        .setTranslation((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5)
        .setFriction(this.slopes ? .33 : .55).setRestitution(.08).setDensity(p.kind==='aloo'?1:1.04);
      this.world.createCollider(c,body);
    }
    return p;
  }
  sync(p){
    const t=p.body.translation(),q=p.body.rotation();
    pose(p,t.x,t.y,t.z,q.x,q.y,q.z,q.w);
  }
  dump(){
    return this.pieces.map(p=>{
      this.sync(p);
      return [['aloo','target','fake'].indexOf(p.kind),p.shape,p.seed,p.scale,p.x,p.y,p.z,p.rot.x,p.rot.y,p.rot.z,p.rot.w].map(v=>typeof v==='number'?+v.toFixed(5):v);
    });
  }
  free(){this.world.free()}
}

// Local wake regions keep a packed bed from waking all ~900 bodies for
// each touch. At rest the collider stays in the broad phase as a support.
export class LiveHeap extends Heap{
  constructor(pieces){
    super();this.world.numSolverIterations=2;
    this.slopes=new Slopes();
    this.tiltX=0;this.tiltY=0;this.tx=0;this.ty=0;
    this.nextFlow=0;this.flowUntil=-1;this.lastSlope=-999;
    this.gravity={x:0,y:0,z:-455};
    this.probe=this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,0,35));
    this.pad=this.world.createCollider(R.ColliderDesc.ball(5.65).setFriction(.28).setRestitution(.01),this.probe);
    this.lastTouch=-999;
    this.active=new Set();this.frame=0;this.lastInput=-1e5;this.grab=null;
    for(const p of pieces){
      this.spawn(p,true);
      p.body.setBodyType(R.RigidBodyType.Fixed,false);
      p.until=0;p.pushed=-100;p.mass=0;
    }
    this.world.step();
  }
  engage(p,duration){
    p.until=Math.max(p.until,this.frame+duration);
    if(this.active.has(p))return;
    p.body.setBodyType(R.RigidBodyType.Dynamic,true);
    p.body.wakeUp();p.mass=p.body.mass();
    this.active.add(p);
  }
  wake(x,y,range=13,shallow=false){
    for(const p of this.pieces){
      if(p.collected||(p.x-x)**2+(p.y-y)**2>range*range)continue;
      if(shallow&&p.z<3.3&&(p.x-x)**2+(p.y-y)**2>45)continue;
      this.engage(p,shallow?7:18);
    }
  }
  tilt(x,y){
    const k=1/Math.max(1,Math.hypot(x,y));
    x*=k;y*=k;
    if(Math.hypot(x-this.tx,y-this.ty)>.018){
      this.flowUntil=this.frame+42;this.nextFlow=this.frame;
    }
    this.tx=x;this.ty=y;
  }
  get moving(){
    return !!(this.active.size||this.grab||this.frame<=this.flowUntil||
      Math.abs(this.tx-this.tiltX)+Math.abs(this.ty-this.tiltY)>.001);
  }
  incline(){
    const dx=this.tx-this.tiltX,dy=this.ty-this.tiltY;
    if(dx||dy){
      this.tiltX=Math.abs(dx)<.002?this.tx:this.tiltX+dx*.26;
      this.tiltY=Math.abs(dy)<.002?this.ty:this.tiltY+dy*.26;
      const g=this.gravity;
      g.x=this.tiltX*318;g.y=this.tiltY*318;g.z=-Math.sqrt(455**2-g.x*g.x-g.y*g.y);
      this.world.gravity=g;
    }
    // A shearing granular bed slides first at its free surface. Re-sample
    // as it spills so newly exposed grains join the avalanche in turn.
    if(this.frame<=this.flowUntil&&this.frame>=this.nextFlow){
      this.nextFlow=this.frame+6;
      const magnitude=Math.hypot(this.tiltX,this.tiltY);
      if(magnitude<.065)return;
      this.lastInput=this.frame;
      for(const p of this.pieces){
        if(p.collected||this.slopes.depth(p)>.75*magnitude)continue;
        this.engage(p,7);
        // Angular acceleration unloads the top grains for an instant.
        const a=Math.min(1,Math.hypot(dx,dy));
        if(a>.08&&this.tiltX*dx+this.tiltY*dy>0){
          const m=p.mass*a;
          p.body.applyImpulse({x:23*m*this.tiltX,y:23*m*this.tiltY,z:14*m},true);
        }
      }
    }
  }
  remove(index){
    const p=this.pieces[index];if(!p||p.collected)return;
    this.world.removeRigidBody(p.body);p.collected=true;
    this.active.delete(p);this.wake(p.x,p.y);this.lastInput=this.frame;
    if(this.grab?.p===p)this.grab=null;
  }
  hold(index,x,y){
    const p=this.pieces[index];if(!p||p.collected)return;
    this.wake(x,y);this.lastInput=this.frame;
    this.grab={p,x,y,ox:p.x-x,oy:p.y-y};
  }
  lift(){
    const {p,x,y,ox,oy}=this.grab;
    this.wake(p.x,p.y,8,true);this.engage(p,24);
    const b=p.body,v=b.linvel();
    const a=x+ox-p.x,d=y+oy-p.y,fac=Math.min(16,104/(Math.hypot(a,d)+1e-4));
    const m=p.mass,push=(speed,vel)=>Math.min(24,Math.max(-24,(speed-vel)*.55))*m;
    b.applyImpulse({x:push(a*fac,v.x),y:push(d*fac,v.y),z:push(Math.min(43,16*(13-p.z)),v.z)+455*DT*m},true);
    this.lastInput=this.frame;
  }
  push(x,y,dx,dy,width=5.5){
    const distance=Math.hypot(dx,dy);
    if(distance<.005)return;
    this.wake(x,y,width+6.65,true);this.lastInput=this.frame;
    const tx=dx/distance,ty=dy/distance;
    const r=width*.54,speed=Math.min(1,distance*.38+.35);
    // A rounded pad ploughs into the top layers. A moving wedge just
    // ahead of it parts rods before they can jam against the probe.
    let old=this.probe.translation();
    if(this.frame-this.lastTouch>3||Math.hypot(x-old.x,y-old.y)>5){
      old={x:x-dx,y:y-dy,z:9.8+r};
      this.probe.setTranslation(old,true);this.pad.setRadius(r);
    }
    this.probe.setNextKinematicTranslation({x,y,z:Math.max(r+5.15,old.z-1.35)});
    this.lastTouch=this.frame;
    for(const p of this.active){
      const rx=p.x-x,ry=p.y-y;
      if(rx*rx+ry*ry>200)continue;
      let closest=Infinity,ax,ay,az;
      for(const q of p.line){
        const u=q.x-x,v=q.y-y;
        const forward=u*tx+v*ty;
        const lateral=u*ty-v*tx;
        const dist=lateral*lateral+Math.max(0,forward-.8,-forward-distance*.8)**2;
        if(dist<closest){closest=dist;ax=q.x;ay=q.y;az=q.z}
      }
      const radius=width+p.radius;
      if(closest>=radius*radius)continue;
      const side=rx*ty-ry*tx>0?1:-1;
      const top=Math.max(.04,Math.min(1,(az-1.45)*.4));
      const f=1-Math.sqrt(closest)/radius;
      const grip=(.22+f*.78)*speed*top;
      const lateral=side*40*grip,forward=9*grip;
      const vx=tx*forward+ty*lateral,vy=ty*forward-tx*lateral;
      const vz=grip*29;
      const b=p.body,v=b.linvel();
      const drag=(a,s)=>Math.min(28,Math.max(-28,(a-s)*.68))*p.mass;
      b.applyImpulseAtPoint({x:drag(vx,v.x),y:drag(vy,v.y),z:drag(vz,v.z)},{
        x:.48*ax+.52*p.x,y:.48*ay+.52*p.y,z:.48*az+.52*p.z+.25
      },true);
      p.until=this.frame+20;p.pushed=this.frame;
    }
  }
  // Stop numerical escape when a fast stroke traps a stick between the
  // kinematic pad and the rim. Project the actual capsule endpoints just
  // inside the wall and remove the outward velocity component only.
  contain(p){
    if(p.x*p.x+p.y*p.y<34*34&&p.z>3.5)return;
    const limit=RIM-p.radius;
    let dx=0,dy=0,dz=0;
    for(const q of p.line){
      const radius=Math.hypot(q.x+dx,q.y+dy);
      if(radius>limit+.17){
        const k=limit/radius-1;
        dx+=(q.x+dx)*k;dy+=(q.y+dy)*k;
      }
      if(q.z<p.radius-.2)dz=Math.max(dz,p.radius-.05-q.z);
    }
    if(dx===0&&dy===0&&dz===0)return;
    const vel=p.body.linvel();
    const penalty=Math.min(0,(dx*vel.x+dy*vel.y)/(dx*dx+dy*dy+1e-8));
    p.body.setTranslation({x:p.x+dx,y:p.y+dy,z:p.z+dz},true);
    p.body.setLinvel({x:vel.x-penalty*dx,y:vel.y-penalty*dy,z:dz?Math.max(0,vel.z):vel.z},true);
    this.sync(p);
  }
  advance(pressed=false){
    if(this.frame-this.lastSlope>=3){
      this.slopes.scan(this.pieces);this.lastSlope=this.frame;
    }
    this.incline();
    if(this.grab)this.lift();
    if(pressed&&this.lastTouch>=0)this.lastTouch=this.frame;
    if(this.lastTouch<this.frame){
      const pad=this.probe.translation();
      if(pad.z<30)this.probe.setNextKinematicTranslation({x:pad.x,y:pad.y,z:pad.z+1.5});
    }
    this.world.step();
    this.frame++;
    const moving=[];
    for(const p of this.active){
      this.sync(p);this.contain(p);
      const b=p.body,t=b.linvel(),speed=t.x*t.x+t.y*t.y+t.z*t.z;
      if(speed>120*120){const k=118/Math.sqrt(speed);b.setLinvel({x:k*t.x,y:k*t.y,z:k*t.z},true)}
      if(speed>38*38&&this.frame%4===0&&p.z>3.5&&this.frame-this.lastTouch<28)moving.push(p);
      if(p!==this.grab?.p&&this.frame<this.lastInput+45){
        this.slopes.slide(p,t,this.frame);
        if(this.frame<=this.flowUntil){
          const factor=Math.min(1,1.45-this.slopes.depth(p))*Math.hypot(this.tiltX,this.tiltY);
          if(factor>0&&t.x*this.tiltX+t.y*this.tiltY<31){
            const m=p.mass*factor;
            b.applyImpulse({x:this.tiltX*m*2,y:this.tiltY*m*2,z:2.05*m},true);
          }
        }
      }
      if((this.frame>p.until&&speed<6.2)||(this.frame-this.lastInput>56&&speed<16)||this.frame-this.lastInput>115){
        b.setLinvel({x:0,y:0,z:0},false);b.setAngvel({x:0,y:0,z:0},false);
        b.setBodyType(R.RigidBodyType.Fixed,false);
        this.active.delete(p);
      }
    }
    for(const p of moving)if(this.frame-this.lastInput<66)this.wake(p.x,p.y,6.8,true);
  }
}
