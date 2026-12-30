// Daily standings are shared by the web game and native shell. Local saves
// never count as a server result, nor do the servers need a player's email.
const HOME='https://occultkranti.com/dhundbhujia/';
const $=s=>document.querySelector(s);
const esc=value=>String(value).replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';');
const native=()=>location.origin==='https://appassets.androidplatform.net';
const key='dhund-daily-v1';
export function remaining(end,now){
  const seconds=Math.max(0,Math.ceil((end-now)/1000));
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
const day=ms=>new Date(ms).toISOString().slice(0,10);
const btn=(act,label,css='link')=>'<button type="button" class="'+css+'" data-daily="'+act+'">'+label+'</button>';
export class Daily{
  constructor(show,mode){
    this.show=show;this.mode=mode;this.offset=0;this.table=null;this.busy=false;
    this.token='';try{this.token=localStorage.getItem(key)||''}catch{}
    this.clockDay=day(Date.now());this.msg='';this.pairMode=false;
  }
  store(token){
    this.token=token||'';
    try{if(token)localStorage.setItem(key,token);else localStorage.removeItem(key)}catch{}
  }
  async call(action,payload){
    const controller=new AbortController(),cancel=setTimeout(()=>controller.abort(),10500);
    const headers={Accept:'application/json'};
    if(this.token)headers.Authorization='Bearer '+this.token;
    if(payload)headers['Content-Type']='application/json';
    try{
      const res=await fetch(HOME+'api/'+action,{headers,method:payload?'POST':'GET',body:payload?JSON.stringify(payload):undefined,
        signal:controller.signal,cache:'no-store',credentials:'omit',redirect:'error'});
      const value=await res.json();
      if(!res.ok){
        if(value.code==='session')this.store('');
        throw Object.assign(new Error(value.error||'Please try again in a moment.'),{public:true});
      }
      return value;
    }finally{clearTimeout(cancel)}
  }
  apply(board){
    if(board.token)this.store(board.token);
    if(!board.me)this.store('');
    if(board.serverTime)this.offset=board.serverTime-Date.now();
    this.table=board;this.clockDay=board.day;this.offline=false;this.tick();
    $('#daily').classList.toggle('joined',!!board.me);
  }
  async refresh(){
    try{
      const token=this.token,data=await this.call('board');
      if(this.token!==token)return;
      this.apply(data);
    }catch{this.offline=true}
  }
  tick(){
    const now=Date.now()+this.offset,today=day(now);
    if(today!==this.clockDay){
      this.clockDay=today;this.table=null;this.msg='A new daily challenge has started.';
      this.refresh().then(()=>{this.start(this.current);if(this.visible())this.render()});
    }
    const stamp=remaining(this.table?.resetAt||Math.floor(now/86400000)*86400000+86400000,now);
    for(const el of document.querySelectorAll('#countdown,#rankTime'))if(el.textContent!==stamp)el.textContent=stamp;
  }
  visible(){return this.mode()==='daily'&&!!$('#rankContent')}
  init(){
    this.tick();setInterval(()=>this.tick(),1000);
    $('#modal').addEventListener('click',e=>{
      const action=e.target.closest('[data-daily]')?.dataset.daily;
      if(action)this.action(action);
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)this.tick()});
    this.pairMode=location.hash==='#link'&&!native()&&!!this.table?.googleClientId;
    if(this.pairMode)this.show();
    else this.refresh().then(()=>this.start(this.current));
  }
  onLoad(round){
    this.current=round;
    if(this.table)this.start(round);
  }
  start(round){
    if(!round||round.result||!this.table?.me||this.offline||round.runKey===this.table.day+this.token)return;
    round.runKey=this.table.day+this.token;
    // Serialize a fast "next level" tap behind the previous score update.
    round.entry=Promise.resolve(this.pending).then(()=>this.current===round&&this.token?
      this.call('start',{level:round.level.index+1}):null).catch(()=>{round.runKey='';return null});
  }
  onWin(round){
    if(!round.entry)return;
    this.pending=round.entry.then(async started=>{
      if(!started||!this.token)throw Error();
      const submitted=await this.call('finish',{run:started.run,mistakes:Math.min(999,round.misses),hints:Math.min(999,round.hintsUsed)});
      this.apply(submitted);
      round.announcement='Daily score '+submitted.me.score+' · Rank '+submitted.me.rank;
    }).catch(()=>{round.announcement='Saved locally · View daily ranks'}).finally(()=>{
      if(this.current===round)this.result(round);
    });
  }
  result(round){
    const label=$('#resultRanks');
    if(label)label.textContent=round.announcement||(round.entry?'Updating daily score…':'Join the daily leaderboard');
  }
  async open(){
    $('#rankContent').innerHTML='<p role="status">Checking today’s standings…</p>';
    this.msg='';this.pairCode=null;this.confirmLeave=false;
    await this.pending;await this.refresh();
    this.start(this.current);
    if(this.visible())this.render();
  }
  render(){
    if(!this.visible())return;
    const root=$('#rankContent'),data=this.table,me=data?.me;
    const header='<div class="reset-line">Resets in <b id="rankTime"></b><small>Every day at midnight UTC</small></div>';
    if(this.offline||!data){
      root.innerHTML=header+'<p>World rankings are unavailable right now. You can still play on this device.</p>'+btn('refresh','Try again','action')+'<button class="link" data-act="close">Back to game</button>';
      this.tick();return;
    }
    const player=me?'<div class="myrank"><span>'+esc(me.alias)+'</span><strong>'+(me.rank?'#'+Number(me.rank)+' · ':'')+Number(me.score)+' pts</strong></div>':'';
    const explain='<p class="scoring">Your best score on each level counts today. Earn 100 points per piece, 25 for no misses and 25 for no hints.</p>';
    const google=data.googleClientId&&!me?.google;
    const sign=google?(native()?btn('signin','Sign in with Google','account'):'<div id="gsi" aria-label="Sign in with Google"></div>'):'';
    const pair=this.pairMode&&me?.google?this.pairCode?
      '<p>Enter this one-time code in your app within 3 minutes. Keep it private.</p><strong class="code">'+esc(this.pairCode)+'</strong>':
      '<p>Only continue if you started sign-in from the Dhund Bhujia app on your own phone.</p>'+btn('pair','Get Android code','account'):'';
    const phone=google&&native()?'<p class="scoring">Use your browser to sign in, then return here and enter the code.</p><div class="linkform"><input id="pairCode" aria-label="10-digit Android code" placeholder="10-digit code" inputmode="numeric" maxlength="10" autocomplete="one-time-code">'+btn('claim','Connect','account')+'</div>':'';
    const entry=!me&&!this.pairMode?btn('guest','Join as a guest',google?'link':'account'):'';
    const rankings=data.leaders.length?
      '<table class="leaders"><thead><tr><th>Rank</th><th>Player</th><th>Points</th></tr></thead><tbody>'+
      data.leaders.map(row=>'<tr'+(me?.rank===row.rank?' class="mine"':'')+'><td>'+Number(row.rank)+'</td><td>'+esc(row.alias)+'</td><td>'+Number(row.score)+'</td></tr>').join('')+
      '</tbody></table>':'<p class="empty">No scores yet today. Finish a level to set the first score.</p>';
    root.innerHTML=header+player+'<p class="notice" role="status">'+esc(this.msg)+'</p>'+sign+phone+pair+entry+
      (this.pairMode?'':(me?'':'<p class="privacy">Only your game nickname and scores appear publicly. Joining starts with your next win.</p>')+rankings+explain)+
      '<button type="button" class="action" data-act="close">Back to game</button>'+
      '<div class="rank-links">'+btn('refresh','Refresh')+(me?btn('logout',me.google?'Sign out':'Leave guest account'):'')+'</div>';
    this.tick();if(google&&!native())this.google(data.googleClientId);
  }
  notice(text){this.msg=text;if(this.visible())$('.notice').textContent=text}
  async google(client_id){
    if(!/^[-.\w]+\.apps\.googleusercontent\.com$/.test(client_id))return;
    try{
      const mount=$('#gsi');
      if(!window.google?.accounts?.id){
        this.gsiPromise??=new Promise((resolve,reject)=>{
          const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';
          script.async=true;script.onload=resolve;script.onerror=reject;document.head.append(script)
        });
        await this.gsiPromise;
      }
      const {nonce}=await this.call('challenge',{});
      if(!this.visible()||mount!==$('#gsi'))return;
      const client=window.google.accounts.id;
      client.initialize({client_id,nonce,callback:response=>this.action('google',{credential:response.credential}),auto_select:false});
      client.renderButton(mount,{theme:'outline',size:'large',text:'signin_with',shape:'pill',width:Math.min(330,mount.clientWidth)});
    }catch{this.gsiPromise=null;this.notice('Google sign-in could not load. Check your connection and refresh.')}
  }
  async action(act,body={}){
    if(this.busy||!this.visible())return;
    if(act==='signin'){window.location.assign(HOME+'#link');return}
    if(act==='claim'){
      body.code=$('#pairCode').value.trim();
      if(!/^\d{10}$/.test(body.code)){this.notice('Enter the 10 digits from your browser.');return}
    }
    if(act==='logout'&&this.table?.me&&!this.table.me.google&&this.table.me.score){
      if(!this.confirmLeave){this.confirmLeave=true;this.notice('You’ll lose access to this guest score. Tap Leave guest account again to confirm.');return}
    }
    this.busy=true;this.notice('Please wait…');
    try{
      if(act==='refresh'){await this.refresh();this.msg=''}
      else if(act==='logout'){
        await this.call(act,{});this.store('');this.current.runKey='';this.current.entry=null;
        this.confirmLeave=false;this.pairCode=null;await this.refresh();this.msg='Signed out.';
      }else if(act==='pair'){
        const {code}=await this.call(act,{});this.pairCode=code;this.msg='';
      }else{
        this.apply(await this.call(act,body));this.confirmLeave=false;
        this.msg=act==='guest'?'You’re in. Finish a level to post your score.':'Signed in with Google.';
      }
      this.start(this.current);this.render();
    }catch(e){this.notice(e.public?e.message:'Connection interrupted. Please try again.')}
    finally{this.busy=false}
  }
}
