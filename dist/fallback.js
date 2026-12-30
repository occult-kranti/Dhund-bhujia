// Analytic capsule rasterizer for devices without a usable WebGL context.
// Its visible surface matches the per-segment height test used by picking.
// The grain follows each strand's local coordinates as the plate moves.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function buffers(canvas, size) {
  const ctx = canvas.getContext('2d', { alpha: true });
  return {
    ctx, size, image: ctx.createImageData(size, size),
    height: new Float32Array(size*size),
    grain: new Int32Array(size*size),
    light: new Float32Array(size*size)
  };
}

// A deterministic tile of toasted pores, flecks of chili, and salt.
// Pores cover adjacent grains, while bright crystals are mostly single pixels.
function seasoning() {
  let seed = 731;
  const rand = () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  };
  const grain = new Float32Array(65536), flecks = new Uint8Array(65536);
  for (let i=0; i<grain.length; ++i) grain[i] = (rand()+rand()-1)*.166;
  for (let i=0; i<3000; ++i) {
    const k = rand()*65536 | 0, radius=1+rand()**2*3.45;
    const amount = rand()<.52 ? .082+rand()*.092 : -.145-rand()*.154;
    for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){
      const d=(x*x+y*y)/(radius*radius);
      if(d<1)grain[(k+x+y*256)&65535]+=amount*(1-d)*(1-1.88*d);
    }
  }
  for(let n=0;n<1030;n++){
    const k=rand()*65536|0,t=rand(),kind=t<.30?1:t<.88?2:3;
    const stride=rand()<.5?1:256;
    flecks[k]=kind;
    if(rand()<.47||kind===3)flecks[(k+stride)&65535]=kind;
    if(rand()<.25)flecks[(k+257)&65535]=kind;
  }
  return {grain, flecks};
}

function drawBody(layer, piece, sun) {
  const {size, height, grain, light} = layer;
  const scale = size*.01, mid = size*.5-.5;
  const r = piece.radius * scale, rr = r*r, ir = 1/r;
  const line = piece.line, texel = Math.min(11.5,12/piece.radius)/scale;
  const brightness=piece.brightness??(piece.kind==='target' ? .75 : 1);
  const toast = (Math.round(piece.toast*255)<<16) | (Math.round(brightness*255)<<24);
  let s = piece.seed & 65535;
  for (let i=1; i<line.length; ++i) {
    const a = line[i-1], b = line[i];
    const x = a.x*scale+mid, y = mid-a.y*scale, z = a.z*scale;
    const dx=(b.x-a.x)*scale, dy=(a.y-b.y)*scale, dz=(b.z-a.z)*scale;
    const inv = 1/(dx*dx + dy*dy + 1e-7), unit = Math.sqrt(inv);
    const length = Math.sqrt(dx*dx+dy*dy+dz*dz)*texel;
    const tx = dx*unit*texel, ty = dy*unit*texel;
    const x0 = Math.max(0, Math.ceil(x+Math.min(0,dx)-r));
    const x1 = Math.min(size-1, Math.floor(x+Math.max(0,dx)+r));
    const y0 = Math.max(0, Math.ceil(y+Math.min(0,dy)-r));
    const y1 = Math.min(size-1, Math.floor(y+Math.max(0,dy)+r));
    const peak = z+Math.max(dz,0)+r;
    // Squeezed dough varies in gauge. A broken end is flatter and rougher
    // than a hemisphere, particularly visible in the enlarged clue.
    const start=i===1,end=i===line.length-1;
    const w0=.93+.056*Math.sin(piece.seed+(i-1)*2.25);
    const dw=.93+.056*Math.sin(piece.seed+i*2.25)-w0;
    for (let row=y0; row<=y1; ++row) {
      const v = row-y, ydot = v*dy;
      let k = row*size+x0;
      for (let col=x0; col<=x1; ++col, ++k) {
        if (height[k]>=peak) continue;
        const u = col-x, t = Math.min(1,Math.max(0,(u*dx+ydot)*inv));
        const rx = u-t*dx, ry = v-t*dy;
        let d = rr*(w0+t*dw)-rx*rx-ry*ry;
        if (d<=0) continue;
        if((start&&t===0)||(end&&t===1)){
          const excess=(rx*dx+ry*dy)*unit;
          d-=excess*excess*4.4;
        }
        const across = (ry*tx-rx*ty+32)|0;
        const along = (s+t*length+rx*tx+ry*ty+32)|0;
        const id=(along+(across<<8))&65535;
        d+=rr*clamp(spice.grain[id]*.46,-.125,.07);
        if (d<=0) continue;
        const rz = Math.sqrt(d), h = z+t*dz+rz;
        if (h <= height[k]) continue;
        height[k] = h;
        grain[k] = toast | id;
        // Broad softbox to upper left. Use a compressed half-vector specular lobe.
        const nl = (sun.z*rz+sun.x*rx-sun.y*ry)*ir;
        const nh = .54*(nl+rz*ir);
        const q = nh*nh, q4=q*q, q8=q4*q4;
        light[k] = .52+.34*nl+.16*rz*ir+.092*q8*q8*q8;
      }
    }
    s += length;
  }
}

