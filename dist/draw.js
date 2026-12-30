import * as T from './lib/three.js';
import {random} from './rounds.js';
import {Fallback} from './fallback.js';

// One geometry buffer, one draw call. Two rows of RGBA floats hold the
// position and the quaternion of every independent body, updated in place.
const vertexShader=`
uniform sampler2D bodies;
uniform vec2 parallax;
attribute vec2 meta;
attribute vec4 strand;
varying vec3 P,N;
varying vec2 crumb;
varying float heat,brightness;
varying vec3 fibre;
vec3 rotateQ(vec3 v, vec4 q){return v+2.0*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  vec4 ori=texture2D(bodies,vec2(meta.x,.75));
  vec4 xyz=texture2D(bodies,vec2(meta.x,.25));
  P=rotateQ(position*step(.0,xyz.w),ori)+xyz.xyz;
  P.xy+=parallax*(P.z-xyz.z)*xyz.w;
  N=rotateQ(normal,ori);
  crumb=uv;
  heat=meta.y;
  fibre=rotateQ(strand.xyz,ori);
  brightness=strand.w;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
}`;
const fragmentShader=`
uniform sampler2D textureMap;
uniform sampler2D heights;
uniform float fast;
uniform vec3 sun,halfLight;
uniform vec2 castDir;
varying vec3 P,N;
varying vec2 crumb;
varying float heat,brightness;
varying vec3 fibre;
float cover(vec2 offset,float slope){
  float h=texture2D(heights,(P.xy+offset)*.01+.5).r*24.;
  return smoothstep(-.015,1.39,h-P.z-slope);
}
void main(){
  // Godot packs relief, normals and seasoning together. A slightly wider
  // mip footprint during a gesture suppresses glints on subpixel grains.
  vec4 f=texture2D(textureMap,crumb,mix(-.32,.04,fast));
  vec3 radial=normalize(N);
  vec3 n=normalize(radial+.88*((f.r-.5)*fibre+(f.g-.5)*cross(fibre,radial)));
  float blocked,occl;
  if(fast<.5){
    blocked=cover(castDir*.67,.56)*.43 + cover(castDir*1.6,1.43)*.37 + cover(castDir*3.13,3.0)*.20;
    occl=cover(vec2(.84,.0),.48)+cover(vec2(-.84,.0),.48)+cover(vec2(0.,.84),.48)+cover(vec2(0.,-.84),.48);
    occl+=.5*(cover(vec2(-1.4,1.4),1.)+cover(vec2(1.4,-1.4),1.)+cover(vec2(1.4,1.4),1.)+cover(vec2(-1.4,-1.4),1.));
  } else {
    blocked=cover(castDir*.82,.64)*.62+cover(castDir*2.28,2.)*.38;
    occl=1.85*(cover(vec2(.92,.02),.55)+cover(vec2(-.46,-.8),.55)+cover(vec2(-.46,.8),.55));
  }
  float exposure=clamp(1.-.071*occl-.315*blocked,.34,1.);
  // Taller banks intercept soft light on the exposed floor of a groove.
  float bank=cover(castDir*4.9,1.85);
  exposure*=(.72+.28*smoothstep(.5,9.35,P.z))*(1.-.14*bank);
  exposure*=1.-.18*smoothstep(39.,43.75,length(P.xy));
  // A wide key light wraps around the crust. Warm indirect fill comes
  // from the surrounding strands and the brass, leaving a matte surface.
  float d=dot(sun,n);
  float top=max(radial.z,0.);
  float crumbLight=(f.b-.52)*.286;
  float lit=clamp(.519+.319*d+.152*top+.044*smoothstep(-.32,.14,d)+crumbLight,.25,1.13);
  float smoothOil=mix(.024,.067,smoothstep(.18,.79,f.b));
  float gloss=pow(max(.0,dot(n,halfLight)),15.)*smoothOil;
  // A golden, dry gram-flour crust with sparse powdered masala,
  // toasted pepper, crumbled green herbs and crystalline salt.
  float fleck=1.-smoothstep(.27,.49,f.a);
  float herb=1.-smoothstep(.065,.16,f.a);
  float salt=smoothstep(.59,.96,f.a);
  vec3 gold=mix(vec3(1.16,.933,.352),vec3(1.045,.748,.157),heat);
  gold*=mix(vec3(1.),mix(vec3(.63,.38,.16),vec3(.3,.43,.2),herb),fleck);
  vec3 color=gold*vec3(1.04*lit,lit*(.43+.62*lit),lit*lit);
  color+=vec3(1.,.945,.817)*gloss+vec3(.075,.12,.198)*salt;
  color*=vec3(.16+.84*exposure,exposure,exposure*exposure);
  color+=vec3(.023,.009,.0)+vec3(.027,.011,.002)*(1.-top)*(1.-blocked);
  // Roll highlights off continuously instead of clipping the red channel.
  vec3 over=max((color-.822)/.178,vec3(.0));
  color=min(color,vec3(.822))+.178*(1.-1./(1.+over+.5*over*over));
  // Toasting darkens green and blue faster, shifting turmeric toward paprika.
  float roast=1.-brightness;
  color=min(color,vec3(1.))*brightness*vec3(1.,1.-.98*roast,1.-1.22*roast);
  gl_FragColor=vec4(color,1.);
}`;
// Draw behind opaque tubes so only exposed brass needs shading. Sample the
// same live height map used for occlusion: moving pieces carry their shadows.
const plateVertex=`
varying vec2 vUv;
void main(){
  vUv=.5+(uv-.5)*.9;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const plateFragment=`
