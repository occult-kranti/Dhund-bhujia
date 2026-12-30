// Standalone host for a dedicated Worker. Only the game route and API
// are shared with the public studio installation.
const APEX='https://occultkranti.com'
const buffers=new Map(),headers={'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}
const limits=new Map()
let minute=-1
export default {async fetch(req,env){
 const u=new URL(req.url)
 const send=(body,status=200,mime='text/plain',extra={})=>new Response(status===204||req.method==='HEAD'?null:body,{status,headers:{...headers,'Content-Type':mime,...extra}})
 const redirect=(url,status=302)=>send('',status,'text/plain',{Location:url})
 if(u.pathname==='/')return redirect('/dhundbhujia/')
 if(u.pathname!=='/dhundbhujia'&&!u.pathname.startsWith('/dhundbhujia/'))return send('Not found',404)
 const epoch=Math.floor(Date.now()/60000)
 if(minute!==epoch){minute=epoch;limits.clear()}
 const excessive=(lane,max)=>{
  const key=lane+':'+(req.headers.get('cf-connecting-ip')||'local')
  if(limits.size>8192&&!limits.has(key))return true
  const n=1+(limits.get(key)||0)
  limits.set(key,n)
  return n>max
 }
 return serveDhund(req,env,u,excessive,send,redirect)
}}

