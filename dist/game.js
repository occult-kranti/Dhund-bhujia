import {PhoneTilt,projectBowl,boardPoint,EYE} from './tilt.js';
import {Bowl} from './food.js';
import {levels} from './rounds.js';
import {table} from './table.js';
import {SnackAudio} from './sfx.js';
import {Daily} from './daily.js';
import {Round, Progress} from './play.js';

const $=s=>document.querySelector(s);
const area=$('#bowl'),world=$('#world'),modal=$('#modal'),ring=$('.hint-ring'),aim=$('#aim');
const gfx=new Bowl(area),prefs=new Progress(),audio=new SnackAudio();
const reduce=gfx.motion,now=()=>performance.now(),pickSeed=()=>Math.random()*0x7fffffff|0;
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const stars=n=>'<div class="stars" aria-label="'+n+' stars">'+[0,1,2].map(i=>'<i class="'+(i<n?'':'dim')+'">'+icon('star')+'</i>').join('')+'</div>';
let state,mode='',hintTarget=null,toastId,finishId,finishSaved,prevHit=-1000,prevPoint=null;
let view={k:1,x:0,y:0},cursor={x:0,y:0},lockUntil=0,usedZoom=false;
const touches=new Map();
const daily=new Daily(()=>{if(!state?.result)show('daily')},()=>mode);
function toast(message,delay=1700){
  clearTimeout(toastId);const el=$('#toast');
  el.textContent=message;el.classList.add('on');
  toastId=setTimeout(()=>el.classList.remove('on'),delay);
}
function announce(msg){$('#announce').textContent=msg}
function pop(el){
  if(!reduce.matches)el.animate([{scale:'1'},{scale:'1.16',offset:.34},{scale:'1'}],{duration:300,easing:'ease-out'});
}
function updateClock(){
  const sec=Math.ceil(state.remaining/1000);
  const text=state.timed?Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):'No timer';
  if($('#time').textContent!==text)$('#time').textContent=text;
  $('.timer').classList.toggle('low',state.timed&&sec<=10);
}
function hud(){
  $('#level').textContent='Level '+(state.level.index+1);
  $('#levels').setAttribute('aria-label','Level '+(state.level.index+1)+', choose level');
  $('#count').textContent=state.found+' of '+state.level.count;
  $('#points').textContent=state.score;
  $('.hearts').hidden=!state.limited;
  $('.hearts').setAttribute('aria-label',state.hearts+' lives');
  document.querySelectorAll('.hearts svg').forEach((e,i)=>e.classList.toggle('spent',i>=state.hearts));
  $('#hints').textContent=state.hints;
  $('#hints').hidden=!state.timed;
  $('#hint').disabled=!!state.result||(state.timed&&!hintTarget&&state.hints===0);
  $('#hint').title=state.timed?'Show a hint':'Show a hint. Unlimited in relaxed mode.';
  $('#sound use').setAttribute('href',prefs.sound?'#volume':'#mute');
  $('#sound').title=prefs.sound?'Mute sound':'Enable sound';
  $('#sound').setAttribute('aria-label',$('#sound').title);
  $('.timer').title=state.timed?'Timer settings':'Playing without a timer. Open settings.';
  $(".timer").classList.toggle("relaxed",!state.timed);
  updateClock();
}
function dismiss(){
  mode='';if(phone.enabled)phone.recenter();if(modal.open)modal.close();gfx.send('pause',{paused:false});
  if(state&&!state.result){state.resume(now())}
}
function load(index,initial=false){
  clearTimeout(finishId);finishId=0;clearHint();stopGesture();resetTilt();
  $('#toast').classList.remove('on');$('#effects').replaceChildren();
  const l=levels[index];
  area.setAttribute('aria-label','Bowl of aloo bhujia. Swipe to sift, drag the rim to tilt and tap an uncovered '+l.shape+'. Use arrow keys to move, hold S to sift and press Space to pick.');
  $('#sample').setAttribute('aria-label',l.shape+'-shaped bhujia sev to match');
  state=new Round(l,prefs.timed);prefs.level=index;
  daily.onLoad(state);
  if(!initial)prefs.save();
  prevHit=-1000;prevPoint=null;
  setView(1,0,0,false);aim.hidden=true;cursor={x:0,y:0};
  $('.prep').hidden=false;
  $('#example').disabled=true;
  gfx.load(l,pickSeed()).catch(gfx.onError);hud();dismiss();updateCue();
  if(!initial){
    audio.play('pour');
    if(!reduce.matches)area.animate([{transform:'scale(.92) rotate(-12deg)',opacity:.5},{transform:'scale(1.012) rotate(1deg)',offset:.72},{transform:'none'}],{duration:390,easing:'ease-out'});
    lockUntil=now()+340;
  }
  announce('Level '+(index+1)+'. Find '+l.count+' matching pieces.');
}
// Screen points are in thousandths of the bowl diameter, +y is up.
function setView(k,x,y,animate=true){
  k=Math.min(3,Math.max(1,k));if(k<1.04)k=1;
  const max=(k-1)*414,d=Math.hypot(x,y);
  if(d>max){x=x*max/d;y=y*max/d}
  if(k!==view.k)gfx.sharpen();
  view={k,x,y};gfx.zoom=k;
  world.classList.toggle('smooth',animate);
  world.style.transform='translate('+x/10+'%,'+(-y/10)+'%) scale('+k+')';
  area.classList.toggle('zoomed',k>1);
  $('#zoom span').textContent=k>1?'Reset':'Zoom';
  $('#zoom').setAttribute('aria-pressed',String(k>1));
  $('#zoom').title=k>1?'Reset zoom':'Zoom in';updateCue();
}
const dish=$('.dish'),tiltButton=$('#tilt'),phoneButton=$('#phone'),cueText=$('.mobile-cue span');
function updateCue(){
  if(!state)return;
  const l=state.level, target=hintTarget;
  const words={curl:'curls',hook:'hooks',spiral:'spirals',wave:'waves',loop:'loops',heart:'hearts'};
  let text;
  if(tiltMode)text='Drag to tilt. Tap Done to sift.';
  else if(phone.enabled)text='Tilt your phone. Tap Auto to stop.';
  else if(target)text=ring.classList.contains('clear')?'Tap the sev inside the ring.':'Swipe inside the ring to uncover it.';
  else if(view.k>1)text='Drag the rim to look around.';
  else if(l.index===0)text='Tap the dark '+words[l.shape]+'.';
  else text='Swipe to sift. Tap the '+words[l.shape]+'.';
  if(cueText.textContent!==text)cueText.textContent=text;
}
let tiltMode=false,keys=new Set(),inclination=projectBowl(0,0),lastX=0,lastY=0,previousTilt=0;
const phone=new PhoneTilt((x,y)=>{
  if(mode||document.hidden||state?.result||gesture?.tilting)return;
  if(x||y){
    if(!phone.enabled||!gfx.live||!pickingTime())return;
  }
  steer(x,y);
},msg=>{
  tiltMode=!phone.enabled;tiltUI();toast(msg,2300);
});
function tiltUI(){
  const on=tiltMode||phone.enabled;
  tiltButton.setAttribute('aria-pressed',String(on));
  tiltButton.querySelector('span').textContent=phone.enabled?'Auto':tiltMode?'Done':'Tilt';
  tiltButton.title=phone.enabled?'Turn off phone tilt':tiltMode?'Return to sifting':'Tilt the bowl';
  const offer=tiltMode&&phone.available;
  phoneButton.hidden=!offer;
  $('#hint').hidden=offer;
  area.classList.toggle('tilt-mode',tiltMode);
  updateCue();
}
function steer(x,y){
  const d=Math.hypot(x,y);
  if(d>1){x/=d;y/=d}
  if(!gfx.live||(!x&&!y&&!lastX&&!lastY))return;
  const delta=Math.hypot(x-lastX,y-lastY);
  if((x||y)&&delta<.045)return;
  if(d>.15&&delta>.06)audio.rustle(Math.min(.79,.2+delta));
  lastX=x;lastY=y;
  gfx.send('tilt',{x,y});
}
function resetTilt(){
  tiltMode=false;keys.clear();phone.off();steer(0,0);tiltUI();
}
function toggleTilt(){
  if(mode||state.result||!gfx.live)return;
  stopGesture();audio.play('tap');
  if(phone.enabled||tiltMode){resetTilt();return}
  tiltMode=true;tiltUI();
  toast('Drag anywhere in the bowl to tilt',1800);
  announce('Tilt on. Drag across the bowl or use the arrow keys. Release to level.');
}
tiltButton.addEventListener('click',toggleTilt);
phoneButton.addEventListener('click',()=>{if(!mode&&tiltMode&&!state.result)phone.enable()});
gfx.onIncline=(x,y)=>{
  if(!x&&!y&&!previousTilt)return;
  previousTilt=Math.hypot(x,y);
  inclination=projectBowl(x,y,reduce.matches);
  const {u,v,angle}=inclination;
  dish.style.setProperty('--pose',angle?'perspective('+(.001*EYE*dish.clientWidth)+'px) rotate3d('+v+','+u+',0,'+angle+'rad)':'none');
  dish.style.setProperty('--shine',Math.atan2(u,v)+'rad');
  dish.style.setProperty('--lit',Math.min(1,previousTilt));
  dish.style.setProperty('--liftX',(-x*1.4)+'%');
  dish.style.setProperty('--liftY',(y*1.4)+'%');
};
function rawPos(e){
  const b=dish.getBoundingClientRect();
  return {x:1000*((e.clientX-b.left)/b.width-.5),y:1000*(.5-(e.clientY-b.top)/b.height)};
}
function screenPos(e){return boardPoint(rawPos(e),inclination)}
function tiltDrag(p){
  const dx=p.x-gesture.origin.x,dy=p.y-gesture.origin.y;
  const d=Math.hypot(dx,dy);
  if(d*area.clientWidth/1000<4){steer(0,0);return}
  if(!pickingTime())return;
  $('#toast').classList.remove('on');
  steer(dx/239,dy/239);
}
function arrows(){
  const x=+keys.has('arrowright')-keys.has('arrowleft');
  const y=+keys.has('arrowup')-keys.has('arrowdown');
  if((x||y)&&!pickingTime())return;
  steer(x,y);
}
function zoom(){
  if(mode||state.result)return;
  audio.play('zoom');
  if(view.k>1)setView(1,0,0);
  else{
    const focus=hintTarget;
    setView(2.16,focus?-21.6*focus.x:0,focus?-21.6*focus.y:0);
    if(!usedZoom){toast('Drag the rim to move around.',2400);usedZoom=true}
  }
  lockUntil=now()+300;
}
function clearHint(){
  hintTarget=null;ring.hidden=true;
  if(state){updateCue();$('#hint').disabled=!!state.result||(state.timed&&state.hints===0)}
}
function hint(){
  if(!gfx.live||mode||state.result)return;
  if(hintTarget){const p=hintTarget;if(view.k>1)setView(view.k,-10*p.x*view.k,-10*p.y*view.k);pop(ring);return}
  if(!state.hint(now())){if(state.result)finish();return}
  const pieces=gfx.remaining();
  // Show the easiest remaining piece first, especially on the learning levels.
  hintTarget=pieces.sort((a,b)=>gfx.surface.exposed(b)-gfx.surface.exposed(a))[0];
  const h=hintTarget;
  if(view.k>1){setView(view.k,-10*h.x*view.k,-10*h.y*view.k);lockUntil=now()+295}
  cue();ring.hidden=false;
  audio.play('hint');hud();
  announce('Look '+(h.y>10.5?'at the top':h.y< -10.5?'at the bottom':'near the middle')+(h.x>9.5?' right.':h.x< -9.5?' left.':'.'));
}
function burst(x,y,label,good){
  const here=$('#effects'),tag=document.createElement('span');
  tag.className=good?'float':'float miss';tag.textContent=label;
  tag.style.left=50+x/10+'%';tag.style.top=50-y/10+'%';here.append(tag);
  if(!reduce.matches){
    tag.animate([{opacity:0,transform:'translate(-50%,-30%) scale(.72)'},{opacity:1,transform:'translate(-50%,-120%) scale(1.07)',offset:.2},{opacity:1,transform:'translate(-50%,-150%)',offset:.73},{opacity:0,transform:'translate(-50%,-200%)'}],{duration:790,fill:'forwards'});
    if(good)for(let i=0;i<13;i++){
      const a=Math.random()*Math.PI*2,dx=Math.cos(a)*(31+Math.random()*67),dy=Math.sin(a)*(30+Math.random()*70);
      const crumb=document.createElement('i');crumb.className='crumb';
      crumb.style.cssText='left:'+tag.style.left+';top:'+tag.style.top+';background:'+['#ffde43','#fffbad','#ea7621','#ffeed9'][i%4];
      here.prepend(crumb);
      const anim=crumb.animate([{transform:'translate(0,0)'},{transform:'translate('+dx+'px,'+(dy-15)+'px) rotate(190deg)',offset:.57},{opacity:0,transform:'translate('+dx*1.3+'px,'+(dy+32)+'px) scale(.4) rotate(250deg)'}],{duration:420+Math.random()*200,easing:'ease-out'});
      anim.onfinish=()=>crumb.remove();
    }
  }
  setTimeout(()=>tag.remove(),820);
}
function pickingTime(){
  state.start(now());
  if(state.result){finish();return false}
  return true;
}
function toBowl(pos){
  return {x:(pos.x-view.x)/(view.k*10),y:(pos.y-view.y)/(view.k*10)}
}
const tip=$('#finger');
function moveTip(p){
  tip.style.left=50+p.x/10+'%';tip.style.top=50-p.y/10+'%';
  tip.hidden=false;
}
function cue(){
  if(!hintTarget)return;
  ring.style.left=50+hintTarget.x+'%';ring.style.top=50-hintTarget.y+'%';
  ring.classList.toggle('clear',gfx.surface.exposed(hintTarget)>=.5);updateCue();
}
gfx.onMove=cue;
function sweep(origin,dest,start=false){
  if(!gfx.live||mode||state.result||!pickingTime())return;
  const p=toBowl(dest),a=toBowl(origin);
  if(Math.hypot(a.x,a.y)>48&&Math.hypot(p.x,p.y)>48)return;
  const dx=p.x-a.x,dy=p.y-a.y;
  if(!start&&Math.hypot(dx,dy)<.024)return;
  tip.classList.remove('held');moveTip(dest);
  // Bound captured touches when the finger leaves the rim. Avoid backlogs
  // from off-board swipes and use a narrower brush after zooming in.
  const limit=t=>{const k=Math.min(1,48/Math.max(1,Math.hypot(t.x,t.y)));return {x:t.x*k,y:t.y*k}};
  gfx.send('sweep',{start:start?limit(a):undefined,...limit(p),pressed:!!gesture?.sifting,width:Math.max(3,5.65/view.k**.65)});
  audio.rustle(Math.min(1,Math.hypot(dx,dy)*.29+.15));
}
function pick(pos,touch){
  const t=now();
  if(!gfx.live||mode||state.result||t<lockUntil||Math.hypot(pos.x,pos.y)>439)return;
  const {x,y}=toBowl(pos);
  if(Math.hypot(x,y)>43.75)return;
  if(prevPoint&&t-prevHit<490&&Math.hypot(prevPoint.x-x,prevPoint.y-y)<6.4)return;
  // Enlarge the hit region around visible surfaces only. A buried sev still needs sifting.
  const gentle=state.level.index<3||!state.timed;
  const tol=Math.min(gentle?4.9:3.65,(touch?(gentle?21:16):(gentle?14:9))*100/area.clientWidth/view.k);
  let {match,covered,owner}=gfx.pick(x,y,tol);
  // The hint is also an enlarged tap target in relaxed mode when the sev is clear.
  if(!match&&hintTarget&&Math.hypot(hintTarget.x-x,hintTarget.y-y)<9.5){
    if(gfx.surface.exposed(hintTarget)<.5)covered=true;
    else if(!state.timed)match=hintTarget;
    else {toast('Tap the sev inside the ring.',2300);return}
  }
  if(!match&&covered){toast('Still covered! Swipe the strands aside.',2550);return}
  if(!match&&owner<0)return;
  const gain=state.pick(!!match,t);
  prevHit=t;prevPoint={x,y};
  if(gain===null){finish();return}
  if(match){
    if(match===hintTarget)clearHint();
    audio.play('hit');gfx.take(match);
    burst(pos.x,pos.y,(state.streak>1?state.streak+' in a row!  ':'')+'+'+gain,true);
    pop($('#count'));pop($('#points'));$('#toast').classList.remove('on');
    announce(state.found+' of '+state.level.count+' found. '+state.score+' points.');
  }else{
    if(!state.limited){
      audio.play('tap');
      toast('Try matching the shape on the card.',2400);
    }else{
      audio.play('miss');burst(pos.x,pos.y,'−1 ♥',false);
      if(!reduce.matches)area.animate([{translate:'0'},{translate:'-5px'},{translate:'5px'},{translate:'-3px'},{translate:'0'}],{duration:220});
      if(state.hearts===2)toast('Swipe to dig. Tap the matching shape.',2450);
      announce(state.hearts+' lives left');
    }
  }
  hud();
  if(state.result)finish();
}
let gesture=null,holdId,keySift=false;
function pinchData(){
  const [a,b]=[...touches.values()];
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.max(2,Math.hypot(a.x-b.x,a.y-b.y))};
}
function stopGesture(){
  clearTimeout(holdId);
  if(gesture?.held)gfx.send('release');
  if(gesture?.sifting)gfx.send('end');
  if(gesture?.tilting||keys.size){keys.clear();steer(0,0)}
  keySift=false;
  tip.hidden=true;tip.classList.remove('held');
  area.classList.remove('dragging');
  gesture=null;touches.clear();
}
area.addEventListener('pointerdown',e=>{
  if(!gfx.live||e.button!==0||mode||state.result||touches.size>=2||now()<lockUntil)return;
  e.preventDefault();aim.hidden=true;area.focus({preventScroll:true});area.classList.add('pointer');
  area.setPointerCapture(e.pointerId);const p=screenPos(e);touches.set(e.pointerId,p);
  clearTimeout(holdId);
  if(touches.size===2){
    if(gesture?.held)gfx.send('release');
    if(gesture?.sifting)gfx.send('end');
    if(gesture?.tilting)steer(0,0);
    tip.hidden=true;gesture={base:view,pinch:pinchData(),drag:true};return;
  }
  const radius=Math.hypot(p.x,p.y);
  if(tiltMode||(!e.shiftKey&&view.k===1&&radius>434)){
    gesture={base:view,origin:rawPos(e),drag:true,tilting:true};
    area.classList.add('dragging');return;
  }
  const pan=e.shiftKey||radius>436;
  gesture={base:view,from:p,last:p,drag:pan,pan};
  if(!pan)holdId=setTimeout(()=>{
    if(!gesture||gesture.drag||mode||state.result)return;
    const {x,y}=toBowl(p),index=gfx.closest(x,y);
    if(index<0||!pickingTime())return;
    gesture.held=true;gesture.drag=true;
    area.classList.add('dragging');tip.classList.add('held');moveTip(p);
    gfx.send('hold',{index,x,y});audio.rustle(.32);
  },620);
});
area.addEventListener('pointermove',e=>{
  if(!touches.has(e.pointerId)||!gesture||state.result||mode)return;
  const p=screenPos(e);touches.set(e.pointerId,p);
  const {base,from,pinch}=gesture;
  if(pinch&&touches.size===2){
    const m=pinchData(),k=Math.max(1,Math.min(3,base.k*m.span/pinch.span));
    setView(k,m.x-(pinch.x-base.x)*k/base.k,m.y-(pinch.y-base.y)*k/base.k,false);
    return;
  }
  if(gesture.tilting){tiltDrag(rawPos(e));return}
  if(gesture.pan){
    if(base.k>1)setView(base.k,base.x+p.x-from.x,base.y+p.y-from.y,false);
    return;
  }
  if(gesture.held){
    const b=toBowl(p),k=Math.min(1,39/Math.max(.1,Math.hypot(b.x,b.y)));
    gfx.send('move',{x:b.x*k,y:b.y*k});
    if(Math.hypot(p.x-gesture.last.x,p.y-gesture.last.y)>3)audio.rustle(.35);
    moveTip(p);
  }else{
    if(!gesture.drag&&Math.hypot(p.x-from.x,p.y-from.y)*area.clientWidth/1000<8)return;
    clearTimeout(holdId);
    const first=!gesture.drag;
    area.classList.add('dragging');gesture.drag=true;gesture.sifting=true;
    sweep(gesture.last,p,first);
  }
  if(gesture)gesture.last=p;
});
function release(e){
  if(!touches.delete(e.pointerId))return;
  if(touches.size){gesture={base:view,from:[...touches.values()][0],drag:true,pan:true};return}
  if(e.type==='pointerup'&&gesture?.sifting){
    const p=screenPos(e);
    if(Math.hypot(p.x-gesture.last.x,p.y-gesture.last.y)>3)sweep(gesture.last,p);
  }
  if(e.type==='pointerup'&&gesture&&!gesture.drag){
    const p=screenPos(e);
    if(Math.hypot(p.x-gesture.from.x,p.y-gesture.from.y)*area.clientWidth/1000>=8)sweep(gesture.from,p,true);
    else pick(p,e.pointerType!=='mouse');
  }
  stopGesture();
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])area.addEventListener(name,release);
area.addEventListener('contextmenu',e=>e.preventDefault());
area.addEventListener('wheel',e=>{
  if(e.ctrlKey||mode||state.result||touches.size)return;
  e.preventDefault();const p=screenPos(e);
  const k=Math.max(1,Math.min(3,view.k*Math.exp(-e.deltaY*.002)));
  setView(k,p.x-(p.x-view.x)*k/view.k,p.y-(p.y-view.y)*k/view.k,false)
},{passive:false});
window.addEventListener('blur',stopGesture);
window.addEventListener('resize',()=>{gfx.sharpen();if(phone.enabled)phone.recenter()});