uniform sampler2D heights;
uniform vec2 castDir;
varying vec2 vUv;
float block(vec2 delta,float minimum){
  return smoothstep(minimum,minimum+1.15,24.*texture2D(heights,vUv+delta*.01).r);
}
void main(){
  vec2 perp=vec2(-castDir.y,castDir.x)*.24;
  float soft=.21*block(castDir*.31,.20)
    +.13*block(castDir*.83+perp,.72)
    +.13*block(castDir*.83-perp,.72)
    +.105*block(castDir*1.95,1.8)
    +.055*block(castDir*3.2,3.);
  soft*=1.-smoothstep(.435,.449,length(vUv-.5));
  gl_FragColor=vec4(.18,.057,.018,soft);
}`;
function dust(){
  // Bake once, including mipmaps. The moving shader samples one texture,
  // even when pores, blisters and spices occupy the same fragment.
  const n=256,buf=new Uint8Array(n*n*4),r=random(71824);
  const grain=new Float32Array(n*n),mask=n-1;
  const at=(x,y)=>((y&mask)<<8)+(x&mask);
  for(let i=0;i<n*n;i++){
    grain[i]=.505+(r()+r()-1)*.215;
    buf[i*4+3]=128;
  }
  // Slightly elongated bubbles and collapsed pockets left by escaping steam.
  for(let i=0;i<2950;i++){
    const x=r()*n|0,y=r()*n|0,ry=1.03+r()**2*3.8,rx=ry*(.83+r()*.92);
    const weight=r()<.58?-.31-r()*.31:.18+r()*.21;
    const ax=1/(rx*rx),ay=1/(ry*ry),w=Math.ceil(rx),h=Math.ceil(ry);
    for(let a=-w;a<=w;a++)for(let b=-h;b<=h;b++){
      const d=a*a*ax+b*b*ay;
      if(d<1)grain[at(x+a,y+b)]+=weight*(1-d)*(1-1.85*d);
    }
  }
  for(let i=0;i<920;i++){
    const x=r()*n|0,y=r()*n|0,t=r(),s=t<.32?255:t<.88?49:4;
    const w=.55+r()**3*(s===255 ? .85 : 1.62),a=r()*6.283,cs=Math.cos(a),sn=Math.sin(a);
    const stretch=s===4?1.7:1.05,m=Math.ceil(w*stretch);
    for(let u=-m;u<=m;u++)for(let v=-m;v<=m;v++){
      const dx=(u*cs+v*sn)/stretch,dy=v*cs-u*sn;
      if(dx*dx+dy*dy>w*w*(.58+.76*r()))continue;
      const k=at(x+u,y+v);
      buf[k*4+3]=s;grain[k]+=.062;
    }
  }
  const byte=x=>Math.max(0,Math.min(255,x));
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y),j=4*i;
    buf[j]=byte(128+154*(grain[at(x-1,y)]-grain[at(x+1,y)]));
    buf[j+1]=byte(128+154*(grain[at(x,y-1)]-grain[at(x,y+1)]));
    buf[j+2]=byte(grain[i]*255);
  }
  const tex=new T.DataTexture(buf,n,n,T.RGBAFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.minFilter=T.LinearMipMapLinearFilter;tex.magFilter=T.LinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}
const v=()=>new T.Vector3();
function geometry(pieces,fast,n,mobile){
  // Size buffers exactly. Section spacing is finer on the exposed curves.
  const sides=fast?7:mobile?10:12,cap=fast?1:mobile?2:3;
  const count=p=>p.kind==='aloo'?(fast?5:mobile?11:18):p.local.length;
  let rows=0;
  for(const p of pieces)rows+=count(p)+cap*2;
  const V=rows*(sides+1),pos=new Float32Array(V*3),nor=new Float32Array(V*3);
  const uv=new Float32Array(V*2),meta=new Float32Array(V*2);
  const strand=new Int8Array(V*4);
  const Index=V<65535?Uint16Array:Uint32Array;
  const idx=new Index((rows-pieces.length)*sides*6);
  const tangent=v(),normal=v(),across=v(),vertical=v(),axis=v().set(0,0,1),center=v(),a=v(),b=v();
  const ring=Array.from({length:sides+1},(_,side)=>{
    const theta=side*2*Math.PI/sides;
    return {c:Math.cos(theta),s:Math.sin(theta),c2:Math.cos(theta*2),s2:Math.sin(theta*2),
      c3:Math.cos(theta*3),s3:Math.sin(theta*3),c4:Math.cos(theta*4),s4:Math.sin(theta*4)};
  });
  let i=0,j=0;
  for(const p of [...pieces].sort((a,b)=>b.z-a.z)){
    const path=p.local,k=count(p)-1,r=random(p.seed),offsetX=r(),offsetY=r();
    const phase=r()*6.283;
    const brightness=p.brightness??(p.kind==='target' ? .75 : 1);
    let arc=0,previous=v();
    for(let row=-cap;row<=k+cap;row++){
      const f=Math.min(k,Math.max(0,row))/k,section=f*(path.length-1);
      const seg=Math.min(path.length-2,Math.floor(section)),t=section-seg;
      a.copy(path[seg]);b.copy(path[seg+1]);
      center.lerpVectors(a,b,t);
      tangent.subVectors(path[Math.min(path.length-1,Math.round(section)+1)],path[Math.max(0,Math.round(section)-1)]).normalize();
      across.crossVectors(axis,tangent).normalize();vertical.crossVectors(tangent,across);
      const angle=(row<0?row:row>k?row-k:0)*1.53/cap;
      // Short, snapped ends and irregular extrusion avoid a smooth pill shape.
      center.addScaledVector(tangent,Math.sin(angle)*p.radius*.36);
      center.addScaledVector(across,p.radius*.071*Math.sin(phase+f*14));
      center.addScaledVector(vertical,p.radius*.054*Math.cos(phase+f*19));
      if(row>-cap)arc+=center.distanceTo(previous);previous.copy(center);
      const radial=p.radius*Math.cos(angle)*(.959+.052*Math.sin(phase+f*13)+.039*Math.cos(f*31+phase));
      const twist=phase+.47*Math.sin(f*6+phase)+f*1.18;
      const c2=Math.cos(twist),s2=Math.sin(twist);
      const c4=Math.cos(2*twist+arc*.94),s4=Math.sin(2*twist+arc*.94);
      const c3=Math.cos(phase-arc*2.9),s3=Math.sin(phase-arc*2.9);
      const first=i;
      for(let side=0;side<=sides;side++,i++){
        const m=side/sides,u=ring[side];
        normal.copy(across).multiplyScalar(u.c).addScaledVector(vertical,u.s);
        const jitter=1+.073*(u.c2*c2-u.s2*s2)+.054*(u.s4*c4+u.c4*s4)+.047*(u.c3*c3-u.s3*s3);
        const edge=row<=0||row>=k ? p.radius*.12*(u.c3*Math.cos(phase)-u.s3*Math.sin(phase))*Math.cos(angle) : 0;
        a.copy(center).addScaledVector(normal,radial*jitter).addScaledVector(tangent,edge).toArray(pos,3*i);
        normal.multiplyScalar(Math.cos(angle)).addScaledVector(tangent,Math.sin(angle));
        const noise=fast ? .15 : .218;
        normal.x+=noise*(r()-.5);normal.y+=noise*(r()-.5);normal.z+=noise*(r()-.5);
        normal.normalize().toArray(nor,3*i);
        meta[2*i]=(p.index+.5)/n;
        meta[2*i+1]=p.toast;
        strand[4*i]=Math.round(tangent.x*127);strand[4*i+1]=Math.round(tangent.y*127);
        strand[4*i+2]=Math.round(tangent.z*127);strand[4*i+3]=Math.round(brightness*127);
        uv[2*i]=offsetX+arc*.028;uv[2*i+1]=offsetY+m*.176*p.radius;
        if(row<k+cap&&side<sides){
          const h=first+side,other=h+sides+1;
          idx[j++]=h;idx[j++]=h+1;idx[j++]=other;
          idx[j++]=h+1;idx[j++]=other+1;idx[j++]=other;
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  for(const [key,buf,w] of [['position',pos,3],['normal',nor,3],['uv',uv,2],['meta',meta,2]])g.setAttribute(key,new T.BufferAttribute(buf,w));
  g.setAttribute('strand',new T.BufferAttribute(strand,4,true));
  g.setIndex(new T.BufferAttribute(idx,1));
  return g;
}
class GPU {
  constructor(canvas,mobile){
    this.mobile=mobile;
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,preserveDrawingBuffer:false});
    if(!gl)throw Error('WebGL2 unavailable');
    this.r=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:false});
    this.r.debug.onShaderError=()=>{this.failed=true};
    this.scene=new T.Scene();
    this.camera=new T.OrthographicCamera(-50,50,50,-50,1,180);
    this.camera.position.z=100;
    const heights={value:null},castDir={value:new T.Vector2()};
    const uniforms={textureMap:{value:null},bodies:{value:null},heights,fast:{value:0},
      parallax:{value:new T.Vector2()},sun:{value:v()},halfLight:{value:v()},castDir};
    this.mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms});
    this.shadow=new T.Mesh(new T.PlaneGeometry(90,90),new T.ShaderMaterial({
      vertexShader:plateVertex,fragmentShader:plateFragment,
      uniforms:{heights,castDir},transparent:true,depthWrite:false
    }));
    this.shadow.position.z=-1;
    this.textures=[];
    this.setTilt(0,0);
    // Decode alongside bowl geometry. This is linear data, not colour art.
    // RG in image space uses row zero as v=0 just like the DataTexture.
    new T.TextureLoader().load(new URL('./assets/fried.png',import.meta.url).href,map=>{
      map.flipY=false;
      map.colorSpace=T.NoColorSpace;
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.minFilter=T.LinearMipmapLinearFilter;
      map.magFilter=T.LinearFilter;
      map.generateMipmaps=true;
      map.needsUpdate=true;
      const old=uniforms.textureMap.value;
      uniforms.textureMap.value=map;
      old?.dispose();
      // The physics worker sleeps while the player is searching. Refresh
      // a stationary bowl once if the PNG arrived after its first frame.
      if(this.mesh&&!this.failed&&!canvas.hidden&&!gl.isContextLost())this.r.render(this.scene,this.camera);
    },undefined,()=>{ /* The generated local tile remains available offline. */ });
  }
  setTilt(x,y){
    // Rotate the fixed softbox and the eye into local bowl coordinates.
    const {sun,halfLight,castDir}=this.mat.uniforms;
    const m=Math.hypot(x,y),angle=m*.384;
    const c=Math.cos(angle),s=Math.sin(angle),dx=m?x/m:0,dy=m?y/m:0;
    const h=-.55*dx+.67*dy,shift=(c-1)*h-.92*s;
    const l=sun.value.set(-.55+shift*dx,.67+shift*dy,c*.92+s*h).normalize();
    halfLight.value.set(l.x-dx*s,l.y-dy*s,l.z+c).normalize();
    castDir.value.set(l.x,l.y).multiplyScalar(Math.min(2.4,1.06/l.z));
  }
  load(pieces,surface){
    for(const g of this.buffers||[])g.dispose();
    for(const t of this.textures)t.dispose();
    this.scene.clear();
    const n=pieces.length;
    const transforms=new T.DataTexture(new Float32Array(8*n),n,2,T.RGBAFormat,T.FloatType);
    const depth=new T.DataTexture(new Uint8Array(surface.size**2),surface.size,surface.size,T.RedFormat);
    depth.magFilter=depth.minFilter=T.LinearFilter;
    this.textures=[transforms,depth];
    this.mat.uniforms.bodies.value=transforms;this.mat.uniforms.heights.value=depth;
    this.buffers=[geometry(pieces,false,n,this.mobile),geometry(pieces,true,n,this.mobile)];
    this.mesh=new T.Mesh(this.buffers[0],this.mat);
    this.mesh.frustumCulled=false;this.scene.add(this.mesh,this.shadow);
    this.size=0;
  }
  draw(pieces,surface,moving,size){
    // Never delay the first draw, even when the baked map is unavailable.
    this.mat.uniforms.textureMap.value??=dust();
    if(size!==this.size){this.r.setSize(size,size,false);this.size=size}
    this.mat.uniforms.fast.value=moving?1:0;
    this.mesh.geometry=this.buffers[moving?1:0];
    const [transform,height]=this.textures;
    const tex=transform.image.data,stride=pieces.length*4;
    for(const p of pieces){
      const i=p.index*4;
      tex[i]=p.x;tex[i+1]=p.y;tex[i+2]=p.z;tex[i+3]=p.collected?-1:p.parallax;
      tex[stride+i]=p.rot.x;tex[stride+i+1]=p.rot.y;tex[stride+i+2]=p.rot.z;tex[stride+i+3]=p.rot.w;
    }
    transform.needsUpdate=true;
    const depth=height.image.data,top=surface.top;
    for(let i=0;i<depth.length;i++)depth[i]=Math.min(255,10.625*top[i]);
    height.needsUpdate=true;
    this.r.render(this.scene,this.camera);
    if(this.failed)throw Error('Shader compilation failed');
  }
}
export class Display {
  constructor(el){
    this.x=0;this.y=0;this.el=el;this.canvas=el.querySelector('.scene');
    this.mobile=matchMedia('(pointer: coarse)').matches||Math.min(innerWidth,innerHeight)<=540;
    this.width=el.clientWidth||Math.min(innerWidth,innerHeight);
    if(typeof ResizeObserver!=='undefined'){
      this.resize=new ResizeObserver(entries=>{this.width=entries[0].contentRect.width||this.width});
      this.resize.observe(el);
    }
    try{
      this.gpu=new GPU(this.canvas,this.mobile);
      this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.switchToCanvas();this.draw(false)});
    }catch{this.switchToCanvas()}
  }
  setTilt(x,y){
    this.x=x;this.y=y;
    this.gpu?.setTilt(x,y);
    this.gpu?.mat.uniforms.parallax.value.set(this.dx||0,this.dy||0);
    this.fallback?.setTilt(x,y);
  }
  resolution(moving,zoom){
    const mobile=this.mobile;
    // Use the plate's visual footprint. Coarse buckets prevent drawing-buffer
    // reallocation on every pinch event or browser toolbar resize.
    const pixels=this.width*Math.min(2.75,Math.max(mobile?1.55:1.9,devicePixelRatio||1));
    const limit=moving?(mobile?768:960):(mobile?1344:1792);
    const factor=moving ? (mobile ? .57 : .54) : 1.08;
    const step=moving?128:192;
    const min=moving?(mobile?448:576):(mobile?704:1024);
    return Math.max(min,Math.min(limit,step*Math.round(pixels*zoom*factor/step)));
  }
  switchToCanvas(){
    this.gpu=null;
    this.canvas.hidden=true;
    const c=this.el.querySelector('.backup');c.hidden=false;c.width=c.height=Math.min(this.mobile?960:1200,this.resolution(false,1));
    this.fallback=new Fallback(c);
  }
  setup(pieces,surface){this.pieces=pieces;this.surface=surface;this.gpu?.load(pieces,surface)}
  draw(moving,zoom=1){
    if(this.gpu)try{
      // An overloaded graphics driver can queue frames far behind a finger.
      // Use the already-computed analytic surface during motion if needed,
      // then always return to detailed WebGL on the settled frame.
      const time=performance.now(),elapsed=time-this.lastTime;
      if(moving&&this.wasMoving&&!document.hidden){
        this.slow=Math.max(0,(this.slow||0)+(elapsed>57?1:-.34));
      }
      this.lastTime=time;this.wasMoving=moving;
      if(moving&&this.slow>=4&&!this.low){
        const c=this.el.querySelector('.backup');c.width=c.height=this.surface.size;
        this.low=new Fallback(c);
      }
      if(this.low){
        this.low.canvas.hidden=!moving;this.canvas.hidden=moving;
        if(moving){
          this.low.setTilt(this.x,this.y);
          this.low.draw(this.pieces,true,this.surface);
          return;
        }
        this.low.refresh=true;
      }
      this.gpu.draw(this.pieces,this.surface,moving,this.resolution(moving,zoom));return;
    }catch{this.switchToCanvas()}
    this.fallback.draw(this.pieces,moving,this.surface);
  }
}
