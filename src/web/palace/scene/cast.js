/* วังจิ๋ว: เทพจีน 10 องค์ กับสัตว์เทพประจำองค์ (ออกแบบเองจากคติดั้งเดิม) */
import * as THREE from 'three';

export default function(O){
const {V,col,rnd,M,Part,C}=O,PI=Math.PI,sin=Math.sin,cos=Math.cos;
/* ---------- วัสดุพลิ้ว: หางมังกร หางหงส์ ชายผ้า ---------- */
const uT={value:0};O.uT=uT;
const wavy=m=>{const c=m.clone();c.onBeforeCompile=s=>{s.uniforms.uT=uT;s.vertexShader='uniform float uT;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat wa=clamp((-position.z-.7)*.2,0.,.85);transformed.x+=sin(position.z*1.25+uT*3.2)*wa;transformed.y+=cos(position.z*1.05+uT*2.6)*wa*.55;');};return c;};
M.glossW=wavy(M.gloss);M.goldW=wavy(M.gold);M.matteW=wavy(M.matte);
/* ผิว: มีแสงขอบอุ่น ๆ แบบตุ๊กตาไวนิล */
const rim=(m,c,p)=>{m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat rf=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.6);totalEmissiveRadiance+=vec3('+c+')*rf*'+p+';');};return m;};
M.skin=rim(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.52}),'1.,.42,.28','.16');
M.fur=rim(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62}),'1.,.85,.7','.12');
M.glow=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.92});

/* ---------- ใบหน้า (วาดบนแผ่นโค้งแนบหัว) ---------- */
const HX=.985,HY=.89,HZ=.9;
function faceTex(f,state){
  const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d'),k=244,X=a=>256+a*k,Y=b=>256+b*k;
  if(f.blush!==0)[-1,1].forEach(s=>{const r=g.createRadialGradient(X(s*.66),Y(.24),2,X(s*.66),Y(.24),52);r.addColorStop(0,f.blushC||'rgba(255,96,96,.5)');r.addColorStop(1,'rgba(255,120,110,0)');g.fillStyle=r;g.fillRect(0,0,512,512);});
  if(f.mark)f.mark(g,X,Y);
  g.lineCap='round';g.lineJoin='round';
  [-1,1].forEach(s=>{
    const x=X(s*(f.gap||.37)),y=Y(f.ey||.02),w=f.ew||33,h=f.eh||42;
    if(state==='blink'||f.eye==='calm'||state==='happy'){g.strokeStyle='#2a1712';g.lineWidth=9;g.beginPath();if(state==='happy')g.arc(x,y+14,30,PI*1.15,PI*1.85);else g.arc(x,y-12,31,PI*.18,PI*.82);g.stroke();if(f.lash){g.lineWidth=5;g.beginPath();g.moveTo(x+s*27,y+(state==='happy'?2:8));g.lineTo(x+s*42,y+(state==='happy'?-6:4));g.stroke();}}
    else{
      const G=g.createLinearGradient(0,y-h,0,y+h);G.addColorStop(0,'#1c0f0c');G.addColorStop(.5,'#2e1a14');G.addColorStop(1,f.iris||'#7a4424');
      g.fillStyle='#160b08';g.beginPath();g.ellipse(x,y,w+3,h+3,0,0,7);g.fill();g.fillStyle=G;g.beginPath();g.ellipse(x,y,w,h,0,0,7);g.fill();
      g.fillStyle='rgba(255,200,130,.32)';g.beginPath();g.ellipse(x,y+h*.52,w*.6,h*.32,0,0,7);g.fill();g.fillStyle='#0c0605';g.beginPath();g.ellipse(x,y+2,w*.45,h*.48,0,0,7);g.fill();
      g.fillStyle='#fff';g.beginPath();g.ellipse(x-10,y-h*.42,11.5,14,-.3,0,7);g.fill();g.beginPath();g.arc(x+11,y+h*.38,5.5,0,7);g.fill();
      if(f.lash){g.strokeStyle='#1c0f0c';g.lineWidth=8;g.beginPath();g.ellipse(x,y,w+4,h+4,0,PI*1.12,PI*1.88);g.stroke();g.lineWidth=6;g.beginPath();g.moveTo(x+s*(w-2),y-h*.52);g.lineTo(x+s*(w+17),y-h*.82);g.moveTo(x+s*(w+3),y-h*.2);g.lineTo(x+s*(w+18),y-h*.4);g.stroke();}
      if(f.fierce){g.fillStyle=f.skinS;g.beginPath();g.moveTo(x-s*46,y-h*.35);g.lineTo(x+s*50,y-h*1.12);g.lineTo(x+s*50,y-h*1.6);g.lineTo(x-s*50,y-h*1.5);g.fill();g.strokeStyle='#1c0f0c';g.lineWidth=8;g.beginPath();g.moveTo(x-s*37,y-h*.42);g.lineTo(x+s*39,y-h*.98);g.stroke();}
    }
    if(f.brow){g.strokeStyle=f.brow;g.lineWidth=f.browW||9;g.beginPath();const by=y-h-22,t=f.browT||0;g.moveTo(x-s*28,by+t*13);g.quadraticCurveTo(x,by-11-t*4,x+s*30,by-t*13+(t?0:3));g.stroke();}
  });
  if(f.nose){g.fillStyle=f.nose;g.beginPath();g.ellipse(256,Y(.2),f.noseW||9,6,0,0,7);g.fill();}
  const my=Y(f.my||.37);g.strokeStyle=f.lip||'#8c2f22';g.lineWidth=7;
  if(f.mouth!==0){if(state==='talk'||state==='happy'){g.fillStyle='#7c2018';g.beginPath();g.moveTo(234,my-6);g.quadraticCurveTo(256,my-1,278,my-6);g.quadraticCurveTo(276,my+25,256,my+26);g.quadraticCurveTo(236,my+25,234,my-6);g.fill();g.fillStyle='#ff8f8a';g.beginPath();g.ellipse(256,my+17,12,7,0,0,7);g.fill();}
    else if(f.lipFull){g.fillStyle=f.lip;g.beginPath();g.moveTo(238,my);g.quadraticCurveTo(248,my-9,256,my-3);g.quadraticCurveTo(264,my-9,274,my);g.quadraticCurveTo(256,my+15,238,my);g.fill();}
    else{g.beginPath();g.moveTo(236,my-4);g.quadraticCurveTo(256,my+13,276,my-4);g.stroke();}}
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t;
}
const faceCache={};
function face(parent,f,key,sx,sy,sz,y,z){
  const set=faceCache[key]||(faceCache[key]={open:faceTex(f,'open'),blink:faceTex(f,'blink'),happy:faceTex(f,'happy'),talk:faceTex(f,'talk')});
  const g=new THREE.SphereGeometry(1.012,32,24,PI/2-1.05,2.1,PI/2-1.05,2.1);
  const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:set.open,transparent:true,roughness:.38,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  m.scale.set(sx,sy,sz);m.position.set(0,y||0,z||0);m.renderOrder=2;m.receiveShadow=true;parent.add(m);
  return {m,set,s:'open',to(s){if(s!==this.s){this.s=s;m.material.map=set[s];}}};
}
/* เส้นผมเป็นเปลือกเรียบ มีร่องเส้นและขอบโค้งเข้า */
function hair(P,c,line,o){
  o=o||{};const nu=72,nv=14,p=[],ix=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const a=i/nu*PI*2-PI,t=j/nv,th=t*line(a);const edge=j>=nv-1?(j===nv?.955:1.03):1.05+.02*sin(t*PI);const r=edge+(j<nv-1?.011*sin(a*(o.n||22)):0)*(t>.1?1:0);p.push(sin(a)*sin(th)*r*HX,cos(th)*r*HY,cos(a)*sin(th)*r*HZ);}
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,d=a+nu+1,e=d+1;ix.push(a,d,e,a,e,b);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
  const lo=col(c).clone(),hi=col(c).clone().lerp(col(o.hi||0x9a7a66),.28);P.add(g,'gloss',v=>lo.clone().lerp(hi,Math.max(0,1-Math.abs(v.y-.5)*3.2)),0,0,0,0,0,0,1,1,1,0);
}
const ang=(a,b)=>Math.abs(Math.atan2(sin(a-b),cos(a-b)));
/* แนวผม: หน้าผาก ข้างแก้ม ท้ายทอย */
const LINE={part:a=>{const f=Math.abs(a);return f<1?.72+.34*Math.pow(f,1.4):f<1.45?1.06+(f-1)*1.6:Math.min(2.25,1.78+(f-1.45)*.9);},
 bangs:a=>{const f=Math.abs(a);return f<.8?1.12+.05*Math.abs(sin(a*5)):f<1.2?1.12+(f-.8)*1.5:Math.min(2.25,1.72+(f-1.2)*.8);},
 back:a=>{const f=Math.abs(a);return f<.9?.62+f*.22:f<1.4?.82+(f-.9)*1.8:Math.min(2.2,1.72+(f-1.4)*.7);}};
