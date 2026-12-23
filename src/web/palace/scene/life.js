/* วังจิ๋ว: ชาววังตัวประกอบ ตลาดหน้าประตู สัตว์เล็ก และตารางชีวิตตามเวลา
   ตัวประกอบทุกคนใช้โมเดลแบบรวมชุด (InstancedMesh) จึงเพิ่มคนได้โดยไม่หนักเครื่อง */
import * as THREE from 'three';

export default function(O){
const {V,col,Part,C}=O,PI=Math.PI,sin=Math.sin,cos=Math.cos,rn=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];
const SK=0xffdcc0,HR=0x211815;let X,mat,folk=[],feet,umb,lan,glow,glowP,t0='',market;
/* ---------- อาชีพ: จำนวน สีชุด ขอบ ขนาด บ้าน และงานตามช่วงเวลา ---------- */
const ROLE={
 guard:{n:'ทหารยาม',h:'卫',c:8,a:0x9c2a20,b:0xe0ab45,s:.7,home:'armory',d:'ผลัดเวรเฝ้าประตูและเดินตรวจทั้งวันทั้งคืน',p:{D:'post',M:'post beat',N:'post',A:'post beat',E:'post beat',G:'post beat',L:'post beat'}},
 maid:{n:'นางกำนัล',h:'宫女',c:5,a:0xf08aa0,b:0x2f8f86,s:.64,home:'kitchen',d:'ยกของว่างและน้ำชาไปส่งตามตำหนัก',p:{D:'serve',M:'serve',N:'serve eat',A:'serve chat',E:'serve lamp',G:'serve'}},
 sweeper:{n:'คนกวาดลาน',h:'扫',c:4,a:0x7c8f6a,b:0xe9dcc0,s:.66,home:'pharmacy',d:'กวาดกลีบดอกไม้ตอนเช้า ตอนเย็นเดินจุดโคม',p:{D:'sweep',M:'sweep',N:'eat',A:'sweep',E:'lamp'}},
 porter:{n:'คนหาบของ',h:'挑夫',c:4,a:0xb98650,b:0x5a3b26,s:.68,home:'kitchen',d:'หาบผักกับข้าวสารจากตลาดเข้าครัววัง',p:{D:'haul',M:'haul',N:'eat',A:'haul',E:'haul'}},
 official:{n:'ขุนนาง',h:'官',c:5,a:0x2c4a86,b:0xe0ab45,s:.7,home:'office',d:'ถือฎีกาเข้าเฝ้า แล้วจับกลุ่มปรึกษางาน',p:{D:'taichi',M:'court chat',N:'eat stroll',A:'court chat',E:'stroll'}},
 gardener:{n:'คนสวน',h:'园丁',c:3,a:0x4d8a63,b:0xf0dfb4,s:.66,home:'studio',d:'รดน้ำต้นไม้และดอกเหมยในอุทยาน',p:{D:'water',M:'water',N:'eat',A:'water',E:'stroll'}},
 fisher:{n:'ลุงตกปลา',h:'钓',c:1,a:0x6c7f92,b:0xd8c49a,s:.68,home:'studio',d:'นั่งริมสระได้ทั้งวัน ยังไม่เคยมีใครเห็นว่าได้ปลา',p:{D:'fish',M:'fish',N:'fish',A:'fish',E:'fish'}},
 seller:{n:'แม่ค้าตลาด',h:'卖',c:4,a:0xe08a3a,b:0x8a2a1c,s:.66,home:'side',d:'ตั้งแผงหน้าประตูวัง ขายผลไม้ ซาลาเปา โคม และผ้า',p:{D:'sell',M:'sell',N:'sell',A:'sell',E:'sell'}},
 folk:{n:'ชาวเมือง',h:'百姓',c:7,a:0x7b6bb0,b:0xf3e3c4,s:.67,home:'side',d:'มาเดินตลาด ชมสะพาน และเที่ยวลานวัง',p:{D:'taichi',M:'shop stroll',N:'shop eat',A:'shop stroll chat',E:'shop stroll chat',G:'stroll'}},
 kid:{n:'เด็กในวัง',h:'童',c:6,a:0xe5483a,b:0xffd873,s:.48,home:'side',d:'วิ่งไล่จับกันกลางลาน พอค่ำก็โดนเรียกเข้าบ้าน',p:{M:'play',A:'play',E:'play'}},
 watch:{n:'คนตีฆ้องบอกยาม',h:'更夫',c:1,a:0x3d4458,b:0xc9b48a,s:.68,home:'armory',d:'ออกเดินตอนกลางคืน ตีฆ้องบอกเวลาเตือนระวังฟืนไฟ',p:{G:'beat',L:'beat'}}
};
/* ---------- จุดทำงาน: ชนิด, จุดเชื่อมทางเดิน, x, z, ท่า, ข้อความ, หันหน้า, ความสูง ---------- */
const E=PI/2,ST=[];const S=(k,n,x,z,act,say,f,y)=>ST.push({k,n,x,z,act,say,f,y:y==null?O.nodes[n].y:y,by:null});
function stations(){
 [[-13.4,102],[13.4,102]].forEach(p=>S('post','out',p[0],p[1],'guard','เฝ้าหน้าประตูวัง',0));
 [-5,5].forEach(x=>{S('post','gn',x,84,'guard','เฝ้าประตูชั้นใน',PI);S('post','up',x*1.35,3,'guard','เฝ้าหน้าท้องพระโรง',0);S('post','i0',x,-83,'guard','เฝ้าเขตชั้นใน',0);});
 'gn ct eE eW up i0 k0 cE cW d0'.split(' ').forEach((n,i)=>{const p=O.nodes[n];S('beat',n,p.x+(i%2?1.6:-1.6),p.z+(n==='up'?.8:1),'look','เดินตรวจเวร',i);});
 [[16,6,'up'],[-16.5,6,'up'],[32,21,'eE'],[-31,20,'eW'],[17.4,-96,'lE'],[-17.4,-104,'lW2'],[9,-81.5,'i0'],[14,-146,'k1'],[33,41,'cE']].forEach((p,i)=>S('serve',p[2],p[0],p[1],'offer','ยกของว่างมาส่ง',i*2));
 [[-13,33,'ct'],[14,25,'ct'],[-15,82,'gn'],[17,83,'gn'],[-31,9,'eW'],[31,8,'eE'],[15,-81,'i0'],[-16,-81,'i0'],[5,-146,'k1'],[0,33,'ct']].forEach((p,i)=>S('sweep',p[2],p[0],p[1],'sweep','กวาดลาน',i));
 [20,30,40].forEach(z=>[-1,1].forEach(k=>S('lamp','ct',k*5.9,z,'lamp','จุดโคมไฟ',k*E)));[-1,1].forEach(k=>S('lamp',k>0?'lE2':'lW2',k*18.4,-106,'lamp','จุดโคมตำหนักใน',k*E));
 [[33,34,'cE'],[-32,24,'cW'],[11,86,'gn'],[6,109,'out'],[-6,114,'out'],[14,36,'ct']].forEach((p,i)=>S('haul',p[2],p[0],p[1],'rest','วางหาบพักไหล่',i*1.7));
 [[-11,23],[13,33],[-19,18]].forEach(p=>{S('chat','ct',p[0],p[1],'chat','ปรึกษากัน',E);S('chat','ct',p[0]+2.1,p[1]+.1,'chat','ปรึกษากัน',-E);});
 [[-2.4,5.6],[2.4,5.6],[-10,4.2],[10,4.2]].forEach(p=>S('court','up',p[0],p[1],'bow','รอเข้าเฝ้า',PI));
 [-21,-18,-15].forEach((x,i)=>[26,31].forEach(z=>S('taichi','ct',x,z,'taichi','รำไทเก๊ก',E)));[15,18,21].forEach(x=>[26,31].forEach(z=>S('taichi','ct',x,z,'taichi','รำไทเก๊ก',-E)));
 [[12.5,-143.5,'k1',.6],[-12,-143,'k1',-1],[33,-140,'k1',1],[-26,82.5,'gn',-1],[26,-82,'i0',1]].forEach(p=>S('water',p[2],p[0],p[1],'water','รดน้ำต้นไม้',p[3]));
 S('fish','pW',-21.6,-150.5,'fish','ตกปลา',-E,.35);
 [[-1,109],[1,109],[-1,117.5],[1,117.5]].forEach(p=>S('sell','out',p[0]*13.6,p[1],'sell','เรียกลูกค้า',-p[0]*E));
 [[-1,109],[1,109],[-1,117.5],[1,117.5],[-1,110.8],[1,119]].forEach(p=>S('shop','out',p[0]*8.3,p[1],'look','เลือกของในตลาด',p[0]*E));
 [[1.8,65.5,'bm',E],[-1.8,65.2,'bm',-E],[-3.5,81,'gn',PI],[22,14,'eE',-2],[-24,28,'ct',1],[9,18.5,'ct',PI],[-9,15,'ct',PI],[-19,-146.5,'pW',-2],[3,-154,'k1',2]].forEach(p=>S('stroll',p[2],p[0],p[1],'look',p[2]==='bm'?'ดูปลาจากสะพาน':p[2]==='pW'?'ชมดอกบัว':'เดินชมวัง',p[3],p[2]==='bm'?1.66:null));
 [[29.5,35.2],[29.5,25]].forEach(p=>[[-1.7,0,E],[1.7,0,-E],[0,-1.7,0],[0,1.7,PI]].forEach(q=>S('eat','cE',p[0]+q[0],p[1]+q[1],'eat','กินข้าว',q[2],.32)));
 [[-17,30],[19,30],[-20,85]].forEach((p,g)=>[0,1,2].forEach(i=>{S('play',g===2?'gn':'ct',p[0],p[1],'play','วิ่งไล่จับ',i*2.1);ST[ST.length-1].r=2.3;}));
}
/* ---------- โมเดล ---------- */
const geo=f=>{const P=new Part(),g=new THREE.Group();f(P);return P.build(g)[0].geometry;};
const HAT={
 guard:P=>{P.lathe([[0,.95],[.36,.89],[.76,.56],[.99,.08],[1.14,-.1],[1.08,-.16],[0,0]],'solid',0xb08a3c,0,2.58,0,1,14);P.cyl(.05,.05,.4,'solid',0xe0ab45,0,3.66,0,6);P.ball(.2,'solid',0xd9301f,0,3.94,0,1,1.5,1,8);P.lathe([[.6,1],[.64,1.2],[.5,1.42],[.36,1.48]],'solid',0x5a3a22,0,0,0,1,14);},
 maid:P=>{[-1,1].forEach(k=>P.ball(.32,'solid',HR,k*.5,3.12,-.1,1,1,1,9));P.ball(.13,'solid',0xffd0dc,.42,2.98,.5,1,1,.6,7);P.ball(.13,'solid',0xe5483a,-.42,2.98,.5,1,1,.6,7);},
 sweeper:P=>{P.lathe([[0,.74],[.5,.62],[.85,.3],[.99,-.04],[.95,-.12],[0,.1]],'solid',0x59646b,0,2.6,0,1,14);P.ball(.18,'solid',0x59646b,0,3.36,-.05,1,1,1,8);},
 porter:P=>{P.ring(.92,.1,'solid',0xf3e6cf,0,2.62,0,PI/2-.1);P.box(3.9,.12,.16,'solid',0x8a5a30,0,1.62,-.1,0,.04);[-1,1].forEach(k=>{[-1,1].forEach(q=>P.cyl(.02,.02,1.1,'solid',0x6b4a33,k*1.85+q*.2,1.1,-.1,5,0,0,q*.32));P.lathe([[0,0],[.5,0],[.66,.5],[.6,.52],[0,.4]],'solid',0xc89a54,k*1.85,.12,-.1,1,12);[0,1,2,3].forEach(i=>P.ball(.23,'solid',[0x6fae58,0xe8743a,0xf0d9a0,0x7cbf62][i],k*1.85+cos(i*1.6)*.26,.66,-.1+sin(i*1.6)*.26,1,1,1,7));});},
 official:P=>{P.lathe([[0,.8],[.5,.77],[.62,.55],[.78,.26],[1,0],[.97,-.07],[0,0]],'solid',0x191519,0,2.62,-.04,1,16);[-1,1].forEach(k=>P.box(.95,.08,.26,'solid',0x191519,k*1.25,2.8,-.3,0,.04));P.box(.24,.2,.08,'solid',0x56b79c,0,2.92,.72,0,.04);P.box(.62,.56,.05,'solid',0xe0ab45,0,1.1,.6,0,.03,-.32);},
 straw:P=>P.lathe([[0,.72],[.5,.42],[1.45,-.08],[1.4,-.14],[0,.3]],'solid',0xe3c07c,0,2.72,0,1,18),
 seller:P=>{P.ball(1.06,'solid',0x8a2a1c,0,2.42,-.24,1,.96,.96,16);P.ball(.2,'solid',0x8a2a1c,0,2.36,-1,1,.8,1,7);P.box(.8,.85,.06,'solid',0xfff3dc,0,.62,.78,0,.04,-.22);},
 folk:P=>{P.ball(.34,'solid',HR,0,3.16,-.1,1,1,1,10);P.ring(.3,.06,'solid',0xe0ab45,0,3.0,-.1,PI/2);},
 kid:P=>{[-1,1].forEach(k=>{P.ball(.36,'solid',HR,k*.74,2.98,-.05,1,1,1,9);P.ring(.24,.07,'solid',0xe5483a,k*.62,2.8,-.05,PI/2,0,-k*.7);});},
 watch:P=>{P.lathe([[0,.86],[.62,.55],[1,.02],[1.12,-.08],[0,.08]],'solid',0x2b2f3c,0,2.6,0,1,14);}
};HAT.gardener=HAT.fisher=HAT.straw;
const HATS=['guard','sweeper','official','gardener','fisher','seller','watch'];
const TOOL={/* แกน y ของมือชี้ลง ของที่ถือจึงวางตามแกน z ออกไปข้างหน้า */
 guard:P=>{P.cyl(.05,.05,4.4,'solid',0x7a2418,0,-.85,.12,6,PI/2);P.add(new THREE.ConeGeometry(.15,.62,7),'solid',0xe4ecef,0,-.85,2.6,PI/2);P.ball(.14,'solid',0xd9301f,0,-.85,2.2,1,1,1.3,7);},
 maid:P=>{P.cyl(.62,.62,.07,'solid',0x9c2f22,-.42,-.95,.34,16,PI/2);P.ball(.2,'solid',0xf6f3ea,-.42,-.95,.56,1,1,1,8);[0,1,2].forEach(i=>P.ball(.13,'solid',0xf0a25a,-.42+cos(i*2+1)*.36,-.95+sin(i*2+1)*.36,.48,1,1,1,7));},
 sweeper:P=>{P.cyl(.05,.05,2.7,'solid',0xa87b42,0,-1.5,.1,6);P.add(new THREE.ConeGeometry(.42,.95,9),'solid',0xd8b25e,0,-2.9,.1);},
 official:P=>{P.cyl(.13,.13,1,'solid',0xf7ecd2,-.35,-.9,.16,9,0,0,E);[-1,1].forEach(k=>P.cyl(.16,.16,.1,'solid',0xb3241b,-.35+k*.5,-.9,.16,9,0,0,E));},
 gardener:P=>{P.lathe([[0,0],[.3,0],[.34,.42],[0,.46]],'solid',0x5f8fa0,0,-1.25,.35,1,12);P.cyl(.05,.07,.6,'solid',0x5f8fa0,0,-1.02,.78,6,.9);P.ball(.12,'solid',0x5f8fa0,0,-.84,1.02,1,.6,1,7);},
 fisher:P=>P.cyl(.02,.05,4.6,'solid',0x8a5a30,0,-2,1.8,6,PI/2+.55),
 kid:P=>{P.cyl(.03,.03,.9,'solid',0xb98650,0,-.8,.4,5,PI/2);[0,1,2,3].forEach(i=>P.ball(.2,'solid',[0xffd873,0x57b7c9,0xff8fb0,0x7cbf62][i],cos(i*E)*.2,-.8+sin(i*E)*.2,.86,1,1,.35,7));},
 watch:P=>{P.cyl(.5,.5,.1,'solid',0xd8a441,0,-1.35,.3,16,PI/2);P.cyl(.02,.02,.5,'solid',0x6b4a33,0,-.95,.3,5);}
};
function model(k){const r=ROLE[k],lady=k==='maid'||k==='seller';
 const torso=geo(P=>{
  P.lathe([[0,.1],[.84,.12],[.85,.24],[.78,.5],[.62,.9],[.52,1.2],[.36,1.46],[0,1.52]],'solid',v=>v.y<.27?col(r.b):col(r.a),0,0,0,1,18);
  P.ring(.6,.07,'solid',r.b,0,.95,0,PI/2);[-1,1].forEach(q=>P.tube([[q*-.3,1.5,-.05],[q*-.18,1.34,.42],[q*.16,1.03,.58]],.06,'solid',0xfff6e6,6));
  P.ball(.95,'solid',SK,0,2.27,0,1,.92,.93,18);HATS.includes(k)?P.ball(.97,'solid',HR,0,2.3,-.14,1.02,.9,.95,16):P.ball(1,'solid',HR,0,2.42,-.17,1.01,.95,.93,16);[-1,1].forEach(q=>P.ball(.15,'solid',SK,q*.95,2.2,0,.6,1,.8,7));
  /* หน้า: ตา ประกายตา แก้ม ปาก คิ้ว */
  [-1,1].forEach(q=>{P.ball(.115,'solid',0x1d1210,q*.34,2.22,.84,1,1.35,.5,9);P.ball(.04,'solid',0xffffff,q*.34+.04,2.3,.9,1,1,.6,6);P.ball(.13,'solid',0xf79a8e,q*.56,2.0,.72,1.15,.7,.45,8);P.box(.2,.035,.03,'solid',HR,q*.34,2.46,.84,0,.01,0,q*-.12);});
  P.ring(.1,.025,'solid',0xb5432f,0,2.0,.875,0,0,PI,PI);if(k==='official'||k==='fisher'||k==='watch')P.tube([[-.26,1.92,.84],[0,1.98,.92],[.26,1.92,.84]],.045,'solid',k==='official'?HR:0xe9e4da,8);if(k==='fisher')P.ball(.3,'solid',0xe9e4da,0,1.62,.72,1,1.5,.5,9);
  if(lady)P.ball(.3,'solid',r.b,0,.98,-.6,1.2,.8,.5,8);
  HAT[k](P);});
 const arm=q=>geo(P=>{P.lathe([[0,.12],[.17,.08],[.22,-.2],[.32,-.62],[.27,-.66],[0,-.5]],'solid',r.a,0,0,0,1,10);P.ring(.31,.045,'solid',r.b,0,-.62,0,PI/2);P.ball(.15,'solid',SK,0,-.76,0,1,1,1,8);if(q>0&&TOOL[k])TOOL[k](P);});
 return[torso,arm(-1),arm(1)];}
