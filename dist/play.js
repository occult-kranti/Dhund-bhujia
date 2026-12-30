// Pure round state. The clock only consumes active time and never counts menus.
export class Round {
 constructor(level,timed) {
   this.level=level;this.timed=timed;
   this.remaining=1000*level.time;this.activeTime=0;this.lastTick=null;
   this.misses=0;this.hintsUsed=0;this.hearts=3;this.hints=level.hints;this.found=0;this.score=0;
   this.streak=0;this.bestStreak=0;this.lastHit=-Infinity;
   this.started=false;this.result=null;
 }
 // The first three bowls are forgiving even with the optional clock.
 get limited(){return this.timed&&this.level.index>=3}
 start(time){
   if(this.result)return;
   this.started=true;
   if(!this.timed)this.practice=true;
   if(this.lastTick===null)this.lastTick=time;
   this.tick(time);
 }
 tick(time) {
   if(this.lastTick===null||this.result)return;
   const delta=Math.max(0,time-this.lastTick);
   this.lastTick=time;
   this.activeTime+=delta;
   if(this.timed){
     this.remaining=Math.max(0,this.remaining-delta);
     if(this.remaining===0)this.finish('time');
   }
 }
 pause(time){this.tick(time);this.lastTick=null}
 resume(time){if(this.started&&!this.result)this.lastTick=time}
 hint(time){
   if((this.timed&&this.hints<=0)||this.result)return false;
   this.start(time);if(this.result)return false;
   this.hintsUsed++;if(this.timed)this.hints--;this.streak=0;return true;
 }
 pick(match,time) {
   this.start(time);if(this.result)return null;
   if(!match){
     this.streak=0;
     this.misses++;
     if(this.limited&&!--this.hearts)this.finish('lives');
     return 0;
   }
   this.streak=this.activeTime-this.lastHit<3000 ? this.streak+1 : 1;
   this.bestStreak=Math.max(this.bestStreak,this.streak);
   this.lastHit=this.activeTime;
   const points=100+25*(this.streak-1);
   this.score+=points;
   if(++this.found===this.level.count)this.finish('win');
   return points;
 }
 finish(result){
   this.lastTick=null;this.result=result;
   if(result==='win'){
     this.bonus=this.timed&&!this.practice?Math.ceil(this.remaining/1000)*5:0;
     this.stars=1+Number(!this.misses)+Number(!this.hintsUsed);
     this.score+=this.bonus;
   }
 }
}
export class Progress {
 constructor(){
   this.key='sev-hunt-v1';this.stars=[];this.bests=[];this.level=0;
   this.timed=false;this.sound=true;this.chosePace=false;
   try{
     const previous=JSON.parse(localStorage.getItem(this.key));
     if(previous){
       if(Array.isArray(previous.stars))this.stars=previous.stars.slice(0,12).map(v=>Math.max(0,Math.min(3,v|0)));
       if(Array.isArray(previous.bests))this.bests=previous.bests.slice(0,12).map(v=>Math.max(0,v|0));
       this.level=Math.min(this.unlocked,Math.max(0,previous.level|0));
       // Old saves used a clock by default. Preserve all scores and explicit mode choices going forward.
       this.chosePace=!!previous.chosePace;
       this.timed=this.chosePace&&previous.timed===true;this.sound=previous.sound!==false;
     }
   }catch{}
 }
 get unlocked(){
   for(let i=0;i<11;i++)if(!this.stars[i])return i;
   return 11;
 }
 get total(){return this.stars.reduce((a,b)=>a+(b||0),0)}
 save(){
   try{
     const prev=JSON.parse(localStorage.getItem(this.key));
     for(let i=0;i<12;i++){
       this.stars[i]=Math.max(this.stars[i]||0,Math.min(3,prev?.stars?.[i]|0));
       this.bests[i]=Math.max(this.bests[i]||0,prev?.bests?.[i]|0);
     }
     localStorage.setItem(this.key,JSON.stringify(this));return true;
   }catch{return false}
 }
 record(round){
   if(round.result!=='win')return;
   const i=round.level.index;
   this.stars[i]=Math.max(this.stars[i]||0,round.stars);
   this.bests[i]=Math.max(this.bests[i]||0,round.score);
   this.level=Math.min(i+1,11);
   return this.save();
 }
}