function beard(P,c,len,w,full){
  const lobe=(x,l,r,z,t)=>P.ball(1,'solid',v=>col(c).clone().lerp(col(0xffffff),c===0xf7f3ea?0:Math.max(0,.035-.05*Math.abs(v.x-x))),x*w,-.52-l*.42,z,r,l*.55,.15,12);
  if(full)[-.62,.62].forEach(x=>P.ball(1,'solid',c,x*w*1.35,-.36,.5,.16,.36,.2,10));
  [[-.42,len*.72,.17,.72],[.42,len*.72,.17,.72],[-.2,len*.9,.19,.79],[.2,len*.9,.19,.79],[0,len,.19,.82]].forEach(a=>lobe(...a));
  [-1,1].forEach(k=>P.tube([[k*.03,-.215,.905],[k*.18,-.2,.885],[k*.34,-.3,.82],[k*.4,-.5,.8]],.05,'solid',c,10));
}
/* ---------- ผ้าลายประจำองค์ ---------- */
function robeMat(c){
  const t=O.tex(1024,512,(g,W,H)=>{
    const L=g.createLinearGradient(0,0,0,H);L.addColorStop(0,c.r1);L.addColorStop(1,c.r2);g.fillStyle=L;g.fillRect(0,0,W,H);
    const wrap=(x,f)=>[0,-W,W].forEach(d=>{g.save();g.translate(x+d,0);f();g.restore();});
    g.lineCap='round';
    /* ลายเมฆมงคลจาง ๆ */
    g.strokeStyle=c.pat;g.lineWidth=5;g.globalAlpha=.55;for(let i=0;i<22;i++){const x=(i*173)%W,y=70+(i*97)%250;g.beginPath();g.arc(x,y,15,PI*.9,PI*2.4);g.stroke();g.beginPath();g.arc(x+25,y+7,10,PI,PI*2.5);g.stroke();g.beginPath();g.moveTo(x-14,y+16);g.lineTo(x+40,y+17);g.stroke();}g.globalAlpha=1;
    /* ชายผ้าลายคลื่น */
    g.fillStyle=c.hem;g.fillRect(0,H-104,W,104);g.fillStyle=c.gold;g.fillRect(0,H-110,W,8);g.fillRect(0,H-12,W,12);
    for(let r=0;r<3;r++)for(let x=-32;x<W;x+=64)for(let q=0;q<3;q++){g.strokeStyle=q%2?c.pat:c.gold;g.lineWidth=5;g.beginPath();g.arc(x+(r%2)*32+32,H-14-r*24+26,30-q*9,PI,0);g.stroke();}
    /* แถบหน้า */
    wrap(0,()=>{g.fillStyle=c.front||c.hem;g.fillRect(-62,0,124,H);g.fillStyle=c.gold;g.fillRect(-68,0,8,H);g.fillRect(60,0,8,H);g.strokeStyle=c.gold;g.lineWidth=6;for(let k=0;k<3;k++){const y=250+k*82;g.beginPath();g.arc(0,y,26,0,7);g.stroke();g.beginPath();for(let a=0;a<8;a++){g.moveTo(cos(a*.785)*8,y+sin(a*.785)*8);g.lineTo(cos(a*.785)*19,y+sin(a*.785)*19);}g.stroke();}});
    [W*.27,W*.5,W*.73].forEach(x=>wrap(x,()=>{g.fillStyle=c.gold;g.beginPath();g.arc(0,238,42,0,7);g.fill();g.fillStyle=c.r2;g.beginPath();g.arc(0,238,34,0,7);g.fill();g.strokeStyle=c.gold;g.lineWidth=6;g.beginPath();for(let i=0;i<26;i++){const a=i*.4,r=i*1.1;i?g.lineTo(cos(a)*r,238+sin(a)*r):g.moveTo(0,238);}g.stroke();}));
  });
  return new THREE.MeshStandardMaterial({map:t,roughness:.62});
}
const PROF=(()=>{const c=new THREE.CatmullRomCurve3([V(.84,.12,0),V(.86,.2,0),V(.8,.42,0),V(.66,.78,0),V(.53,1.08,0),V(.49,1.28,0),V(.36,1.46,0),V(.2,1.52,0)]);return c.getSpacedPoints(26).map(p=>new THREE.Vector2(p.x,p.y));})();

/* ================= ข้อมูลเทพ ================= */
const CAST=O.CAST=[
 {n:'เง็กเซียนฮ่องเต้',s:'เง็กเซียน',h:'玉皇大帝',home:'throne',m:'มังกรทอง',mk:'dragon',bio:'ประมุขแห่งสวรรค์ ว่าราชการที่ท้องพระโรงใหญ่ มงกุฎม่านลูกปัดแกว่งทุกครั้งที่พยักหน้า',skin:0xf7bd8c,r1:'#f7c22f',r2:'#e59a14',hem:'#b3241b',gold:'#fff0a8',pat:'#fbe08a',trim:0xb3241b,sleeve:0xf0ae20},
 {n:'เสวียนเทียนซ่างตี้',s:'เสวียนเทียน',h:'玄天上帝',home:'meeting',m:'เต่างูเสวียนอู่',mk:'turtle',bio:'เทพแห่งทิศเหนือ ผมยาวสยาย ถือกระบี่เจ็ดดาว ใจเย็นและรอบคอบ',skin:0xeab07c,r1:'#2b3350',r2:'#161b30',hem:'#1f6f7c',gold:'#e8bd5c',pat:'#5a6a9a',trim:0xe0ab45,sleeve:0x222941},
 {n:'กวนอู',s:'กวนอู',h:'关公',home:'armory',m:'ม้าเซ็กเธาว์',mk:'horse',bio:'เทพแห่งความซื่อสัตย์ หน้าแดง เครายาว ถือง้าวมังกรเขียว ดูแลโรงอาวุธ',skin:0xc4452f,r1:'#2f8a52',r2:'#17603a',hem:'#c8962c',gold:'#ffd873',pat:'#6fc08a',trim:0xe0ab45,sleeve:0x237546},
 {n:'ไฉ่ซิงเอี๊ย',s:'ไฉ่ซิงเอี๊ย',h:'财神',home:'office',m:'เสือดำ',mk:'tiger',bio:'เทพแห่งโชคลาภ ดูแลบัญชีของวัง อุ้มก้อนทองไว้ไม่ยอมวาง',skin:0xf5b27c,r1:'#d8362a',r2:'#a51a16',hem:'#1f5f9a',gold:'#ffd55c',pat:'#f07a5e',trim:0xffc64a,sleeve:0xc02a22},
 {n:'ไท่ซ่างเหล่าจวิน',s:'เหล่าจวิน',h:'太上老君',home:'pharmacy',m:'วัวเขียว',mk:'ox',bio:'ผู้ปรุงยาอายุวัฒนะ ผมขาวเคราขาว พกน้ำเต้ากับแส้ปัดฝุ่น',skin:0xf6c09a,r1:'#5b6fc4',r2:'#39479a',hem:'#f3ecd6',gold:'#e8bd5c',pat:'#8fa0e6',front:'#e9e2cc',trim:0xf3ecd6,sleeve:0x4a5cb0},
 {n:'ฉางเอ๋อ',s:'ฉางเอ๋อ',h:'嫦娥',home:'bedroom',m:'กระต่ายหยก',mk:'rabbit',bio:'เทพธิดาแห่งดวงจันทร์ เล่นกู่ฉินเพราะ มีวงจันทร์ลอยอยู่ข้างหลังเสมอ',skin:0xfaccb0,r1:'#eef0ff',r2:'#b9b4ec',hem:'#7f74cf',gold:'#f5d98a',pat:'#c9c6f5',trim:0x8d82dc,sleeve:0xdedcfb},
 {n:'ซีหวังหมู่',s:'ซีหวังหมู่',h:'西王母',home:'tea',m:'หงส์ไฟ',mk:'phoenix',bio:'เจ้าแม่ผู้ดูแลสวนท้อสวรรค์ มงกุฎหงส์ทอง ชอบเลี้ยงน้ำชา',skin:0xf8c4a0,r1:'#d4325c',r2:'#98173f',hem:'#157f7a',gold:'#ffd873',pat:'#f0708f',trim:0xffc64a,sleeve:0xb8244c},
 {n:'โซ่วซิง',s:'โซ่วซิง',h:'寿星',home:'library',m:'กวางขาว',mk:'deer',bio:'เทพแห่งอายุยืน หน้าผากนูนใหญ่ ถือไม้เท้ากับลูกท้อ อ่านตำราได้ทั้งวัน',skin:0xf4b68c,r1:'#f39a3d',r2:'#d56a1c',hem:'#8a3a1e',gold:'#ffe39a',pat:'#ffc47a',trim:0xfff0cc,sleeve:0xe5822a},
 {n:'ซ่งจื่อเหนียงเหนียง',s:'ซ่งจื่อ',h:'送子娘娘',home:'studio',m:'กิเลน',mk:'qilin',bio:'เจ้าแม่ประทานบุตร อ่อนโยน ชอบวาดรูปเด็ก ๆ ถือดอกบัว',skin:0xfac8a8,r1:'#ff9fb6',r2:'#e56f92',hem:'#3f9c84',gold:'#ffe39a',pat:'#ffc8d6',trim:0xfff3dc,sleeve:0xf587a3},
 {n:'เจ้าเตาไฟ',s:'เจ้าเตาไฟ',h:'灶王爷',home:'kitchen',m:'ไก่มงคล',mk:'rooster',bio:'เทพประจำครัว แก้มแดงเพราะอยู่หน้าเตา ถือกระบวยคู่ใจ',skin:0xeda470,r1:'#a8582c',r2:'#7a3416',hem:'#e0ab45',gold:'#ffd873',pat:'#d08a52',trim:0xe0ab45,sleeve:0x8f4522}
];
const FACES=[
 {brow:'#241712',browW:10,browT:.25,iris:'#8a5426'},{brow:'#17141a',browW:11,browT:.7,iris:'#2c6a80'},{brow:'#17100e',browW:15,browT:1,fierce:0,iris:'#6a2a12',blushC:'rgba(150,20,20,.4)',eh:35},
 {brow:'#1c1210',browW:14,browT:.2,iris:'#8a5426'},{brow:'#f4f0e8',browW:16,browT:-.5,eye:'calm'},{brow:'#5a4038',browW:6,lash:1,iris:'#6a5ac0',lip:'#d8465a',lipFull:1},{brow:'#3a2018',browW:6,lash:1,iris:'#a0522a',lip:'#c42a3a',lipFull:1},
 {brow:'#fbf7ee',browW:17,browT:-.7,iris:'#7a4a26',eh:36,ey:.1,my:.44},{brow:'#4a3028',browW:6,lash:1,iris:'#7a4a2a',lip:'#d8465a',lipFull:1},{brow:'#201410',browW:13,browT:-.15,iris:'#7a4424',blushC:'rgba(240,60,40,.62)'}];