const inst=(g,n,m,sh)=>{const e=new THREE.InstancedMesh(g,m||mat,n);e.frustumCulled=false;e.castShadow=!!sh;e.receiveShadow=true;e.instanceMatrix.setUsage(THREE.DynamicDrawUsage);X.world.add(e);return e;};

/* ---------- ตลาด โต๊ะกินข้าว เรือ ว่าว สัตว์ ---------- */
let boat,kite,line,birds,wings,cats,koi,fly,flyP;
function props(){const P=new Part();
 [[-1,109,0xd9402f,0],[1,109,0x2f8f86,1],[-1,117.5,0xe8a23a,2],[1,117.5,0x5b6fb5,3]].forEach(([k,z,cc,g])=>{const q=P.at(k*11.3,-.86,z,-k*E);
  q.box(4.4,1,1.5,'solid',0x9a6a3c,0,.5,0,0,.06);q.box(4.6,.12,1.7,'solid',0xc08a50,0,1.05,0,0,.04);[-1,1].forEach(i=>[-1,1].forEach(j=>q.cyl(.08,.08,4,'solid',0x7a4a26,i*2.1,2,j*.95-.3,7)));
  for(let i=0;i<8;i++)q.box(.58,.08,3.1,'solid',i%2?0xfff1d8:cc,-2.03+i*.58,4.1,.1,0,.03,.2);
  for(let i=0;i<14;i++){const x=-1.9+(i%7)*.63,y=1.27,zz=-.35+Math.floor(i/7)*.62;if(g===0)q.ball(.25,'solid',[0xe5483a,0xf0a23a,0x8bbf4a][i%3],x,y,zz,1,.95,1,8);else if(g===1)q.ball(.26,'solid',0xfff4e2,x,y,zz,1,.75,1,8);else if(g===2)q.ball(.26,'lantern',0xff7a3a,x,y+.05,zz,1,1.15,1,8);else q.cyl(.17,.17,.62,'solid',[0xd9687e,0x5fa7a0,0xe8c05a,0x7d6bb5][i%4],x,y-.05,zz,9,E);}});
 [[29.5,35.2],[29.5,25]].forEach(p=>{const q=P.at(p[0],0,p[1]);q.cyl(1.05,1.05,.12,'gloss',0x8a4a26,0,.95,0,18);q.cyl(.2,.4,.9,'solid',0x6b3a20,0,.45,0,9);[0,1,2,3].forEach(i=>{q.cyl(.42,.36,.4,'solid',0xa9703c,cos(i*E)*1.75,.2,sin(i*E)*1.75,10);q.lathe([[0,0],[.12,0],[.24,.16],[0,.13]],'solid',0xf6f3ea,cos(i*E)*.62,1.02,sin(i*E)*.62,1,9);});q.ball(.26,'solid',0xe8a24a,0,1.12,0,1,.6,1,9);});
 P.build(X.world);
 /* เรือแจวในคูวัง */
 boat=new THREE.Group();{const Q=new Part();for(let i=0;i<9;i++){const u=(i-4)/4;Q.box(2.3*(1-u*u*.62),.5,.95,'solid',i%2?0x8a5630:0x7a4a28,0,.12+u*u*.55,u*3.6,0,.08);}Q.box(1.7,.1,2.6,'solid',0xb98650,0,.45,0,0,.04);[-1,1].forEach(k=>[-1,1].forEach(j=>Q.cyl(.05,.05,1.7,'solid',0x6b3a20,k*.8,1.25,j*1.1-.3,6)));Q.add(new THREE.CylinderGeometry(1.05,1.05,2.9,16,1,false,0,PI),'solid',0xd2a85e,0,1.95,-.3,E,0,E,1,1,.55);Q.ball(.26,'lantern',0xff8a3a,0,1.75,1.35,1,1.2,1,9);Q.build(boat);}X.world.add(boat);
 /* ว่าวปลา */
 kite=new THREE.Group();{const Q=new Part();Q.add(new THREE.ConeGeometry(1.5,3,4),'solid',v=>v.y>.2?col(0xe5483a):col(0xffc94a),0,0,0,0,PI/4,0,1,1,.12);Q.add(new THREE.ConeGeometry(1.5,1.4,4),'solid',0xe5483a,0,-2.1,0,PI,PI/4,0,1,1,.12);for(let i=0;i<5;i++)Q.ball(.24,'solid',i%2?0xffc94a:0x57b7c9,sin(i)*.3,-3.2-i*.7,0,1.3,.6,.4,7);Q.build(kite,{receive:false});}X.world.add(kite);
 line=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3)),new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.6}));line.frustumCulled=false;X.world.add(line);
 birds=inst(geo(Q=>{Q.ball(.34,'solid',0xffffff,0,0,0,.8,.75,1.7,9);Q.ball(.22,'solid',0xffffff,0,.16,.56,1,1,1,8);Q.add(new THREE.ConeGeometry(.07,.26,6),'solid',0xe8913a,0,.14,.84,E);Q.box(.4,.05,.6,'solid',0xdfe6ea,0,0,-.7,0,.02);}),16);
 wings=inst(geo(Q=>Q.box(1.15,.05,.55,'solid',0xeef2f4,.6,0,0,0,.02)),32);
 cats=inst(geo(Q=>{const c1=v=>sin(v.z*9)>.45?col(0xc9722c):col(0xf0a04a);Q.ball(.42,'solid',c1,0,.48,0,.85,.9,1.5,12);Q.ball(.36,'solid',c1,0,.86,.62,1.05,.95,.9,12);[-1,1].forEach(k=>{Q.add(new THREE.ConeGeometry(.13,.26,5),'solid',0xe08a38,k*.2,1.2,.62);Q.ball(.055,'solid',0x1d1210,k*.14,.9,.94,1,1.3,.5,6);[.35,-.35].forEach(z=>Q.cyl(.09,.09,.4,'solid',0xfff0dc,k*.2,.2,z,7));});Q.ball(.05,'solid',0xf08a8a,0,.81,.97,1,.8,.5,6);Q.tube([[0,.6,-.55],[0,.9,-.9],[.1,1.3,-.85]],.08,'solid',0xc9722c,7);}),4,null,true);
 koi=inst(geo(Q=>{Q.ball(.3,'solid',v=>sin(v.z*7+v.x*5)>.1?col(0xf0562a):col(0xfff4e8),0,0,0,.75,.5,2,10);Q.add(new THREE.ConeGeometry(.28,.5,5),'solid',0xf58a5a,0,0,-.75,E,0,0,1,1,.3);}),10);
 flyP=new Float32Array(60*3);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(flyP,3));fly=new THREE.Points(g,new THREE.PointsMaterial({map:X.glow,color:0xd8ff8a,size:1.3,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));fly.frustumCulled=false;X.world.add(fly);
}

