// Repack seeded pours with the new collision sizes. The insertion height
// changes the number of actual occluders, not a draw-order or color trick.
import {LiveHeap,ready} from '../dist/sim.js';
import {Surface,unpack,pose} from '../dist/recipe.js';
import {levels} from '../dist/rounds.js';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
await ready;
// node tools/progression.mjs                         audit the current game
// node tools/progression.mjs <v3-bowls> <new-dir>   replay from the old bowls
const [, ,source='dist/bowls',destination]=process.argv;
if(destination){
  if(path.resolve(source)===path.resolve(destination))throw Error('Use separate input and output folders.');
  mkdirSync(destination,{recursive:true});
}
const mean=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
const view=new Surface(416),small=new Surface(320);
const read=filename=>JSON.parse(readFileSync(path.join(source,filename+'.json')));

function settle(initial,[angle,...heights],level){
  for(const row of initial)if(row[0]===1)row[11]=level.index;
  const pieces=unpack(initial,0);
  if(angle){
    const rotated=unpack(initial,angle);
    for(const p of pieces)if(p.kind==='target'){
      const {x,y,z,rot}=rotated[p.index];
      pose(p,x,y,z,rot.x,rot.y,rot.z,rot.w);
    }
  }
  const targets=pieces.filter(p=>p.kind==='target');
  // Reuse the settled layouts for levels 5–7. Restore the radius of
  // their original mold only while replaying the offline pour.
  if(level.index>=4&&level.index<7){
    for(const p of targets)p.radius=.875*Number((1.65-.53*level.index/11).toFixed(3));
  }
  const move=(p,z)=>pose(p,p.x,p.y,z,p.rot.x,p.rot.y,p.rot.z,p.rot.w);
  for(const p of pieces){
    if(p.kind==='target')continue;
    let nearest=Infinity,t=0;
    for(let i=0;i<targets.length;i++){
      const d=(p.x-targets[i].x)**2+(p.y-targets[i].y)**2;
      if(d<nearest){nearest=d;t=i}
    }
    if(nearest<14*14&&p.z>=heights[t])move(p,p.z+6);
  }
  for(const [i,p] of targets.entries()){
    const a=Math.atan2(p.rot.z,p.rot.w);
    pose(p,p.x,p.y,heights[i]+3,0,0,Math.sin(a),Math.cos(a));
  }
  const sim=new LiveHeap(pieces);
  sim.lastInput=0;
  for(const p of targets)sim.wake(p.x,p.y,14.5);
  for(let i=0;i<40;i++)sim.advance();
  const rows=sim.dump().map((row,i)=>row[0]===1?[...row,initial[i][11]]:pieces[i].until?row:initial[i]);
  sim.free();
  return rows;
}

function measurements(rows){
  const samples=[];
  for(const [s,a] of [[view,0],[view,1.736],[small,.567],[small,2.124]]){
    const ps=unpack(rows,a),ts=ps.filter(p=>p.kind==='target');
    s.build(ps);
    const v=ts.map(p=>s.exposed(p));
    // Mean thickness of food over the target crest, sampled along the
    // length, including exposed portions where this depth is zero.
    const depth=mean(ts.map(p=>mean(p.line.map(q=>{
      const k=Math.floor((q.y/100+.5)*s.size)*s.size+Math.floor((q.x/100+.5)*s.size);
      return s.owner[k]===p.index?0:Math.max(0,s.top[k]-q.z-p.radius);
    }))));
    samples.push({v,avg:mean(v),depth});
  }
  return {
    avg:mean(samples.map(r=>r.avg)),depth:mean(samples.map(r=>r.depth)),
    z:mean(rows.filter(row=>row[0]===1).map(row=>row[6])),
    least:Math.min(...samples.flatMap(r=>r.v))
  };
}

