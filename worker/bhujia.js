// Public entries contain generated aliases only. Store digests, never JWTs,
// email addresses, profile names, raw Google IDs or bearer credentials.
const bhujiaService=(()=>{
 const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true})
 const dayMs=86400000, pieces=[3,3,4,4,4,5,4,5,5,6,6,7]
 const respond=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
 const error=(status,code,message)=>respond({error:message,code},status)
 const invalid=()=>error(400,'input','Check the request and try again.')
 const denied=()=>error(401,'session','Join the leaderboard again.')
 const stale=()=>error(409,'run','Start a new round to record a score.')
 const opaque=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)
 const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
 const secret=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
 const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s))))
 function alias(){
  const a=['Zesty','Golden','Toasty','Chilli','Crispy','Sunny','Lime','Mint','Spicy','Tangy','Masala','Royal','Cosmic','Lucky','Speedy','Wild']
  const b=['Peanut','Samosa','Chaat','Papad','Pakora','Chai','Dosa','Mango','Jalebi','Lassi','Cashew','Kaju','Mirchi','Kachori','Ladoo','Bhujia']
  const bytes=crypto.getRandomValues(new Uint8Array(6))
  return a[bytes[0]%16]+' '+b[bytes[1]%16]+' '+hex(bytes.slice(2)).toUpperCase()
 }
 async function input(req){
  if(!req.body)return {}
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))return error(415,'format','Send JSON.')
  const limit=8192,tooBig=()=>error(413,'size','Request is too large.')
  if(Number(req.headers.get('Content-Length'))>limit)return tooBig()
  const reader=req.body.getReader(),buf=new Uint8Array(limit)
  let offset=0
  try{
   for(;;){
    const {done,value}=await reader.read()
    if(done)break
    if(offset+value.length>limit){void reader.cancel().catch(()=>{});return tooBig()}
    buf.set(value,offset);offset+=value.length
   }
   const obj=JSON.parse(decoder.decode(buf.subarray(0,offset)))
   return obj&&typeof obj==='object'&&!Array.isArray(obj)?obj:invalid()
  }catch{return invalid()}
 }
 const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),v=>v.charCodeAt(0))
 const jwtPart=s=>JSON.parse(decoder.decode(decode(s)))
 let keys=[],until=0
 async function googleSub(jwt,clientId){
  if(typeof jwt!=='string'||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(jwt))return
  const [head,body,sig]=jwt.split('.')
  let h,p,signature
  try{h=jwtPart(head);p=jwtPart(body);signature=decode(sig)}catch{return}
  const now=Date.now()/1000
  if(h?.alg!=='RS256'||h.crit||typeof h.kid!=='string'||!h.kid||h.kid.length>160||
     !['accounts.google.com','https://accounts.google.com'].includes(p?.iss)||p.aud!==clientId||
     (p.azp!==undefined&&p.azp!==clientId)||!Number.isSafeInteger(p.exp)||p.exp<=now||
     !Number.isSafeInteger(p.iat)||p.iat>now+60||p.iat>=p.exp||
     (p.nbf!==undefined&&(!Number.isSafeInteger(p.nbf)||p.nbf>now+60))||
     typeof p.sub!=='string'||!/^[!-~]{1,255}$/.test(p.sub)||!opaque(p.nonce))return
  // Never follow a key URL from the credential. Honor the issuer's cache TTL.
  if(Date.now()>=until){
   const r=await fetch('https://www.googleapis.com/oauth2/v3/certs',{redirect:'error'})
   if(!r.ok)throw Error('Unavailable signing keys')
   const set=await r.json()
   if(!Array.isArray(set.keys)||!set.keys.length)throw Error('No signing keys')
   const maxAge=Number(/max-age=(\d+)/i.exec(r.headers.get('Cache-Control')||'')?.[1]||0)
   const age=Number(r.headers.get('Age')||0)
   keys=set.keys
   until=Date.now()+Math.max(0,Math.min(3600,maxAge-age))*1000
  }
  const key=keys.find(k=>k.kid===h.kid&&k.kty==='RSA'&&k.alg==='RS256'&&k.use==='sig')
  if(!key)return
  const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}
  const verify=await crypto.subtle.importKey('jwk',key,alg,false,['verify'])
  if(!await crypto.subtle.verify(alg,verify,signature,encoder.encode(head+'.'+body)))return
  return {id:await digest('bhujia/google/'+p.sub),nonce:await digest(p.nonce)}
 }
 const upsert=' ON CONFLICT(day,player,level) DO UPDATE SET points=excluded.points,earned=excluded.earned WHERE excluded.points>bhujia_bests.points'
 // Each request is authenticated independently. D1 batches keep a submitted
 // score and its single-use run consumption in the same transaction.
 async function route(req,env,path){
  const fields={pair:[],claim:['code'],challenge:[],guest:[],google:['credential'],start:['level'],finish:['run','mistakes','hints'],logout:[]}
  if(path!=='board'&&!Object.hasOwn(fields,path))return error(404,'path','Unknown leaderboard action.')
  if(req.method!==(path==='board'?'GET':'POST'))return error(405,'method','Unsupported method.')
  const db=env.DB,q=(sql,...params)=>db.prepare(sql).bind(...params)
  const body=path==='board'?null:await input(req)
  if(body instanceof Response)return body
  if(body&&Object.keys(body).some(k=>!fields[path].includes(k)))return invalid()
  const auth=req.headers.get('Authorization')
  const token=auth&&/^Bearer ([a-f0-9]{64})$/i.exec(auth)?.[1]
  const session=token?await digest(token):''
  const now=Date.now(),day=new Date(now).toISOString().slice(0,10),resetAt=now-now%dayMs+dayMs
  const googleClientId=env.BHUJIA_GOOGLE_CLIENT_ID?.trim()||null
  const player=session?await q('SELECT p.id,p.alias,p.google,s.expires FROM bhujia_sessions s JOIN bhujia_players p ON p.id=s.player WHERE s.digest=? AND s.expires>?',session,now).first():null
  async function board(id){
   const jobs=[q(`WITH totals AS (
    SELECT player,SUM(points) score,COUNT(*) levels,MAX(earned) last FROM bhujia_bests WHERE day=? GROUP BY player
   ), ranked AS (
    SELECT player,alias,score,levels,ROW_NUMBER() OVER (ORDER BY score DESC,last ASC,alias ASC) AS rank
    FROM totals JOIN bhujia_players ON id=player
   ) SELECT * FROM ranked WHERE rank<=50 OR player=? ORDER BY rank`,day,id||'')]
   if(id)jobs.push(q('SELECT alias,google FROM bhujia_players WHERE id=?',id),q('SELECT level,points FROM bhujia_bests WHERE day=? AND player=?',day,id))
   const [list,identity,results]=await db.batch(jobs)
   const rows=list.results
   const leaders=rows.slice(0,50).map(({rank,alias,score,levels})=>({rank,alias,score,levels}))
   const mine=identity?.results[0]
   let me=null
   if(mine){
    const bests=Array(12).fill(0)
    for(const r of results.results)bests[r.level-1]=r.points
    const entry=rows.find(r=>r.player===id)
    me={alias:mine.alias,google:!!mine.google,rank:entry?.rank??null,score:entry?.score??0,levels:entry?.levels??0,bests}
   }
   return {day,resetAt,serverTime:now,googleClientId,leaders,me}
  }
  if(path==='board')return respond(await board(player?.id))
  if(auth!==null&&!player)return denied()
  // Bound stale rows without scheduling work or mutating the read endpoint.
  if((path==='guest'||path==='challenge'||path==='start')&&Math.random()<1/32){
   await db.batch([
    q('DELETE FROM bhujia_pairs WHERE expires<=?',now),q('DELETE FROM bhujia_challenges WHERE expires<=?',now),q('DELETE FROM bhujia_runs WHERE expires<=?',now),
    q('DELETE FROM bhujia_sessions WHERE expires<=?',now),q('DELETE FROM bhujia_bests WHERE day<?',day),
    db.prepare('DELETE FROM bhujia_players WHERE google=0 AND NOT EXISTS (SELECT 1 FROM bhujia_sessions WHERE player=bhujia_players.id) AND NOT EXISTS (SELECT 1 FROM bhujia_bests WHERE player=bhujia_players.id)')
   ])
  }
  if((path==='challenge'||path==='google')&&!googleClientId)return error(503,'google_disabled','Google sign-in is unavailable. Play as a guest.')
  if(path==='challenge'){
   const nonce=secret()
   await q('INSERT INTO bhujia_challenges(digest,session_hash,expires) VALUES(?,?,?)',await digest(nonce),session,now+600000).run()
   return respond({nonce})
  }
  if(path==='pair'){
   if(!player)return denied()
   if(!player.google)return error(403,'account','Sign in with Google first.')
   // Ten digits, including leading zeroes. Sample uniformly in [0, 10^10).
   let n
   do{
    const [a,b]=crypto.getRandomValues(new Uint32Array(2))
    n=(a&65535)*4294967296+b
   }while(n>=Math.floor(2**48/1e10)*1e10)
   const code=String(n%1e10).padStart(10,'0')
   await q(`INSERT INTO bhujia_pairs(digest,session_hash,expires) VALUES(?,?,?)
    ON CONFLICT(session_hash) DO UPDATE SET digest=excluded.digest,expires=excluded.expires`,
    await digest('pair/'+code),session,Math.min(player.expires,now+180000)).run()
   return respond({code})
  }
  if(path==='guest'||path==='google'||path==='claim'){
   const google=path!=='guest'
   if(!google&&player)return respond({token,...await board(player.id)})
   let id
   if(path==='claim'){
    if(typeof body.code!=='string'||!/^\d{10}$/.test(body.code))return invalid()
    const key=await q('DELETE FROM bhujia_pairs WHERE digest=? AND expires>? RETURNING session_hash',await digest('pair/'+body.code),now).first()
    const account=key&&await q('SELECT player FROM bhujia_sessions JOIN bhujia_players ON player=id WHERE digest=? AND expires>? AND google=1',key.session_hash,now).first()
    if(!account)return error(401,'pair','Check the code or request a new one.')
    id=account.player
   }else if(google){
    const account=await googleSub(body.credential,googleClientId)
    if(!account||!await q('DELETE FROM bhujia_challenges WHERE digest=? AND session_hash=? AND expires>? RETURNING digest',account.nonce,session,Date.now()).first())
     return error(401,'google','Sign in again with Google.')
    id=account.id
   }else id=secret()
   const next=secret(),hash=await digest(next)
   const jobs=[
    q('INSERT INTO bhujia_players(id,alias,google) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING',id,alias(),google?1:0),
    q('INSERT INTO bhujia_sessions(digest,player,expires) VALUES(?,?,?)',hash,id,now+30*dayMs)
   ]
   if(player&&!player.google){
    // Merge only the current guest, never another Google account. Recheck
    // the authenticated guest in the transaction to prevent double transfers.
    jobs.push(q(`INSERT INTO bhujia_bests(day,player,level,points,earned)
     SELECT day,?,level,points,earned FROM bhujia_bests WHERE day=? AND player=?
     AND EXISTS(SELECT 1 FROM bhujia_sessions WHERE digest=? AND player=?)`+upsert,id,day,player.id,session,player.id))
   }
   if(player){
    if(!player.google||player.id===id)jobs.push(q('UPDATE bhujia_runs SET session_hash=? WHERE session_hash=?',hash,session))
    jobs.push(q('DELETE FROM bhujia_sessions WHERE digest=?',session))
    if(!player.google)jobs.push(q('DELETE FROM bhujia_players WHERE id=? AND google=0',player.id))
   }
   await db.batch(jobs)
   return respond({token:next,...await board(id)})
  }
  if(!player)return denied()
  if(path==='logout'){
   await q('DELETE FROM bhujia_sessions WHERE digest=?',session).run()
   return respond({ok:true})
  }
  if(path==='start'){
   if(!Number.isInteger(body.level)||body.level<1||body.level>12)return invalid()
   const run=secret(),expiresAt=Math.min(now+1800000,resetAt,player.expires)
   const result=await q(`INSERT INTO bhujia_runs(session_hash,digest,day,level,started,expires)
    SELECT digest,?,?,?,?,? FROM bhujia_sessions WHERE digest=? AND expires>?
    ON CONFLICT(session_hash) DO UPDATE SET digest=excluded.digest,day=excluded.day,level=excluded.level,started=excluded.started,expires=excluded.expires
    RETURNING started`,await digest(run),day,body.level,now,expiresAt,session,now).first()
   return result?respond({run,day,startedAt:now,expiresAt}):denied()
  }
  const {run,mistakes,hints}=body
  if(!opaque(run)||![mistakes,hints].every(n=>Number.isInteger(n)&&n>=0&&n<=999))return invalid()
  const hash=await digest(run)
  const match=await q('SELECT level,started FROM bhujia_runs WHERE session_hash=? AND digest=? AND day=? AND expires>?',session,hash,day,now).first()
  if(!match)return stale()
  const count=pieces[match.level-1]
  if(now-match.started<200*count)return error(409,'early','Give the round a moment and retry.')
  const points=100*count+(mistakes?0:25)+(hints?0:25)
  const [score,used]=await db.batch([
   q(`INSERT INTO bhujia_bests(day,player,level,points,earned)
     SELECT day,?,level,?,? FROM bhujia_runs WHERE session_hash=? AND digest=? AND day=? AND expires>?`+upsert+' RETURNING points',
     player.id,points,now,session,hash,day,now),
   q('DELETE FROM bhujia_runs WHERE session_hash=? AND digest=? RETURNING digest',session,hash)
  ])
  if(!used.results.length)return stale()
  return respond({points,improved:!!score.results.length,...await board(player.id)})
 }
 return route
})()
async function bhujiaAPI(req,env,path){
 try{return await bhujiaService(req,env,path)}
 catch{return Response.json({error:'Leaderboard unavailable. Please try again.',code:'unavailable'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
