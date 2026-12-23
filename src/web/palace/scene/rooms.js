/* วังจิ๋ว: ตัวอาคารที่เปิดดูข้างในได้ + เฟอร์นิเจอร์ + จุดที่ตัวละครใช้งาน */
import * as THREE from 'three';

export default function(O){
const {V,col,rnd,M,Part,uvs,plane,roof,gable}=O,PI=Math.PI;
const C={wood:0x7a4426,dark:0x4d2817,rose:0x8c3b24,light:0xb98350,gold:0xf9a820,red:0xb5281c,lac:0xc43a26,ivory:0xf3e6cb,marble:0xe0d6c2,marble2:0xc8bca5,jade:0x3f9c84,blue:0x2c5fa8,white:0xfbf6ea,ink:0x2a211c,porc:0xeef3f5,green:0x4f8a4a,brass:0xcf8a24,paper:0xfbf1d8};
O.C=C;

/* ================= เฟอร์นิเจอร์ ================= */
const F={};
F.table=(P,w,d,h,c)=>{c=c||C.wood;P.box(w,.14,d,'gloss',c,0,h,0,0,.05);P.box(w-.3,.2,d-.3,'solid',c,0,h-.17,0,0,.03);
  [-1,1].forEach(i=>[-1,1].forEach(k=>{P.box(.17,h-.2,.17,'solid',c,i*(w/2-.24),(h-.2)/2,k*(d/2-.24),0,.05);P.box(.24,.12,.24,'gold',C.brass,i*(w/2-.24),.06,k*(d/2-.24),0,.04);}));
  [-1,1].forEach(k=>P.box(w-.7,.09,.07,'solid',c,0,.5,k*(d/2-.24),0,.02));};
F.brushes=(P,x,y,z)=>{P.cyl(.15,.13,.32,'gloss',C.jade,x,y+.16,z,12);for(let i=0;i<4;i++){const a=i*1.57;P.cyl(.02,.02,.5,'solid',C.light,x+Math.cos(a)*.07,y+.5,z+Math.sin(a)*.07,5,Math.sin(a)*.2,0,-Math.cos(a)*.2);P.ball(.045,'solid',i%2?C.ink:C.white,x+Math.cos(a)*.125,y+.76,z+Math.sin(a)*.125,1,1.6,1,7);}};
F.books=(P,x,y,z,n,ry)=>{const q=P.at(x,y,z,ry||0),cs=[0x2c5fa8,0xb5281c,0x3f7f5e,0xc98a2b,0x6a4a8f];for(let i=0;i<n;i++){const w=.62-rnd()*.1;q.box(w,.12,.44,'solid',cs[(i*2+n)%5],rnd()*.06,.06+i*.13,0,rnd()*.3-.15,.02);q.box(w-.05,.08,.42,'matte',C.paper,.05+rnd()*.03,.06+i*.13,.03,0,0);}};
F.scroll=(P,x,y,z,ry,l)=>{const q=P.at(x,y,z,ry||0);q.cyl(.085,.085,l||.8,'matte',C.paper,0,.085,0,12,0,0,PI/2);[-1,1].forEach(k=>q.cyl(.045,.045,.14,'gloss',C.rose,k*((l||.8)/2+.06),.085,0,8,0,0,PI/2));q.cyl(.09,.09,.1,'solid',C.lac,0,.085,0,12,0,0,PI/2);};
F.sheet=(P,x,y,z,ry,w,d,cell)=>P.at(x,y,z,ry||0).art(cell||'script',w||.9,d||.7,0,.012,0,-PI/2,0,0);
F.ink=(P,x,y,z)=>{P.box(.36,.08,.26,'solid',C.ink,x,y+.04,z,0,.03);P.cyl(.1,.1,.02,'gloss',0x101010,x,y+.085,z,12);};
F.abacus=(P,x,y,z,ry)=>{const q=P.at(x,y,z,ry||0);q.box(1,.08,.5,'solid',C.dark,0,.05,0,0,.02);for(let i=0;i<8;i++){q.cyl(.012,.012,.44,'gold',C.brass,-.42+i*.12,.12,0,5,PI/2);for(let k=0;k<4;k++)q.ball(.05,'gloss',k?C.lac:C.ink,-.42+i*.12,.12,-.15+k*.1+(i%3)*.02,1,1,.75,7);}};
F.lamp=(P,x,y,z)=>{P.cyl(.16,.2,.06,'gold',C.brass,x,y+.03,z,12);P.cyl(.03,.03,.34,'gold',C.brass,x,y+.2,z,6);P.cyl(.18,.14,.34,'lantern',0xffb070,x,y+.52,z,10);P.cyl(.05,.19,.12,'gold',C.brass,x,y+.75,z,10);};
F.teapot=(P,x,y,z,c)=>{c=c||0x9a4a2c;P.ball(.2,'gloss',c,x,y+.17,z,1,.85,1,12);P.ball(.06,'gloss',c,x,y+.37,z,1,1,1,7);P.cyl(.03,.05,.22,'gloss',c,x+.24,y+.2,z,7,0,0,-.9);P.ring(.11,.025,'gloss',c,x-.22,y+.19,z);};
F.cup=(P,x,y,z,c)=>P.lathe([[0,0],[.06,0],[.07,.03],[.1,.13],[.085,.13],[.05,.04],[0,.04]],'gloss',c||C.porc,x,y,z,1,10);
F.vase=(P,x,y,z,s,c)=>P.lathe([[0,0],[.28,0],[.32,.06],[.46,.45],[.44,.8],[.2,1.08],[.17,1.28],[.27,1.4],[.22,1.4],[.12,1.25],[0,1.2]],'gloss',c||(p=>Math.sin(p.y*16)>.55?col(C.blue):col(C.porc)),x,y,z,s||1,18);
F.plum=(P,x,y,z,s)=>{F.vase(P,x,y,z,s*.7);const q=P.at(x,y+.9*s,z,rnd()*6,s);[[.5,1.3],[-.45,1.1],[.1,1.7]].forEach(([a,b],i)=>{q.tube([[0,0,0],[a*.3,b*.5,.1*i],[a,b,.1]],.035,'solid',C.dark,8);for(let k=0;k<5;k++)q.ball(.095,'matte',k%2?0xf07f9f:0xffb4c6,a*(.4+k*.15)+rnd()*.12,b*(.5+k*.12),.12*rnd(),1,.8,1,7);});};
F.pot=(P,x,z,kind,s)=>{s=s||1;const q=P.at(x,0,z,0,s);q.lathe([[0,0],[.34,0],[.4,.08],[.52,.6],[.6,.66],[.58,.74],[.46,.74],[.44,.6],[0,.6]],'gloss',kind==='bamboo'?0x2f7f73:0x2c5fa8,0,0,0,1,16);
  if(kind==='bamboo')for(let i=0;i<5;i++){const a=i*1.3,X=Math.cos(a)*.2,Z=Math.sin(a)*.2,h=1.7+i*.24;q.cyl(.045,.05,h,'gloss',0x6fae4a,X,.6+h/2,Z,7);for(let k=0;k<5;k++)q.ball(.2,'matte',k%2?0x5f9f48:0x86c25f,X+Math.cos(a+k*2)*.22,1.2+h*.18*k,Z+Math.sin(a+k*2)*.22,1.3,.24,.45,7);}
  else{q.tube([[0,.6,0],[.18,1,.05],[-.12,1.4,0],[.22,1.8,.05]],.1,'solid',C.dark,10);[[.3,1.95,0,.5],[-.42,1.5,.1,.42],[.55,1.35,-.05,.36],[-.05,2.15,0,.36]].forEach(p=>q.ball(p[3],'matte',v=>v.y>1.95*s?col(0x6fb35d):col(0x3f8450),p[0],p[1],p[2],1.25,.5,1,10));}};
F.stand=(P,x,z)=>{const q=P.at(x,0,z);q.cyl(.38,.46,.16,'gloss',C.rose,0,.08,0,8);q.cyl(.07,.09,2.5,'gloss',C.rose,0,1.35,0,8);q.cyl(.36,.36,.08,'gloss',C.rose,0,2.62,0,6);q.cyl(.34,.28,.8,'lantern',0xffa25c,0,3.05,0,6);q.cyl(.12,.46,.24,'gold',C.gold,0,3.56,0,6);q.ball(.1,'gold',C.gold,0,3.74,0);for(let i=0;i<6;i++){const a=i*PI/3+PI/6;q.cyl(.025,.025,.84,'gold',C.gold,Math.cos(a)*.34,3.05,Math.sin(a)*.34,5);q.cyl(.03,.012,.36,'solid',C.lac,Math.cos(a)*.46,3.26,Math.sin(a)*.46,5);}};
F.chair=(P,x,z,ry,c)=>{const q=P.at(x,0,z,ry);c=c||C.rose;q.box(1.35,.13,1.15,'gloss',c,0,.92,0,0,.05);q.box(1.1,.12,.95,'matte',0xc9372c,0,1.03,.02,0,.05);
  [-1,1].forEach(i=>{q.cyl(.06,.06,.9,'solid',c,i*.58,.45,.46,8);q.cyl(.06,.06,2.1,'solid',c,i*.58,1.05,-.48,8);q.cyl(.05,.05,.62,'solid',c,i*.6,1.22,.3,8);q.tube([[i*.6,1.52,.42],[i*.64,1.55,0],[i*.58,1.7,-.48]],.055,'gloss',c,8);});
  q.box(.42,1,.06,'gloss',c,0,1.52,-.5,0,.03,-.08);q.tube([[-.72,2.08,-.5],[-.3,2.17,-.54],[0,2.12,-.54],[.3,2.17,-.54],[.72,2.08,-.5]],.07,'gloss',c,12);q.cyl(.13,.13,.03,'gold',C.gold,0,1.75,-.5,12,PI/2-.08);q.box(1.1,.07,.07,'solid',c,0,.25,.46,0,.02);};
F.drumStool=(P,x,z,c)=>P.lathe([[0,0],[.4,0],[.42,.05],[.54,.32],[.54,.6],[.42,.88],[.4,.93],[0,.95]],'gloss',c||(p=>(p.y>.78||p.y<.16)?col(C.blue):Math.sin(Math.atan2(p.z-z,p.x-x)*6)>.3&&p.y>.3&&p.y<.65?col(0x6f9fd0):col(C.porc)),x,0,z,1,20);
F.cushion=(P,x,z,c)=>{P.lathe([[0,0],[.68,0],[.78,.1],[.72,.24],[.4,.3],[0,.28]],'matte',c||0xb5281c,x,0,z,1,20);P.ball(.07,'gold',C.gold,x,.29,z);};
F.rug=(P,w,d,x,z,cell,ry)=>{P.box(w,.05,d,'matte',cell==='rugBlue'?0x1a3e63:0x8d1c15,x,.025,z,ry||0,.02);P.at(x,.056,z,ry||0).art(cell||'rug',w-.1,d-.1,0,0,0,-PI/2,0,0);};
F.shelf=(P,x,z,ry,w,h,mode)=>{const q=P.at(x,0,z,ry),n=Math.max(3,Math.round(h/1.15)),cs=[0x2c5fa8,0xb5281c,0x3f7f5e,0xd09a3a,0x6a4a8f,0x8a5a34,0xf0dfb4];
  [-1,1].forEach(k=>q.box(.13,h,.95,'solid',C.wood,k*w/2,h/2,0,0,.03));q.box(w,h,.06,'solid',C.dark,0,h/2,-.44,0,0);q.box(w+.4,.16,1.08,'gloss',C.rose,0,h+.04,0,0,.05);
  for(let i=0;i<n;i++){const y=.14+i*(h-.1)/n;q.box(w,.09,.92,'solid',C.wood,0,y,0,0,.02);let X=-w/2+.2;const gap=(h-.1)/n-.12;
    while(X<w/2-.34){const r=rnd();
      if(mode==='jar'){q.lathe([[0,0],[.16,0],[.24,.16],[.22,.42],[.13,.5],[.14,.56],[0,.56]],'gloss',[0x9a4a2c,0xeef3f5,0x3f9c84,0x2c5fa8,0xd09a3a][Math.floor(rnd()*5)],X+.18,y+.05,.05,1,10);q.cyl(.15,.15,.09,'matte',C.lac,X+.18,y+.65,.05,9);X+=.6;}
      else if(mode==='bowl'){const k=1+Math.floor(rnd()*4);for(let b=0;b<k;b++)q.cyl(.24,.13,.11,'gloss',b%2?C.porc:0x8fb8d8,X+.22,y+.12+b*.08,.05,12);X+=.62;}
      else if(r<.62){const k=3+Math.floor(rnd()*4);for(let b=0;b<k&&X<w/2-.2;b++){const bh=gap*(.6+rnd()*.28);q.box(.13,bh,.62,'solid',cs[Math.floor(rnd()*7)],X+.07,y+.05+bh/2,.06,0,.015);X+=.15;}X+=.06;}
      else if(r<.86){for(let b=0;b<5;b++){const bx=X+.12+(b%3)*.19+(b>2?.1:0),by=y+.14+(b>2?.17:0);if(bx<w/2-.12){q.cyl(.09,.09,.7,'matte',C.paper,bx,by,.06,9,PI/2);q.cyl(.045,.045,.8,'gloss',C.rose,bx,by,.07,7,PI/2);}}X+=.72;}
      else{F.vase(q,X+.25,y+.05,.08,Math.min(.5,gap*.62),[0x3f9c84,0xc43a26,0xeef3f5][Math.floor(rnd()*3)]);X+=.58;}
    }}};
F.screen=(P,x,z,ry,cells,h,gold)=>{const q=P.at(x,0,z,ry),n=cells.length,w=1.55;cells.forEach((c,i)=>{const k=i%2?1:-1,X=(i-(n-1)/2)*w*.97,p=q.at(X,0,0,k*.2);p.box(w,h,.1,gold?'gold':'gloss',gold?C.gold:C.rose,0,h/2+.14,0,0,.04);[1,-1].forEach(s=>p.art(c,w-.2,h-.7,0,h/2+.3,s*.062,0,s<0?PI:0,0));p.box(w-.25,.24,.13,'gold',C.brass,0,.36,0,0,.03);});};
F.hang=(P,cell,x,y,z,ry,w,h)=>{const q=P.at(x,y,z,ry||0);q.box(w+.2,h+.6,.03,'matte',0xd8c394,0,0,0,0,0);q.art(cell,w,h,0,0,.03,0,0,0);[-1,1].forEach(k=>q.cyl(.06,.06,w+.46,'gloss',C.rose,0,k*(h/2+.32),.02,8,0,0,PI/2));};
F.burner=(P,x,z,s)=>{const q=P.at(x,0,z,0,s||1);[0,1,2].forEach(i=>{const a=i*2.094+.5;q.cyl(.07,.1,.7,'gold',C.brass,Math.cos(a)*.34,.35,Math.sin(a)*.34,7);});q.lathe([[0,.55],[.36,.6],[.52,.85],[.52,1.1],[.58,1.16],[.44,1.2],[.4,1.45],[.2,1.65],[0,1.7]],'gold',C.brass,0,0,0,1,18);[-1,1].forEach(k=>q.ring(.17,.045,'gold',C.brass,k*.54,1.3,0,0,PI/2));q.ball(.13,'gold',C.gold,0,1.8,0);};
F.crane=(P,x,z,k)=>{const q=P.at(x,0,z,k>0?-.6:.6);q.cyl(.4,.46,.22,'gold',C.brass,0,.11,0,12);[-1,1].forEach(i=>q.cyl(.035,.035,1.1,'gold',C.brass,i*.1,.75,0,6));q.ball(.36,'gold',C.gold,0,1.5,-.08,.85,.8,1.35);q.tube([[0,1.6,.3],[0,2,.52],[0,2.45,.34],[0,2.75,.42]],.075,'gold',C.gold,10);q.ball(.13,'gold',C.gold,0,2.78,.46);q.add(new THREE.ConeGeometry(.045,.42,6),'gold',C.brass,0,2.76,.76,PI/2);q.add(new THREE.ConeGeometry(.2,.7,7),'gold',C.brass,0,1.42,-.72,-1.9);};
F.chest=(P,x,z,ry,c)=>{const q=P.at(x,0,z,ry||0);q.box(1.7,.85,1,'gloss',c||C.lac,0,.45,0,0,.05);q.box(1.76,.2,1.06,'gloss',c||C.lac,0,.98,0,0,.08);[-.6,.6].forEach(X=>q.box(.12,1.1,1.1,'gold',C.brass,X,.55,0,0,.03));q.box(.32,.36,.08,'gold',C.gold,0,.76,.53,0,.03);};
F.basket=(P,x,y,z,c,fill)=>{P.lathe([[0,0],[.4,0],[.52,.22],[.55,.26],[.48,.24],[.38,.08],[0,.06]],'matte',0xc99a58,x,y,z,1,16);for(let i=0;i<9;i++){const a=i*2.4,r=.09*Math.sqrt(i)*1.3;P.ball(.11,'matte',fill[i%fill.length],x+Math.cos(a)*r,y+.17+(9-i)*.012,z+Math.sin(a)*r,1,.75,1,7);}};
F.steamers=(P,x,y,z,n,open)=>{for(let i=0;i<n;i++){P.cyl(.58,.58,.28,'matte',0xd3a263,x,y+.15+i*.3,z,20);P.ring(.58,.035,'solid',0x9a6a35,x,y+.28+i*.3,z,PI/2);}const t=y+n*.3;if(open){P.cyl(.53,.53,.02,'matte',0xf5e8cf,x,t+.01,z,18);[[0,0],[.28,.05],[-.26,.1],[.05,-.28],[-.08,.3]].forEach(a=>{P.ball(.16,'solid',0xfffaf0,x+a[0],t+.1,z+a[1],1,.75,1,10);P.ball(.03,'solid',0xf0b0a0,x+a[0],t+.22,z+a[1],1,1,1,5);});}else{P.lathe([[.6,0],[.5,.14],[.2,.24],[0,.26]],'matte',0xd3a263,x,t,z,1,20);P.ball(.07,'solid',0x9a6a35,x,t+.3,z);}};

/* ================= ตัวอาคาร ================= */
O.halls=[];O.lanternPos=[];
function plaqueTex(txt,on){const t=O.tex(256,128,()=>{},{});const d=()=>{const g=t.image.getContext('2d');g.fillStyle='#143c78';g.fillRect(0,0,256,128);g.strokeStyle='#f2c14e';g.lineWidth=12;g.strokeRect(6,6,244,116);g.lineWidth=2;g.strokeRect(20,20,216,88);g.fillStyle='#ffd873';g.font='72px "VP Brush","Kaiti SC","KaiTi","Noto Serif SC",serif';g.textAlign='center';g.textBaseline='middle';const n=txt.length;[...txt].forEach((c,i)=>g.fillText(c,128+(i-(n-1)/2)*68,67));t.needsUpdate=true;};d();O.plaques.push(d);return t;}
O.plaques=[];
function dougong(P,w,d,y,s){
  s=s||1;const side=(n,f)=>{for(let i=0;i<n;i++)f((i+.5)/n-.5,i);};
  const b=(x,z,ry,i)=>{const q=P.at(x,y,z,ry);const a=i%2?0x1f7a68:0x24549c;q.add(new THREE.BoxGeometry(.4*s,.24*s,.5*s),'solid',a,0,.12*s,0);q.add(new THREE.BoxGeometry(1.02*s,.2*s,.28*s),'solid',i%2?0x24549c:0x1f7a68,0,.36*s,.12*s);q.add(new THREE.BoxGeometry(.24*s,.2*s,1.15*s),'solid',a,0,.4*s,.36*s);q.add(new THREE.BoxGeometry(1.2*s,.17*s,.24*s),'solid',a,0,.6*s,.62*s);q.add(new THREE.BoxGeometry(.2*s,.09*s,.06),'gold',C.gold,0,.4*s,.95*s);};
  side(Math.round(w/(1.4*s)),(u,i)=>{b(u*w,d/2,0,i);b(u*w,-d/2,PI,i);});side(Math.round(d/(1.4*s)),(u,i)=>{b(w/2,u*d,PI/2,i);b(-w/2,u*d,-PI/2,i);});
}
/* o: id,x,z,y,ry,w,d,h,shape('hip'|'gable'|'pyr'),double,open,through,name,fit */
O.hall=function(scene,o){
  const {w,d}=o,h=o.h||5.4,g=new THREE.Group();g.position.set(o.x,o.y||0,o.z);g.rotation.y=o.ry||0;scene.add(g);
  const R={o,g,h,walls:[],k:0,occ:0,leaves:[],doorK:0,spots:[],anim:[],topY:0};
  const st=new Part(true),n=o.bays||Math.max(3,Math.round(w/4.4)|1),bay=w/n;
  st.box(w+3.4,.5,d+3.4,'solid',C.marble,0,.25,0,0,.08);st.box(w+3.9,.2,d+3.9,'solid',C.marble2,0,.1,0,0,.05);
  [1].concat(o.through?[-1]:[]).forEach(k=>{st.box(bay+1.6,.25,1,'solid',C.marble2,0,.125,k*(d/2+2.2),0,.05);});
  plane(st,'floor',w+.6,d+.6,0,.512,0,7);st.build(g);
  /* ผนัง 4 ด้าน แยกกลุ่ม จะได้ลดลงเมื่อบังสายตา */
  const colH=h,column=(P,x,z)=>{P.cyl(.36,.4,colH,'gloss',C.lac,x,colH/2,z,14);P.lathe([[0,0],[.66,0],[.68,.1],[.5,.24],[0,.24]],'solid',C.marble,x,0,z,1,14);};
  for(let s=0;s<4;s++){
    const W=new THREE.Group();W.position.y=.5;g.add(W);R.walls.push(W);const P=new Part(true),len=s%2?d:w;
    const q=P.at(0,0,0,s*PI/2),off=(s%2?w:d)/2;/* แกน z ของกรอบนี้ชี้ออกนอกเสมอ */
    if(s%2){const m=Math.max(2,Math.round(d/4.4));for(let i=1;i<m;i++)column(q,-d/2+i*d/m,off);}
    else for(let i=0;i<=n;i++)column(q,-w/2+i*bay,off);
    if(o.open){
      const gate=s===0||(s===2&&o.through);
      const seg=(a,b)=>{q.box(b-a,.12,.18,'gloss',C.lac,(a+b)/2,1.05,off,0,.03);q.box(b-a,.1,.14,'gloss',C.lac,(a+b)/2,.35,off,0,.03);const m=Math.round((b-a)/.42);for(let i=1;i<m;i++)q.box(.07,.7,.07,'solid',0x1f7a68,a+(b-a)*i/m,.7,off,0,0);};
      if(gate){if(!o.through){seg(-len/2,-bay/2);seg(bay/2,len/2);}else{for(let i=0;i<n;i++)if(i!==(n-1)/2&&Math.abs(i-(n-1)/2)>1)seg(-len/2+i*bay,-len/2+(i+1)*bay);}}
      else if(!(o.through&&s===2))seg(-len/2,len/2);
      if(o.sideWall&&s%2){q.box(len,colH,.5,'solid',C.red,0,colH/2,off,0,.04);}
    }else if(s===0){
      for(let i=0;i<n;i++){const x=-w/2+(i+.5)*bay,mid=i===(n-1)/2;
        q.box(bay-.6,.95,.34,'solid',C.red,x,colH-.48,off,0,.03);q.box(bay-.7,.12,.4,'gold',C.brass,x,colH-1,off,0,.03);
        if(!mid){q.add(new THREE.BoxGeometry(bay-.7,colH-1.35,.2),'door',0xffffff,x,(colH-1.35)/2+.3,off);q.box(bay-.6,.34,.4,'solid',C.marble2,x,.17,off,0,.04);}
      }
      const H=colH-1.05,wd=(bay-.72)/2;
      [-1,1].forEach(k=>{const l=new THREE.Group();l.position.set(k*(bay/2-.36),0,off);W.add(l);const D=new Part(),gg=new THREE.BoxGeometry(wd,H,.16),u=gg.attributes.uv;for(let i=0;i<u.count;i++)u.setX(i,u.getX(i)*.5);D.add(gg,'door',0xffffff,-k*wd/2,H/2+.03,0);[.1,-.1].forEach(z=>D.ring(.12,.03,'gold',C.gold,-k*(wd-.24),H*.42,z));D.build(l);l.userData.k=k;R.leaves.push(l);});
    }else{
      q.box(len,colH,.46,'solid',C.red,0,colH/2,off,0,.03);q.box(len,.9,.62,'solid',0xb9ae9c,0,.45,off,0,.05);
      q.box(len-.8,colH-1.5,.06,'matte',C.ivory,0,(colH-1.5)/2+1,off-.27,0,0);q.box(len-.5,1.1,.12,'gloss',C.rose,0,.55,off-.3,0,.03);q.box(len-.6,.12,.18,'gold',C.brass,0,1.14,off-.3,0,.03);
      q.add(uvs(new THREE.BoxGeometry(len-.6,.6,.1),Math.round(len/4),1),'beam',0xffffff,0,colH-.32,off-.28);
    }
    P.build(W);
  }
  /* ส่วนหลังคา: คานลายสี + ค้ำยัน + หลังคา ยกออกทั้งชุดได้ */
  const rg=R.roof=new THREE.Group();rg.position.y=.5+h;g.add(rg);const P=new Part(true),ov=o.ov||Math.min(3.2,2+d*.07);
  const band=(W,D,y,H)=>{[0,1,2,3].forEach(s=>{const len=s%2?D:W,of=(s%2?W:D)/2;P.at(0,y+H/2,0,s*PI/2).add(uvs(new THREE.BoxGeometry(len+.5,H,.5),Math.max(1,Math.round(len/4)),1),'beam',0xffffff,0,0,of);});};
  band(w,d,0,1);dougong(P,w+.2,d+.2,1);
  let y=1.62;const rh=o.rh||d*.34+1,shape=o.shape||'hip',tint=o.tint;
  let rw=w+ov*2,rd=d+ov*2,over=ov;
  if(o.double){
    roof(P,{y,w:rw,d:rd,topW:w-2,topD:d-2,h:2.5,lift:1.3,over:ov,c:tint});
    const W=w-2.3,D=d-2.3;y+=2.3;P.box(W,1.5,D,'solid',C.red,0,y+.6,0,0,.03);band(W,D,y+1.2,.8);dougong(P,W+.2,D+.2,y+2,.85);y+=2.55;rw=W+5.4;rd=D+5.4;over=2.7;
  }else{const l=new THREE.BoxGeometry(w-.6,.1,d-.6);P.add(l,'solid',0x3a2015,0,1.55,0);}
  if(shape==='pyr')roof(P,{y,w:rw,d:rd,h:rh*1.35,lift:1.5,over,c:tint});
  else if(shape==='gable')gable(P,{y,w:rw,d:rd,h:rh*1.12,lift:1.5,over,c:tint});
  else roof(P,{y,w:rw,d:rd,topW:Math.max(3,w-d*.72),h:rh,lift:1.7,over,c:tint});
  R.topY=.5+h+y+rh*1.4;
  P.build(rg);
  if(o.name){const mt=new THREE.MeshStandardMaterial({map:plaqueTex(o.name),roughness:.5}),pw=o.double?3.6:2.7,m=new THREE.Mesh(new THREE.BoxGeometry(pw,pw/2,.18),[M.gold,M.gold,M.gold,M.gold,mt,M.gold].map(a=>a===M.gold?new THREE.MeshStandardMaterial({color:col(0xe8b64a),metalness:.6,roughness:.35}):a));
    m.position.set(0,o.double?5.05:.62,o.double?(d-2.3)/2+1:d/2+.75);m.rotation.x=.16;rg.add(m);}
  /* โคมแดงหน้าประตู */
  g.updateMatrixWorld(true);const L=new Part();[-1,1].forEach(k=>{const x=k*(bay/2+.05),z=d/2+1.25,Y=h-.7;lantern(L,x,Y,z,.52);O.lanternPos.push(g.localToWorld(V(x,Y,z)));});
  const lg=new THREE.Group();R.walls[0].add(lg);L.build(lg);
  /* ข้างใน */
  R.int=new THREE.Group();R.int.position.y=.52;g.add(R.int);
  if(o.fit){const I=new Part();o.fit(I,R);I.build(R.int);}
  g.updateMatrixWorld(true);R.inv=new THREE.Matrix4().copy(g.matrixWorld).invert();O.halls.push(R);return R;
};
function lantern(P,x,y,z,s){P.ball(s,'lantern',0xe8301c,x,y,z,1,.86,1,14);[-1,1].forEach(k=>P.cyl(s*.5,s*.5,s*.2,'gold',C.gold,x,y+k*s*.86,z,12));P.cyl(.03,.03,s*.9,'solid',C.dark,x,y+s*1.35,z,5);P.cyl(s*.13,s*.05,s*1.1,'solid',C.lac,x,y-s*1.5,z,7);}
O.lantern=lantern;

/* ================= ห้องทั้ง 10 ================= */
const spot=(R,x,z,ry,act,lift,say,via)=>R.spots.push({x,z,ry,act,lift:lift||0,say,via:via||[],by:-1});
const SIT=.62;
O.steam=[];/* จุดควัน: ห้อง, x,y,z, ชนิด */

function deskSet(P,x,z,kind){const q=P.at(x,0,z);F.table(q,2.9,1.35,1.62,kind%2?C.rose:C.wood);F.chair(P,x,z-1.5,0,kind%2?C.wood:C.rose);const y=1.7;
  F.sheet(q,-.1,y,.1,0,.95,.7,'script');F.ink(q,.62,y,.1);F.brushes(q,1.1,y,-.3);
  if(kind%3===0){F.books(q,-1.05,y,-.1,4);F.lamp(q,.95,y,.35);}else if(kind%3===1){F.abacus(q,-.8,y,.35,.1);F.scroll(q,.75,y,.42,.3);F.scroll(q,.8,y,.22,-.1);}else{F.books(q,-1.05,y,.1,6);F.teapot(q,1.05,y,.32);F.cup(q,.7,y,.42);}}

const FIT={
 throne(P,R){
  F.rug(P,3.4,9.6,0,3,'rug');
  P.box(11,.45,6,'solid',C.marble,0,.225,-4.4,0,.06);P.box(9.4,.45,5,'solid',C.marble,0,.66,-4.7,0,.06);P.box(9,.1,4.6,'matte',C.red,0,.9,-4.75,0,.03);
  [0,1].forEach(i=>P.box(3.2,.45-(i*.0),.7,'matte',0xc9372c,0,i?.66:.225,i?-2.1:-1.3,0,.05));
  /* บัลลังก์มังกร */
  const t=P.at(0,.95,-5);t.box(3,.5,1.7,'gold',C.gold,0,.25,0,0,.08);t.box(2.6,.24,1.4,'gloss',C.rose,0,.55,0,0,.05);t.box(2.3,.2,1.2,'matte',0xf2b632,0,.75,.05,0,.08);
  t.box(3,2.2,.22,'gold',C.gold,0,1.75,-.78,0,.1);t.art('dragon',2.5,1.8,0,1.8,-.66);[-1,1].forEach(k=>{t.box(.24,.9,1.5,'gold',C.gold,k*1.4,1.15,0,0,.1);t.ball(.24,'gold',C.gold,k*1.4,1.72,.62);t.cyl(.12,.15,2.7,'gold',C.brass,k*1.52,1.9,-.78,10);t.ball(.22,'gold',C.gold,k*1.52,3.35,-.78);});
  t.tube([[-1.5,2.9,-.78],[-.8,3.4,-.78],[0,3.2,-.78],[.8,3.4,-.78],[1.5,2.9,-.78]],.15,'gold',C.gold,16);t.ball(.26,'gloss',0xe2442f,0,3.5,-.7);
  F.screen(P.at(0,.95,0),0,-6.75,0,['dragon','dragon','dragon','dragon','dragon'],3.9,true);
  [-1,1].forEach(k=>{F.crane(P.at(0,.95,0),k*3.4,-3.6,k);F.burner(P,k*4.2,-.4,1);
    [[-6.8],[-.6],[4.8]].forEach(z=>{P.cyl(.42,.46,5.2,'gold',C.gold,k*7.2,2.6,z[0]<-6?-5.6:z[0],16);P.lathe([[0,0],[.75,0],[.78,.12],[.55,.3],[0,.3]],'solid',C.marble,k*7.2,0,z[0]<-6?-5.6:z[0],1,16);});
    F.stand(P,k*5.6,-6.6);F.stand(P,k*13.8,6);F.stand(P,k*13.8,-6.4);
    F.screen(P,k*10.8,-6.6,0,k<0?['land','land','land']:['crane','plum','crane'],3.4);
    [-2.6,1.2].forEach(z=>F.chair(P,k*12.4,z,-k*PI/2));const s=P.at(k*12.4,0,-.7);F.table(s,1,1,1.4,C.rose);F.teapot(s,0,1.47,.1,C.porc);F.cup(s,.28,1.47,-.2);
    F.plum(P,k*14.2,0,3.2,1.5);[1.4,4.2].forEach(z=>F.cushion(P,k*3.6,z,k<0?0x2c5fa8:0xb5281c));});
  O.steam.push([R,4.2,1.9,-.4,1],[R,-4.2,1.9,-.4,1]);
  spot(R,0,-4.75,0,'throne',.95+.6,'ว่าราชการ',[[0,-.6,0],[0,-2.4,.95]]);
  spot(R,-3.6,1.4,2.2,'bow',.28,'รายงานงาน');spot(R,3.6,1.4,-2.2,'bow',.28,'รายงานงาน');spot(R,-3.6,4.2,2.6,'stand',.28,'รอเข้าเฝ้า');spot(R,3.6,4.2,-2.6,'stand',.28,'รอเข้าเฝ้า');
  spot(R,-12.3,-2.6,PI/2,'tea',SIT,'นั่งจิบชา',[[-9.6,3.4]]);spot(R,12.3,1.2,-PI/2,'sit',SIT,'นั่งรอประชุม',[[9.6,3.4]]);
 },
 meeting(P,R){
  F.rug(P,8.6,8.6,0,-.3,'rugBlue');
  P.cyl(2.15,2.15,.16,'gloss',C.rose,0,1.58,-.3,36);P.cyl(2,2,.16,'solid',C.wood,0,1.44,-.3,36);P.cyl(.34,.5,1.3,'solid',C.wood,0,.75,-.3,12);P.lathe([[0,0],[1.1,0],[1.1,.14],[.4,.26],[0,.26]],'solid',C.rose,0,0,-.3,1,24);P.ring(2.16,.05,'gold',C.brass,0,1.58,-.3,PI/2);
  P.at(0,1.67,-.3).art('map',1.9,1.4,0,.01,0,-PI/2,0,.1);F.teapot(P,-1.25,1.66,-.9,C.porc);[0,1,2,3,4,5].forEach(i=>{const a=PI/6+i*PI/3;F.cup(P,Math.sin(a)*1.72,1.66,-.3+Math.cos(a)*1.72);F.drumStool(P,Math.sin(a)*3.35,-.3+Math.cos(a)*3.35);
   spot(R,Math.sin(a)*3.3,-.3+Math.cos(a)*3.3,a+PI,i%2?'talk':'sit',.72,i%2?'เสนอความเห็น':'ประชุมทีม',[[Math.sin(a)*4.5,-.3+Math.cos(a)*4.5+(Math.cos(a)>0?0:.2)]]);});
  const b=P.at(0,0,-5.4);[-1,1].forEach(k=>b.box(.16,4.2,.16,'gloss',C.rose,k*2.2,2.1,0,0,.04));b.box(4.7,.18,.24,'gloss',C.rose,0,4.2,0,0,.05);b.box(4.2,2.9,.1,'solid',C.light,0,2.6,0,0,.03);b.art('map',3.9,2.6,0,2.6,.07);
  [-1,1].forEach(k=>{F.stand(P,k*5.4,-5.4);F.shelf(P,k*5.7,-1.2,-k*PI/2,3.2,2.6);F.pot(P,k*5.4,3.6,k>0?'pine':'bamboo',1.1);});
 },
 office(P,R){
  F.rug(P,2.8,11.6,0,.2,'rug');
  const D=[[-4.6,-1.4],[4.6,-1.4],[-9.8,-1.4],[9.8,-1.4],[-7.2,4],[7.2,4]];
  D.forEach((p,i)=>{deskSet(P,p[0],p[1],i);spot(R,p[0],p[1]-1.45,0,i%3===2?'read':'write',SIT,['จดบัญชี','คิดเลข','อ่านรายงาน','เขียนบันทึก','ตรวจเอกสาร','ตอบจดหมาย'][i],[[Math.sign(p[0])*1.6,p[1]-2.7],[p[0]-Math.sign(p[0])*1.2,p[1]-2.7]]);});
  [-10.4,-6.2,6.2,10.4].forEach(x=>F.shelf(P,x,-5.7,0,3.9,3.9));F.hang(P,'land',0,3,-5.95,0,3.4,2.5);F.chest(P,-1.9,-5.5,0);F.chest(P,1.9,-5.5,0,C.jade);F.vase(P,-1.9,1.08,-5.5,.6);F.books(P,1.9,1.08,-5.5,4);
  [-1,1].forEach(k=>{F.stand(P,k*12.9,1.4);F.pot(P,k*12.6,5.2,'bamboo',1.2);F.stand(P,k*2.6,1.7);});
 },
 library(P,R){
  [-10.6,-6.7,-2.8,2.8,6.7,10.6].forEach(x=>F.shelf(P,x,-5.7,0,3.7,4.5));
  [-1,1].forEach(k=>{F.shelf(P,k*11.9,-.4,-k*PI/2,5,4);F.shelf(P,k*7.6,-1.6,-k*PI/2,4,3.4);F.stand(P,k*12,4.8);F.pot(P,k*4.9,5.2,'pine',1.1);});
  /* บันไดหยิบหนังสือ */
  const l=P.at(4.8,0,-4.4);[-1,1].forEach(k=>l.box(.12,4.4,.12,'solid',C.light,k*.42,2.1,0,0,.03,-.2));for(let i=0;i<7;i++)l.box(.84,.09,.18,'solid',C.light,0,.4+i*.58,.38-i*.118,0,.02);
  /* ลูกโลกดาราศาสตร์ */
  const a=P.at(0,0,-3.6);a.cyl(.8,.95,.4,'solid',C.marble,0,.2,0,8);[0,1,2,3].forEach(i=>a.tube([[Math.cos(i*1.57+.78)*.75,.4,Math.sin(i*1.57+.78)*.75],[Math.cos(i*1.57+.78)*.95,1,Math.sin(i*1.57+.78)*.95],[Math.cos(i*1.57+.78)*.7,1.6,Math.sin(i*1.57+.78)*.7]],.09,'gold',C.brass,10));
  a.ring(1.12,.07,'gold',C.gold,0,2.1,0,PI/2);a.ring(1.12,.06,'gold',C.gold,0,2.1,0,0,.4);a.ring(1,.05,'gold',C.brass,0,2.1,0,.9,.4);a.ring(.95,.05,'gold',C.brass,0,2.1,0,-.7,1);a.ball(.36,'gloss',0x2c7f9c,0,2.1,0);
  F.rug(P,9,5.6,0,2.4,'rugBlue');const t=P.at(0,0,2.4);F.table(t,5.4,1.9,1.62,C.rose);F.lamp(t,0,1.7,0);F.books(t,-2.1,1.7,-.3,5);F.books(t,2.2,1.7,.3,3,.4);F.scroll(t,.9,1.7,-.5,.3);F.sheet(t,-1,1.7,.35,.1,1,.75,'map');F.sheet(t,1.2,1.7,.35,-.1,.9,.7);F.brushes(t,.5,1.7,.5);
  [-1.5,1.5].forEach(x=>{F.chair(P,x,.7,0);spot(R,x,.75,0,'read',SIT,'อ่านตำรา',[[x>0?3.6:-3.6,3.2],[x>0?3.4:-3.4,-.5],[x,-.5]]);});
  spot(R,-5.2,-4,PI,'reach',0,'หาหนังสือ',[[-4,3.6],[-4.6,-1]]);spot(R,3,-4.1,PI,'reach',0,'จัดชั้นหนังสือ',[[4,3.6],[4,-1]]);spot(R,-9.8,1.6,-PI/2,'reach',0,'เรียงม้วนตำรา',[[-5.6,3.2],[-9.6,3]]);spot(R,9.8,2.4,-.6,'read',0,'ยืนอ่าน',[[5.6,3.4]]);
  F.cushion(P,-8.4,4.4,0xe8a33c);F.table(P.at(-7,0,4.4),1,1,.6,C.rose);F.teapot(P,-7,.67,4.4,C.porc);spot(R,-8.4,4.4,PI/4,'tea',.26,'คิวหมด จิบชา',[[-5.6,3.2]]);
 },
 bedroom(P,R){
  F.rug(P,7,4.8,0,.4,'rug');
  /* เตียงมีเสา */
  const b=P.at(-7.4,0,-2.6);b.box(5.6,.75,3.6,'gloss',C.rose,0,.38,0,0,.06);b.box(5.2,.35,3.2,'matte',C.ivory,0,.9,0,0,.14);b.box(3.5,.3,3.3,'matte',0xc5313c,.85,1.05,0,0,.12);b.at(.85,1.215,0).art('quilt',3.3,3,0,0,0,-PI/2,0,0);b.box(1,.36,2.1,'matte',0xf4b9c4,-1.95,1.18,0,0,.16);
  [-1,1].forEach(i=>[-1,1].forEach(k=>b.box(.17,4,.17,'gloss',C.rose,i*2.66,2,k*1.66,0,.04)));b.box(5.8,.24,3.8,'gloss',C.rose,0,4.05,0,0,.06);b.box(5.9,.12,3.9,'gold',C.brass,0,3.9,0,0,.04);b.add(uvs(new THREE.BoxGeometry(5.2,.55,.08),3,1),'beam',0xffffff,0,3.55,1.66);
  [-1,1].forEach(i=>{for(let j=0;j<4;j++)b.cyl(.13,.17,3,'matte',j%2?0xf3a9b8:0xf7c3cd,i*(2.45-j*.2),2.3,1.62+(j%2)*.06,8);b.cyl(.08,.08,.5,'gold',C.gold,i*2.2,1.9,1.72,8,0,0,PI/2);});b.box(5.2,2.6,.07,'solid',C.wood,0,2.4,-1.66,0,0);b.art('plum',4.6,2.1,0,2.4,-1.6);
  /* โต๊ะเครื่องแป้ง */
  const d=P.at(6.6,0,-4.7);F.table(d,3,1.15,1.6,C.rose);d.ring(.78,.09,'gold',C.gold,0,2.75,-.25);d.cyl(.76,.76,.04,'gold',0xfff0cc,0,2.75,-.27,28,PI/2);d.box(1.2,.16,.4,'gold',C.brass,0,1.76,-.25,0,.05);d.box(.6,.42,.45,'gloss',C.lac,-1,1.9,0,0,.04);[0,1,2].forEach(i=>d.cyl(.13,.13,.2,'gloss',[C.porc,0xf3a9b8,C.jade][i],.75+i*.26,1.8,.15-i*.12,12));F.drumStool(P,6.6,-3.1,0xf0b7c3);
  spot(R,6.6,-3.05,PI,'mirror',.72,'แต่งตัว',[[4.4,2.6],[4.4,-2.9]]);
  /* กู่ฉิน */
  const q=P.at(0,0,1);F.table(q,3.2,.95,1.15,C.dark);q.box(2.9,.13,.55,'gloss',0x6b2a18,0,1.32,0,0,.06);for(let i=0;i<7;i++)q.cyl(.008,.008,2.7,'gold',C.white,0,1.4,-.18+i*.06,4,0,0,PI/2);for(let i=0;i<8;i++)q.ball(.028,'gold',C.gold,-1.1+i*.3,1.39,.24,1,.4,1,6);F.drumStool(P,0,-.55,0xf0b7c3);
  spot(R,0,-.5,0,'play',.55,'บรรเลงกู่ฉิน',[[2.8,2.8],[2.6,-.6]]);
  const t=P.at(8.3,0,2);F.table(t,1.5,1.5,1.5,C.rose);F.teapot(t,0,1.57,0,C.porc);F.cup(t,.4,1.57,.3);F.cup(t,-.4,1.57,.3);F.chair(P,6.5,2,PI/2);F.chair(P,10.1,2,-PI/2);
  spot(R,6.55,2,PI/2,'tea',SIT,'จิบชา',[[5.2,3.6]]);spot(R,10.05,2,-PI/2,'tea',SIT,'จิบชา',[[8.4,4.2],[10,4]]);
  spot(R,-7,-2.6,0,'sleep',1.38,'งีบหลับ',[[-5,2.4],[-7,.2]]);
  F.screen(P,0,-4.9,0,['crane','plum','plum','crane'],3.6);F.stand(P,-3.6,-5);F.stand(P,4,-5);F.plum(P,10.8,0,-4.6,1.6);F.chest(P,-7.4,.9,0);F.cushion(P,-3.4,3.8,0xe8a33c);F.pot(P,-11,3.8,'pine',1.1);F.pot(P,11,5,'bamboo',1);
  spot(R,-3.4,3.8,.4,'curl',.26,'นั่งสมาธิ');F.burner(P,3.4,-2.2,.7);O.steam.push([R,3.4,1.4,-2.2,1]);
 },
 kitchen(P,R){
  const s=P.at(-3.2,0,-.8);s.box(8.6,1.5,2.2,'matte',0xb98c6a,0,.75,0,0,.08);for(let y=0;y<4;y++)for(let x=0;x<11;x++)s.box(.7,.3,.05,'matte',(x+y)%3?0xa8704c:0xbf8a62,-3.9+x*.78+(y%2)*.12-.1,.2+y*.37,1.1,0,.02);s.box(8.8,.14,2.35,'solid',0x8d8378,0,1.55,0,0,.05);
  [-2.7,0,2.7].forEach((x,i)=>{s.box(.95,.75,.08,'solid',0x201512,x,.6,1.11,0,.03);[0,1,2].forEach(k=>s.add(new THREE.ConeGeometry(.17,.46-k%2*.1,7),'fire',k%2?0xffc23a:0xff7a24,x-.24+k*.24,.5,1.12));if(i!==1){s.lathe([[0,0],[.5,.05],[.86,.36],[.92,.4],[.84,.4],[.46,.12],[0,.08]],'gloss',0x33302e,x,1.55,0,1,20);s.cyl(.78,.78,.02,'gloss',i?0xe9a23b:0x86b54e,x,1.86,0,18);for(let k=0;k<7;k++)s.ball(.12,'solid',[0xd9502e,0x5f9f48,0xfff1cf][k%3],x+Math.cos(k*2.4)*.13*k**.6,1.9,Math.sin(k*2.4)*.13*k**.6,1,.6,1,7);}else F.steamers(s,x,1.6,0,4,false);});
  F.steamers(s,1.35,1.62,.1,2,true);O.steam.push([R,-5.9,2.2,-.8,0],[R,-3.2,3,-.8,0],[R,-.5,2.2,-.8,0]);
  spot(R,-5.9,-2.7,0,'cook',0,'ผัดผัก',[[1.8,2.8],[1.8,-2.8]]);spot(R,-3.1,-2.7,0,'cook',0,'นึ่งซาลาเปา',[[1.8,2.8],[1.8,-2.8]]);
  const t=P.at(5.2,0,-.6);F.table(t,4,1.7,1.6,C.light);t.box(1.2,.1,.8,'solid',0xe2bd84,-1,1.72,.1,.1,.03);t.box(.5,.03,.24,'gold',0xdfe6ea,-1,1.8,.15,.4,.01);t.box(.3,.07,.08,'solid',C.dark,-.68,1.8,.02,.4,.02);[0,1,2,3].forEach(i=>t.ball(.11,'solid',0xf08a34,-1.3+i*.17,1.83,-.1,1.3,.8,.8,8));F.basket(t,.35,1.68,-.3,0,[0xd9402c,0xe8662e]);F.basket(t,1.3,1.68,.2,0,[0x6fae4a,0x4f8f3e]);t.cyl(.32,.22,.24,'gloss',C.porc,.35,1.8,.45,16);
  spot(R,4.4,-2.3,0,'chop',0,'หั่นผัก',[[1.8,2.8],[1.8,-2.6]]);spot(R,5.4,2,PI,'stand',0,'แอบชิมของ');
  [-7.6,-3.6].forEach(x=>F.shelf(P,x,-5.2,0,3.6,3.5,'jar'));F.shelf(P,1.6,-5.2,0,3.4,3.5,'bowl');F.shelf(P,6.4,-5.2,0,3.6,3.5,'jar');
  [[8.6,-2.6],[8.7,-.9]].forEach(p=>{P.lathe([[0,0],[.6,0],[.85,.5],[.8,1.1],[.62,1.3],[.66,1.4],[0,1.38]],'gloss',0x7a4a30,p[0],0,p[1],1,18);P.cyl(.62,.62,.08,'solid',C.light,p[0],1.44,p[1],16);});
  for(let i=0;i<9;i++)P.cyl(.17,.17,1.6,'matte',i%2?0x8a5a34:0xa06c40,-8.8+(i%3)*.36+(Math.floor(i/3)%2)*.18,.2+Math.floor(i/3)*.32,2.8,8,PI/2);
  F.basket(P,-6.4,0,4.2,0,[0xe8b04a,0xf3cf7a]);F.basket(P,-5,0,4.6,0,[0x7fb95c,0x5a9a44]);F.basket(P,7.6,0,4.4,0,[0xc23a2c,0xd9502e]);F.pot(P,-8.6,5,'pine',.8);
  const r=P.at(-3.2,0,-3.9);[-1,1].forEach(k=>r.box(.12,4.3,.12,'solid',C.wood,k*3.4,2.15,0,0,.03));r.box(7,.12,.12,'solid',C.wood,0,4.2,0,0,.03);[-2.6,-1.7,-.8,.1,1,1.9,2.7].forEach((x,i)=>{r.cyl(.015,.015,.4,'solid',C.dark,x,3.95,0,4);if(i%3===0)for(let k=0;k<6;k++)r.ball(.09,'gloss',0xc9301f,x+(k%2?.07:-.07),3.72-k*.13,0,.7,1.5,.7,6);else if(i%3===1)for(let k=0;k<4;k++)r.ball(.13,'solid',0xf6eedd,x+(k%2?.08:-.08),3.66-k*.17,0,1,1,1,8);else r.cyl(.1,.24,.75,'gloss',0xb2542c,x,3.4,0,9);});
 },
 armory(P,R){
  F.rug(P,7,5,2.6,1.4,'rugBlue');
  [-6.4,0,6.4].forEach((x,j)=>{const q=P.at(x,0,-5);[-1,1].forEach(k=>{q.box(.18,2.5,.18,'gloss',C.rose,k*2,1.25,0,0,.04);q.box(.3,.14,1.1,'gloss',C.rose,k*2,.07,0,0,.04);});[.75,2].forEach(y=>q.box(4.2,.14,.2,'gloss',C.rose,0,y,0,0,.04));
    for(let i=0;i<6;i++){const X=-1.6+i*.64;q.cyl(.05,.05,3.9,'solid',i%2?C.dark:0x9a5a2b,X,2.05,.14,7);const k=(i+j)%3;if(k===0){q.add(new THREE.ConeGeometry(.17,.6,4),'gold',0xe6edf0,X,4.25,.14);q.ball(.13,'matte',0xd9301f,X,3.92,.14,1,1.4,1,7);}else if(k===1){q.box(.07,.9,.34,'gold',0xe6edf0,X,4.2,.24,0,.03);q.ball(.1,'gold',C.gold,X,3.8,.14);}else{q.add(new THREE.ConeGeometry(.12,.62,4),'gold',0xe6edf0,X,4.3,.14);q.ring(.28,.05,'gold',0xe6edf0,X+.18,4.05,.14,0,0,1.6,PI);}}});
  /* ชุดเกราะ */
  [-3.2,3.2].forEach((x,i)=>{const q=P.at(x,0,-4.6);q.cyl(.5,.6,.16,'solid',C.dark,0,.08,0,12);q.cyl(.06,.06,1,'solid',C.dark,0,.6,0,8);q.lathe([[.7,.7],[.72,.75],[.6,1.3],[.62,1.9],[.4,2.2],[.16,2.3],[0,2.3]],'gold',p=>Math.sin(p.y*22)>0?col(i?0x9fb2bd:0xd9a53a):col(i?0x6f8290:0xa87722),0,0,0,1,18);[-1,1].forEach(k=>q.ball(.3,'gold',C.gold,k*.62,1.98,0,1.1,.8,1.1));q.ball(.42,'gold',C.gold,0,2.72,0,1,.95,1);q.cyl(.05,.05,.4,'gold',C.gold,0,3.25,0,7);q.add(new THREE.ConeGeometry(.22,.5,9),'matte',0xd9301f,0,3.5,0,PI);});
  /* กลองศึก */
  const g=P.at(-6.6,0,.4,.5);[-1,1].forEach(k=>{g.box(.2,2.6,.2,'gloss',C.rose,k*1.35,1.3,0,0,.04);g.box(.26,.16,1.6,'gloss',C.rose,k*1.35,.08,0,0,.04);});g.box(3,.18,.22,'gloss',C.rose,0,2.62,0,0,.05);
  g.add(new THREE.CylinderGeometry(1.08,1.08,1.3,24),'gloss',C.lac,0,1.6,0,PI/2);[-1,1].forEach(k=>{g.cyl(1.02,1.02,.05,'matte',0xf5e3bd,0,1.6,k*.67,24,PI/2);g.ring(1.05,.07,'gold',C.brass,0,1.6,k*.64);});
  spot(R,-7.3,-1.1,.5,'drum',0,'ตีกลองบอกเวลา',[[-4,2.6],[-4.6,-1.6]]);
  /* หุ่นซ้อม */
  const d=P.at(5.6,0,.6,-.7);d.cyl(.6,.7,.2,'solid',C.dark,0,.1,0,12);d.cyl(.13,.13,1.4,'solid',C.wood,0,.8,0,9);d.cyl(.46,.54,1.4,'matte',0xd9b06a,0,1.8,0,14);[1.35,1.8,2.25].forEach(y=>d.ring(.53,.05,'matte',0x8a5a2b,0,y,0,PI/2));d.ball(.42,'matte',0xe2bd7c,0,2.9,0);d.cyl(.08,.08,2.1,'solid',C.wood,0,2.1,0,8,0,0,PI/2);d.ring(.24,.04,'solid',C.lac,0,1.9,.5);d.ball(.08,'solid',C.lac,0,1.9,.52);
  spot(R,3.4,2.1,2.2,'drill',0,'ฝึกหอก');spot(R,2,-1.8,.2,'guard',0,'ตรวจอาวุธ',[[0,2]]);
  F.chest(P,-1.2,-3.1,.2);F.chest(P,8.6,3.4,-PI/2,0x6b4a33);const t=P.at(-3.4,0,4.4);F.table(t,2,1.3,1.5,C.wood);F.sheet(t,0,1.57,0,.1,1.5,1,'map');F.teapot(t,.8,1.57,-.3);F.drumStool(P,-5.2,4.4,0x6b4a33);spot(R,-5.15,4.4,PI/2,'talk',.72,'วางแผนเวรยาม',[[-2,2.4],[-5,2.9]]);
  [-1,1].forEach(k=>{F.stand(P,k*9,-4.8);});F.hang(P,'dragon',0,3.6,-5.7,0,2.3,2.3);
  [[-9,-1.4],[-9,1.4]].forEach((p,i)=>{const s=P.at(p[0]-.35,2.6,p[1],PI/2);s.cyl(.85,.85,.16,'gloss',i?C.blue:C.lac,0,0,0,24,PI/2);s.ring(.85,.08,'gold',C.gold,0,0,.05);s.ball(.26,'gold',C.gold,0,0,.1,1,1,.6);});
 },
 studio(P,R){
  F.rug(P,8.6,5,-2.6,.4,'rug');
  const t=P.at(-3.2,0,.6);F.table(t,6.6,1.9,1.6,C.rose);[-1.9,1.7].forEach((x,i)=>{F.sheet(t,x,1.68,.1,0,2.1,1.35,i?'story':'land');F.brushes(t,x+1.35,1.68,-.4);});[0,1,2,3,4,5].forEach(i=>{t.cyl(.16,.11,.1,'gloss',C.porc,-.3+(i%3)*.32,1.74,-.35+Math.floor(i/3)*.36,12);t.cyl(.12,.12,.02,'gloss',[0xe2442f,0x2c7fc0,0xf2b632,0x3f9c5a,0x9a4fb0,0xf07f9f][i],-.3+(i%3)*.32,1.79,-.35+Math.floor(i/3)*.36,12);});
  [-5.1,-1.5].forEach((x,i)=>{F.chair(P,x,-1.05,0);spot(R,x,-1,0,'paint',SIT,i?'วาดทีละเฟรม':'ระบายสีฉาก',[[1.6,3],[1.6,-2.6],[x+.2,-2.5]]);});
  /* ขาตั้งภาพ */
  [[4.4,-3,.35,'plum'],[7.6,-2.2,-.35,'crane']].forEach((e,i)=>{const q=P.at(e[0],0,e[1],e[2]);[-1,1].forEach(k=>q.box(.1,3.8,.1,'solid',C.light,k*.75,1.85,0,0,.02,-.12,k*.12));q.box(.1,3.6,.1,'solid',C.light,0,1.75,-.75,0,.02,.22);q.box(2.1,.12,.26,'solid',C.light,0,1.3,.18,0,.03);q.box(2.1,2.1,.08,'solid',C.white,0,2.42,.06,0,.02,-.12);q.at(0,2.42,.115).art(e[3],1.95,1.95,0,0,0,-.12,0,0);spot(R,e[0]+Math.sin(e[2])*1.7+.5,e[1]+Math.cos(e[2])*1.9,e[2]+PI,'paint',0,i?'แต่งแสงเงา':'วาดดอกเหมย');});
  /* โคมม้าวิ่ง (走马灯) ต้นกำเนิดแอนิเมชัน */
  const z=P.at(6.6,0,3);z.cyl(.75,.85,.9,'gloss',C.rose,0,.45,0,8);z.cyl(1,1,.12,'gold',C.brass,0,.96,0,8);z.cyl(.3,1.15,.5,'gloss',C.lac,0,2.95,0,8);z.ball(.16,'gold',C.gold,0,3.28,0);for(let i=0;i<8;i++){const a=i*PI/4;z.cyl(.035,.035,1.7,'gold',C.gold,Math.cos(a)*.98,1.86,Math.sin(a)*.98,5);}
  const sp=new THREE.Group();sp.position.set(6.6,0,3);R.int.add(sp);const c=document.createElement('canvas');c.width=512;c.height=96;const g=c.getContext('2d');g.fillStyle='#ffd58a';g.fillRect(0,0,512,96);for(let i=0;i<6;i++){const X=44+i*85,s=Math.sin(i*1.05)*11;g.strokeStyle=g.fillStyle='#7a2414';g.lineWidth=5;g.lineCap='round';g.beginPath();g.ellipse(X,46,19,9,0,0,7);g.fill();g.beginPath();g.moveTo(X+13,42);g.lineTo(X+24,22);g.lineTo(X+34,28);g.lineTo(X+22,46);g.fill();g.beginPath();g.moveTo(X-12,50);g.lineTo(X-15-s,72);g.moveTo(X-8,50);g.lineTo(X-6+s,73);g.moveTo(X+10,50);g.lineTo(X+10+s,73);g.moveTo(X+14,50);g.lineTo(X+18-s,71);g.moveTo(X-18,42);g.lineTo(X-30,50);g.stroke();}
  const tt=new THREE.CanvasTexture(c);tt.encoding=THREE.sRGBEncoding;const cy=new THREE.Mesh(new THREE.CylinderGeometry(.86,.86,1.6,32,1,true),new THREE.MeshBasicMaterial({map:tt,side:THREE.DoubleSide}));cy.position.y=1.86;sp.add(cy);R.anim.push(t=>{sp.rotation.y=-t*1.4;});
  spot(R,4.6,4.2,1.9,'look',0,'ดูโคมม้าวิ่ง');
  F.hang(P,'story',-5.4,2.9,-5.65,0,3.3,3);F.hang(P,'story',-1.4,2.9,-5.65,0,3.3,3);F.hang(P,'dragon',2.4,2.9,-5.65,0,2.4,3);
  F.shelf(P,-9,-2.6,PI/2,4,3.4,'jar');F.pot(P,-8.8,4.6,'bamboo',1.1);F.stand(P,-8.6,1.6);F.stand(P,9,-5);F.chest(P,8.8,0,-PI/2,C.jade);[0,1,2,3].forEach(i=>F.scroll(P,8.8+(i%2)*.18-.1,1.08+(i>2?.17:0),-.5+i*.3,.1,.9));
 },
 pharmacy(P,R){
  [-6.3,-2.1,2.1,6.3].forEach(x=>{const q=P.at(x,0,-5.2);q.box(4,4.2,1,'solid',C.dark,0,2.1,0,0,.05);q.art('drawers',3.7,3.7,0,2.15,.515);q.box(4.2,.18,1.15,'gloss',C.rose,0,4.28,0,0,.05);});[-6,-3.6,-.6,1.6,4.4,7].forEach((x,i)=>F.vase(P,x,4.36,-5.2,.55,i%2?undefined:0x3f9c84));
  const c=P.at(-1.4,0,-.9);c.box(8.6,1.5,1.5,'gloss',C.rose,0,.75,0,0,.06);c.box(9,.16,1.8,'gloss',C.wood,0,1.58,0,0,.05);for(let i=0;i<5;i++){c.box(1.45,1,.06,'solid',C.wood,-3.4+i*1.7,.78,.76,0,.03);c.ring(.24,.04,'gold',C.brass,-3.4+i*1.7,.78,.81);}
  /* ครกตำยา ตาชั่ง โถยา */
  c.lathe([[0,0],[.36,0],[.3,.1],[.48,.62],[.54,.66],[.44,.64],[.26,.16],[0,.14]],'gloss',C.jade,-2.9,1.66,.05,1,18);F.scroll(c,-1.2,1.66,.45,.1);F.sheet(c,-1,1.66,-.1,0,.9,.7);
  const s=c.at(1.2,1.66,.1);s.cyl(.26,.3,.08,'gold',C.brass,0,.04,0,14);s.cyl(.035,.035,1.1,'gold',C.brass,0,.6,0,7);s.cyl(.025,.025,1.4,'gold',C.gold,0,1.12,0,6,0,0,PI/2+.08);[-1,1].forEach(k=>{s.cyl(.008,.008,.5,'gold',C.gold,k*.66,.88-k*.05,0,4);s.lathe([[0,0],[.2,.04],[.26,.1],[.2,.07],[0,.04]],'gold',C.gold,k*.66,.56-k*.05,0,1,12);});
  [0,1,2].forEach(i=>{c.lathe([[0,0],[.2,0],[.3,.2],[.26,.5],[.16,.58],[.17,.64],[0,.64]],'gloss',[0xeef3f5,0x9a4a2c,0x2c5fa8][i],2.6+i*.62,1.66,-.1,1,14);c.cyl(.18,.18,.1,'matte',C.lac,2.6+i*.62,2.33,-.1,10);});
  spot(R,-4.3,-2.5,0,'pound',0,'ตำยา',[[4.4,2.6],[4.4,-2.9]]);spot(R,-.4,-2.5,0,'write',0,'ชั่งและจดตำรับยา',[[4.4,2.6],[4.4,-2.9]]);
  F.chair(P,-3.6,3.4,2.6);F.chair(P,.2,3.8,-2.8);spot(R,-3.6,3.4,2.6,'sit',SIT,'รอรับยา');spot(R,.2,3.8,-2.8,'sit',SIT,'รอรับยา',[[1.8,4.6]]);
  /* ชั้นตากสมุนไพร */
  const r=P.at(7.4,0,.4);[-1,1].forEach(i=>[-1,1].forEach(k=>r.box(.12,3,.12,'solid',C.light,i*1.1,1.5,k*.6,0,.03)));[.6,1.5,2.4].forEach((y,j)=>{r.box(2.4,.08,1.3,'solid',C.light,0,y,0,0,.02);[-.55,.55].forEach((x,i)=>F.basket(r,x,y+.05,0,0,[[0x7fae5a,0xa8c26a],[0xd98a3a,0xc4602e],[0xd9c27a,0xb08a4a],[0xc23a4a,0xe07a8a],[0x8a6a4a,0xb0905a],[0x5a9a6a,0x3f7f58]][j*2+i]));});
  O.steam.push([R,5.6,2.1,4.1,0]);F.pot(P,-8.6,4.4,'pine',1.1);F.pot(P,8.8,4.6,'bamboo',1);F.stand(P,-8.8,-3.6);F.stand(P,9,-3.4);F.hang(P,'bamboo',-9.55,2.9,.6,PI/2,2.2,2.5);
 },
 tea(P,R){
  F.rug(P,7.4,7.4,0,-.2,'rugBlue');F.table(P.at(0,0,-.2),2.7,2.7,.95,C.rose);F.teapot(P,0,1.03,-.2);[[-.7,.3],[.7,.3],[-.7,-.8],[.7,-.8]].forEach(p=>F.cup(P,p[0],1.03,p[1]));P.cyl(.34,.24,.09,'gloss',C.porc,.1,1.08,.6,16);[[0,0],[.14,.08],[-.1,.1]].forEach(a=>P.ball(.1,'solid',0x9acb6a,.1+a[0],1.17,.6+a[1],1,.8,1,8));
  [[0,-2.4,0,'tea','ชงชา'],[-2.5,-.2,PI/2,'munch','กินลูกท้อ'],[2.5,-.2,-PI/2,'tea','คุยเล่น']].forEach(p=>{F.cushion(P,p[0],p[1],p[0]?0x3f8f78:0xd0572e);spot(R,p[0],p[1],p[2],p[3],.26,p[4],[[p[0]>0?3.8:-3.8,3],[p[0]>0?4:-4,p[1]<-1?-2.4:p[1]]].slice(0,p[0]?1:2));});
  F.cushion(P,3.4,3.2,0xe8a33c);spot(R,3.4,3.2,-.7,'curl',.26,'นั่งสมาธิลอยตัว');
  const b=P.at(-3.7,0,-3.7);b.lathe([[0,0],[.5,0],[.62,.5],[.5,.8],[.56,.86],[.4,.82],[0,.7]],'gloss',0x8a4a2c,0,0,0,1,16);b.cyl(.4,.4,.05,'fire',0xff7a24,0,.8,0,14);F.teapot(b.at(0,.86,0,0,1.8),0,0,0,0x3a3330);O.steam.push([R,-3.7,1.9,-3.7,0]);F.pot(P,3.8,-3.8,'bamboo',1.15);
 }
};
O.ROOMS=[
 {id:'throne',n:'ท้องพระโรงใหญ่',h:'太和殿',d:'บัลลังก์มังกรทอง ฉากหลังมังกร กระเรียนสำริด และเก้าอี้ขุนนาง',plaque:'太和殿'},
 {id:'meeting',n:'ห้องประชุม',h:'中和殿',d:'โต๊ะกลมหกที่นั่ง แผนที่บนโต๊ะและบนผนัง',plaque:'中和殿'},
 {id:'office',n:'ห้องทำงานขุนนาง',h:'保和殿',d:'โต๊ะทำงาน 6 ชุด ลูกคิด พู่กัน ตู้เอกสารเต็มผนัง',plaque:'保和殿'},
 {id:'library',n:'หอตำรา',h:'文渊阁',d:'ชั้นหนังสือรอบห้อง บันไดหยิบหนังสือ ลูกโลกดาราศาสตร์',plaque:'文渊阁'},
 {id:'bedroom',n:'ตำหนักพักผ่อน',h:'坤宁宫',d:'เตียงมีเสา โต๊ะเครื่องแป้ง กู่ฉิน และมุมจิบชา',plaque:'坤宁宫'},
 {id:'kitchen',n:'ครัวหลวง',h:'御膳房',d:'เตาสามหัว เข่งซาลาเปา โต๊ะเตรียมของ พริกกับกระเทียมแขวน',plaque:'御膳房'},
 {id:'armory',n:'โรงอาวุธ',h:'武备院',d:'ราวหอก ชุดเกราะ กลองศึก และหุ่นซ้อม',plaque:'武备院'},
 {id:'studio',n:'ห้องวาดภาพ',h:'如意馆',d:'โต๊ะเขียนภาพ สตอรี่บอร์ด และโคมม้าวิ่ง ต้นกำเนิดภาพเคลื่อนไหว',plaque:'如意馆'},
 {id:'pharmacy',n:'โรงหมอยา',h:'御药房',d:'ตู้ลิ้นชักยา ครกหยก ตาชั่ง ชั้นตากสมุนไพร',plaque:'御药房'},
 {id:'tea',n:'ศาลาชาในสวน',h:'千秋亭',d:'ศาลาเปิดโล่ง โต๊ะเตี้ย เบาะนั่ง เตาต้มน้ำชา',plaque:'千秋亭'}
];
O.FIT=FIT;O.F=F;
}