// The calibrated starting pours, before gravity. First value rotates
// the target locations in radians. Remaining values are insertion heights
// in the original bowl, in target order. Preserve precision for Rapier.
const recipe={
  '1':[4.58,9.45843837721352,7.210552429590566,9.295053045806755],
  '1-b':[4.58,9.540474358070403,8.013228320821995,9.28717624635482],
  '2':[0,7.239502474203482,8.661233973352042,9.159475865936795],
  '2-b':[1.718,8.760960146000285,7.255748917660169,8.918104388056705],
  '3':[4.58,6.022603029641243,7.781953136614098,8.131200015299928,8.398508882756586],
  '3-b':[0.52,6.904369653052838,9.82288422739982,9.702262876871814,7.891909340961142],
  '4':[1.145,8.16423308396357,6.5166605346868165,8.269770582141899,7.621204667372156],
  '4-b':[1.145,8.531777510322081,6.124931579626812,7.40192315393349,7.845484422041965],
  '5':[0,6.846905909930242,9.106063257485014,6.110718359369553,8.341344205312334],
  '5-b':[0,8.49707661259458,7.141847981923165,7.2559776948123655,8.436992723665742],
  '6':[0,9.42447552533533,7.326922755068887,7.023092112592876,7.585656490771422,6.8715678436107455],
  '6-b':[0,7.700507958660665,7.763267268597907,7.908909330428808,8.003063122364258,8.661016402478289],
  '7':[0,8.172575140274562,7.785721564929279,7.636323912367655,7.065508577321534],
  '7-b':[2.314,6.274005599968337,7.914128016782672,6.263092099200885,6.159761880746843],
  '8':[0.63,6.833862919364293,7.481298188807696,7.1221138285180325,6.835025866668699,7.679854083953396],
  '8-b':[0,7.531404288230153,7.300335908719169,7.599969675387594,7.283316285415664,7.621064786119723],
  '9':[0,7.851014908493044,6.33446362778488,7.923265391352842,5.59049045202407,7.72046775516278],
  '9-b':[0,7.688758447529239,7.6173487445149055,7.409687230247071,7.328347281622701,6.33793734759304],
  '10':[0,7.787480893880411,8.791745221205339,4.730223844249881,6.165467309402585,7.399003621054032,5.315791315471898],
  '10-b':[0,6.863187694580768,6.911949774783847,7.952740307612554,6.667347149249507,5.226961842489904,4.7610670929421515],
  '11':[0,4,5.692917060201783,7.088498283116234,5.469431702278665,5.814209260905069,4],
  '11-b':[0,5.899277979866916,6.922220159157882,5.574703755683988,6.606595941333687,4.1781521477338766,5.684299950866661],
  '12':[0,6.5072898109902235,4.479354449301,6.359492191917767,7.2571892614502715,6.846118450290497,5.58678351122085,6.835940214289059],
  '12-b':[0,5.453552676062792,5.4300030739552465,5.675481686622064,7.954679194971543,5.186967543988912,5.8109490931606445,4.839582042040862],
};

// Pre-run the same simulation used to select the recipe. The first
// couple of cold solver passes can round slightly differently in Node.
if(destination)for(let i=0;i<3;i++)settle(read('1'),recipe['1'],levels[0]);
for(const variant of ['','-b']){
  let previous;
  for(const level of levels){
    const name=(level.index+1)+variant;
    const rows=destination?settle(read(name),recipe[name],level):read(name);
    const m=measurements(rows);
    console.log(name,'visible',m.avg.toFixed(3),'crest cover',m.depth.toFixed(3),'height',m.z.toFixed(3));
    if(previous&&(previous.avg<=m.avg||previous.depth>=m.depth||previous.z<=m.z))
      throw Error('Non-monotonic progression at '+name);
    if(Math.abs(m.avg-level.reveal)>.04||(level.index===0&&(m.least<.5||m.least>.8))||(level.index===2&&m.least>=.5))
      throw Error('Exposure outside the expected range at '+name);
    previous=m;
    if(destination)writeFileSync(path.join(destination,name+'.json'),JSON.stringify(rows));
  }
}
