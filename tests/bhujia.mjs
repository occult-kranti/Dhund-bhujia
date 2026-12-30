// Independent in-memory integration tests. All Google keys and claims are fixtures.
import {strict as a} from 'node:assert'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const moduleSource=read('worker/bhujia.js')+'\nexport {bhujiaAPI}'
const {bhujiaAPI}=await import('data:text/javascript;base64,'+Buffer.from(moduleSource).toString('base64'))
const sql=new DatabaseSync(':memory:')
sql.exec('PRAGMA foreign_keys=ON')
for(let n=0;n<2;n++)for(const statement of read('drizzle/0004_bhujia.sql').split('--> statement-breakpoint'))sql.exec(statement)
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
let now=Date.UTC(2026,10,8,10,12)
Date.now=()=>now
// Exercise housekeeping on every eligible request.
Math.random=()=>0
const env={DB}
const call=async(path,body,token,expected=200,method=path==='board'?'GET':'POST',type='application/json')=>{
 const req=new Request('https://example.test/'+path,{method,body:typeof body==='string'?body:JSON.stringify(body),headers:{'Content-Type':type,...token?{Authorization:'Bearer '+token}:{}}})
 const r=await bhujiaAPI(req,env,path)
 const json=await r.json()
 a.equal(r.status,expected,path+' '+r.status+' '+(json.error??'success'))
 a.equal(r.headers.get('cache-control'),'no-store')
 if(expected>=400)a.ok(json.code&&json.error)
 return json
}
const get=token=>call('board',undefined,token)
const start=async(token,level)=>(await call('start',{level},token)).run
const finish=(token,run,mistakes=0,hints=0,expected)=>call('finish',{run,mistakes,hints},token,expected)
const play=async(token,level,mistakes,hints)=>{
 const run=await start(token,level);now+=5000
 return finish(token,run,mistakes,hints)
}
const first=await get()
a.equal(first.serverTime,now)
a.equal(first.resetAt,Date.UTC(2026,10,9))
a.equal(first.googleClientId,null)
a.equal(first.me,null)
a.deepEqual(first.leaders,[])
a.equal(sql.prepare('SELECT total_changes() n').get().n,0)
await call('challenge',{},null,503)
await call('google',{credential:'invalid'},null,503)
await call('board',{},null,405,'POST')
await call('other',{},null,404)
await call('guest','1'.repeat(8193),null,413)
await call('guest','{}',null,415,'POST','text/plain')
for(const val of ['null','[1]','{', '{"email":"name"}'])await call('guest',val,null,400)
await call('start',{level:1},null,401)
const {token:t,me}=await call('guest',{})
a.equal((await call('guest',{},t)).token,t)
a.equal(me.google,false)
a.equal(me.rank,null)
a.equal(me.bests.length,12)
a.ok(!sql.prepare('SELECT 1 FROM bhujia_sessions WHERE digest=?').get(t))
const {token:b}=await call('guest',{})
await call('pair',{},t,403)
for(const level of [0,-1,13,1.5,'2',null])await call('start',{level},t,400)
const old=await start(t,2),run=await start(t,1)
await finish(t,old,0,0,409)
await finish(t,run,0,0,409)
now+=3000
await finish(b,run,0,0,409)
await call('finish',{run,hints:0,mistakes:0,points:99999},t,400)
for(const bad of [-1,1.1,1000,'3',null])await finish(t,run,bad,0,400)
const win=await finish(t,run,999,999)
a.equal(win.points,300)
a.ok(win.improved)
await finish(t,run,0,0,409)
a.equal((await play(t,1,0,1)).points,325)
a.equal((await play(t,1,2,0)).improved,false)
a.equal((await play(t,1)).points,350)
a.equal((await play(t,1,99,4)).me.score,350)
a.equal((await play(t,12)).me.score,1100)
a.equal((await play(b,12)).me.rank,2)
a.deepEqual(Object.keys((await get()).leaders[0]).sort(),['alias','levels','rank','score'])
const stale=await start(t,3)
now+=1800001
await finish(t,stale,0,0,409)
const race=await start(t,3)
now+=2000
const submit=()=>bhujiaAPI(new Request('https://example.test/finish',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({run:race,mistakes:0,hints:0})}),env,'finish')
a.deepEqual((await Promise.all([submit(),submit()])).map(r=>r.status).sort(),[200,409])
// Simulate the trusted JWKS endpoint without sending credentials off-device.
const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256',modulusLength:2048,publicExponent:Uint8Array.of(1,0,1)}
const kp=await crypto.subtle.generateKey(alg,true,['sign','verify'])
const key={...await crypto.subtle.exportKey('jwk',kp.publicKey),kid:'local',use:'sig'}
let downloads=0
globalThis.fetch=async url=>{
 a.equal(url,'https://www.googleapis.com/oauth2/v3/certs');downloads++
 return Response.json({keys:[key]},{headers:{'Cache-Control':'public,max-age=3600'}})
}
env.BHUJIA_GOOGLE_CLIENT_ID='fixture.apps.googleusercontent.com'
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
async function jwt(nonce,extra={},header={}){
 const unsigned=enc({kid:key.kid,alg:'RS256',...header})+'.'+enc({nonce,iss:'https://accounts.google.com',aud:env.BHUJIA_GOOGLE_CLIENT_ID,iat:Math.floor(now/1000),exp:Math.floor(now/1000)+3600,sub:'123456789',name:'Never shown',email:'private@example.test',...extra})
 return unsigned+'.'+Buffer.from(await crypto.subtle.sign(alg,kp.privateKey,Buffer.from(unsigned))).toString('base64url')
}
const challenge=async t=>(await call('challenge',{},t)).nonce
const sign=(token,credential,expected)=>call('google',{credential},token,expected)
const nonce=await challenge(t)
for(const claims of [{iss:'bad'},{aud:'bad'},{azp:'bad'},{sub:''},{sub:null},{exp:1},{iat:now},{nonce:'0'.repeat(64)}])await sign(t,await jwt(nonce,claims),401)
for(const header of [{alg:'none'},{kid:'unknown'}])await sign(t,await jwt(nonce,{},header),401)
const credential=await jwt(nonce)
await sign(t,credential.slice(0,-6)+'abcdef',401)
await sign(b,credential,401)
const pending=await start(t,5)
const linked=await sign(t,credential)
a.equal(linked.me.google,true)
a.equal(linked.me.score,1550)
a.equal(linked.leaders.length,2)
a.ok(!JSON.stringify(linked).includes('Never shown')&&!JSON.stringify(linked).includes('private@example.test'))
a.equal((await get(t)).me,null)
now+=2000
a.equal((await finish(linked.token,pending)).me.score,2000)
const again=await jwt(await challenge())
const google=await sign(null,again)
a.equal(google.me.alias,linked.me.alias)
await sign(null,again,401)
const expired=await jwt(await challenge());now+=600001
await sign(null,expired,401)
a.equal(downloads,1)
await play(b,1,1,1)
await play(b,2)
const merged=await sign(b,await jwt(await challenge(b)))
a.equal(merged.me.score,2350)
a.equal(merged.leaders.length,1)
a.equal(merged.me.bests[0],350)
a.equal((await get(b)).me,null)
const other=await sign(merged.token,await jwt(await challenge(merged.token),{sub:'987654321'}))
a.equal(other.me.score,0)
a.equal((await get(google.token)).me.score,2350)
const pair=async token=>(await call('pair',{},token)).code
const code1=await pair(google.token),code2=await pair(google.token)
a.match(code2,/^\d{10}$/)
await call('claim',{code:'incomplete'},null,400)
await call('claim',{code:code1},null,401)
const phone=(await call('guest',{})).token
await play(phone,6)
const paired=await call('claim',{code:code2},phone)
a.equal(paired.me.alias,google.me.alias)
a.equal(paired.me.score,2900)
a.notEqual(paired.token,google.token)
a.equal((await get(phone)).me,null)
await call('claim',{code:code2},null,401)
const expiredCode=await pair(google.token)
now+=180001
await call('claim',{code:expiredCode},null,401)
const loggedOut=await pair(google.token)
await call('logout',{},google.token)
await call('claim',{code:loggedOut},null,401)
await call('start',{level:1},google.token,401)
a.equal((await get(paired.token)).me.score,2900)
now=first.resetAt-1200
const reset=await start(paired.token,1)
now+=1800
await finish(paired.token,reset,0,0,409)
const fresh=await get(paired.token)
a.notEqual(fresh.day,first.day)
a.equal(fresh.me.score,0)
a.deepEqual(fresh.leaders,[])
for(let level=1;level<=12;level++)await play(paired.token,level)
a.deepEqual((await get(paired.token)).me.bests,[350,350,450,450,450,550,450,550,550,650,650,750])
// Top-50 cap never drops a signed-in player's personal rank. Break equal
// totals by first achievement and then alias for deterministic refreshes.
const outsider=(await call('guest',{})).token
await play(outsider,1,1,1)
for(let i=0;i<51;i++){
 const id='fixture-'+String(i).padStart(2,'0')
 sql.prepare('INSERT INTO bhujia_players VALUES (?,?,0)').run(id,id)
 sql.prepare('INSERT INTO bhujia_bests VALUES (?,?,1,350,?)').run(fresh.day,id,now-Number(i===50))
}
const page=await get(outsider)
a.equal(page.me.rank,53)
a.equal(page.leaders.length,50)
a.equal(page.leaders[1].alias,'fixture-50')
a.equal(page.leaders[2].alias,'fixture-00')
a.deepEqual((await get()).leaders,page.leaders)
a.equal(sql.prepare('PRAGMA foreign_key_check').all().length,0)
now+=31*86400000
a.equal((await get(paired.token)).me,null)
await call('start',{level:1},paired.token,401)
console.log('Bhujia leaderboard, UTC scoring, nonce, guest migration, Google and phone pairing passed offline.')