O.buildChar=function(i){
  const c=CAST[i],root=new THREE.Group(),rig=new THREE.Group();root.add(rig);rig.scale.setScalar(.92);
  const G=(p,x,y,z)=>{const g=new THREE.Group();g.position.set(x||0,y||0,z||0);p.add(g);return g;};
  const body=G(rig),p={i,c,root,rig,body,x:{}};
  /* ลำตัว */
  const B=new Part(),lady=i===5||i===6||i===8;
  const robe=new THREE.Mesh(new THREE.LatheGeometry(PROF,40),c.mat||(c.mat=robeMat(c)));robe.castShadow=robe.receiveShadow=true;body.add(robe);
  B.cyl(.82,.8,.1,'matte',0x2a1a14,0,.14,0,28);B.ring(.85,.04,'gold',C.gold,0,.17,0,PI/2);
  /* เข็มขัด หยก ชายผ้าหน้า */
  B.ring(.565,.085,lady?'matte':'gloss',c.trim,0,.98,0,PI/2);B.box(.3,.26,.1,'gold',C.gold,0,.98,.6,0,.05);B.box(.17,.15,.1,'gloss',0x46b494,0,.98,.63,0,.05);
  B.tube([[.3,.92,.55],[.38,.66,.7],[.42,.42,.82]],.022,'matte',0xd9372a,8);B.cyl(.1,.1,.035,'gloss',0x7fd0b4,.39,.62,.735,14,PI/2-.3);B.cyl(.05,.075,.2,'matte',0xd9372a,.43,.34,.85,8);
  /* คอเสื้อไขว้ */
  const cl=(k,r,cc,o)=>B.tube([[k*-.3,1.52,-.12],[k*-.34,1.5,.12],[k*-.2,1.36,.42+o],[k*.04,1.17,.52+o],[k*.2,1.03,.56+o]],r,'matte',cc,14);cl(-1,.075,0xfffaf0,-.02);cl(1,.085,0xfffaf0,0);cl(1,.05,c.trim,.06);
  if(i===6||i===0||i===8){/* ผ้าคลุมไหล่ */
    B.lathe([[.3,1.5],[.52,1.4],[.68,1.2],[.72,1.13],[.66,1.14],[.5,1.3],[.3,1.42]],'matte',i===6?0x157f7a:i===0?0xb3241b:0xfff3dc,0,0,0,1,30);B.ring(.71,.035,'gold',C.gold,0,1.13,0,PI/2);for(let k=0;k<12;k++){const a=k*PI/6+.26;B.ball(.055,'gold',C.gold,sin(a)*.72,1.05,cos(a)*.72,1,1.3,1,7);}}
  if(i===1||i===2){/* เกราะอก */
    B.lathe([[.5,1],[.6,1.05],[.6,1.2],[.5,1.38],[.34,1.48]],'gold',v=>sin(v.y*60)*cos(Math.atan2(v.x,v.z)*12)>0?col(0xf0c05a):col(0xa8762a),0,0,0,1.02,30);[-1,1].forEach(k=>{B.ball(.27,'gold',0xd9a53a,k*.5,1.38,0,1.15,.75,1.1);B.ball(.12,'gold',C.gold,k*.68,1.42,.08);});B.cyl(.17,.17,.06,'gold',C.gold,0,1.22,.6,18,PI/2-.2);}
  if(i===1)B.at(0,0,0).add(new THREE.SphereGeometry(1,20,14,PI,PI,.5,1.5),'matte',0x7c1f24,0,.72,-.12,0,0,0,.92,.95,.95);
  if(i===2)B.add(new THREE.SphereGeometry(1,20,14,PI,PI,.5,1.5),'matte',0xc0301f,0,.72,-.12,0,0,0,.94,.95,.98);
  if(i===4){B.cyl(.27,.27,.03,'matte',0xfffaf0,0,.62,.735,26,PI/2-.32);const y=B.at(0,.62,.755);y.add(new THREE.CylinderGeometry(.26,.26,.03,20,1,false,0,PI),'matte',0x1a1a22,0,0,.004,PI/2-.32);y.ball(.13,'matte',0x1a1a22,0,.13,-.03,1,1,.2);y.ball(.13,'matte',0xfffaf0,0,-.13,.055,1,1,.2);}
  if(i===3)B.ball(.2,'gold',C.gold,0,1.2,.5,1,1,.4);
  B.build(body);
  /* เท้า */
  p.feet=[-1,1].map(k=>{const f=G(body,k*.3,.12,.22),F=new Part();F.ball(.25,'gloss',lady?c.trim:0x2a1a16,0,.02,.22,.85,.62,1.3);F.ball(.12,'gold',C.gold,0,.1,.48,1,.7,.7);F.build(f);return f;});
  /* แขนเสื้อกว้าง */
  p.arms=[-1,1].map(k=>{const a=G(body,k*.43,1.33,.02),A=new Part();A.lathe([[0,.13],[.17,.1],[.21,-.05],[.25,-.35],[.37,-.68],[.38,-.74],[.3,-.72],[.12,-.45],[0,-.4]],'matte',c.sleeve,0,0,0,1,18);A.ring(.375,.05,'matte',c.trim,0,-.71,0,PI/2);A.ring(.33,.025,'gold',C.gold,0,-.6,0,PI/2);A.ball(.16,'skin',c.skin,0,-.8,0,1,1.1,1,14);A.ball(.06,'skin',c.skin,-k*.13,-.76,.06,1,1.4,1,8);A.build(a);a.userData.b=k*.42;return a;});
  /* หัว */
  const head=p.head=G(body,0,2.27,0),H=new Part();
  H.add(new THREE.SphereGeometry(1,40,28),'skin',v=>col(c.skin).clone().multiplyScalar(1-.1*Math.max(0,-v.y)),0,0,0,0,0,0,HX,HY,HZ,0);
  H.cyl(.24,.3,.3,'skin',c.skin,0,-.84,0,16);[-1,1].forEach(k=>{H.ball(.17,'skin',c.skin,k*.985,-.06,-.04,.5,1.05,.85,12);});H.ball(.06,'skin',c.skin,0,-.17,.905,1.1,.75,.7,10);
  p.face=face(head,FACES[i],'c'+i,HX,HY,HZ);
  const dark=0x1f1614,white=0xf7f3ea;
  const bun=(x,y,z,r,cc)=>{H.ball(r,'gloss',v=>col(cc).clone().lerp(col(0x9a7a66),Math.max(0,(v.y-y)/r)*.25),x,y,z,1,.95,1,18);};
  const pin=(x,y,z,rz)=>{H.cyl(.026,.026,1.1,'gold',C.gold,x,y,z,7,0,0,rz);[-1,1].forEach(k=>H.ball(.07,'gold',C.gold,x+k*.55*-sin(rz),y+k*.55*cos(rz),z,1,1,1,9));};
  const flower=(x,y,z,s,cc)=>{for(let a=0;a<6;a++)H.ball(.1*s,'matte',cc,x+cos(a*1.047)*.12*s,y+sin(a*1.047)*.12*s,z,1,1,.55,9);H.ball(.065*s,'gold',C.gold,x,y,z+.05*s,1,1,1,8);};
  if(i===0){hair(H,dark,LINE.back);beard(H,dark,.95,.75,true);H.lathe([[0,0],[.52,0],[.55,.06],[.47,.42],[.44,.44],[0,.44]],'gloss',0x231a1a,0,.74,-.04,1,26);H.ring(.545,.05,'gold',C.gold,0,.79,-.04,PI/2);H.ball(.12,'gloss',0xd9372a,0,.96,.45);H.box(1.14,.09,1.55,'gloss',0x1a1416,0,1.24,-.02,0,.04);H.box(1.2,.05,1.61,'gold',C.gold,0,1.19,-.02,0,.02);pin(0,.95,-.04,PI/2);
    p.x.beads=[];[-1,1].forEach(s=>[-.45,-.27,-.09,.09,.27,.45].forEach((x,n)=>{const b=G(head,x,1.17,-.02+s*.74),Q=new Part();for(let j=0;j<(s>0?5:7);j++)Q.ball(.042,j%2?'gold':'gloss',j%2?C.gold:[0xd9372a,0x46b494,0xf4f0ff][(j+n)%3],0,-.06-j*.09,0,1,1,1,7);Q.build(b,{cast:false});p.x.beads.push(b);}));}
  if(i===1){hair(H,dark,LINE.part);H.add(new THREE.SphereGeometry(1,28,18,PI,PI,.4,1.9),'gloss',dark,0,-.35,-.22,0,0,0,1.02,1.3,.86);[-1,1].forEach(k=>H.tube([[k*.86,.25,.3],[k*1.02,-.35,.32],[k*.92,-1,.3]],.11,'gloss',dark,10));H.ring(.99,.05,'gold',C.gold,0,.34,-.02,PI/2-.12);H.ball(.12,'gloss',0x2ab0c8,0,.42,.93);bun(0,1.02,-.1,.27,dark);H.cyl(.2,.26,.2,'gold',C.gold,0,.95,-.1,14);beard(H,dark,.5,.55);}
  if(i===2){hair(H,dark,LINE.back);beard(H,0x17100f,1.5,.85,true);H.lathe([[0,.62],[.3,.6],[.62,.42],[.92,.1],[.99,-.02],[.94,-.04],[0,.2]],'matte',0x237546,0,.42,-.08,1,28);H.ring(.95,.075,'gold',C.gold,0,.42,-.08,PI/2);H.ball(.34,'matte',0x2f8a52,0,1.05,-.22,1,.85,1);H.ring(.33,.045,'gold',C.gold,0,.92,-.2,PI/2);H.ball(.15,'gloss',0xd9372a,0,.62,.86);H.ball(.24,'gold',C.gold,0,.6,.78,1.1,1,.5);[-1,1].forEach(k=>H.tube([[k*.7,.6,-.5],[k*1.05,.4,-.72],[k*1.12,-.2,-.8],[k*1,-.7,-.84]],.09,'matte',0x2f8a52,12));}
  if(i===3){hair(H,dark,LINE.back);beard(H,dark,.7,.8,true);H.lathe([[0,.5],[.42,.48],[.55,.36],[.6,.1],[.72,0],[.7,-.06],[0,-.04]],'gloss',0x1d1719,0,.68,-.06,1,26);H.ring(.68,.055,'gold',C.gold,0,.68,-.06,PI/2);H.ball(.44,'gloss',0x1d1719,0,1.2,-.26,1,.82,.72);H.ball(.15,'gold',C.gold,0,.95,.52,1,1.2,.6);H.ball(.08,'gloss',0xd9372a,0,.95,.61);p.x.flaps=[-1,1].map(k=>{const f=G(head,k*.55,.86,-.3),Q=new Part();Q.cyl(.03,.03,.5,'gold',C.gold,k*.25,0,0,6,0,0,PI/2);Q.ball(.24,'gloss',0x1d1719,k*.72,.02,0,1.5,.62,.2);Q.ball(.1,'gold',C.gold,k*.76,.02,.05,1,1,.3);Q.build(f);return f;});}
  if(i===4){hair(H,white,LINE.back,{hi:0xffffff});beard(H,white,1.25,.8,true);bun(0,1.02,-.08,.3,white);H.lathe([[.3,0],[.34,.05],[.3,.3],[.36,.44],[.24,.34],[.22,.05]],'gold',C.gold,0,.84,-.08,1,16);pin(0,1.05,-.08,PI/2);}
  if(i===5){hair(H,0x231a26,LINE.part,{hi:0x8a7aa8});H.add(new THREE.SphereGeometry(1,28,18,PI,PI,.4,1.75),'gloss',0x231a26,0,-.25,-.2,0,0,0,.96,1.15,.82);[-1,1].forEach(k=>{H.ring(.36,.1,'gloss',0x231a26,k*.42,1.22,-.12,0,k*.5,0);H.ring(.24,.075,'gloss',0x231a26,k*.78,.86,-.2,0,k*.9,0);H.tube([[k*.86,.2,.34],[k*.98,-.4,.36],[k*.88,-.95,.34]],.07,'gloss',0x231a26,10);for(let j=0;j<4;j++)H.ball(.045,j%2?'gold':'gloss',j%2?C.gold:0xd8d4ff,k*.98,-.32-j*.1,.02,1,1,1,8);});bun(0,.98,-.12,.24,0x231a26);H.ring(.25,.04,'gold',C.gold,0,.84,.32,PI/2-.5,0,0,PI*2);flower(.5,.82,.52,1,0xcfc8ff);H.ball(.07,'gloss',0xffffff,0,.55,.82);
    const moon=new Part();moon.cyl(1.55,1.55,.05,'glow',v=>col(0xffe9a0).clone().multiplyScalar(1.9),0,2.45,-.85,48,PI/2);moon.ring(1.58,.05,'gold',C.gold,0,2.45,-.85);moon.build(body,{cast:false,receive:false});}
  if(i===6){hair(H,0x2a1a18,LINE.part);bun(0,.98,-.2,.36,0x2a1a18);bun(0,1.34,-.2,.24,0x2a1a18);H.tube([[-.72,.62,.36],[-.4,.86,.62],[0,.95,.7],[.4,.86,.62],[.72,.62,.36]],.07,'gold',C.gold,18);[-.6,-.42,-.22,0,.22,.42,.6].forEach((x,j)=>{const h=.52-Math.abs(x)*.42;H.add(new THREE.SphereGeometry(1,12,10),'gold',C.gold,x*1.15,1+h*.5-Math.abs(x)*.25,.62-Math.abs(x)*.35,-.1,0,-x*.75,.1,h*.72,.05);H.ball(.065,'gloss',j%2?0x2ab0a0:0xd9372a,x*1.15+x*.2,.98+h*.95-Math.abs(x)*.3,.66-Math.abs(x)*.35,1,1,1,9);});H.ball(.13,'gloss',0xd9372a,0,.98,.74);[-1,1].forEach(k=>{H.cyl(.02,.02,.6,'gold',C.gold,k*.95,.72,-.05,6,0,0,PI/2);for(let j=0;j<6;j++)H.ball(.05,j%2?'gold':'gloss',j%2?C.gold:0xd9372a,k*1.2,.6-j*.12,-.05,1,1,1,8);});H.add(new THREE.SphereGeometry(1,24,14,PI,PI,.6,1.4),'gloss',0x2a1a18,0,-.2,-.16,0,0,0,.92,1,.82);}
  if(i===7){H.add(new THREE.SphereGeometry(1,32,22),'skin',c.skin,0,.52,.04,0,0,0,.8,.86,.74,0);[-1,1].forEach(k=>H.ball(.22,'solid',white,k*.9,-.1,-.24,.7,1.5,1,12));H.ball(.3,'solid',white,0,-.2,-.78,2.2,1.3,.7,14);beard(H,white,1.35,.8,true);[-1,1].forEach(k=>H.tube([[k*.2,.36,.86],[k*.46,.4,.8],[k*.7,.18,.72],[k*.78,-.2,.66]],.07,'solid',white,12));[.62,.78].forEach(y=>H.tube([[-.24,y,.72+(y-.62)*-.3],[0,y+.05,.79-(y-.62)*.3],[.24,y,.72-(y-.62)*.3]],.014,'skin',0xd99a78,8));}
  if(i===8){hair(H,0x33201c,LINE.bangs);[-1,1].forEach(k=>{bun(k*.6,.82,-.12,.3,0x33201c);H.ring(.24,.05,'gloss',0xf06a86,k*.55,.68,-.08,PI/2-.2,0,-k*.6);H.tube([[k*.72,.6,-.3],[k*1.12,.1,-.36],[k*1.02,-.55,-.3]],.055,'matte',0xf06a86,10);});flower(0,.92,.46,1.2,0xff8fb0);flower(-.4,.86,.44,.75,0xfff0f4);flower(.4,.86,.44,.75,0xfff0f4);H.add(new THREE.SphereGeometry(1,24,14,PI,PI,.6,1.5),'gloss',0x33201c,0,-.2,-.16,0,0,0,.94,1,.84);}
  if(i===9){hair(H,dark,LINE.back);H.lathe([[0,.62],[.4,.6],[.5,.5],[.52,.08],[.74,0],[.72,-.06],[0,-.04]],'matte',0x3a221a,0,.7,-.06,1,24);H.ring(.53,.05,'matte',0xe0ab45,0,.82,-.06,PI/2);H.add(new THREE.ConeGeometry(.13,.36,9),'lantern',0xffb040,0,1,.5);[-1,1].forEach(k=>H.tube([[k*.03,-.24,.92],[k*.2,-.2,.9],[k*.42,-.3,.8],[k*.54,-.18,.74]],.075,'gloss',dark,12));H.ball(.13,'gloss',dark,0,-.6,.76,.8,1.5,.6,10);}
  H.build(head);
  /* รัศมีเทพ */
  if(i!==5){const hh=new Part();hh.ring(1.34,.045,'gold',0xffdf8a,0,2.42,-.62);hh.ring(1.18,.018,'gold',0xffdf8a,0,2.42,-.62);for(let k=0;k<12;k++){const a=k*PI/6;hh.ball(.07,'gold',0xffe7a8,cos(a)*1.34,2.42+sin(a)*1.34,-.62,1,1,1,7);}hh.build(body,{cast:false});}
  /* ของประจำองค์ */
  const pr=p.prop=G(p.arms[1],0,-.8,.1),Q=new Part();pr.rotation.x=PI/2-.1;/* แกน y ชี้ไปข้างหน้าเมื่อแขนห้อย */
  if(i===0){Q.box(.24,1,.07,'gloss',0xbfe3cf,0,.42,0,0,.05);}
  if(i===1){Q.cyl(.055,.055,.4,'gloss',0x3a221a,0,0,0,9);Q.box(.4,.08,.14,'gold',C.gold,0,.22,0,0,.03);Q.box(.15,1.7,.05,'gold',0xe9f1f5,0,1.1,0,0,.02);for(let k=0;k<7;k++)Q.ball(.03,'gold',C.gold,0,.5+k*.18,.035,1,1,.5,6);Q.ball(.07,'gold',C.gold,0,-.24,0);}
  if(i===2){Q.cyl(.05,.05,3.4,'gloss',0x7a2418,0,.4,0,9);Q.ball(.1,'gold',C.gold,0,-1.3,0);Q.ball(.14,'gold',C.gold,0,2.05,0,1,1.3,1);const s=new THREE.Shape();s.moveTo(0,0);s.quadraticCurveTo(.62,.2,.52,.95);s.quadraticCurveTo(.44,1.35,.02,1.55);s.quadraticCurveTo(.2,1,.02,.75);s.lineTo(0,0);Q.add(new THREE.ExtrudeGeometry(s,{depth:.05,bevelEnabled:true,bevelSize:.02,bevelThickness:.02,bevelSegments:1}),'gold',0xe6eef2,0,2.1,-.025);Q.ball(.13,'matte',0xd9301f,0,1.88,0,1,1.6,1,9);}
  if(i===3){Q.lathe([[0,-.05],[.2,-.02],[.34,.12],[.36,.18],[.2,.16],[0,.2]],'gold',C.gold,0,.1,.05,1,18);Q.ball(.17,'gold',0xffe08a,0,.3,.05,1.2,.9,1);}
  if(i===4){Q.cyl(.04,.04,.95,'gloss',0x5a2f1c,0,.3,0,8);for(let k=0;k<9;k++)Q.tube([[0,.78,0],[sin(k*.7)*.16,.86,cos(k*.7)*.16],[sin(k*.7)*.26,.5,cos(k*.7)*.26-.05],[sin(k*.7)*.2,.05,cos(k*.7)*.24-.05]],.035,'matte',0xfffdf6,8);}
  if(i===5){Q.cyl(.03,.03,.5,'gloss',0xd8d4ff,0,.1,0,7);Q.cyl(.5,.5,.03,'matte',0xfdfbff,0,.72,0,30,PI/2);Q.ring(.5,.035,'gold',C.gold,0,.72,0);Q.ball(.12,'matte',0xb9b4ec,.08,.66,.02,1,1,.2);}
  if(i===6||i===7){const k=i===7?.3:0;if(i===7){Q.cyl(.055,.07,3.1,'gloss',0x7a4a26,0,.35,0,9);Q.tube([[0,1.85,0],[.06,2.15,0],[.28,2.25,0],[.36,2.02,0]],.08,'gloss',0x7a4a26,10);Q.ball(.15,'gloss',0xe0a13a,.3,1.6,0);Q.ball(.11,'gloss',0xe0a13a,.3,1.8,0);}
    const q=i===6?Q.at(0,.18,.02):null;if(q){q.ball(.27,'matte',v=>col(0xffd0b0).clone().lerp(col(0xf0567a),Math.min(1,Math.max(0,(v.y-.05)/.4))),0,.1,0,1,1.05,1,18);q.ball(.11,'matte',0x5fa650,.2,-.08,.02,1.6,.4,.8);q.ball(.11,'matte',0x5fa650,-.2,-.08,.02,1.6,.4,.8);}}
  if(i===8){Q.cyl(.035,.035,1,'solid',0x5f9f48,0,.2,0,7);for(let k=0;k<8;k++){const a=k*PI/4;Q.add(new THREE.SphereGeometry(1,10,8),'matte',v=>col(0xfff0f4).clone().lerp(col(0xf57f9f),Math.min(1,Math.max(0,(v.y-.7)/.45))),cos(a)*.15,.88,sin(a)*.15,sin(a)*.5,0,-cos(a)*.5,.1,.24,.06);}Q.ball(.1,'gold',C.gold,0,.82,0);}
  if(i===9){Q.cyl(.04,.04,1.1,'gloss',0x5a2f1c,0,.25,0,8);Q.lathe([[0,0],[.2,.05],[.26,.18],[.22,.17],[.15,.08],[0,.06]],'gold',0xe8eef0,0,.82,.12,1,16);}
  Q.build(pr);
  if(i===3||i===4||i===7){const q=G(p.arms[0],0,-.86,.14),W=new Part();if(i===3){W.lathe([[0,-.05],[.2,-.02],[.34,.12],[.36,.18],[.2,.16],[0,.2]],'gold',C.gold,0,.1,.05,1,18);}else if(i===4){W.ball(.2,'gloss',0xd98a2c,0,.05,.05);W.ball(.13,'gloss',0xd98a2c,0,.3,.05);W.cyl(.03,.04,.12,'gloss',0x5a2f1c,0,.45,.05,7);W.ring(.1,.035,'matte',0xd9372a,0,.2,.05,PI/2);}else W.ball(.26,'matte',v=>col(0xffd0b0).clone().lerp(col(0xf0567a),Math.min(1,Math.max(0,(v.y+.1)/.4))),0,.12,.05,1,1.05,1,16);W.build(q);q.rotation.x=PI/2;p.prop2=q;}
  /* หนังสือ/พู่กัน/ถ้วยชา สำหรับตอนทำงานในห้อง */
  const tool=(arm,f)=>{const g=G(p.arms[arm],0,-.88,.1),W=new Part();f(W);W.build(g);g.visible=false;return g;};
  p.tools={brush:tool(1,W=>{W.cyl(.03,.03,.7,'solid',0xb98350,0,-.02,.08,7,.5);W.ball(.05,'solid',0x1a1210,0,-.36,-.11,1,1.8,1,7);}),cup:tool(1,W=>{W.lathe([[0,0],[.08,0],[.14,.18],[.11,.18],[0,.05]],'gloss',C.porc,0,-.02,.16,1,12);}),
    book:tool(0,W=>{W.box(.5,.06,.7,'solid',0x2c5fa8,-.27,-.05,.25,0,.02,.0,.12);W.box(.5,.06,.7,'solid',0x2c5fa8,.23,-.05,.25,0,.02,0,-.12);W.box(.46,.05,.64,'matte',C.paper,-.26,0,.25,0,.02,0,.12);W.box(.46,.05,.64,'matte',C.paper,.22,0,.25,0,.02,0,-.12);}),
    ladle:tool(1,W=>{W.cyl(.03,.03,1,'solid',0x7a4a26,0,-.3,.1,7);W.ball(.13,'gold',0xd8dee2,0,-.82,.1,1,.5,1,12);}),
    spear:tool(1,W=>{W.cyl(.045,.045,3.2,'solid',0x6b3a22,0,0,.3,8,PI/2);W.add(new THREE.ConeGeometry(.13,.5,5),'gold',0xe6edf0,0,0,2.1,PI/2);W.ball(.12,'matte',0xd9301f,0,0,1.8,1,1,1.4,8);})};
  p.seat=p.arms;return p;
};

