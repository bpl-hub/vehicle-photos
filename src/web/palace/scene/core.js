/* วังจิ๋ว: ของกลาง — วัสดุ ลวดลาย ตัวรวมชิ้นงาน และหลังคาจีน */
import * as THREE from 'three';

export default function(O){
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const colCache={};
/* r128 ไม่แปลงสีให้เอง: เลขสีที่เขียนเป็น sRGB ต้องแปลงเป็น linear ก่อน */
const col=h=>colCache[h]||(colCache[h]=new THREE.Color(h).convertSRGBToLinear());
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};

function tex(w,h,draw,o){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;
  if(!(o&&o.linear))t.encoding=THREE.sRGBEncoding;return t;
}
/* ---------- ลวดลาย ---------- */
const T={};
T.tile=tex(64,64,g=>{
  const l=g.createLinearGradient(0,0,64,0);l.addColorStop(0,'#8f8f8f');l.addColorStop(.16,'#b5b5b5');l.addColorStop(.3,'#8a8a8a');l.addColorStop(.36,'#d0d0d0');l.addColorStop(.62,'#ffffff');l.addColorStop(.9,'#c4c4c4');l.addColorStop(1,'#8f8f8f');
  g.fillStyle=l;g.fillRect(0,0,64,64);g.fillStyle='rgba(40,20,0,.32)';g.fillRect(0,58,64,6);g.fillStyle='rgba(255,255,255,.35)';g.fillRect(20,52,40,5);});
T.tileB=tex(64,64,g=>{
  const l=g.createLinearGradient(0,0,64,0);l.addColorStop(0,'#222');l.addColorStop(.3,'#111');l.addColorStop(.36,'#666');l.addColorStop(.64,'#fff');l.addColorStop(.92,'#666');l.addColorStop(1,'#222');
  g.fillStyle=l;g.fillRect(0,0,64,64);g.fillStyle='rgba(0,0,0,.6)';g.fillRect(0,58,64,6);},{linear:1});
function lattice(g,x,y,w,h,line,back){
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.fillStyle=back;g.fillRect(x,y,w,h);g.strokeStyle=line;g.lineWidth=2.6;
  const s=15;for(let i=-h;i<w+h;i+=s){g.beginPath();g.moveTo(x+i,y);g.lineTo(x+i+h*.577,y+h);g.moveTo(x+i,y);g.lineTo(x+i-h*.577,y+h);g.stroke();}
  for(let i=0;i<h;i+=s*.866){g.beginPath();g.moveTo(x,y+i);g.lineTo(x+w,y+i);g.stroke();}g.restore();
}
function doorDraw(g,emis){
  g.fillStyle=emis?'#000':'#a5281c';g.fillRect(0,0,256,384);
  for(const x of [0,128]){
    if(!emis){g.fillStyle='#7c1610';g.fillRect(x,0,5,384);g.fillRect(x+123,0,5,384);g.fillStyle='#c23a28';g.fillRect(x+5,0,4,384);}
    lattice(g,x+18,22,92,210,emis?'#3a1200':'#d9a441',emis?'#ffb765':'#5a1a12');
    if(emis)continue;
    g.strokeStyle='#e3b04c';g.lineWidth=4;g.strokeRect(x+15,19,98,216);
    g.lineWidth=3;g.strokeRect(x+18,250,92,24);g.strokeRect(x+18,290,92,76);
    g.fillStyle='#e3b04c';g.beginPath();g.arc(x+64,328,17,0,7);g.fill();g.fillStyle='#a5281c';g.beginPath();g.arc(x+64,328,11,0,7);g.fill();g.fillStyle='#e3b04c';
    for(let a=0;a<6;a++){g.beginPath();g.arc(x+64+Math.cos(a*1.047)*7,328+Math.sin(a*1.047)*7,3,0,7);g.fill();}
    [[24,296],[104,296],[24,360],[104,360]].forEach(p=>{g.beginPath();g.arc(x+p[0],p[1],4,0,7);g.fill();});
  }
}
T.door=tex(256,384,g=>doorDraw(g,false));T.doorE=tex(256,384,g=>doorDraw(g,true));
T.beam=tex(256,64,g=>{
  g.fillStyle='#17606b';g.fillRect(0,0,256,64);
  const pan=(x,w,c)=>{g.fillStyle=c;g.beginPath();g.moveTo(x+14,8);g.lineTo(x+w-14,8);g.lineTo(x+w,32);g.lineTo(x+w-14,56);g.lineTo(x+14,56);g.lineTo(x,32);g.closePath();g.fill();g.strokeStyle='#f0c35a';g.lineWidth=3;g.stroke();};
  pan(8,112,'#1c3f94');pan(136,112,'#1a7a55');
  g.strokeStyle='#ffd878';g.lineWidth=4;g.lineCap='round';
  for(const x of [30,158]){g.beginPath();for(let i=0;i<=40;i++){const X=x+i*1.7,Y=32+Math.sin(i*.42)*10;i?g.lineTo(X,Y):g.moveTo(X,Y);}g.stroke();g.beginPath();g.arc(x+72,28,5,0,7);g.stroke();}
  g.fillStyle='#e8b64a';g.fillRect(0,0,256,4);g.fillRect(0,60,256,4);});