/* ---------- ตัดสินใจว่าจะทำอะไรต่อ ---------- */
const plan=r=>{let s=(ROLE[r].p[O.sky.phase()]||'');if(O.sky.wet)s=s.split(' ').filter(k=>/post|beat|serve|haul|court|chat|shop|sell/.test(k)).join(' ');return s;};
const free=(r,at)=>{const ks=plan(r).split(' ').filter(Boolean);if(!ks.length)return null;const f=ST.filter(s=>s.by==null&&ks.includes(s.k));if(!f.length)return null;const k=pick(ks),g=f.filter(s=>s.k===k);const c=g.length?g:f;if(!at)return pick(c);/* สุ่มมา 3 จุด เลือกจุดที่ใกล้ที่สุด */const d=q=>Math.abs(q.x-at.x)+Math.abs(q.z-at.z);return[pick(c),pick(c),pick(c)].sort((a,b)=>d(a)-d(b))[0];};
/* ทางเข้าบ้าน: ห้องในวัง หรือเรือนด้านข้าง */
function homeWay(p){const h=ROLE[p.r].home;if(h==='side'){const k=p.i%2?1:-1,n=k>0?'sE':'sW';return{n,pts:[V(k*36,0,-13),V(k*36,0,-29),V(k*40.6,.1,-29)]};}
 const R=X.byId[h],w=(z,y)=>R.g.localToWorld(V(0,y,R.o.d/2+z));return{n:O.DOOR[h],R,pts:[w(2.6,.1),w(-1.6,.52)]};}