/* ================= สัตว์เทพ ================= */
const cloudG=(()=>{const P=new Part();return P;})();
function cloud(parent,s,y){const P=new Part();[[0,0,0,1],[.9,-.05,.2,.7],[-.9,-.05,.1,.72],[.45,-.02,-.8,.75],[-.5,-.02,-.8,.7],[0,-.05,1,.72],[.8,-.1,-1.5,.5],[-.7,-.1,1.4,.5]].forEach(a=>P.ball(a[3]*s*.62,'fur',v=>col(0xf6d9c8).clone().lerp(col(0xffffff),Math.min(1,Math.max(0,(v.y-y+.3)*1.8))),a[0]*s,y+a[1],a[2]*s,1.15,.42,1.1,14));
  [-1,1].forEach(k=>{P.ring(.26*s,.06*s,'fur',0xffe3b0,k*1.25*s,y+.1,.55*s,0,k*.4,0,PI*1.5);P.ring(.2*s,.05*s,'fur',0xffe3b0,k*1.1*s,y+.08,-.9*s,0,k*.7,0,PI*1.5);});P.build(parent,{cast:false});}
const MF={/* หน้าสัตว์ */
 dragon:{gap:.42,iris:'#c03a14',brow:'#fff2b0',browW:14,browT:.8,blush:0,mouth:0},turtle:{gap:.44,iris:'#2c7a58',mouth:1,my:.36,blushC:'rgba(240,130,110,.45)'},horse:{gap:.5,iris:'#7a2412',lash:1,mouth:0,ey:-.1},
 tiger:{gap:.4,iris:'#e0a01c',mouth:0,blush:0,mark:(g,X,Y)=>{g.strokeStyle='#f3bb45';g.lineWidth=11;g.lineCap='round';const y=Y(-.62);[-22,0,22].forEach((d,k)=>{g.beginPath();g.moveTo(256-(k===1?20:30),y+d);g.lineTo(256+(k===1?20:30),y+d);g.stroke();});g.beginPath();g.moveTo(256,y-22);g.lineTo(256,y+22);g.stroke();[-1,1].forEach(s=>[0,1].forEach(j=>{g.beginPath();g.moveTo(X(s*.98),Y(.06+j*.2));g.lineTo(X(s*.76),Y(.1+j*.16));g.stroke();}));}},
 ox:{gap:.48,iris:'#5a3a24',lash:1,mouth:0,ey:-.08,blushC:'rgba(240,120,110,.4)'},rabbit:{gap:.4,iris:'#d0406a',lash:1,nose:'#f0708c',noseW:13,my:.32},deer:{gap:.46,iris:'#6a4326',lash:1,mouth:0,ey:-.06},qilin:{gap:.42,iris:'#d08a1c',brow:'#ffd873',browW:12,browT:.5,mouth:0,blush:0},
 phoenix:{gap:.5,iris:'#c04a14',lash:1,mouth:0},rooster:{gap:.52,iris:'#a03a14',mouth:0,blush:0}};
