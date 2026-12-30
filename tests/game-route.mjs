import {DatabaseSync} from 'node:sqlite'
import {strict as a} from 'node:assert'
import {readFileSync,readdirSync} from 'node:fs'
import handler from '../build/index.js'
const read=file=>readFileSync(file,'utf8')
const sql=new DatabaseSync(':memory:')
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(read('drizzle/'+file))
const DB={
 prepare(query,args=[]){
  const execute=()=>({results:sql.prepare(query).all(...args)})
  return {bind(...args){return DB.prepare(query,args)},first:async()=>execute().results[0]??null,run:async()=>execute(),execute}
 },
 async batch(jobs){
  sql.exec('BEGIN')
  try{const out=jobs.map(job=>job.execute());sql.exec('COMMIT');return out}
  catch(e){sql.exec('ROLLBACK');throw e}
 }
}
const host='https://occultkranti.com',mobile='https://appassets.androidplatform.net'
const req=(path,method='GET',origin=host,payload,token)=>handler.fetch(new Request(host+path,{
 method,headers:{origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:payload&&JSON.stringify(payload)
}),{DB},{waitUntil(){}})
const root='/dhundbhujia/',api=root+'api/'
a.equal((await req('/dhundbhujia')).status,308)
a.equal((await req('/')).headers.get('Location'),root)
const screen=await req(root)
a.match(screen.headers.get('content-security-policy'),/wasm-unsafe-eval/)
const page=await screen.text()
a.match(page,/Dhund Bhujia/)
a.equal(screen.headers.get('cache-control'),'no-store')
const release=page.match(/src="(v[0-9.]+\/)game.js"/)[1]
a.ok(page.includes('href="./'+release+'style.css"'))
const moduleText=async file=>(await req(root+release+file)).text()
a.ok((await moduleText('game.js')).includes('else if(l.index===0)'))
a.ok((await moduleText('food.js')).includes('fetch(new URL(file,import.meta.url))'))
a.ok((await moduleText('rounds.js')).includes('1.42-'))
a.equal((await req(root+release+'api/board')).status,404)
for(const file of readdirSync('dist',{recursive:true,withFileTypes:true}).filter(f=>f.isFile())){
 const src=file.parentPath+'/'+file.name
 const target=root+src.slice(5)
 if(target.endsWith('/index.html'))continue
 const res=await req(target)
 a.equal(res.status,200,target)
 if(!target.endsWith('/food.js')){
  const tagged=await req(root+release+target.slice(root.length))
  a.equal(tagged.status,200,target)
  a.ok(Buffer.from(await tagged.arrayBuffer()).equals(readFileSync(src)),target)
 }
 a.ok(Buffer.from(await res.arrayBuffer()).equals(readFileSync(src)),target)
}
a.equal((await req(api+'guest','POST','https://example.org',{})).status,403)
const pre=await req(api+'guest','OPTIONS',mobile)
a.equal(pre.status,204)
a.equal(pre.headers.get('access-control-allow-origin'),mobile)
const guest=await (await req(api+'guest','POST',mobile,{})).json()
a.ok(guest.token)
const run=await (await req(api+'start','POST',mobile,{level:1},guest.token)).json()
a.ok(run.run)
const t=Date.now(); Date.now=()=>t+60000
const valid={run:run.run,hints:0,mistakes:0}
const win=await (await req(api+'finish','POST',mobile,valid,guest.token)).json()
a.equal(win.points,350)
a.equal((await req(api+'finish','POST',mobile,valid,guest.token)).status,409)
const publicBoard=await(await req(api+'board')).json()
a.equal(publicBoard.leaders.length,1)
a.equal(publicBoard.leaders[0].alias,guest.me.alias)
a.equal(publicBoard.me,null)
a.equal(publicBoard.leaders[0].score,350)
a.equal(Object.hasOwn(publicBoard.leaders[0],'id'),false)
console.log('All production game assets, Android CORS, guest play and daily public score flow passed locally.')

