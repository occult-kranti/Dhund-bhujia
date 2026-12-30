// Coordinates throughout the game use +y up. The bowl has an orthographic
// local playfield, foreshortened as a unit by the CSS perspective camera.
export const EYE=2200;
export function projectBowl(x,y,reduce=false){
  const m=Math.hypot(x,y),a=Math.min(1,m)*(reduce ? .105 : .384);
  return {u:m?x/m:0,v:m?y/m:0,angle:a,cos:Math.cos(a),sin:Math.sin(a)};
}
export function boardPoint({x,y},{u,v,cos,sin}){
  const along=x*u+y*v,tilted=along/Math.max(.5,cos-sin*along/EYE);
  const k=1+sin*tilted/EYE;
  return {x:x*k+u*tilted*(1-cos),y:y*k+v*tilted*(1-cos)};
}
// Calibrate around the player's grip. Screen orientation determines the
// downhill direction when the handset is held sideways.
export function motionVector(origin,sample,angle){
  // Compare gravity in the neutral screen plane. Euler roll angles can
  // wrap abruptly when the player holds the phone almost upright.
  const rad=Math.PI/180;
  const gravity=({beta,gamma})=>[Math.sin(gamma*rad)*Math.cos(beta*rad),
    -Math.sin(beta*rad),-Math.cos(gamma*rad)*Math.cos(beta*rad)];
  const [u,v,w]=gravity(origin),[x,y,z]=gravity(sample);
  const offset=z-(x*u+y*v)/Math.max(.00001,1-w);
  const dx=x+u*offset,dy=y+v*offset;
  const s=Math.sin(angle*Math.PI/180),c=Math.cos(angle*Math.PI/180);
  const d=Math.hypot(dx,dy);
  const degrees=Math.asin(Math.min(1,d))/rad;
  const k=degrees>4?Math.min(1,(degrees-4)/22)/d:0;
  return {x:(c*dx-s*dy)*k,y:(s*dx+c*dy)*k};
}
export class PhoneTilt{
  constructor(change,notice){
    this.change=change;this.notice=notice;
    this.enabled=false;this.generation=0;
    this.available=typeof window.DeviceOrientationEvent!=='undefined'&&
      (navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches);
    this.listen=e=>{
      if(!this.enabled||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
      const orientation=screen.orientation?.angle??window.orientation??0;
      if(!this.origin||this.angle!==orientation){
        clearTimeout(this.timeout);
        this.origin={beta:e.beta,gamma:e.gamma};this.angle=orientation;
        this.change(0,0);return;
      }
      const {x,y}=motionVector(this.origin,e,this.angle);this.change(x,y);
    };
  }
  async enable(){
    if(!this.available||this.enabled)return;
    const serial=++this.generation;
    try{
      const Sensor=window.DeviceOrientationEvent;
      if(typeof Sensor.requestPermission==='function'&&await Sensor.requestPermission()!=='granted')throw Error('Permission');
      if(serial!==this.generation)return;
      this.enabled=true;
      this.recenter();
      window.addEventListener('deviceorientation',this.listen,{passive:true});
      this.timeout=setTimeout(()=>{
        if(!this.origin&&this.enabled)this.unavailable();
      },2500);
      this.notice('Hold still, then tilt your phone');
    }catch{if(serial===this.generation)this.unavailable()}
  }
  recenter(){this.origin=null;this.change(0,0)}
  off(){
    ++this.generation;
    clearTimeout(this.timeout);this.enabled=false;
    window.removeEventListener('deviceorientation',this.listen);
    this.recenter();
  }
  unavailable(){this.off();this.notice('Motion unavailable. Drag the rim to tilt.')}
}