const scale2=(a,b,f)=>v=>{const A=Math.atan2(v.x,v.y-1.25)*7,B=v.z*f;return (sin(A+((Math.floor(B/PI)%2)?PI/2:0))*sin(B)>.12)?col(a):col(b);};
O.MOUNTS={};
O.buildMount=function(k){
  const root=new THREE.Group(),b=new THREE.Group();root.add(b);
  const G=(p,x,y,z)=>{const g=new THREE.Group();g.position.set(x||0,y||0,z||0);p.add(g);return g;};
  const m={k,root,b,legs:[],wings:[],x:{},seat:1.55,sz:-.35,gait:'walk',hover:.12};
  const B=new Part(),H=new Part(),hd=m.head=G(b,0,2.15,1.5);
  const hr=(s,c,sx,sy,sz)=>H.add(new THREE.SphereGeometry(1,34,24),'fur',c,0,0,0,0,0,0,s*(sx||1),s*(sy||.93),s*(sz||.95),0);
  const doFace=(s,sx,sy,sz)=>{m.face=face(hd,MF[k],'m'+k,s*(sx||1),s*(sy||.93),s*(sz||.95));};
  const torso=(c,r,l,y)=>B.add(new THREE.SphereGeometry(1,40,28),'fur',c,0,y||1.25,-.25,0,0,0,r,r*.92,l,.12);
  const belly=(c,r,l)=>B.add(new THREE.SphereGeometry(1,30,20),'fur',c,0,1.12,-.22,0,0,0,r*.86,r*.88,l*.96,.1);
  const legs=(c,foot,r,o)=>{o=o||{};[[1,.62],[-1,.62],[1,-1.05],[-1,-1.05]].forEach(([s,z],j)=>{const g=G(b,s*(o.w||.48),1,z),L=new Part();L.lathe([[0,.2],[r*1.25,.05],[r,-.4],[r*.95,-.75],[0,-.75]],'fur',c,0,0,0,1,14);if(o.paw){L.ball(r*1.25,'fur',foot,0,-.8,.08,1,.7,1.25,14);[-1,0,1].forEach(q=>L.ball(r*.28,'fur',foot,q*r*.62,-.84,.08+r*1.35,1,.9,1,7));}else L.cyl(r*1.02,r*1.18,.26,'gloss',foot,0,-.84,0,14);if(o.cuff)L.ring(r*1.06,.05,'gold',C.gold,0,-.58,0,PI/2);L.build(g);g.userData.j=j;m.legs.push(g);});};
  const neck=(c,r)=>B.tube([[0,1.35,.5],[0,1.7,.95],[0,2.05,1.35]],r||.48,'fur',c,8);
  /* อานและเครื่องประดับ */
  const saddle=(c,r,l)=>{const g=new THREE.CylinderGeometry(1,1,1,28,1,true,-1.75,3.5);B.add(g,'matte',c,0,1.25,-.35,PI/2,PI,0,r*1.035,l,r*.965);B.add(g,'matte',c,0,1.25,-.35,PI/2,0,PI,.01,.01,.01);
    [-1,1].forEach(s=>B.add(new THREE.TorusGeometry(1,.045,7,30,3.5),'gold',C.gold,0,1.25,-.35+s*l/2,0,0,PI/2-1.75,r*1.05,r*.98,1));B.lathe([[0,.02],[.6,.04],[.66,.14],[.56,.2],[0,.16]],'matte',0xb3241b,0,1.52+r*.9,-.45,1,22);B.cyl(.5,.62,.5,'matte',0x8f1c16,0,1.3+r*.9,-.45,18);B.ring(.62,.04,'gold',C.gold,0,1.66+r*.9,-.45,PI/2);
    [-1,1].forEach(s=>{for(let q=-1;q<=1;q++){B.cyl(.07,.1,.24,'matte',0xd9372a,s*r*1.0,1.0,-.35+q*l*.34,8);B.ball(.075,'gold',C.gold,s*r*1.02,1.15,-.35+q*l*.34,1,1,1,8);}});};
  const collar=(bell,r)=>{B.ring(r||.52,.075,'matte',0xb3241b,0,1.72,.98,.72);B.ball(.17,'gold',C.gold,0,1.36,1.42,1,1,1,14);B.ball(.04,'gloss',0x3a1a10,0,1.27,1.56);};
  const ear=(x,y,r,h,c,ic,rz)=>[-1,1].forEach(s=>{H.add(new THREE.SphereGeometry(1,14,10),'fur',c,s*x,y,-.05,0,0,-s*rz,r,h,r*.55,0);H.add(new THREE.SphereGeometry(1,12,8),'fur',ic,s*x,y,.03+r*.2,0,0,-s*rz,r*.6,h*.76,r*.42,0);});
  const muzzle=(c,s,y,z,sx,sy,sz)=>H.add(new THREE.SphereGeometry(1,22,16),'fur',c,0,y,z,0,0,0,s*sx,s*sy,s*sz,0);
  const nostril=(x,y,z,c)=>[-1,1].forEach(s=>H.ball(.055,'gloss',c||0x3a201a,s*x,y,z,1,1.2,.6,8));
  const smile=(y,z,w)=>H.tube([[-w,y+.05,z-.06],[-w*.5,y-.03,z],[0,y+.02,z+.02],[w*.5,y-.03,z],[w,y+.05,z-.06]],.02,'gloss',0x5a201a,12);
  const antler=(c,s)=>[-1,1].forEach(q=>{H.tube([[q*.3,.7,-.1],[q*.55,1.15,-.2],[q*.5,1.65,-.1]],.075*s,'gold',c,10);H.tube([[q*.52,1.05,-.18],[q*.85,1.3,-.05]],.055*s,'gold',c,6);H.tube([[q*.54,1.35,-.17],[q*.8,1.7,-.2]],.045*s,'gold',c,6);});

  if(k==='horse'){torso(0xc0341f,.8,1.4);legs(0xa82a1a,0x2a1612,.21,{cuff:1});neck(0xc0341f,.44);saddle(0x237546,.8,1.25);collar(1,.5);hd.position.set(0,2.35,1.55);hr(.72,0xc93a24,.94,1,1);muzzle(0xe8a088,.72,-.32,.62,.62,.5,.62);nostril(.18,-.28,1.02);smile(-.5,.98,.22);doFace(.72,.94,1,1);ear(.36,.74,.15,.34,0xc0341f,0xf0a890,.25);
    for(let q=0;q<8;q++)B.ball(.24,'matte',q%2?0x3a1410:0x5a1c14,0,2.75-q*.2,1.02-q*.13,.55,1.2,1.1,10);H.ball(.26,'matte',0x3a1410,0,.72,.32,.8,.6,1.3,12);H.box(.12,.62,.05,'fur',0xfff4e6,0,.2,.7,0,.04,-.12);H.ring(.62,.04,'gold',C.gold,0,-.16,.32,.25);
    const t=m.tail=G(b,0,1.6,-1.55),T=new Part();[0,1,2,3,4].forEach(q=>T.ball(.26-q*.025,'matte',q%2?0x3a1410:0x5a1c14,sin(q)*.06,-.1-q*.27,-.18-q*.12,.9,1.2,.9,12));T.build(t);}
  if(k==='tiger'){const st=v=>sin(v.z*7+Math.abs(v.x)*2.2)>.62&&v.y>.95?col(0xf3bb45):col(0x2b2a33);torso(st,.88,1.4);legs(0x2b2a33,0xf4ead6,.27,{paw:1});neck(0x2b2a33,.5);saddle(0xb3241b,.88,1.05);collar(1,.58);hr(.86,0x2f2e38,1.08,.94,.94);[-1,1].forEach(s=>H.ball(.3,'fur',0xf8f0de,s*.2,-.3,.72,1,.8,.7,14));H.ball(.24,'fur',0xf8f0de,0,-.52,.62,1,.8,.8,12);H.ball(.12,'gloss',0xe07a7a,0,-.14,.95,1.3,.8,.7,10);doFace(.86,1.08,.94,.94);ear(.62,.64,.26,.26,0x2b2a33,0xe8a8a0,.3);[-1,1].forEach(s=>{H.ball(.3,'fur',0xf8f0de,s*.78,-.25,.18,.6,1,.8,12);H.add(new THREE.ConeGeometry(.045,.15,7),'gloss',0xffffff,s*.14,-.52,.86,PI);[0,1].forEach(q=>H.cyl(.01,.01,.55,'gloss',0xffffff,s*.62,-.28-q*.1,.72,4,0,s*.5,PI/2+s*(.1-q*.25)));});
    const t=m.tail=G(b,0,1.5,-1.6),T=new Part();T.tube([[0,0,0],[0,.15,-.6],[.1,.75,-.95],[.05,1.35,-.75]],.15,'fur',v=>sin(v.y*11+v.z*5)>.3?col(0xf3bb45):col(0x2b2a33),20);T.ball(.17,'fur',0x2b2a33,.05,1.38,-.74);T.build(t);}
  if(k==='ox'){torso(0x4f8f86,.98,1.42);belly(0x79b3a6,.98,1.42);legs(0x468279,0x2a2422,.27);neck(0x4f8f86,.55);saddle(0xd08a2c,.98,1.1);collar(1,.62);hr(.86,0x5a9c92,1.02,.92,.95);muzzle(0xe9c9b4,.86,-.38,.56,.72,.46,.6);nostril(.24,-.3,1.04);smile(-.56,.98,.26);H.ring(.15,.035,'gold',C.gold,0,-.5,1.08,.2);doFace(.86,1.02,.92,.95);[-1,1].forEach(s=>{H.tube([[s*.42,.62,0],[s*.86,.78,0],[s*1.08,1.15,.08],[s*.92,1.5,.18]],.13,'gloss',0xf3e6c8,14);H.ball(.12,'gold',C.gold,s*.92,1.5,.18);H.add(new THREE.SphereGeometry(1,12,9),'fur',0x468279,s*1.02,.2,-.05,0,0,-s*1.15,.17,.38,.1,0);});H.ball(.3,'matte',0x2f5f58,0,.78,.2,1.2,.6,1,12);
    const t=m.tail=G(b,0,1.75,-1.6),T=new Part();T.tube([[0,0,0],[0,-.1,-.25],[0,-.8,-.3]],.06,'fur',0x468279,10);T.ball(.17,'matte',0x2f5f58,0,-.95,-.3,.9,1.5,.9,10);T.build(t);}
  if(k==='rabbit'){m.gait='hop';torso(0xfffcf8,.94,1.25);legs(0xfffcf8,0xffeef0,.25,{paw:1});neck(0xfffcf8,.5);saddle(0x8d82dc,.94,1);collar(1,.6);hr(.9,0xfffdfa,1.04,.93,.93);[-1,1].forEach(s=>H.ball(.2,'fur',0xffffff,s*.15,-.28,.76,1.1,.8,.6,12));doFace(.9,1.04,.93,.93);m.x.ears=[-1,1].map(s=>{const g=G(hd,s*.34,.72,-.05),E=new Part();E.add(new THREE.SphereGeometry(1,16,12),'fur',0xfffcf8,0,.72,0,0,0,0,.25,.85,.15,0);E.add(new THREE.SphereGeometry(1,14,10),'fur',0xffb7c6,0,.7,.07,0,0,0,.15,.66,.11,0);E.build(g);return g;});H.ball(.12,'gold',C.gold,0,.62,.62,1,1,.5);H.ball(.07,'gloss',0xb9b4ec,0,.62,.68);
    const t=m.tail=G(b,0,1.5,-1.5),T=new Part();T.ball(.36,'fur',0xffffff,0,0,-.05);T.build(t);}
  if(k==='deer'){const sp=v=>{const q=sin(v.z*8)*sin(v.x*9+Math.floor(v.z*2.5));return q>.72&&v.y>1.4?col(0xf6cf8a):col(0xfdf8ef);};torso(sp,.76,1.3);legs(0xf6eee0,0x8a6a44,.18,{cuff:1});neck(0xfdf8ef,.4);saddle(0xd56a1c,.76,1.05);collar(1,.46);hd.position.set(0,2.4,1.5);hr(.74,0xfdf8ef,.98,.96,.96);muzzle(0xfffaf2,.74,-.3,.56,.5,.42,.6);H.ball(.11,'gloss',0x5a3a2c,0,-.2,.98,1.3,.85,.7,10);smile(-.4,.95,.14);doFace(.74,.98,.96,.96);antler(0xe8bd5c,1.05);[-1,1].forEach(s=>{H.add(new THREE.SphereGeometry(1,12,9),'fur',0xf6eee0,s*.86,.38,-.05,0,0,-s*1.05,.15,.36,.09,0);H.ball(.09,'matte',0xf57f9f,s*.52,1.02,-.1);});H.ball(.1,'gold',C.gold,0,.55,.6,1,1,.5);
    const t=m.tail=G(b,0,1.6,-1.45),T=new Part();T.ball(.2,'fur',0xffffff,0,.05,-.1,.8,1.3,.9);T.build(t);}
  if(k==='qilin'){torso(scale2(0x3fb8a4,0x1f7f86,11),.86,1.36);belly(0xf6dc9a,.86,1.36);legs(0x2a978f,0xe0ab45,.23,{cuff:1});neck(0x2fa598,.5);saddle(0xe56f92,.86,1.05);collar(1,.56);hr(.84,0x3fb8a4,1.03,.92,.94);muzzle(0xf6dc9a,.84,-.3,.6,.62,.42,.58);nostril(.17,-.16,1.04,0x9a5a1c);smile(-.42,1.02,.24);doFace(.84,1.03,.92,.94);antler(0xffc64a,.95);
    for(let q=0;q<11;q++){const a=q/10*PI*1.3-PI*.15;H.add(new THREE.ConeGeometry(.17,.62,8),'matte',q%2?0xffb03a:0xf2683a,cos(a)*.82,.06+sin(a)*.78,-.42,-.5,0,a-PI/2);}for(let q=0;q<6;q++)B.add(new THREE.ConeGeometry(.15,.5,7),'matte',q%2?0xffb03a:0xf2683a,0,2.45-q*.16-(q>3?.1:0),.95-q*.2,-.6);[-1,1].forEach(s=>H.tube([[s*.42,-.22,.95],[s*.8,-.1,1.15],[s*1.1,-.3,1.1]],.028,'gold',C.gold,10));
    const t=m.tail=G(b,0,1.6,-1.5),T=new Part();[[0,.1,-.2,.3],[0,.4,-.5,.3],[.1,.8,-.65,.27],[0,1.2,-.6,.2]].forEach((a,q)=>T.ball(a[3],'matte',q%2?0xffb03a:0xf2683a,a[0],a[1],a[2],.8,1.25,1,12));T.build(t);}
  if(k==='turtle'){m.seat=1.62;legs(0x4f9a72,0x3f7f5c,.3,{w:.85});B.add(new THREE.SphereGeometry(1,96,40,0,PI*2,0,PI/2),'gloss',v=>{const a=Math.atan2(v.x,v.z+.25),r=Math.hypot(v.x,v.z+.25);const e=Math.min(r>.4?ang(a*(r<.85?6:12),0)*r/(r<.85?.9:1.8):9,Math.abs(r-.4)*5,Math.abs(r-.85)*5);return e<.2?col(0xe0ab45):col(r<.4?0x4f78a0:r<.85?0x3a5f86:0x2c4766);},0,.92,-.25,0,0,0,1.32,1.12,1.52,0);B.lathe([[1.2,.78],[1.4,.82],[1.42,.94],[1.3,1]],'gloss',0xe0ab45,0,0,-.25,1,36);B.ball(1,'fur',0xe8d9a0,0,.84,-.25,1.2,.28,1.4,24);B.tube([[0,1,1],[0,1.3,1.4],[0,1.75,1.6]],.36,'fur',0x5aa87e,8);
    hd.position.set(0,2,1.75);hr(.74,0x63b588,1.06,.94,.98);doFace(.74,1.06,.94,.98);H.ball(.09,'gold',C.gold,0,.62,.4);B.lathe([[0,.02],[.6,.04],[.66,.14],[.56,.2],[0,.16]],'matte',0xb3241b,0,2.25,-.45,1,22);B.cyl(.48,.6,.5,'matte',0x8f1c16,0,2.03,-.45,18);B.ring(.62,.04,'gold',C.gold,0,2.39,-.45,PI/2);
    const s=m.x.snake=G(b),S=new Part();S.tube([[-1.2,.9,-1.6],[-.4,1.05,-2],[1.1,1.1,-1.5],[1.62,1.15,-.2],[1.35,1.2,.95],[1.1,1.65,1.3],[1.25,2.35,1.2],[1.15,2.8,1.35]],.17,'gloss',v=>sin(v.x*9+v.z*9+v.y*6)>.35?col(0xe0ab45):col(0xb3342a),46);S.ball(.27,'gloss',0xc23a2e,1.14,2.9,1.48,1,.85,1.25,16);[-1,1].forEach(q=>{S.ball(.075,'gloss',0xffffff,1.14+q*.15,3,1.66,1,1,1,9);S.ball(.045,'gloss',0x1a1010,1.14+q*.16,3,1.72,1,1,1,8);});S.tube([[1.14,2.84,1.8],[1.14,2.82,2.02]],.018,'gloss',0xff8fa0,4);S.build(s);}
  if(k==='dragon'){m.gait='fly';m.hover=.42;m.seat=1.45;hd.position.set(0,2.05,1.75);
    const spine=[[0,1.9,1.5],[0,1.45,1],[0,1.2,.3],[0,1.2,-.6],[0,1.35,-1.6],[0,1.75,-2.7],[0,1.7,-3.8],[0,1.45,-4.8],[0,1.6,-5.7]],cv=new THREE.CatmullRomCurve3(spine.map(a=>V(...a)));
    const g=new THREE.TubeGeometry(cv,90,1,20,false),ps=g.attributes.position,q=V(0,0,0);for(let i=0;i<=90;i++){const c0=cv.getPointAt(i/90),r=.6*(i<14?.72+.28*i/14:1)*Math.pow(1-Math.max(0,(i-30)/60),.75)+.05;for(let j=0;j<=20;j++){const n=i*21+j;q.fromBufferAttribute(ps,n).sub(c0).multiplyScalar(r).add(c0);ps.setXYZ(n,q.x,q.y,q.z);}}g.computeVertexNormals();
    B.add(g,'glossW',v=>{const c=cv.getPoint(Math.min(1,Math.max(0,(1.5-v.z)/7.2)));if(v.y<c.y-.22)return col(sin(v.z*16)>0?0xffe9b0:0xf0c878);return sin(v.z*13)*sin(Math.atan2(v.x,v.y-c.y)*7+Math.floor(v.z*13/PI)*1.57)>.1?col(0xf09a10):col(0xb85f08);},0,0,0,0,0,0,1,1,1,0);
    for(let i=0;i<26;i++){const t=.03+i*.037,c0=cv.getPointAt(Math.min(.98,t)),r=.6*Math.pow(1-Math.max(0,(t*90-30)/60),.75);if(c0.z<.35&&c0.z>-1)continue;B.add(new THREE.ConeGeometry(.13,.46*(1-t*.4),6),'matteW',i%2?0xe2442f:0xf0683a,0,c0.y+r+.1,c0.z,-.5);}
    [0,1,2,3,4].forEach(i=>B.add(new THREE.SphereGeometry(1,12,9),'matteW',i%2?0xe2442f:0xffa03a,(i-2)*.16,1.6+(2-Math.abs(i-2))*.12,-6.05-(2-Math.abs(i-2))*.18,0,(i-2)*-.3,0,.12,.2,.55,0));
    [[1,.5],[-1,.5],[1,-2.2],[-1,-2.2]].forEach(([s,z],j)=>{const l=G(b,s*.5,1.1,z),L=new Part();L.tube([[0,0,0],[s*.3,-.2,.1],[s*.34,-.55,-.05]],.15,'gloss',0xe09a1e,8);[-1,0,1].forEach(e=>L.add(new THREE.ConeGeometry(.055,.26,6),'gold',0xfff2c8,s*.34+e*.12,-.68,.1,PI/2+.6));L.ball(.18,'gloss',0xe08c10,s*.34,-.6,0,1,.8,1,10);L.ball(.16,'matte',0xe2442f,s*.42,-.2,-.18,.6,1,1.5,8);L.build(l);l.userData.j=j;m.legs.push(l);});
    hr(.86,0xf09a10,1.05,.9,.95);muzzle(0xffb733,.86,-.26,.66,.72,.4,.68);[-1,1].forEach(s=>H.ball(.16,'fur',0xffb733,s*.26,-.06,1.12,1,.8,.8,12));nostril(.24,-.04,1.24,0x8a3a10);smile(-.4,1.18,.34);doFace(.86,1.05,.9,.95);antler(0xfff0c0,1.15);H.tube([[-.4,-.36,.95],[0,-.6,.95],[.4,-.36,.95]],.09,'fur',0xfff0c8,10);
    [-1,1].forEach(s=>{H.tube([[s*.42,-.14,1.15],[s*.95,.12,1.35],[s*1.4,-.2,1.05],[s*1.7,.1,.8]],.035,'gold',C.gold,16);for(let q=0;q<4;q++)H.add(new THREE.ConeGeometry(.17,.72,8),'matte',q%2?0xe2442f:0xffa03a,s*(.82+q*.02),.42-q*.24,-.4,-.7,0,-s*(.9+q*.35));H.add(new THREE.SphereGeometry(1,12,9),'fur',0xe89a1c,s*.86,.42,-.1,0,0,-s*.9,.13,.34,.09,0);});for(let q=0;q<5;q++)H.add(new THREE.ConeGeometry(.17,.7,8),'matte',q%2?0xe2442f:0xffa03a,(q-2)*.2,.72-Math.abs(q-2)*.1,-.5,-.9,0,-(q-2)*.2);
    H.ball(.27,'lantern',0xffb060,0,-.62,1.35,1,1,1,18);[-1,1].forEach(s=>H.ball(.12,'gold',C.gold,s*.2,-.72,1.25));
    B.lathe([[0,.02],[.6,.04],[.66,.14],[.56,.2],[0,.16]],'matte',0xb3241b,0,2.01,-.45,1,22);B.cyl(.48,.6,.5,'matte',0x8f1c16,0,1.79,-.45,18);B.ring(.62,.04,'gold',C.gold,0,2.15,-.45,PI/2);}
  if(k==='phoenix'||k==='rooster'){
    const ph=k==='phoenix';m.gait=ph?'fly':'bird';m.hover=ph?.6:.12;m.seat=ph?1.6:1.62;const c1=ph?0xe8492f:0xfdf3e2,c2=ph?0xffa63a:0xf3c98a;
    B.add(new THREE.SphereGeometry(1,36,26),'fur',v=>{const f=sin(v.z*10)*sin(Math.atan2(v.x,v.y-1.3)*8+Math.floor(v.z*10/PI)*1.57)>.25;return col(f?c2:c1);},0,1.3,-.25,-.12,0,0,.86,.82,1.28,.1);B.ball(.62,'fur',ph?0xffc85a:0xfffaf0,0,1.25,.55,1,1.05,.8,20);
    B.tube([[0,1.45,.55],[0,1.75,.98],[0,ph?2.05:2.2,1.25]],ph?.36:.44,'fur',ph?0xf2683a:0xe8a24a,10);if(!ph)for(let q=0;q<12;q++){const a=q*PI/6;B.add(new THREE.SphereGeometry(1,9,7),'fur',q%2?0xd9782c:0xf0b050,cos(a)*.46,1.82,.86+sin(a)*.4,.4,0,0,.13,.36,.1);}
    hd.position.set(0,ph?2.28:2.55,1.42);hr(ph?.66:.7,c1===0xfdf3e2?0xfdf3e2:0xf05a36,1,.96,.98);H.add(new THREE.ConeGeometry(.17,.5,10),'gold',0xffc64a,0,-.1,.86,PI/2+.15);doFace(ph?.66:.7,1,.96,.98);
    if(ph){[-1,0,1].forEach(q=>{H.tube([[q*.08,.6,-.05],[q*.24,1.05,-.25],[q*.38,1.3,-.6]],.035,'gold',C.gold,10);H.ball(.12,'gloss',[0x2ab0a0,0xffc64a,0x2ab0a0][q+1],q*.38,1.33,-.62,1,1.2,1,10);});for(let q=0;q<5;q++)B.ball(.22,'fur',q%2?0xffb03a:0x1f9a94,0,1.62+q*.1,.5+q*.13,.75,1,.9,10);}
    else{[[0,.66,.3,.2],[0,.8,.05,.24],[0,.72,-.24,.2]].forEach(a=>H.ball(a[3],'gloss',0xd9301f,a[0],a[1],a[2],.5,1.2,1,12));[-1,1].forEach(s=>H.ball(.13,'gloss',0xd9301f,s*.12,-.42,.72,.8,1.5,.7,10));}
    [-1,1].forEach(s=>{const w=G(b,s*.72,1.62,.05),W=new Part(),n=ph?7:5,L=ph?1.9:.95;for(let q=0;q<n;q++){const t=q/(n-1),l=L*(1-t*.35);W.add(new THREE.SphereGeometry(1,12,9),'fur',v=>[col(0xffb63a),col(0xf2683a),col(ph?0x1f9a94:0x9a4a22)][q%3],s*(.2+l*.5),-.02-q*.03,-t*1.25,0,s*(t*.75+.05),-s*.05,l*.6,.06,.24,0);}W.ball(.32,'fur',c1,s*.12,0,-.3,1,.5,1.7,14);W.build(w);w.userData.s=s;m.wings.push(w);
      const l=G(b,s*.32,.85,-.1),T=new Part();T.ball(.3,'fur',c1,0,0,0,.9,1.1,1,12);T.cyl(.07,.07,.6,'gloss',0xe0a13a,0,-.4,0,8);[-1,0,1].forEach(e=>T.cyl(.045,.03,.34,'gloss',0xe0a13a,e*.12,-.7,.14,6,PI/2,0,-e*.4));T.build(l);l.userData.j=s>0?0:1;m.legs.push(l);});
    if(ph)[-2,-1,0,1,2].forEach(q=>{const l=4.8-Math.abs(q)*.6;B.tube([[q*.12,1.55,-1.3],[q*.34,1.9,-2.2],[q*.52,1.7,-3.4],[q*.62,1.5,-1.2-l]],.075,'goldW',0xf2902f,20);for(let j=0;j<6;j++){const t=j/6;B.add(new THREE.SphereGeometry(1,10,7),'matteW',[0xf2683a,0xffb03a,0x1f9a94][(j+q+3)%3],q*(.2+t*.45),1.82-t*.25,-1.7-t*(l-.6),0,0,0,.24,.05,.42,0);}B.ball(.3,'matteW',0x1f9a94,q*.63,1.5,-1.35-l,1,.25,1.35,12);B.ball(.17,'goldW',C.gold,q*.63,1.56,-1.35-l,1,.3,1.2,10);});
    else{const t=m.tail=G(b,0,1.6,-1.3),T=new Part();[-2,-1,0,1,2].forEach(q=>T.tube([[q*.1,0,0],[q*.22,.8,-.35],[q*.34,1.15,-.95],[q*.42,.75,-1.45]],.14,'gloss',[0x1f6a58,0x2a4f8a,0xb3342a,0x2a4f8a,0x1f6a58][q+2],14));T.build(t);}
    B.lathe([[0,.02],[.55,.04],[.62,.14],[.52,.2],[0,.16]],'matte',ph?0x157f7a:0xb3241b,0,2.25,-.45,1,22);B.cyl(.48,.6,.5,'matte',0x8f1c16,0,2.03,-.45,18);B.ring(.58,.04,'gold',C.gold,0,2.39,-.45,PI/2);}
  hd.position.y-=k==='phoenix'?0:.24;hd.position.z+=.12;hd.scale.setScalar(k==='dragon'?.95:.86);m.seat+=.42;m.sz-=.1;B.build(b);H.build(hd);cloud(root,1,.12);m.hy=hd.position.y;return m;
};
/* ---------- ท่าทาง ---------- */
O.animMount=function(m,t,mv){
  const g=m.gait,w=mv?1:0;let y=m.hover+sin(t*2)*.05;m.b.rotation.set(0,0,0);
  if(g==='fly'){y+=sin(t*2.2)*.14;m.b.rotation.x=w*.05+sin(t*1.8)*.03;m.b.rotation.z=sin(t*1.5)*.04;m.legs.forEach((l,i)=>l.rotation.x=.3+sin(t*2.4+i)*.18);m.wings.forEach(a=>{const f=sin(t*(mv?6:3))*(mv?.55:.3)+.42;a.rotation.z=a.userData.s*f;});}
  else if(g==='hop'){const j=mv?Math.abs(sin(t*5.5)):Math.max(0,sin(t*1.1)-.93)*4;y+=j*.75;m.b.rotation.x=mv?-cos(t*11)*.1:0;m.legs.forEach((l,i)=>l.rotation.x=(i<2?-1:1)*j*.7);}
  else{const s=g==='bird'?9:8;y+=w*Math.abs(sin(t*s))*.09;m.b.rotation.x=w*sin(t*s*2)*.025;m.legs.forEach(l=>{const j=l.userData.j;l.rotation.x=w*sin(t*s+((j===0||j===3)?0:PI))*.55;});m.wings.forEach(a=>a.rotation.z=a.userData.s*(-1.05+Math.max(0,sin(t*1.4)-.8)*3+w*sin(t*s)*.08));}
  m.b.position.y=y;m.head.rotation.set(sin(t*1.3)*.06+w*sin(t*8)*.04,mv?0:sin(t*.6)*.3,sin(t*.9)*.05);
  if(m.tail)m.tail.rotation.set(sin(t*1.7)*.08,sin(t*2.4)*.4,0);
  if(m.x.ears)m.x.ears.forEach((e,i)=>e.rotation.z=(i?-1:1)*(.14+Math.max(0,sin(t*2.6+i))*.12)-(0)),0;
  if(m.x.snake)m.x.snake.position.set(sin(t*1.5)*.04,sin(t*2)*.05,0);
  m.face.to((t%4.1)<.14?'blink':'open');m.y=y;
};
const WORK={write:'brush',paint:'brush',read:'book',tea:'cup',cook:'ladle',drill:'spear'};
O.animChar=function(p,t,a,mode){/* mode: ride | walk | at */
  const b=p.body,h=p.head,L=p.arms[0],R=p.arms[1],x=p.x,s=sin;
  b.position.set(0,s(t*2.2)*.025,0);b.rotation.set(0,0,0);h.rotation.set(0,s(t*.7)*.16,s(t*1.1)*.03);
  L.rotation.set(0,0,-.42+s(t*2.2)*.04);R.rotation.set(0,0,.42-s(t*2.2)*.04);p.feet.forEach((f,k)=>{f.position.set(k?.3:-.3,.12,.22);f.rotation.x=0;});
  let fs=(t%3.7)<.14?'blink':'open';const act=mode==='at'?a:mode,W=mode==='at'?WORK[a]:null;
  Object.keys(p.tools).forEach(k=>p.tools[k].visible=k===W);const sh=mode!=='at'||['guard','stand','sign','bow','throne','look'].includes(a);p.prop.visible=sh;if(p.prop2)p.prop2.visible=sh;
  if(x.beads)x.beads.forEach((g,k)=>g.rotation.set(s(t*2.6+k)*.07+(mode==='ride'?s(t*8)*.08:0),0,s(t*3+k)*.06));
  if(x.flaps)x.flaps.forEach((f,k)=>f.rotation.z=(k?1:-1)*s(t*5)*.09);
  const sit=()=>p.feet.forEach((f,k)=>{f.position.set(k?.3:-.3,.2,.62);f.rotation.x=.3;});
  const both=(rx,rz)=>{L.rotation.set(rx,0,rz);R.rotation.set(rx,0,-rz);};
  switch(act){
   case'ride':sit();L.rotation.set(-.8+s(t*8)*.04,0,.1);R.rotation.set(-.55,0,.35);p.feet.forEach((f,k)=>f.position.set(k?.62:-.62,.1,.3));break;
   case'walk':b.position.y+=Math.abs(s(t*9))*.1;b.rotation.z=s(t*9)*.05;L.rotation.x=s(t*9)*.55;R.rotation.x=-s(t*9)*.4;p.feet.forEach((f,k)=>{f.position.z=.22+s(t*9+k*PI)*.28;f.position.y=.12+Math.max(0,cos(t*9+k*PI))*.14;});break;
   case'throne':sit();L.rotation.set(-.35,0,-.55);R.rotation.set(-1,0,.15);h.rotation.set(Math.max(0,s(t*1.6))*.22,s(t*.5)*.2,0);break;
   case'bow':{const q=Math.max(0,s(t*1.1));b.rotation.x=q*.38;both(-1.25,.3);if(q>.5)fs='blink';break;}
   case'sit':sit();both(-.55,.12);break;
   case'talk':sit();L.rotation.set(-.55,0,.1);R.rotation.set(-1.2+s(t*4)*.3,0,.35+s(t*3)*.2);if(s(t*9)>0)fs='talk';break;
   case'tea':{sit();const q=Math.max(0,Math.min(1,s(t*.9)*2));L.rotation.set(-.6-q*.7,0,.35);R.rotation.set(-.85-q*.95,0,-.15-q*.2);if(q>.8)fs='happy';h.rotation.x=-q*.08;break;}
   case'write':if(p.lift>.3)sit();L.rotation.set(-1,0,.25);R.rotation.set(-1.05+s(t*7)*.06,0,-.05+s(t*3.4)*.16);h.rotation.set(.22,s(t*1.7)*.1,0);break;
   case'paint':if(p.lift>.3)sit();L.rotation.set(-.9,0,.1);R.rotation.set(-1.35+s(t*2.6)*.25,0,.05+s(t*1.9)*.3);h.rotation.set(.1,s(t*1.9)*.12,s(t*.8)*.08);break;
   case'read':if(p.lift>.3)sit();L.rotation.set(-1.15,0,.42);R.rotation.set(-1.1,0,-.3);h.rotation.set(.2,s(t*1.1)*.16,0);break;
   case'reach':R.rotation.set(-2.5+s(t*1.4)*.35,0,.1);L.rotation.set(-1.7-s(t*1.4)*.3,0,-.1);h.rotation.x=-.2;b.position.y+=Math.max(0,s(t*1.4))*.12;break;
   case'mirror':sit();R.rotation.set(-2.2+s(t*3)*.18,0,.25);L.rotation.set(-1.2,0,.2);h.rotation.z=s(t*1.6)*.12;fs=fs==='open'?'happy':fs;break;
   case'play':sit();L.rotation.set(-1+s(t*5)*.12,0,.05-s(t*2.3)*.2);R.rotation.set(-1+s(t*5.7+1)*.14,0,.05+s(t*2.9)*.2);h.rotation.set(.12,s(t*1.4)*.14,s(t*1.4)*.08);if(s(t*.7)>.2)fs='blink';break;
   case'sleep':b.rotation.x=-PI/2;b.rotation.z=0;b.position.set(0,.05,1.1);both(-.5,.2);h.rotation.set(0,0,s(t*.8)*.05);b.scale.setScalar(1+s(t*1.6)*.008);fs='blink';break;
   case'doze':sit();both(-.55,.12);h.rotation.set(.3+s(t*.9)*.07,0,.16);b.position.y=s(t*1.1)*.03;fs='blink';break;
   case'curl':b.position.y+=.45+s(t*1.5)*.12;sit();both(-1.05,.55);h.rotation.set(0,0,0);fs='blink';break;
   case'munch':sit();{const q=Math.max(0,s(t*1.3));both(-.9-q*.8,.3);if(q>.6)fs=s(t*12)>0?'talk':'open';}break;
   case'cook':L.rotation.set(-1,0,.1);R.rotation.set(-1.05+s(t*4)*.12,0,.05+cos(t*4)*.22);h.rotation.x=.16;b.rotation.y=s(t*4)*.05;break;
   case'chop':L.rotation.set(-1,0,.3);R.rotation.set(-1.25+Math.abs(s(t*7))*.45,0,-.12);h.rotation.x=.2;break;
   case'pound':both(-1.3+Math.abs(s(t*4))*.5,.32);b.position.y+=-Math.abs(s(t*4))*.05;h.rotation.x=.15;break;
   case'drum':L.rotation.set(-1.6+s(t*6)*.5,0,.1);R.rotation.set(-1.6-s(t*6)*.5,0,-.1);if(s(t*2)>0)fs='talk';break;
   case'drill':{const q=s(t*3.4);b.rotation.y=.5-q*.2;b.position.z=q*.35;R.rotation.set(-1.45,0,-.1);L.rotation.set(-1.25,0,.5);break;}
   case'guard':h.rotation.y=s(t*.8)*.4;R.rotation.set(-.35,0,.5);break;
   case'sign':{const q=Math.max(0,s(t*.8));L.rotation.set(-q*2.4,0,-.5-q*.3+(q?s(t*8)*.22*q:0));if(q>.4)fs='happy';break;}
   case'look':h.rotation.set(.05,s(t*1.2)*.12,s(t*.9)*.1);both(-.9,.4);if(s(t*.8)>.3)fs='happy';break;
   default:both(-1,.42);
  }
  if(act!=='sleep')b.scale.setScalar(1);
  p.face.to(fs);
};
}