function leave(p){if(p.st)p.st.by=null;p.st=null;p.go=null;}
function walk(p,s){const pts=[];if(p.home){p.home.pts.slice().reverse().forEach(v=>pts.push([v,p.home.R]));p.node=p.home.n;p.home=null;}
 const to=s?s.n:(p.next=homeWay(p)).n;O.route(p.node,to).forEach(n=>pts.push([O.nodes[n],null,n]));
 leave(p);if(s){s.by=p.i;p.go=s;pts.push([V(s.x,s.y,s.z)]);}else p.next.pts.forEach(v=>pts.push([v,p.next.R]));p.path=pts;p.k=0;}
function decide(p){const s=free(p.r,p.pos);if(s)return walk(p,s);if(p.home){p.wait=rn(5,14);return;}if(!plan(p.r)||Math.random()<.5)return walk(p,null);p.wait=rn(4,9);}
function put(p){leave(p);p.path=null;p.k=0;const s=free(p.r);if(s&&(Math.random()<.92||p.r==='guard')){s.by=p.i;p.st=s;p.home=null;p.node=s.n;p.pos.set(s.x,s.y,s.z);p.ry=p.rot=s.f;p.wait=rn(2,22);p.in=0;}else{p.home=homeWay(p);p.node=p.home.n;p.pos.copy(p.home.pts[p.home.pts.length-1]);p.in=1;p.wait=rn(1,16);}}
const DW={guard:[26,60],look:[12,26],sweep:[18,36],sell:[60,120],fish:[80,160],play:[18,34],taichi:[24,50],eat:[16,30],water:[9,17],chat:[22,44],offer:[7,13],rest:[8,16],lamp:[7,12],bow:[10,20]};
const open=new Set(),SP={kid:4.6,porter:3.1,guard:3,watch:2.4,fisher:2.4};
function step(p,dt){
 if(p.bow>0){p.bow-=dt;return;}p.cool-=dt;
 if(p.path){const [v,R]=p.path[p.k],on=p.path[p.k][2],lx=on?p.lane:0,dx=v.x+lx-p.pos.x,dz=v.z-p.pos.z,d=Math.hypot(dx,dz),st=dt*(SP[p.r]||2.9)*(O.sky.wet?1.25:1);if(R)open.add(R);
  if(d<=Math.max(st,.1)){p.pos.set(v.x+lx,v.y,v.z);if(on)p.node=on;p.k++;if(p.k>=p.path.length){p.path=null;if(p.go){p.st=p.go;p.go=null;p.ry=p.st.f;const w=DW[p.st.act]||[8,16];p.wait=rn(w[0],w[1]);}else{p.home=p.next;p.wait=rn(6,20);}}}
  else{p.pos.x+=dx/d*st;p.pos.z+=dz/d*st;p.pos.y+=(v.y-p.pos.y)*Math.min(1,st/d);p.ry=Math.atan2(dx,dz);}
 }else{p.wait-=dt;if(p.wait<0&&!(p.st&&sel===p))decide(p);}
 p.in+=((p.home&&!p.path?1:0)-p.in)*Math.min(1,dt*5);
 /* เจอเทพผ่านมาใกล้ ๆ ก็หยุดคำนับ */
 if(p.cool<0&&!p.home&&p.in<.2&&p.r!=='kid')for(const g of X.gods){if(!g.path)continue;const x=g.root.position.x-p.pos.x,z=g.root.position.z-p.pos.z;if(x*x+z*z<34&&Math.abs(g.root.position.y-p.pos.y)<2){p.bow=1.9;p.cool=22;p.face=Math.atan2(x,z);break;}}
}

