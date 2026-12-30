// Settle the extra thickness into existing pours. Provide the path of the
// original directory so repeated iterations start with the same geometry.
import {LiveHeap,ready} from '../dist/sim.js';
import {unpack,Surface} from '../dist/recipe.js';
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
await ready;
const [, ,source]=process.argv;
const view=new Surface(320);
for(let n=1;n<=12;n++)for(const variant of ['','-b']){
 const file=n+variant+'.json',initial=JSON.parse(readFileSync(path.join(source,file)));
 for(const row of initial)if(row[0]===1)row[11]=n-1;
 const pieces=unpack(initial,0),sim=new LiveHeap(pieces);
 const targets=pieces.filter(p=>p.kind==='target');
 const exposure=()=>{view.build(pieces);return targets.map(p=>Math.round(view.exposed(p)*100))};
 const before=exposure();sim.lastInput=0;
 for(const p of targets)sim.wake(p.x,p.y,10.5);
 for(let i=0;i<20;i++)sim.advance();
 const after=exposure();
 console.log(file,before.join('/'),'->',after.join('/'));
 const out=sim.dump().map((line,i)=>line[0]===1?[...line,n-1]:pieces[i].until?line:initial[i]);
 writeFileSync(path.join('dist/bowls',file),JSON.stringify(out));
 sim.free();
}