T.brick=tex(256,256,g=>{
  g.fillStyle='#b8b0a2';g.fillRect(0,0,256,256);
  for(let y=0;y<8;y++)for(let x=-1;x<5;x++){const v=Math.floor(168+rnd()*26);g.fillStyle=`rgb(${v+8},${v+1},${v-12})`;g.fillRect(x*64+(y%2)*32+1.5,y*32+1.5,61,29);g.fillStyle='rgba(255,255,255,.1)';g.fillRect(x*64+(y%2)*32+1.5,y*32+1.5,61,3);}});
T.slab=tex(128,128,g=>{g.fillStyle='#d9d0bd';g.fillRect(0,0,128,128);for(let y=0;y<2;y++)for(let x=0;x<2;x++){const v=Math.floor(206+rnd()*20);g.fillStyle=`rgb(${v+10},${v+3},${v-14})`;g.fillRect(x*64+2,y*64+2,60,60);}});
T.floor=tex(256,256,g=>{for(let y=0;y<4;y++)for(let x=0;x<4;x++){const v=rnd()*14;g.fillStyle=`rgb(${Math.floor(120+v)},${Math.floor(86+v)},${Math.floor(62+v)})`;g.fillRect(x*64,y*64,64,64);g.strokeStyle='rgba(50,28,16,.55)';g.lineWidth=2;g.strokeRect(x*64,y*64,64,64);g.strokeStyle='rgba(255,225,180,.10)';g.strokeRect(x*64+3,y*64+3,58,58);}});
T.grass=tex(256,256,g=>{g.fillStyle='#8fbf6a';g.fillRect(0,0,256,256);for(let i=0;i<1500;i++){g.fillStyle=['rgba(120,175,85,.5)','rgba(165,205,120,.45)','rgba(105,160,80,.4)'][i%3];g.fillRect(rnd()*256,rnd()*256,2+rnd()*3,2+rnd()*5);}});
T.water=tex(256,256,g=>{g.fillStyle='#808080';g.fillRect(0,0,256,256);for(let i=0;i<120;i++){g.strokeStyle=i%2?'rgba(255,255,255,.22)':'rgba(0,0,0,.2)';g.lineWidth=2+rnd()*3;const x=rnd()*256,y=rnd()*256,l=20+rnd()*50;for(const d of [-256,0,256]){g.beginPath();g.moveTo(x+d,y);g.quadraticCurveTo(x+d+l/2,y+8,x+d+l,y);g.stroke();}}},{linear:1});
T.carve=tex(128,256,g=>{g.fillStyle='#e6dcc8';g.fillRect(0,0,128,256);g.strokeStyle='#b9a98c';g.lineWidth=5;g.strokeRect(8,8,112,240);g.lineCap='round';g.beginPath();for(let i=0;i<=80;i++){const X=64+Math.sin(i*.22)*30,Y=30+i*2.4;i?g.lineTo(X,Y):g.moveTo(X,Y);}g.lineWidth=11;g.stroke();g.strokeStyle='#f7f0e2';g.lineWidth=4;g.stroke();g.strokeStyle='#c3b498';g.lineWidth=3;for(let i=0;i<16;i++){g.beginPath();g.arc(22+(i*37)%88,26+(i*53)%206,8,0,5);g.stroke();}});