/* ---------- วาดท่าทาง ---------- */
const m4=()=>new THREE.Matrix4(),A=m4(),B=m4(),T1=m4(),e3=new THREE.Euler(),qq=new THREE.Quaternion(),one=V(1,1,1),vv=V(0,0,0),sc=V(1,1,1);
const loc=(out,par,x,y,z,rx,ry,rz)=>{T1.compose(vv.set(x,y,z),qq.setFromEuler(e3.set(rx||0,ry||0,rz||0)),one);return out.multiplyMatrices(par,T1);};
const ZERO=m4().makeScale(0,0,0),L4=m4();
function pose(p,t){const s=sin,u=t+p.i*1.7,mv=!!p.path&&!(p.bow>0),act=p.bow>0?'bow':mv?'walk':p.st?p.st.act:'look',f=mv?(p.r==='kid'?13:9):0;
 let x=0,z=0,y=0,rx=0,ry=0,rz=0,l=[0,0,-.35],r=[0,0,.35],sit=0,hx=p.pos.x,hz=p.pos.z,rot=p.rot;
 if(p.r==='guard')r=[-1.35,0,.28];if(p.r==='maid'){l=[-1.1,0,.2];r=[-1.1,0,-.2];}if(p.r==='official')r=[-.95,0,-.25],l=[-.95,0,.25];
 switch(act){
  case'walk':y=Math.abs(s(u*f))*.09;rz=s(u*f)*.045;if(p.r!=='maid'&&p.r!=='official'){l[0]=s(u*f)*.55;if(p.r!=='guard')r[0]=-s(u*f)*.5;}if(p.r==='porter'){l=[-1.4,0,-.5];r=[-1.4,0,.5];}break;
  case'bow':rx=.42*Math.min(1,p.bow>0?Math.min(p.bow,1.9-p.bow)*3:Math.max(0,s(u*.8)));l=[-1.2,0,.4];r=[-1.2,0,-.4];break;
  case'guard':ry=s(u*.5)*.22;break;
  case'sweep':x=s(u*.33)*1.7;ry=s(u*2.4)*.3;rx=.14;r=[-.55+s(u*2.4)*.12,0,.1];l=[-.95,0,.35];break;
  case'offer':rx=Math.max(0,s(u))*.2;r=[-1.35,0,-.2];l=[-1.35,0,.2];break;
  case'chat':r=[-.9+s(u*3)*.35,0,.3];l=[-.5+s(u*2.1)*.25,0,-.3];rz=s(u*1.3)*.05;rx=Math.max(0,s(u*1.7))*.09;break;
  case'taichi':y=-.1+s(t*.8)*.08;ry=s(t*.4)*.7;l=[-1.35+s(t*.8)*.55,0,-.25+cos(t*.8)*.5];r=[-1.35-s(t*.8)*.55,0,.25+cos(t*.8)*.5];break;
  case'water':rx=.16;r=[-1.05+s(u*1.6)*.2,0,0];ry=s(u*.7)*.3;break;
  case'fish':sit=1;r=[-1.15+s(u*.7)*.05,0,-.1];l=[-1,0,.25];break;
  case'sell':r=[-1.5+s(u*3.2)*.6,0,.35];l=[-.6,0,.1];y=Math.abs(s(u*2.2))*.05;ry=s(u*.7)*.3;break;
  case'eat':sit=1;{const k=Math.max(0,s(u*2));r=[-1.15-k*.75,0,-.25];l=[-1.1,0,.2];rx=.1-k*.05;}break;
  case'lamp':r=[-2.6+s(u*2)*.12,0,.05];l=[-.3,0,-.4];rx=-.08;break;
  case'rest':r=[-1.9+s(u*5)*.22,0,-.1];rx=-.05;break;
  case'play':{const a=u*0+t*1.5+p.st.f;hx+=cos(a)*p.st.r;hz+=s(a)*p.st.r;rot=-a+(p.st.f>9?PI:0);rot=Math.atan2(-s(a),cos(a));y=Math.abs(s(t*11+p.i))*.16;l=[-2.4+s(t*11)*.3,0,-.5];r=[-1.9,0,.4];rz=s(t*11+p.i)*.08;break;}
  default:ry=s(u*.6)*.4;rx=Math.max(0,s(u*.45))*.08;r[0]+=s(u*.9)*.05;
 }
 const wet=O.sky.rain>.25&&!p.home&&p.r!=='guard'&&act!=='sell',dark=O.sky.n>.55&&mv&&p.r!=='porter';
 if(wet)l=[-1.75,0,.15];if(dark&&p.r!=='guard')r=[-1.05,0,.1];
 const k=p.s*(1-Math.min(1,p.in));p.hx=hx;p.hz=hz;p.vis=k>.05;
 A.compose(vv.set(hx+x*cos(rot),p.pos.y+(sit?-.02:0),hz-x*s(rot)),qq.setFromEuler(e3.set(0,rot+ry,0)),sc.setScalar(Math.max(.0001,k)));
 loc(B,A,0,y,0,rx,0,rz);const I=p.im,n=p.n;I[0].setMatrixAt(n,B);
 I[1].setMatrixAt(n,loc(L4,B,-.43,1.33,.02,l[0],l[1],l[2]));I[2].setMatrixAt(n,loc(L4,B,.43,1.33,.02,r[0],r[1],r[2]));
 [-1,1].forEach((q,j)=>{const w=act==='walk'||act==='play'?(act==='play'?11:f):0,a=w?s(u*w+j*PI)*.3:0,b=w?Math.max(0,cos(u*w+j*PI))*.14:0;feet.setMatrixAt(p.i*2+j,loc(L4,A,q*.3,sit?.22:.12+b,sit?.62:.2+a,0,0,0));});
 umb.setMatrixAt(p.i,wet&&k>.05?loc(L4,B,-.32,1.9,.32,.08,0,.06):ZERO);
 if(dark&&k>.05){loc(L4,B,.62,.62,.95,0,0,0);lan.setMatrixAt(p.i,L4);vv.setFromMatrixPosition(L4);glowP.set([vv.x,vv.y+.15,vv.z],p.i*3);}else{lan.setMatrixAt(p.i,ZERO);glowP.set([0,-900,0],p.i*3);}
}
/* ---------- สัตว์และของเคลื่อนไหว ---------- */
function nature(t){const n=O.sky.n,wet=O.sky.rain>.3,s=sin;
 const bk=Math.max(0,1-n*2)*(wet?0:1);for(let i=0;i<16;i++){const g=i<9?0:1,a=t*(g?.13:.19)+i*.16+(i%3)*.05+g*2.4,r=(g?70:38)+(i%4)*3.2,x=cos(a)*r,z=(g?-70:20)+s(a)*r*.75,y=(g?34:24)+s(t*.7+i)*1.8+(i%3)*1.5,ry=Math.atan2(-s(a)*r,cos(a)*r*.75);A.compose(vv.set(x,y,z),qq.setFromEuler(e3.set(0,ry,.22)),sc.setScalar(Math.max(.0001,bk*1.25)));birds.setMatrixAt(i,A);const w=s(t*9+i*1.3)*.7*(s(t*.5+i)>-.3?1:.15);[0,1].forEach(j=>{loc(L4,A,0,.08,0,0,j?PI:0,j?w:w);wings.setMatrixAt(i*2+j,L4);});}
 [[12,3.65,7.6],[-27,0,39],[8.5,1.25,-109],[19,.2,-143]].forEach((p,i)=>{const w=t*.12+i*2,mv=s(w)>0&&!wet?1:0,x=p[0]+(mv?s(w*2)*1.8:0),up=Math.abs(s(t*8+i))*.05*mv;A.compose(vv.set(x,p[1]+up,p[2]),qq.setFromEuler(e3.set(0,mv?(cos(w*2)>0?E:-E):i*1.4+s(t*.4+i)*.3,0)),sc.setScalar(.82));cats.setMatrixAt(i,A);});
 for(let i=0;i<10;i++){const a=t*(.16+(i%3)*.05)*(i%2?1:-1)+i*.9,r=2.4+(i%5)*1.05;A.compose(vv.set(-34+cos(a)*r*1.1,.34,-150+s(a)*r*.85),qq.setFromEuler(e3.set(0,(i%2?-a:-a+PI)+s(t*4+i)*.16,0)),sc.setScalar(.95));koi.setMatrixAt(i,A);}
 const L=250,q=(t*1.7)%(L*2),f=q<L,z=f?96-q:-154+(q-L);boat.position.set(68.5,-.62+s(t*1.3)*.05,z);boat.rotation.set(0,f?PI:0,s(t*1.1)*.03);
 const kd=folk.find(p=>p.r==='kid'&&p.st&&p.st.act==='play'),kon=!!kd&&n<.4&&!wet;kite.visible=line.visible=kon;if(kon){kite.position.set(kd.pos.x+9+s(t*.5)*3,20+s(t*.8)*1.6,kd.pos.z-7+cos(t*.4)*2);kite.rotation.set(.5,.5+s(t*.9)*.3,s(t*1.4)*.25);const b=line.geometry.attributes.position;b.setXYZ(0,kd.hx,kd.pos.y+1.5,kd.hz);b.setXYZ(1,kite.position.x,kite.position.y-1.4,kite.position.z);b.needsUpdate=true;}
 fly.visible=n>.6&&!wet;if(fly.visible){for(let i=0;i<60;i++)flyP.set([(i%2?-34:30)+s(t*.3+i*2.1)*(6+i%14),1.6+s(t*.7+i)*1.1+(i%4)*.5,-150+cos(t*.24+i*1.7)*(5+i%7)],i*3);fly.geometry.attributes.position.needsUpdate=true;fly.material.opacity=.55+s(t*2)*.3;}
 [birds,wings,cats,koi].forEach(m=>m.instanceMatrix.needsUpdate=true);}