// Match the Three.js palette for the reference sample and software renderer.
function colour(pixels,j,a,l,toast,brightness,fleck){
  const salt=fleck===1;
  const red=fleck===3 ? .3 : fleck===2 ? .63 : 1;
  const green=fleck===3 ? .43 : fleck===2 ? .38 : 1;
  const blue=fleck>=2 ? .15 : 1;
  const r=6+(.16+.84*a)*((308-31*toast)*l*red+(salt?22:0));
  const g=2+a*((238-47*toast)*l*(.43+.62*l)*green+(salt?34:0));
  const b=a*a*((90-50*toast)*l*l*blue+(salt?60:0));
  const roast=1-brightness;
  pixels[j]=Math.min(255,r)*brightness;
  pixels[j+1]=Math.min(255,g)*brightness*(1-.98*roast);
  pixels[j+2]=Math.min(255,b)*brightness*(1-1.22*roast);
  pixels[j+3]=255;
}
function shade(layer, spice) {
  const {size, image, height, grain, light, ctx} = layer;
  const pixels = image.data, scale = size*.01;
  const n1 = Math.round(scale*.21)*(size+1);
  const n2 = Math.round(scale*.48)*size+Math.round(scale*.41);
  const n3 = Math.round(scale*.92)*size+Math.round(scale*.72);
  const fall = .34/scale, detail = Math.min(1,scale*0.095);
  for (let k=n3, j=n3*4; k<height.length-n3; ++k, j+=4) {
    const z = height[k];
    if (z===0) {
      // Contact shade on the brass. Leave the rest fully transparent.
      pixels[j]=66; pixels[j+1]=17; pixels[j+2]=0;
      pixels[j+3]=(height[k-n1]>0?54:0)+(height[k-n2]>0?38:0)+(height[k-n3]>0?21:0);
      continue;
    }
    const tag=grain[k], toast=((tag>>>16)&255)/255, pore=spice.grain[tag&65535];
    // A short screen-space ray softens shadows at the edges of other strands.
    const near=clamp((height[k-n1]-z)*fall-.1,0,1);
    const mid=clamp((height[k-n2]-z)*fall-.19,0,1);
    const far=clamp((height[k-n3]-z)*fall-.37,0,1);
    const ao=clamp((height[k+n2]-z)*fall-.25,0,1);
    const ambient=.73+.27*Math.min(1,z/(scale*8));
    const a=ambient*(1-.17*near-.18*mid-.14*far-.12*ao);
    const l=clamp(light[k]+pore*detail,.22,1.19);
    colour(pixels,j,a,l,toast,(tag>>>24)/255,spice.flecks[tag&65535]);
  }
  ctx.putImageData(image,0,0);
}