/* แผ่นรวมภาพ: ภาพเขียน พรม ฉาก แผนที่ (4×3 ช่อง ช่องละ 256) */
const CELL={land:0,plum:1,dragon:2,map:3,rug:4,rugBlue:5,story:6,script:7,drawers:8,crane:9,bamboo:10,quilt:11};
T.art=tex(1024,768,g=>{
  const at=(n,f)=>{g.save();g.translate((n%4)*256,Math.floor(n/4)*256);g.beginPath();g.rect(0,0,256,256);g.clip();f();g.restore();};
  const paper=c=>{g.fillStyle=c||'#f3e7c9';g.fillRect(0,0,256,256);};
  at(0,()=>{paper('#efe3c4');const sk=g.createLinearGradient(0,0,0,256);sk.addColorStop(0,'#f6d9a8');sk.addColorStop(1,'#e9efe0');g.fillStyle=sk;g.fillRect(0,0,256,256);g.fillStyle='#d9503a';g.beginPath();g.arc(190,56,20,0,7);g.fill();
    [['#a9c2b8',120],['#6f9c92',150],['#3f7a72',185]].forEach(([c,y],k)=>{g.fillStyle=c;g.beginPath();g.moveTo(0,256);for(let x=0;x<=256;x+=8)g.lineTo(x,y-Math.abs(Math.sin(x*.021+k*1.7))*60*(1-k*.2)-Math.sin(x*.07+k)*8);g.lineTo(256,256);g.fill();});
    g.fillStyle='rgba(255,255,255,.6)';for(let i=0;i<4;i++){g.beginPath();g.ellipse(40+i*62,150+i%2*18,44,7,0,0,7);g.fill();}g.fillStyle='#5a3a24';g.beginPath();g.moveTo(60,216);g.quadraticCurveTo(82,230,104,216);g.lineTo(98,228);g.lineTo(66,228);g.fill();});
  at(1,()=>{paper();g.strokeStyle='#4a3428';g.lineCap='round';g.lineWidth=11;g.beginPath();g.moveTo(20,250);g.quadraticCurveTo(80,170,120,120);g.quadraticCurveTo(160,80,230,50);g.stroke();g.lineWidth=5;g.beginPath();g.moveTo(110,130);g.lineTo(70,60);g.moveTo(150,92);g.lineTo(190,130);g.stroke();
    [[70,60],[92,96],[120,120],[190,130],[230,50],[176,72],[60,190],[206,96],[84,40]].forEach(p=>{g.fillStyle='#e35d7f';for(let a=0;a<5;a++){g.beginPath();g.arc(p[0]+Math.cos(a*1.257)*9,p[1]+Math.sin(a*1.257)*9,7,0,7);g.fill();}g.fillStyle='#ffe08a';g.beginPath();g.arc(p[0],p[1],4,0,7);g.fill();});});
  at(2,()=>{const l=g.createLinearGradient(0,0,0,256);l.addColorStop(0,'#c4861f');l.addColorStop(1,'#8f5510');g.fillStyle=l;g.fillRect(0,0,256,256);g.lineCap='round';
    const path=()=>{g.beginPath();for(let i=0;i<=90;i++){const a=i*.115,X=128+Math.cos(a)*(26+i*.86),Y=128+Math.sin(a)*(24+i*.82);i?g.lineTo(X,Y):g.moveTo(X,Y);}};
    g.strokeStyle='#6b3a08';g.lineWidth=24;path();g.stroke();g.strokeStyle='#ffd873';g.lineWidth=17;path();g.stroke();g.strokeStyle='#e0a030';g.lineWidth=3;g.setLineDash([3,7]);path();g.stroke();g.setLineDash([]);
    g.fillStyle='#e2442f';g.beginPath();g.arc(128,128,13,0,7);g.fill();g.fillStyle='#ffe9a8';[[34,34],[222,34],[34,222],[222,222]].forEach(p=>{for(let k=0;k<3;k++){g.beginPath();g.arc(p[0]+k*9-9,p[1]+(k%2)*7,8,0,7);g.fill();}});g.strokeStyle='#ffe08a';g.lineWidth=8;g.strokeRect(6,6,244,244);});
  at(3,()=>{paper('#ecd9ae');g.fillStyle='#a9c98f';g.beginPath();g.moveTo(30,60);g.quadraticCurveTo(110,20,210,50);g.quadraticCurveTo(240,130,200,210);g.quadraticCurveTo(110,240,50,190);g.fill();g.strokeStyle='#4f8fb0';g.lineWidth=7;g.beginPath();g.moveTo(20,120);g.bezierCurveTo(90,80,130,180,240,140);g.stroke();g.strokeStyle='#c0392b';g.lineWidth=3;g.setLineDash([7,6]);g.beginPath();g.moveTo(70,170);g.lineTo(120,100);g.lineTo(180,90);g.stroke();g.setLineDash([]);g.fillStyle='#c0392b';[[70,170],[120,100],[180,90]].forEach(p=>{g.beginPath();g.arc(p[0],p[1],7,0,7);g.fill();});g.strokeStyle='#7a4a22';g.lineWidth=8;g.strokeRect(4,4,248,248);});
  const rug=(a,b,c)=>{g.fillStyle=a;g.fillRect(0,0,256,256);g.strokeStyle=b;g.lineWidth=9;g.strokeRect(9,9,238,238);g.lineWidth=3;g.strokeRect(24,24,208,208);g.strokeStyle=c;g.lineWidth=4;g.beginPath();g.arc(128,128,54,0,7);g.stroke();g.beginPath();g.arc(128,128,40,0,7);g.stroke();for(let i=0;i<8;i++){const A=i*.785;g.beginPath();g.arc(128+Math.cos(A)*26,128+Math.sin(A)*26,11,0,7);g.stroke();}[[52,52],[204,52],[52,204],[204,204]].forEach(p=>{g.beginPath();g.arc(p[0],p[1],15,0,5);g.stroke();g.beginPath();g.arc(p[0],p[1],6,0,7);g.stroke();});};
  at(4,()=>rug('#a8241c','#f0bf55','#f6d68a'));at(5,()=>rug('#22507f','#ecd9a6','#9cc6de'));
  at(6,()=>{paper('#fbf5e6');for(let k=0;k<6;k++){const x=10+(k%3)*82,y=14+Math.floor(k/3)*120;g.strokeStyle='#5a3a24';g.lineWidth=3;g.strokeRect(x,y,72,84);const X=x+36,Y=y+52+(k%2?-9:0);g.fillStyle='#f0902f';g.beginPath();g.ellipse(X,Y,19,10,(k%3-1)*.2,0,7);g.fill();g.beginPath();g.arc(X+19,Y-9,9,0,7);g.fill();g.beginPath();g.moveTo(X+13,Y-15);g.lineTo(X+15,Y-24);g.lineTo(X+20,Y-16);g.fill();g.strokeStyle='#f0902f';g.lineWidth=5;g.lineCap='round';const s=Math.sin(k*1.1)*10;g.beginPath();g.moveTo(X-12,Y+6);g.lineTo(X-12-s,Y+20);g.moveTo(X+10,Y+6);g.lineTo(X+10+s,Y+20);g.moveTo(X-18,Y-2);g.quadraticCurveTo(X-32,Y-8,X-28,Y-20);g.stroke();g.fillStyle='#b33';g.fillRect(x+4,y+90,36,4);}});
  at(7,()=>{paper('#f8f0d8');g.fillStyle='#2a2420';for(let c=0;c<6;c++)for(let r=0;r<10;r++){const x=214-c*36,y=20+r*22;g.fillRect(x,y,14,2.6);g.fillRect(x+5,y-4,2.6,14);if((r+c)%2)g.fillRect(x+1,y+7,13,2.6);}g.fillStyle='#c9301f';g.fillRect(14,212,26,26);});
  at(8,()=>{g.fillStyle='#6d3a1d';g.fillRect(0,0,256,256);for(let y=0;y<6;y++)for(let x=0;x<6;x++){const X=x*42.6,Y=y*42.6;g.fillStyle=(x+y)%2?'#a4622f':'#9a5a2b';g.fillRect(X+2,Y+2,38.6,38.6);g.fillStyle='rgba(255,220,160,.22)';g.fillRect(X+2,Y+2,38.6,3);g.fillStyle='#f3e4bd';g.fillRect(X+11,Y+7,20,13);g.fillStyle='#3a2416';g.fillRect(X+15,Y+10,12,2);g.fillRect(X+15,Y+14,8,2);g.fillStyle='#f1c14d';g.beginPath();g.arc(X+21,Y+29,4,0,7);g.fill();}});
  at(9,()=>{paper('#dfe9e2');g.fillStyle='#e8b04a';g.beginPath();g.arc(128,96,56,0,7);g.fill();[[90,120,1],[170,160,-1]].forEach(([x,y,k])=>{g.fillStyle='#fff';g.beginPath();g.ellipse(x,y,38,14,-.3*k,0,7);g.fill();g.beginPath();g.moveTo(x-6*k,y);g.quadraticCurveTo(x-10*k,y-64,x-52*k,y-54);g.quadraticCurveTo(x-22*k,y-30,x+18*k,y);g.fill();g.fillStyle='#222';g.beginPath();g.ellipse(x-36*k,y+4,15,6,-.2*k,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=6;g.beginPath();g.moveTo(x+30*k,y-8);g.quadraticCurveTo(x+52*k,y-14,x+58*k,y-34);g.stroke();g.fillStyle='#d23';g.beginPath();g.arc(x+59*k,y-38,5,0,7);g.fill();});});
  at(10,()=>{paper('#eef0d8');for(let i=0;i<5;i++){const x=30+i*48;g.strokeStyle=i%2?'#5b9a55':'#3f7f48';g.lineWidth=9;for(let k=0;k<5;k++){g.beginPath();g.moveTo(x+k*2,250-k*54);g.lineTo(x+k*2+2,204-k*54);g.stroke();}g.fillStyle=i%2?'#6fae5e':'#4b8f52';for(let k=0;k<5;k++){g.beginPath();g.ellipse(x+20*(k%2?1:-1)+4,60+k*36,20,5,k%2?.6:-.6+3.1,0,7);g.fill();}}});
  at(11,()=>{g.fillStyle='#c5313c';g.fillRect(0,0,256,256);g.strokeStyle='#f3b9a0';g.lineWidth=2.5;for(let i=-256;i<256;i+=42){g.beginPath();g.moveTo(i,0);g.lineTo(i+256,256);g.moveTo(i+256,0);g.lineTo(i,256);g.stroke();}g.fillStyle='#ffd98a';for(let y=0;y<7;y++)for(let x=0;x<7;x++){g.beginPath();g.arc(x*42+(y%2)*21,y*42,4,0,7);g.fill();}});
});

/* ---------- วัสดุ (ทุกตัวใช้สีต่อจุด จึงรวมชิ้นงานได้) ---------- */
const S=(rough,metal,o)=>new THREE.MeshStandardMaterial(Object.assign({vertexColors:true,roughness:rough,metalness:metal},o||{}));
const M={
  solid:S(.72,0),gloss:S(.28,0),matte:S(.95,0),gold:S(.3,.72),
  roof:S(.34,.05,{map:T.tile,bumpMap:T.tileB,bumpScale:.12,side:THREE.DoubleSide}),
  door:S(.6,0,{map:T.door,emissive:new THREE.Color(1,1,1),emissiveMap:T.doorE,emissiveIntensity:.05}),
  beam:S(.6,.05,{map:T.beam,side:THREE.DoubleSide}),
  brick:S(.92,0,{map:T.brick}),slab:S(.85,0,{map:T.slab}),floor:S(.32,0,{map:T.floor}),grass:S(1,0,{map:T.grass}),carve:S(.7,0,{map:T.carve,bumpMap:T.carve,bumpScale:.1}),
  art:S(.8,0,{map:T.art,side:THREE.DoubleSide}),
  lantern:S(.5,0,{emissive:col(0xff5a1e),emissiveIntensity:.22}),
  fire:new THREE.MeshBasicMaterial({vertexColors:true}),
  water:new THREE.MeshStandardMaterial({color:col(0x4fb4c4),roughness:.12,metalness:.1,bumpMap:T.water,bumpScale:.18})
};
T.water.repeat.set(1,1);

/* ---------- ตัวรวมชิ้นงาน ---------- */
const obj=new THREE.Object3D(),v3=new THREE.Vector3(),v4=new THREE.Vector3();
/* ชิ้นเล็กกว่านี้ไม่ทอดเงา และไม่วาดตอนมองจากไกล */
const FINE=.4;O.parts=[];
class Part{
  /* plain = ตัวอาคารและกำแพง: ขอบมนเล็กจนมองไม่เห็น ใช้กล่องเรียบ (เบากว่า 9 เท่า) */
  constructor(plain){this.b=new Map();this.plain=plain;}
  add(geo,mat,color,x,y,z,rx,ry,rz,sx,sy,sz,ao){
    obj.position.set(x||0,y||0,z||0);obj.rotation.set(rx||0,ry||0,rz||0);obj.scale.set(sx||1,sy||sx||1,sz||sx||1);obj.updateMatrix();
    return this.addM(geo,mat,color,obj.matrix,ao);
  }
  /* กรอบย่อย: วางเฟอร์นิเจอร์ทั้งชิ้นด้วยพิกัดของมันเอง */
  at(x,y,z,ry,s){const q=Object.create(this),m=new THREE.Matrix4().makeRotationY(ry||0).setPosition(x,y,z);if(s)m.scale(v3.set(s,s,s));q.base=this.base?this.base.clone().multiply(m):m;return q;}
  addM(geo,mat,color,mtx,ao){
    if(this.base)mtx=this.base.clone().multiply(mtx);
    const g=geo.clone();g.applyMatrix4(mtx);const n=g.attributes.position.count,p=g.attributes.position,c=new Float32Array(n*3);
    g.computeBoundingBox();g.r=g.boundingBox.getSize(v4).length()/2;const y0=g.boundingBox.min.y,yh=Math.max(.001,g.boundingBox.max.y-y0);
    const k=ao!=null?ao:(mat==='solid'||mat==='matte'||mat==='gloss')?.2:0;
    for(let i=0;i<n;i++){const C=typeof color==='function'?color(v3.fromBufferAttribute(p,i)):col(color==null?0xffffff:color);const f=1-k*(1-Math.min(1,(p.getY(i)-y0)/yh*1.4));c[i*3]=C.r*f;c[i*3+1]=C.g*f;c[i*3+2]=C.b*f;}
    g.setAttribute('color',new THREE.BufferAttribute(c,3));
    if(!this.b.has(mat))this.b.set(mat,[]);this.b.get(mat).push(g);return this;
  }
  build(parent,o){
    o=o||{};const out=[];
    if(o.tile){/* แบ่งเป็นช่วงตามแกนยาว จะได้ไม่วาดส่วนที่อยู่นอกจอ */const all=this.b;[...Array(o.tile.n)].forEach((_,i)=>{const b=new Map();all.forEach((l,mat)=>{const q=l.filter(g=>{const z=(g.boundingBox.min.z+g.boundingBox.max.z)/2;return Math.max(0,Math.min(o.tile.n-1,Math.floor((z-o.tile.z0)/o.tile.size)))===i;});if(q.length)b.set(mat,q);});this.b=b;out.push(...this.build(parent,Object.assign({},o,{tile:null})));});this.b=new Map();return out;}
    this.b.forEach((list,mat)=>{
      list.sort((p,q)=>(q.r>=FINE)-(p.r>=FINE));let big=0,most=0;
      let n=0,m=0;list.forEach(g=>{n+=g.attributes.position.count;m+=g.index?g.index.count:g.attributes.position.count;});
      const P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2),C=new Float32Array(n*3),I=new Uint32Array(m);let a=0,b=0;
      list.forEach(g=>{const c=g.attributes.position.count;P.set(g.attributes.position.array,a*3);N.set(g.attributes.normal.array,a*3);if(g.attributes.uv)U.set(g.attributes.uv.array,a*2);C.set(g.attributes.color.array,a*3);
        if(g.index)for(let i=0;i<g.index.count;i++)I[b++]=g.index.getX(i)+a;else for(let i=0;i<c;i++)I[b++]=i+a;a+=c;if(g.r>=FINE)big=b;most=Math.max(most,g.r);});
      const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(P,3));G.setAttribute('normal',new THREE.BufferAttribute(N,3));G.setAttribute('uv',new THREE.BufferAttribute(U,2));G.setAttribute('color',new THREE.BufferAttribute(C,3));G.setIndex(new THREE.BufferAttribute(I,1));G.userData={big,tiny:most<1.6};O.parts.push(G);
      const me=new THREE.Mesh(G,typeof mat==='string'?M[mat]:mat);me.castShadow=o.cast!==false&&mat!=='brick'&&mat!=='slab'&&mat!=='grass'&&mat!=='floor';me.receiveShadow=o.receive!==false;parent.add(me);out.push(me);
    });
    this.b.clear();return out;
  }
  /* ทางลัดรูปทรง */
  box(w,h,d,mat,c,x,y,z,ry,r,rx,rz){if(r==null)r=.06;return this.add(rbox(w,h,d,this.plain&&r<=.1?0:r),mat,c,x,y,z,rx||0,ry||0,rz||0);}
  cyl(rt,rb,h,mat,c,x,y,z,seg,rx,ry,rz){return this.add(new THREE.CylinderGeometry(rt,rb,h,seg||14),mat,c,x,y,z,rx,ry,rz);}
  ball(r,mat,c,x,y,z,sx,sy,sz,seg){return this.add(new THREE.SphereGeometry(r,seg||14,Math.ceil((seg||14)*.7)),mat,c,x,y,z,0,0,0,sx,sy,sz);}
  lathe(pts,mat,c,x,y,z,s,seg){return this.add(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),seg||20),mat,c,x,y,z,0,0,0,s||1);}
  ring(r,t,mat,c,x,y,z,rx,ry,rz,arc){return this.add(new THREE.TorusGeometry(r,t,7,26,arc||Math.PI*2),mat,c,x,y,z,rx,ry,rz);}
  tube(pts,r,mat,c,seg){return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>V(p[0],p[1],p[2]))),seg||18,r,7,false),mat,c);}
  /* แผ่นภาพจากแผ่นรวม */
  art(name,w,h,x,y,z,rx,ry,rz){
    const g=new THREE.PlaneGeometry(w,h),n=CELL[name],u=g.attributes.uv;
    for(let i=0;i<u.count;i++)u.setXY(i,((n%4)+.012+u.getX(i)*.976)/4,1-(Math.floor(n/4)+1-.012-u.getY(i)*.976)/3);
    return this.add(g,'art',0xffffff,x,y,z,rx,ry,rz);
  }
}
/* กล่องลบมุม: มุมรับแสงทำให้ของดูจริง */
const rbCache={};
function rbox(w,h,d,r){
  r=Math.min(r,w*.45,h*.45,d*.45);if(r<.012)return new THREE.BoxGeometry(w,h,d);
  const key=[w,h,d,r].map(n=>n.toFixed(3)).join();if(rbCache[key])return rbCache[key];
  const g=new THREE.BoxGeometry(w,h,d,3,3,3),p=g.attributes.position,n=g.attributes.normal,H=[w/2,h/2,d/2];
  for(let i=0;i<p.count;i++){
    const a=[p.getX(i),p.getY(i),p.getZ(i)].map((q,k)=>Math.abs(q)<H[k]*.9?Math.sign(q)*(H[k]-r):Math.sign(q)*H[k]);
    const inn=a.map((q,k)=>Math.max(-(H[k]-r),Math.min(H[k]-r,q)));
    v3.set(a[0]-inn[0],a[1]-inn[1],a[2]-inn[2]).normalize();
    p.setXYZ(i,inn[0]+v3.x*r,inn[1]+v3.y*r,inn[2]+v3.z*r);n.setXYZ(i,v3.x,v3.y,v3.z);
  }
  return rbCache[key]=g;
}
const uvs=(g,sx,sy)=>{g=g.clone();const a=g.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*sx,a.getY(i)*sy);return g;};
/* พื้นราบ ลายซ้ำตามขนาดจริง */
function plane(part,mat,w,d,x,y,z,unit,c){part.add(uvs(new THREE.PlaneGeometry(w,d),w/unit,d/unit),mat,c==null?(mat==='slab'?0xd3c9b8:mat==='brick'?0xdcd4c8:0xffffff):c,x,y,z,-Math.PI/2,0,0);}

