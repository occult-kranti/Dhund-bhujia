import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Round,Progress} from '../dist/play.js';
import {levels} from "../dist/rounds.js";

function useStore(){
 const data=new Map();
 globalThis.localStorage={getItem:key=>data.get(key)||null,setItem:(key,v)=>data.set(key,v)};
}
test('complete 12 rounds, save and reopen with best scores intact',()=>{
 useStore();
 let prefs=new Progress();
 for(const level of levels){
  assert.equal(level.index,prefs.unlocked);
  const round=new Round(level,true);
  let t=0;
  for(let i=0;i<level.count;i++){
   assert.equal(round.pick(true,t),100+25*(t/1000));
   t+=1000;
  }
  assert.equal(round.result,'win');assert.equal(round.stars,3);assert.ok(round.bonus>0);
  assert.equal(round.pick(false,t),null);assert.equal(round.hearts,3);
  prefs.record(round);prefs=new Progress();
  assert.equal(prefs.level,Math.min(level.index+1,11));
  assert.equal(prefs.total,(level.index+1)*3);
  assert.equal(prefs.bests[level.index],round.score);
 }
 assert.equal(prefs.total,36);
 const again=new Round(levels[0],false);
 again.hint(0);again.pick(false,1);
 for(const t of [10,6000,10000])again.pick(true,t);
 assert.equal(again.stars,1);assert.equal(again.bonus,0);
 prefs.record(again);
 assert.equal(new Progress().total,36);assert.ok(new Progress().bests[0]>again.score);
});
test('only active play counts and a pick on the deadline cannot win',()=>{
 const r=new Round(levels[0],true);r.tick(100000);assert.equal(r.remaining,1000*levels[0].time);
 r.pick(true,200000);r.pause(201000);r.tick(610000);
 assert.equal(r.remaining,1000*levels[0].time-1000);r.resume(615000);
 r.pick(true,616000);assert.equal(r.score,225);
 assert.equal(r.pick(true,614000+levels[0].time*1000),null);
 assert.equal(r.result,'time');assert.equal(r.remaining,0);assert.equal(r.found,2);
});
test('timed play after the opening levels limits hints and misses',()=>{
 const r=new Round(levels[3],true);
 r.pick(true,0);r.hint(200);assert.equal(r.streak,0);
 r.pick(true,500);assert.equal(r.score,200);
 r.hint(1000);assert.equal(r.hint(1200),false);
 assert.equal(r.hints,0);
 for(const t of [1234,3000,3500])r.pick(false,t);
 assert.equal(r.hearts,0);assert.equal(r.result,'lives');
 assert.equal(r.pick(true,3600),null);
});
test('untimed play remains possible if local saves are unavailable',()=>{
 delete globalThis.localStorage;const prefs=new Progress(),r=new Round(levels[0],false);
 r.pick(true,0);r.tick(10000000);r.pick(true,10000001);r.pick(true,10000002);
 assert.equal(r.result,'win');assert.equal(r.bonus,0);assert.equal(r.stars,3);
 assert.equal(prefs.record(r),false);assert.equal(prefs.unlocked,1);
});

test('relaxed mode allows extra hints and retries, timed opening levels forgive misses',()=>{
 useStore();
 const prefs=new Progress();
 assert.equal(prefs.timed,false);
 prefs.timed=true;prefs.chosePace=true;prefs.save();
 assert.equal(new Progress().timed,true);
 for(const l of levels){
  const r=new Round(l,false);
  for(let i=0;i<15;i++){assert.equal(r.hint(i*10),true);r.pick(false,i*10+1)}
  assert.equal(r.hearts,3);assert.equal(r.result,null);
  for(let i=0;i<l.count;i++)r.pick(true,1e6+i);
  assert.equal(r.result,'win');assert.equal(r.stars,1);
  if(l.index<3){
   const timed=new Round(l,true);
   for(let i=0;i<5;i++)timed.pick(false,i*1000);
   assert.equal(timed.result,null);assert.equal(timed.hearts,3);
  }
 }
});
test('legacy saves keep the unlocked bowl, recorded stars, score and sound',()=>{
 useStore();localStorage.setItem('sev-hunt-v1',JSON.stringify({timed:true,sound:false,level:2,stars:[3,2],bests:[800,555]}));
 const prefs=new Progress();assert.equal(prefs.level,2);assert.equal(prefs.total,5);
 assert.equal(prefs.bests[1],555);assert.equal(prefs.sound,false);assert.equal(prefs.timed,false);
});