/* ---------- ตารางชีวิตของเทพ: คืนค่า [ห้อง, จุด, ท่า, ข้อความ] หรือ 'stay' ---------- */
function god(p){const h=O.sky.hour(),i=p.i,H=X.byId[O.CAST[i].home],wet=O.sky.wet,fr=l=>l.filter(s=>s.by<0||s.by===i),yard=()=>{const f=O.YARD.slice(1).filter(s=>s.by<0);return f.length?[null,pick(f)]:null;};
 const at=(R,a,say,seat)=>{const f=fr(R.spots),s=(seat&&(f.find(q=>q.act==='sleep')||f.find(q=>q.lift>=.5)))||(seat?f[0]:pick(f));return s?[R,s,s.act==='sleep'?null:a,say]:null;};
 if(h>=22||h<5.5){if(i===5&&(h>=22||h<1)&&!wet)return p.over&&!p.room?'stay':(y=>y&&[null,y[1],null,'ชมจันทร์'])(yard());
  if(i===4)return at(H,null,'เฝ้าเตายากลางคืน');if(p.room===H&&p.over)return'stay';return at(H,'doze','หลับอยู่ z z z',true);}
 if(p.over&&p.over[0]==='doze')p.over=null;
 if(h<7.5)return wet?null:Math.random()<.7?(y=>y&&[null,y[1],null,'ขี่สัตว์เทพรับลมเช้า'])(yard()):null;
 if(h<9.5&&i&&Math.random()<.45)return at(X.byId.throne,null,'เข้าเฝ้าตอนเช้า');if(h<9.5&&!i)return[X.byId.throne,X.byId.throne.spots[0]];
 if(h>=11.5&&h<13&&Math.random()<.6)return at(X.byId[Math.random()<.5?'kitchen':'tea'],null,'พักเที่ยง');
 if(h>=17&&h<20&&!wet&&Math.random()<.7)return(y=>y&&[null,y[1],null,'เดินเล่นยามเย็น'])(yard());
 return wet?at(H,null,null):null;}

