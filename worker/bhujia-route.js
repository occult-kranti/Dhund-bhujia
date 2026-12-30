// The game shares hosting with the hub but has its own scoped asset policy.
// The leaderboard accepts only a scoped bearer token, never ambient cookies.
async function serveDhund(req,env,u,excessive,send,redirect){
 const base='/dhundbhujia/', p=u.pathname, method=req.method, read=method==='GET'||method==='HEAD'
 const json=(status,code,error)=>send(JSON.stringify({code,error}),status,'application/json')
 if(p.startsWith(base+'api/')){
  const op=p.slice((base+'api/').length), origin=req.headers.get('Origin')
  const trusted=[APEX,'https://appassets.androidplatform.net','https://sev-hunt.whatswrong-inc.chatgpt.site']
  const cors={'Vary':'Origin','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'cross-origin'}
  if(origin&&!trusted.includes(origin))return json(403,'origin','Unknown game origin.')
  if(origin)cors['Access-Control-Allow-Origin']=origin
  if(method==='OPTIONS')return send('',204,'text/plain',{...cors,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'3600'})
  if(!origin&&method!=='GET')return json(403,'origin','Missing game origin.')
  const limit=op==='board'?45:op==='guest'||op==='claim'||op==='google'||op==='pair'?6:op==='start'||op==='finish'?35:10
  const blocked=excessive('dhund-'+(['board','guest','start','finish','claim','pair','google','challenge','logout'].includes(op)?op:'other'),limit)
  const r=blocked?json(429,'rate','Please wait one minute and try again.'):await bhujiaAPI(req,env,op)
  return new Response(r.body,{status:r.status,headers:{...headers,...Object.fromEntries(r.headers),...cors}})
 }
 if(!read)return send('',405,'text/plain',{Allow:'GET, HEAD'})
 if(p==='/dhundbhujia'||p===base+'index.html')return redirect(base,308)
 // Keep the public address stable. A fresh entry URL also versions relative
 // module imports, the physics worker and its data on returning devices.
 const release='v1.0.1/', tagged=p.startsWith(base+release)
 const path=p===base?base+'index.html':tagged?base+p.slice((base+release).length):p
 if(tagged && path.endsWith('.html'))return send('Not found',404)
 if(!Object.hasOwn(assets,path))return send('Not found',404)
 const [mime,encoded]=assets[path]
 const policy="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' https://occultkranti.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; frame-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'; upgrade-insecure-requests"
 const extra={'Content-Security-Policy':policy,'Cache-Control':path.endsWith('.html')?'no-store':path.includes('/lib/')?'public, max-age=86400':'public, max-age=300, must-revalidate'}
 // Avoid the transient boxed-character array otherwise needed by the 2 MB
 // physics runtime on an isolate's cold start.
 const cacheKey=tagged&&path===base+'food.js'?p:path
 if(method==='GET'&&!buffers.has(cacheKey)){
  const decoded=atob(encoded),buf=new Uint8Array(decoded.length)
  for(let n=0;n<decoded.length;n++)buf[n]=decoded.charCodeAt(n)
  if(p===base || cacheKey!==path){
   const source=new TextDecoder().decode(buf)
   const code=p===base ? source.replaceAll('href="./','href="./'+release).replaceAll('href="assets/','href="'+release+'assets/').replace('src="game.js"','src="'+release+'game.js"')
                       : source.replace('fetch(file)', 'fetch(new URL(file,import.meta.url))')
   buffers.set(cacheKey,new TextEncoder().encode(code))
  } else buffers.set(cacheKey,buf)
 }
 return send(buffers.get(cacheKey),200,mime,extra)
}