/* ---------- หลังคาโค้งแบบจีน ---------- */
const GOLDT=0xf3ab22;
function strip(part,mat,c,fn,nu,nv,uvf,m){
  const p=[],uv=[],ix=[];
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const P=fn(i/nu,j/nv);p.push(P.x,P.y,P.z);const U=uvf(i/nu,j/nv);uv.push(U[0],U[1]);}
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,d=a+nu+1,e=d+1;ix.push(a,b,e,a,e,d);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
  part.addM(g,mat,c,m,0);
}
function roof(part,o){
  const {x=0,y=0,z=0,w,d,topW=0,topD=0,h,lift=1,ry=0,c=GOLDT,drip=true,ridge=0xd98f1c}=o;
  const m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,y,z);
  const pt=(s,u,t)=>{
    const f=Math.pow(t,1.5),au=Math.abs(u),fl=1+.055*Math.pow(au,6)*(1-t);
    const hw=(w/2+(topW/2-w/2)*t)*fl,hd=(d/2+(topD/2-d/2)*t)*fl,yy=h*f+lift*Math.pow(au,4.5)*(1-t)*(1-t);
    return s===0?V(u*hw,yy,hd):s===1?V(hw,yy,-u*hd):s===2?V(-u*hw,yy,-hd):V(-hw,yy,u*hd);
  };
  const th=.34,big=Math.max(w,d)>9,NU=big?20:10,NT=big?8:5;
  for(let s=0;s<4;s++){
    const len=s%2?d:w,ld=Math.hypot(h,(s%2?w-topW:d-topD)/2);
    strip(part,'roof',c,(a,b)=>pt(s,a*2-1,b),NU,NT,(a,b)=>{const k=1-(1-(s%2?topD/d:topW/w))*b;return[(a-.5)*len*k/1.05,b*ld/1.3];},m);
    strip(part,'gloss',0xb8701a,(a,b)=>{const P=pt(s,a*2-1,0);P.y-=(1-b)*th;return P;},NU,1,(a,b)=>[a,b],m);
    const iw=w/2-(o.over||2.4),id=d/2-(o.over||2.4);
    strip(part,'solid',0x1f6a5c,(a,b)=>{const u=a*2-1,P=pt(s,u,0);P.y-=th;const Q=s===0?V(u*iw,-th+.5,id):s===1?V(iw,-th+.5,-u*id):s===2?V(-u*iw,-th+.5,-id):V(-iw,-th+.5,u*id);return P.lerp(Q,1-b);},NU,1,(a,b)=>[a,b],m);
    if(drip){const n=Math.floor(len/1.05);for(let i=0;i<n;i++){const u=((i+.5)/n)*2-1,P=pt(s,u,0),q=new THREE.Matrix4(),e=new THREE.Euler(Math.PI/2,s*Math.PI/2,0,'YXZ');q.makeRotationFromEuler(e).setPosition(P.x,P.y+.02,P.z);part.addM(dripG,'gloss',c,m.clone().multiply(q),0);}}
  }
  const R=Math.max(.17,Math.min(.34,Math.min(w,d)*.02));
  [[0,1],[0,-1],[2,1],[2,-1]].forEach(([s,u])=>{
    const cv=[];for(let i=0;i<=8;i++){const P=pt(s,u,i/8);P.y+=R*.7;cv.push(P);}
    part.addM(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cv),12,R,6,false),'gloss',ridge,m,0);
    const q=new THREE.Matrix4();
    if(big)for(let i=1;i<=4;i++){const P=pt(s,u,i*.055+.01);q.makeTranslation(P.x,P.y+R*2.3,P.z);part.addM(beastG,'gloss',c,m.clone().multiply(q),0);}
    const e=pt(s,u,0);q.makeTranslation(e.x,e.y+R*2.2,e.z);part.addM(new THREE.ConeGeometry(R*1.5,R*5,7),'gold',0xf9a820,m.clone().multiply(q),0);
  });
  if(topW>.1&&topD<.1)ridgeLine(part,m,topW,h,R,c,ridge);
  if(topW<.1&&topD<.1){const k=Math.max(.6,w*.045);part.addM(new THREE.LatheGeometry([[0,0],[k*1.2,0],[k*1.3,k*.4],[k*.6,k*.7],[k*1.05,k*1.5],[k*.8,k*2.2],[k*.2,k*2.6],[k*.12,k*3.6],[0,k*3.8]].map(p=>new THREE.Vector2(p[0],p[1])),16),'gold',0xf9a820,m.clone().multiply(new THREE.Matrix4().makeTranslation(0,h-.1,0)),0);}
}
const dripG=new THREE.CylinderGeometry(.26,.26,.5,7);
const beastG=new THREE.SphereGeometry(.2,6,5);beastG.scale(.8,1.4,.8);
function ridgeLine(part,m,topW,h,R,c,ridge){
  const at=(x,y,z)=>m.clone().multiply(new THREE.Matrix4().makeTranslation(x,y,z));
  part.addM(rbox(topW+R*2,R*3.6,R*2.6,R*.6),'gloss',ridge,at(0,h+R*1.2,0),0);
  part.addM(rbox(topW+R*3,R*.9,R*3.6,R*.4),'gloss',c,at(0,h+R*3.2,0),0);
  [-1,1].forEach(k=>{
    const cv=new THREE.CatmullRomCurve3([V(k*(topW/2+R),h,0),V(k*(topW/2+R*2),h+R*4,0),V(k*(topW/2-R),h+R*8,0),V(k*(topW/2-R*4),h+R*7.4,0),V(k*(topW/2-R*3.4),h+R*5.6,0)]);
    part.addM(new THREE.TubeGeometry(cv,14,R*1.15,7,false),'gloss',c,m,0);
    part.addM(new THREE.SphereGeometry(R*1.7,9,7),'gloss',c,at(k*(topW/2-R*.4),h+R*3,0),0);
  });
}
/* หลังคาหน้าจั่วผสมปั้นหยา (歇山) */
function gable(part,o){
  const {x=0,y=0,z=0,w,d,h,lift=1,ry=0,c=GOLDT}=o,m=new THREE.Matrix4().makeRotationY(ry).setPosition(x,y,z);
  const tw=w-d*.42,td=d*.56,h1=h*.42;
  roof(part,Object.assign({},o,{topW:tw,topD:td,h:h1,lift}));
  const hw=tw/2+.7,h2=h-h1,hd=td/2+.5;
  const prof=t=>h1-.25+(h2+.25)*Math.pow(t,1.2);
  [1,-1].forEach(k=>strip(part,'roof',c,(a,b)=>V(k*(a*2-1)*hw,prof(b),k*hd*(1-b)),12,6,(a,b)=>[(a-.5)*hw*2/1.05,b*Math.hypot(h2,hd)/1.3],m));
  [1,-1].forEach(k=>{
    const sh=new THREE.Shape();sh.moveTo(-hd+.4,h1-.3);sh.lineTo(hd-.4,h1-.3);for(let i=1;i<=6;i++)sh.lineTo((hd-.4)*(1-i/6),prof(i/6)-.12);for(let i=5;i>=0;i--)sh.lineTo(-(hd-.4)*(1-i/6),prof(i/6)-.12);
    const g=new THREE.ShapeGeometry(sh);part.addM(g,'solid',0xa52a1c,m.clone().multiply(new THREE.Matrix4().makeRotationY(k*Math.PI/2).setPosition(k*(hw-.5),0,0)),0);
    [1,-1].forEach(s=>{const cv=[];for(let i=0;i<=6;i++)cv.push(V(k*hw,prof(i/6)+.12,s*hd*(1-i/6)));part.addM(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cv),10,.22,6,false),'gloss',0xd98f1c,m,0);});
    part.addM(new THREE.SphereGeometry(.5,10,8),'gold',0xf9a820,m.clone().multiply(new THREE.Matrix4().makeTranslation(k*(hw-.35),h1+h2*.45,0)),0);
  });
  ridgeLine(part,m,hw*2-.6,h,.27,c,0xd98f1c);
}
/* รวมหลายชิ้นที่วัสดุเดียวกันเป็นชิ้นเดียว (ใช้ตอนอาคารปิดอยู่) */
function fuse(list,root){
  const inv=root.matrixWorld.clone().invert(),by=new Map(),out=[];
  list.forEach(o=>{if(!by.has(o.material))by.set(o.material,[]);by.get(o.material).push(o);});
  by.forEach((l,mat)=>{
    let n=0,m=0;l.forEach(o=>{n+=o.geometry.attributes.position.count;m+=o.geometry.index.count;});
    const A={position:3,normal:3,uv:2,color:3},G=new THREE.BufferGeometry(),I=new Uint32Array(m),D={};for(const k in A)D[k]=new Float32Array(n*A[k]);
    let a=0;const base=l.map(o=>{const g=o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld)),r=a;for(const k in A)D[k].set(g.attributes[k].array,a*A[k]);a+=g.attributes.position.count;return r;});
    let b=0,big=0;[0,1].forEach(fine=>{l.forEach((o,i)=>{const ix=o.geometry.index.array,k=o.geometry.userData.big;for(let j=fine?k:0;j<(fine?ix.length:k);j++)I[b++]=ix[j]+base[i];});if(!fine)big=b;});
    for(const k in A)G.setAttribute(k,new THREE.BufferAttribute(D[k],A[k]));G.setIndex(new THREE.BufferAttribute(I,1));G.userData.big=big;O.parts.push(G);
    const me=new THREE.Mesh(G,mat);me.castShadow=l.some(o=>o.castShadow);me.receiveShadow=true;root.add(me);out.push(me);
  });
  return out;
}
/* รายละเอียดเล็ก ๆ: เปิดหรือปิดทั้งฉาก · tiny = ไม่เอาตัวละครและของชิ้นเล็กเลย (เงาตอนมองไกล) */
O.detail=(on,tiny)=>O.parts.forEach(G=>G.setDrawRange(0,on?Infinity:tiny&&G.userData.tiny?0:G.userData.big));
Object.assign(O,{fuse,V,col,rnd,tex,T,M,Part,rbox,uvs,plane,roof,gable,GOLDT});
}