/* ---------- เริ่ม และวนภาพ ---------- */
let sel=null;
function build(x){X=x;mat=O.M.solid.clone();stations();Object.keys(ROLE).forEach(r=>{const R=ROLE[r],g=model(r),im=g.map((q,j)=>inst(q,R.c,null,j===0));for(let n=0;n<R.c;n++)folk.push({r,n,im,i:folk.length,s:R.s*rn(.95,1.05),pos:V(0,0,0),ry:0,rot:0,wait:0,in:0,bow:0,cool:rn(0,9),lane:rn(-1.25,1.25),face:0});});
 const N=folk.length;feet=inst(geo(P=>P.ball(.24,'solid',0x33211a,0,0,.18,.85,.62,1.3,8)),N*2);
 umb=inst(geo(P=>{for(let i=0;i<10;i++){const a=i*PI/5;P.add(new THREE.ConeGeometry(1.75,.75,1,1,true,a,PI/5+.01),'solid',i%2?0xffffff:0xf2e6d6,0,2.25,0,0,0,0,1,1,1,0);}P.cyl(.045,.045,2.9,'solid',0x7a4a26,0,.95,0,6);P.ball(.1,'solid',0x7a4a26,0,2.66,0,1,1,1,6);}),N,(()=>{const m=mat.clone();m.side=THREE.DoubleSide;return m;})(),true);
 folk.forEach(p=>umb.setColorAt(p.i,col([0xe0523f,0xf0b03a,0x3f9c93,0x5b78c4,0xe889a4,0x8b6cc0][p.i%6])));
 lan=inst(geo(P=>{P.ball(.3,'solid',0xff8a3a,0,0,0,1,1.15,1,10);P.cyl(.14,.14,.08,'solid',0x6b2a18,0,.34,0,8);P.cyl(.14,.14,.08,'solid',0x6b2a18,0,-.34,0,8);P.cyl(.03,.03,.95,'solid',0x6b4a33,-.1,.5,-.4,5,E);}),N,new THREE.MeshStandardMaterial({vertexColors:true,emissive:col(0xff6a1e),emissiveIntensity:1.5}));
 glowP=new Float32Array(N*3);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(glowP,3));glow=new THREE.Points(g,new THREE.PointsMaterial({map:X.glow,size:7,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));glow.frustumCulled=false;X.world.add(glow);
 props();reset(true);}
