import {random} from './rounds.js';
// Printed and scuffed teal tabletop, rings of hand-painted rangoli.
export function table(){
 const rand=random(3795),c=document.querySelector('#grain'),r=document.querySelector('#rangoli');
 const g=c.getContext('2d'),s=r.getContext('2d');
 const mobile=matchMedia('(pointer: coarse)').matches||Math.min(innerWidth,innerHeight)<550;
 const detail=mobile ? .6 : 1;
 c.width=1500*detail;c.height=1100*detail;g.scale(detail,detail);
 const layer=document.createElement('canvas');
 for(const [n,alpha] of [[12,.28],[48,.15],[143,.14],[461,.18],[1220,.37],[1760,.3]]){
   layer.width=Math.ceil(n*detail);layer.height=Math.ceil(n*.75*detail);
   const t=layer.getContext('2d'),im=t.createImageData(layer.width,layer.height);
   for(let i=0;i<im.data.length;i+=4){
     const a=rand()*255;
     im.data[i]=im.data[i+1]=im.data[i+2]=a;im.data[i+3]=255;
   }
   t.putImageData(im,0,0);g.globalAlpha=alpha;g.drawImage(layer,0,0,1500,1100);
 }
 g.globalAlpha=.3;
 for(let j=0;j<18000;j++){
   g.fillStyle=rand()>.43?'#fffce4':'#000';
   g.beginPath();g.arc(rand()*1500,rand()*1100,rand()**4*1.8,0,Math.PI*2);g.fill();
 }
 layer.width=layer.height=1;
 r.width=r.height=1500*detail;s.scale(detail,detail);s.translate(750,750);
 s.strokeStyle=s.fillStyle='#ffebbb';s.lineWidth=2.1;
 // A few grains of seasoning on the table. The playable food is in the bowl.
 const specks=document.querySelector('#spice');
 const scatter=()=>{
   const w=innerWidth,h=innerHeight,px=Math.min(mobile?1.25:1.65,devicePixelRatio);
   const paper=specks.getContext('2d');
   specks.width=w*px;specks.height=h*px;paper.scale(px,px);
   const rng=random(10813);
   for(const [x,y] of [[.105,.86],[.91,.82],[.061,.27],[.965,.23],[.275,.045]]){
     for(let i=0;i<230;i++){
       const a=rng()*Math.PI*2,d=Math.pow(rng(),1.5)*Math.min(h,w)*.141;
       const g=(.09+rng()**4*2.5)*Math.min(1.1,w/840+.33);
       paper.save();paper.translate(x*w+d*Math.cos(a),y*h+d*Math.sin(a)*.78);
       paper.rotate(rng()*6.28);
       if(g>1){paper.shadowBlur=1.8;paper.shadowOffsetY=1.3;paper.shadowColor='#120a07bb'}
       paper.fillStyle=['#86310d','#e58b22','#f7c554','#cc4d10','#ae2614'][i%5];
       paper.fillRect(-g*.44,-g*.33,g*.83,g*1.34);
       paper.shadowColor='transparent';paper.fillStyle='#ffe49b99';paper.fillRect(-g*.3,0,g*.39,g*.4);
       paper.restore();
     }
   }
 };
 let resize;scatter();window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(scatter,160)});
 const ring=(x,y,d,fill=false)=>{s.beginPath();s.arc(x,y,d,0,2*Math.PI);fill?s.fill():s.stroke()};
 for(let a of [495,516,529,564,573,603,610])ring(0,0,a);
 for(let i=0;i<120;i++){ring(0,586,7,true);s.rotate(Math.PI/60)}
 for(let i=0;i<40;i++){
   s.beginPath();s.arc(0,568,40,Math.PI,Math.PI*2);s.stroke();
   for(let k=0;k<2;k++){
     s.beginPath();s.moveTo(0,610+k*12);
     s.bezierCurveTo(-75+k*24,630,-15,694-k*18,0,701-k*20);
     s.bezierCurveTo(15,694-k*18,75-k*24,630,0,610+k*12);s.stroke();
   }
   s.beginPath();s.ellipse(0,648,5,14,0,0,7);s.fill();
   ring(0,715,4,true);
   s.rotate(Math.PI/40);
   for(let j=0;j<3;j++)ring(0,623+j*16,6-j*1.5,true);
   s.rotate(Math.PI/40);
 }
}
