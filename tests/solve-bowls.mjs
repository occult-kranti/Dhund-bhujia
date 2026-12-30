// Deterministic solvability check with the same Rapier bodies, pixel ownership,
// half-exposure threshold and picking rules used during play. This test knows
// each hidden location, so swipe counts are examples, not human difficulty.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {LiveHeap,ready} from '../dist/sim.js';
import {Surface,unpack} from '../dist/recipe.js';
import {locate} from '../dist/food.js';
import {levels} from '../dist/rounds.js';
await ready;

for (const level of levels) for (const suffix of ['','-b']){
  const name=(level.index+1)+suffix;
  const data=JSON.parse(readFileSync(new URL('../dist/bowls/'+name+'.json',import.meta.url)));
  const items=unpack(data,.134);
  const pile=new LiveHeap(items);
  const surface=new Surface(320);
  const targets=items.filter(p=>p.kind==='target');
  const picks=[];
  let sweeps=0;
  try {
    while(targets.some(p=>!p.collected)&&sweeps<45){
      surface.build(items);
      const p=targets.filter(p=>!p.collected).sort((a,b)=>surface.exposed(b)-surface.exposed(a))[0];
      if(surface.exposed(p)>=.5){
        const point=p.line.find(q=>surface.at(q.x,q.y)===p.index);
        assert.ok(point,'No exposed point on '+name);
        const {match}=locate(items,surface,point.x,point.y,3.2);
        assert.ok(match,'No hit in '+name);
        pile.remove(match.index);
        picks.push(sweeps);
        for(let t=0;t<84&&pile.moving;t++)pile.advance();
      }else{
        const x=p.x,y=p.y,dir=sweeps*1.57;
        for(let t=0;t<78;t++){
          if(t<14)pile.push(x+(t-6)*1.82*Math.cos(dir),y+(t-6)*1.82*Math.sin(dir),Math.cos(dir)*1.82,Math.sin(dir)*1.82,5.65);
          pile.advance();
        }
        sweeps++;
      }
    }
    assert.equal(picks.length,level.count,'Unfinished bowl '+name);
    if(level.index===0)assert.equal(sweeps,0);
    if(level.index===2)assert.ok(sweeps>0);
    console.log(name,picks.length,'of',targets.length,'sweeps',sweeps,picks.join(','));
  }finally{pile.free()}
}