// During motion, use the same visibility buffer as picking. Reconstruct a
// surface normal only from texels on the same strand to preserve crisp edges.
// The surface is +Y up while ImageData is +Y down.
function movingFrame(image, surface, pieces, spice, sun, refresh){
  const {size,top,owner}=surface, pixels=image.data;
  const scale=size*.01;
  const near=Math.max(1,Math.round(scale*.28))*(size-1);
  const mid=Math.round(scale*.56)*size-Math.round(scale*.42);
  const far=Math.round(scale*1.05)*size-Math.round(scale*.84);
  const detail=Math.min(.68,scale*.097);
  // The rim is at 43.45 units. Keep an invisible margin so all shadow
  // and gradient samples are in bounds, including mobile low resolutions.
  const margin=Math.floor(size*.035),end=size-margin;
  const spread=Math.ceil(scale*1.08);
  const {dirtyL,dirtyR}=surface;
  for(let y=margin;y<end;y++){
    const row=size-y-1;
    // Expand dirty spans by the shadow kernel, including both banks when
    // sifting. A new sun angle invalidates the whole shaded image.
    let start=margin,stop=end;
    if(!refresh&&dirtyL&&dirtyR){
      let low=size,high=-1;
      for(let n=row-spread;n<=row+spread;n++){
        low=Math.min(low,dirtyL[n]);high=Math.max(high,dirtyR[n]);
      }
      if(high<low)continue;
      start=Math.max(margin,low-spread);
      stop=Math.min(end,high+spread+1);
    }
    let i=row*size+start;
    for(let x=start,j=(y*size+start)*4;x<stop;x++,j+=4,i++){
      const id=owner[i],h=top[i];
      if(id<0||h<=0){
        pixels[j]=66;pixels[j+1]=17;pixels[j+2]=0;
        pixels[j+3]=(top[i+near]>0?54:0)+(top[i+mid]>0?38:0)+(top[i+far]>0?21:0);
        continue;
      }
      const p=pieces[id];
      const right=owner[i+1]===id,left=owner[i-1]===id;
      const up=owner[i+size]===id,down=owner[i-size]===id;
      const dx=((left?top[i-1]:h)-(right?top[i+1]:h))*(left&&right ? .5 : 1)*scale;
      const dy=((down?top[i-size]:h)-(up?top[i+size]:h))*(down&&up ? .5 : 1)*scale;
      const nz=1/Math.sqrt(1+dx*dx+dy*dy);
      const nl=(dx*sun.x+dy*sun.y+sun.z)*nz;
      const nh=.54*(nl+nz),q=nh*nh,q4=q*q,q8=q4*q4;
      const a=(.73+.27*Math.min(1,h*.125))*
        (1-.17*clamp((top[i+near]-h)*.34-.1,0,1)
           -.18*clamp((top[i+mid]-h)*.34-.19,0,1)
           -.14*clamp((top[i+far]-h)*.34-.37,0,1)
           -.12*clamp((top[i-mid]-h)*.34-.25,0,1));
      const tag=(p.seed+Math.floor(x-p.x*scale)+(Math.floor(y+p.y*scale)<<8))&65535;
      const l=clamp(.52+.34*nl+.16*nz+.092*q8*q8*q8+spice.grain[tag]*detail,.22,1.19);
      const brightness=p.brightness??(p.kind==='target' ? .75 : 1);
      colour(pixels,j,a,l,p.toast,brightness,spice.flecks[tag&65535]);
    }
  }
}
const spice=seasoning();
export class Fallback {
  constructor(canvas) {
    this.canvas=canvas;
    this.full=buffers(canvas,canvas.width);
    this.sun={x:-.44,y:.53,z:.72};
  }
  setTilt(x,y){
    const m=Math.hypot(x,y),c=Math.cos(m*.384),s=Math.sin(m*.384);
    const dx=m?x/m:0,dy=m?y/m:0;
    const h=-.44*dx+.53*dy,delta=(c-1)*h-.72*s;
    if(this.sun.x!==-.44+dx*delta||this.sun.y!==.53+dy*delta)this.refresh=true;
    this.sun.x=-.44+dx*delta;
    this.sun.y=.53+dy*delta;
    this.sun.z=.72*c+s*h;
  }
  draw(pieces,moving=false,surface=null){
    const {ctx,size}=this.full,c=this.canvas;
    if(moving&&surface){
      if(c.width!==surface.size)c.width=c.height=surface.size;
      if(this.fast?.width!==surface.size){
        this.fast=ctx.createImageData(surface.size,surface.size);this.refresh=true;
      }
      movingFrame(this.fast,surface,pieces,spice,this.sun,this.refresh);
      this.refresh=false;
      ctx.putImageData(this.fast,0,0);
      return;
    }
    this.refresh=true;
    if(c.width!==size)c.width=c.height=size;
    this.full.height.fill(0);
    // Front to back reduces work in the dense lower layers.
    const visible=pieces.filter(p=>!p.collected).sort((a,b)=>b.z-a.z);
    for(const piece of visible)drawBody(this.full,piece,this.sun);
    shade(this.full,spice);
  }
}