function reset(first){sel=null;folk.forEach(leave);folk.forEach(put);t0=key();if(!first)X.gods.forEach(g=>{g.wait=Math.min(g.wait,rn(0,5));});}
const key=()=>O.sky.phase()+(O.sky.wet?1:0);
/* เปลี่ยนช่วงเวลาหรือฝนมา ทุกคนทยอยเปลี่ยนงาน ไม่ลุกพร้อมกัน */
function nudge(){t0=key();folk.forEach(p=>{const k=plan(p.r).split(' ');if(!p.st||!k.includes(p.st.k))p.wait=Math.min(p.wait,rn(0,5));if(p.go&&!k.includes(p.go.k)){p.path=null;p.go.by=null;p.go=null;p.wait=rn(0,1);}});X.gods.forEach(g=>{g.wait=Math.min(g.wait,rn(1,14));});}
function tick(dt,t,v){if(key()!==t0)nudge();open.clear();folk.forEach(p=>{if(!X.reduce)step(p,dt);const w=p.bow>0?p.face:p.ry;let d=w-p.rot;p.rot+=Math.atan2(sin(d),cos(d))*Math.min(1,dt*8);pose(p,t);p.im.forEach(m=>m.instanceMatrix.needsUpdate=true);});
 [feet,umb,lan].forEach(m=>m.instanceMatrix.needsUpdate=true);glow.geometry.attributes.position.needsUpdate=true;nature(t);}
const say=p=>p.bow>0?'หยุดคำนับเทพ':p.path?(p.go?'กำลังไป'+p.go.say:'กำลังกลับที่พัก'):p.st?p.st.say:'พักอยู่ข้างใน';
O.life={get boat(){return boat;},build,tick,reset,nudge,god,open,folk,ST,get sel(){return sel;},set sel(p){sel=p;},
 hit(ray,h,cam,d){let best=null,bd=1e9;folk.forEach(p=>{if(!p.vis)return;if(ray.intersectSphere(new THREE.Sphere(V(p.hx,p.pos.y+1.1,p.hz),1.15*Math.max(1,d/90)),h)){const q=h.distanceTo(cam);if(q<bd){bd=q;best=p;}}});return best;},
 card(p){const R=ROLE[p.r];return{n:R.n,h:R.h,w:say(p),d:R.d,s:'เวลาในวัง: '+O.sky.phaseName(),a:[]};}};
}