function finish(){
  if(finishId||!state.result)return;
  stopGesture();resetTilt();
  clearHint();hud();$('#toast').classList.remove('on');
  if(state.result==='win'){finishSaved=prefs.record(state);daily.onWin(state)}
  finishId=setTimeout(()=>{
    finishId=0;
    audio.play(state.result==='win'?'win':'lose');
    show('result');
  },state.result==='win'?620:430);
}
const btn=(name,text,kind='action')=>'<button type="button" data-act="'+name+'" class="'+kind+'">'+text+'</button>';
const paceNote=()=>!prefs.timed?'Take your time. Hints and tries are unlimited.':state.level.index<3?'The clock runs while you play. Misses are free through level 3.':'Three hearts. A wrong tap costs one heart.';
const modeToggle=()=>btn('timer',icon('watch')+'<span>Timer</span><em>'+(prefs.timed?'On':'Off')+'</em>','toggle');
const closeBtn=()=>'<button class="round close" aria-label="Close" data-act="close">'+icon('close')+'</button>';
let backTo='';
function show(page){
  if(state.result&&!['result','map','daily'].includes(page))return;
  if(!mode&&!state.result){
    state.pause(now());
    if(state.result){finish();return}
    stopGesture();gfx.send('pause',{paused:true});
    $('#toast').classList.remove('on');
  }
  if(page!==mode){if(['map','help','example','daily'].includes(page))backTo=mode}
  mode=page;
  const level=state.level.index+1,won=state.result==='win',last=level===levels.length;
  let title,body='',label='Level '+level,close=true;
  if(page==='daily'){
    title='World leaderboard';label=icon('cup')+' Daily challenge';
    body='<div id="rankContent"></div>';
  }else if(page==='pause'){
    title='Paused';
    body='<p>'+state.found+' of '+state.level.count+' found · '+state.score+' points</p>'+
       btn('daily','Daily world leaderboard','link')+modeToggle()+'<p class="pace">'+paceNote()+'</p>'+btn('close','Resume')+
       '<div class="links">'+btn('again','Restart','link')+btn('map','Levels','link')+btn('help','How to play','link')+'</div>';
  }else if(page==='example'){
    label='Level '+level;
    title='Find this '+state.level.shape;
    body='<canvas width="420" height="320" id="largeSample" aria-label="Magnified sev"></canvas>'+
      '<p>Look for this shape in any direction.</p><p>Swipe away any strands covering it, then tap to collect it.</p>'+btn('close','Back to the bowl');
  }else if(page==='help'){
    title='How to play';label='Dhund Bhujia';
    body='<div class="guide"><p><b>Match the shape.</b> Tap the card to see it up close. The sev can face any direction.</p>'+
      '<p><b>Tap to collect.</b> If the sev is buried, swipe until at least half of it shows. Hold and drag to move one strand.</p>'+
      '<p><b>Use Hint.</b> Swipe inside a dashed ring. Tap the sev when the ring turns solid.</p>'+
      '<p><b>Zoom in.</b> Drag the rim to look around. Tap Reset to see the whole bowl.</p>'+
      '<p><b>Tilt the bowl.</b> Tap Tilt and drag. Let go to level the bowl. Tap Done to resume.</p>'+
      (phone.available?'<p><b>Use your phone.</b> Choose Tilt, then Phone. Hold still, then lean. Tap Auto to stop.</p>':'')+
      '<p><b>Daily ranks.</b> Tap the trophy and join as a guest to compete. Each day starts fresh at midnight UTC.</p>'+
      '<p><b>Earn stars.</b> Get one for finishing, one for no misses and one for skipping hints.</p>'+
      '<p class="keys">Use arrow keys to move, hold S to sift and press Space to pick. T tilts, H gives a hint and Z zooms.</p></div>'+btn('close','Got it');
  }else if(page==='map'){
    title='Choose a level';label=icon('star')+' '+prefs.total+' / 36';
    body='<div class="level-grid">'+levels.map((l,i)=>{
      const locked=i>prefs.unlocked;
      return '<button data-act="level" data-level="'+i+'" class="tile '+(i+1===level?'current':'')+'" aria-label="Level '+(i+1)+(locked?', locked':', '+(prefs.stars[i]||0)+' stars')+'" '+(locked?'disabled':'')+'><span>'+(i+1)+'</span>'+(locked?icon('lock'):stars(prefs.stars[i]||0))+'</button>'
    }).join('')+'</div><p class="small">'+(prefs.stars[11]?'All 12 bowls cleared!':'Clear a bowl to unlock the next level.')+'</p>';
    if(!state.result)body+=modeToggle();
  }else{
    close=false;
    if(won){
      title=last?'Sev champion!':'Level complete!';
      body=stars(state.stars)+'<div class="total">'+icon('star')+state.score+' points</div>'+
       '<p>'+(state.bonus?'Includes '+state.bonus+' bonus points · ':'')+'Best '+prefs.bests[level-1]+'</p>'+
       '<p class="tip">'+(last?'All 12 bowls cleared. '+prefs.total+' out of 36 stars!':state.stars===3?'No misses, no hints. Perfect!':state.misses?'Match every tap for an extra star.':'Skip the hints to earn the third star.')+'</p>'+
       btn(last?'map':'next',last?'Choose a level':'Next level')+
       '<div class="result-rank">'+btn('daily',icon('cup')+'<span id="resultRanks">Daily world leaderboard</span>','link')+'</div>'+
       '<div class="links">'+btn('again','Replay','link')+(last?btn('first','Play from start','link'):btn('map','Levels','link'))+'</div>';
      if(!finishSaved)body+='<p class="small">Progress is available for this visit only.</p>';
    }else{
      title=state.result==='time'?'Time’s up!':'Out of hearts!';
      body='<p>You found '+state.found+' of '+state.level.count+' pieces.</p><p class="tip">'+(state.result==='time'?'Turn off the timer for a slower hunt.':'Zoom in to check the curve before you tap.')+'</p>'+modeToggle()+btn('again','Try again')+btn('map','Choose a level','link');
    }
  }
  modal.className=page;
  modal.innerHTML=(close?closeBtn():'')+'<div class="kicker">'+label+'</div><h2 id="dialogTitle">'+title+'</h2>'+body;
  if(page==='daily')daily.open();
  if(page==='result'&&won)daily.result(state);
  if(page==='example')$('#largeSample').getContext('2d').drawImage($('#sample'),0,0);
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  (modal.querySelector('.action')||modal.querySelector('.current')||modal.querySelector('.close'))?.focus({preventScroll:true});
  if(page==='result'&&won&&!reduce.matches)confetti();
}
function confetti(){
  const box=document.createElement('div');box.className='confetti';modal.append(box);
  for(let i=0;i<49;i++){
    const piece=document.createElement('i'),a=Math.random();
    piece.style.left=a*100+'%';piece.style.background=['#f5561e','#f3b10d','#058973','#e53b13'][i%4];box.append(piece);
    const anim=piece.animate([{transform:'translateY(-5px)'},{opacity:.8,offset:.69},{transform:'translate('+(Math.random()*100-50)+'px,'+(modal.clientHeight+50)+'px) rotate('+Math.random()*880+'deg)',opacity:0}],{duration:900+Math.random()*850,easing:'ease-in',delay:Math.random()*370,fill:'both'});
    anim.onfinish=()=>piece.remove();
  }
}
function closeMenu(){
  if(mode==='result')return;
  if(mode==='map'||mode==='help'||mode==='daily'){
    if(state.result){show('result');return}
    if(backTo==='pause'){show('pause');return}
  }
  dismiss();
}
modal.addEventListener('cancel',e=>{e.preventDefault();closeMenu()});
modal.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(!b||b.disabled)return;
  const act=b.dataset.act;
  if(['close','map','timer','help'].includes(act))audio.play('tap');
  if(act==='close')closeMenu();
  if(act==='level')load(+b.dataset.level);
  if(act==='again')load(state.level.index);
  if(act==='first')load(0);
  if(act==='next')load(state.level.index+1);
  if(['map','help','daily'].includes(act))show(act);
  if(act==='timer'){
    prefs.timed=!prefs.timed;prefs.chosePace=true;prefs.save();
    if($('.pace'))$('.pace').textContent=paceNote();
    if(!state.result){state.timed=prefs.timed;if(!state.timed&&state.started)state.practice=true}
    b.querySelector('em').textContent=prefs.timed?'On':'Off';hud();
  }
});
for(const [id,page] of [['daily','daily'],['levels','map'],['example','example'],['pauseBtn','pause'],['help','help']]){
  $('#'+id).addEventListener('click',()=>{if(!state.result){audio.play('tap');show(page)}});
}
$('.timer').addEventListener('click',()=>{if(!state.result)show('pause')});
$('#hint').addEventListener('click',hint);
$('#zoom').addEventListener('click',zoom);
$('#sound').addEventListener('click',()=>{
  prefs.sound=!prefs.sound;audio.setEnabled(prefs.sound);
  if(prefs.sound)audio.play('tap');
  prefs.save();hud();
});
function keyAim(){
  area.classList.remove('pointer');aim.hidden=false;aim.style.left=50+cursor.x/10+'%';aim.style.top=50-cursor.y/10+'%';
}
area.addEventListener('blur',()=>{aim.hidden=true;area.classList.remove('pointer')});
document.addEventListener('keydown',e=>{
  if(mode||state.result||e.altKey||e.metaKey||e.ctrlKey)return;
  const key=e.key.toLowerCase();
  if(key==='escape'||key==='p'){e.preventDefault();show('pause');return}
  if(key==='h'&&!e.repeat)hint();
  if(key==='z'&&!e.repeat)zoom();
  if(key==='?')show('help');
  if(key==='t'&&!e.repeat){e.preventDefault();toggleTilt();return}
  if(tiltMode&&key.startsWith('arrow')){e.preventDefault();keys.add(key);arrows();return}
  if(key==='s'){keySift=true;area.focus({preventScroll:true});keyAim();return}
  if(key.startsWith('arrow')){
    const old={...cursor};
    e.preventDefault();area.focus({preventScroll:true});
    const step=e.shiftKey?8:28;
    cursor.x+=step*((key==='arrowright')-(key==='arrowleft'));
    cursor.y+=step*((key==='arrowup')-(key==='arrowdown'));
    const d=Math.hypot(cursor.x,cursor.y),edge=view.k>1?355:450;
    if(d>edge){
      if(view.k>1)setView(view.k,view.x-cursor.x*(1-edge/d),view.y-cursor.y*(1-edge/d),false);
      cursor.x*=edge/d;cursor.y*=edge/d;
    }
    keyAim();if(keySift)sweep(old,cursor,true);
  }
  if((key===' '||key==='enter')&&document.activeElement===area&&!e.repeat){
    e.preventDefault();if(aim.hidden)keyAim();else pick(cursor,false);
  }
});
document.addEventListener('keyup',e=>{
  if(keys.delete(e.key.toLowerCase()))arrows();
  if(e.key.toLowerCase()==='s'){keySift=false;tip.hidden=true}});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&state.started&&!mode&&!state.result)show('pause');
  if(!document.hidden&&phone.enabled)phone.recenter();
});
for(const event of ['pointerdown','keydown'])document.addEventListener(event,()=>audio.unlock(),{once:true,capture:true});
setInterval(()=>{
  if(!mode&&state?.started&&!state.result){
    state.tick(now());updateClock();if(state.result)finish();
  }
},100);
gfx.onReady=()=>{
  $('.prep').hidden=true;$('#example').disabled=false;
  if(mode)gfx.send('pause',{paused:true});
};
gfx.onError=()=>{
  const prep=$('.prep');
  prep.hidden=false;prep.textContent='Couldn’t fill the bowl. ';
  const b=document.createElement('button');b.textContent='Retry';b.style.textDecoration='underline';b.onclick=()=>location.reload();prep.append(b);prep.style.pointerEvents='auto'
};
audio.enabled=prefs.sound;
load(prefs.level,true);
table();
daily.init();
