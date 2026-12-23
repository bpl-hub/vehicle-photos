/* วังจิ๋ว: ผูกงาน 12 เรื่องเข้ากับห้อง (ตัวเลขจริงจาก model.ts) */
import * as THREE from 'three';
import { changes, currentSummary, palaceItems, summaryOf } from '../model';

export default function(O){
const {V,col,M,Part,C,F}=O,PI=Math.PI,$=O.$;
/* ข้อมูลล่าสุด: light, backlog, สรุปวันนี้ · I = ข้อความ 12 เรื่อง · S = ตัวเลขที่ของในฉากใช้ (ไม่รู้ = 0 แต่ป้ายขึ้น —) */
let light=null,backlog=null,closed=null,skew=0,I=[];const S={};
const now=()=>Date.now()+skew;
function read(){I=palaceItems({light,backlog,summary:closed,now:now()});const L=light||{},B=backlog||{},p=g=>g?g.pct:0,d=L.d1||{};
  Object.assign(S,{total:L.total||0,ok:L.complete||0,miss:L.missing||0,ocr:L.ocrWaiting||0,ocrOn:L.ocrOnline||0,ocrAll:L.ocrComputers||0,pmd:B.pmd||0,aaa:B.aaa||0,cust:B.customer||0,yes:B.matched||0,no:B.unmatched||0,plate:B.noPlate||0,drive:p(L.drive),d1:Math.max(p(d.read),p(d.write)),online:L.online||0,exp:L.exports||0,closed:currentSummary({light,summary:closed})});}
read();
const alerts=()=>light?light.alerts:[];
const L_=v=>light?v:'—',B_=v=>backlog?v:'—',G_=g=>g?g.pct+'%':'—';
const MARKS={library:[[8.4,1,4.9,()=>S.ocr?'รออ่าน '+S.ocr:'คิวหมดแล้ว',()=>Math.ceil(S.ocr)*.22]],
 studio:[[-3.9,2.2,4.7,()=>'รอใส่ทะเบียน '+S.plate]],
 kitchen:[[4.6,3,4.2,()=>'Drive '+S.drive+'%']],
 pharmacy:[[5.6,2.9,4.1,()=>'D1 '+S.d1+'%']],
 bedroom:[[-6.2,1.6,4,()=>'ส่งออก '+S.exp+' ครั้ง']]};
const W=I.map((it,i)=>({k:it.k,n:it.n,see:it.see,m:MARKS[it.k],v:()=>I[i].v,u:()=>I[i].u,l:()=>I[i].l,t:()=>I[i].t}));
const by=k=>W.find(w=>w.k===k);

let X,upd=[],dirty=true,rice,heap,spill,fire,tower,towerGlow,sky=[],chips=[],marks=[],cards=[],fly=[],carryGeo;
/* ป้ายไม้: วาดตัวเลขใหม่เฉพาะตอนข้อมูลเปลี่ยน */
function sign(par,x,y,z,ry,w,h,draw,legs){
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry||0;par.add(g);const P=new Part();
  P.box(w+.3,h+.3,.12,'gloss',C.rose,0,y,0,0,.05);[-1,1].forEach(k=>{P.box(.1,h+.1,.16,'gold',C.brass,k*(w/2+.08),y,.02,0,.02);if(legs){P.box(.16,y+h/2+.2,.16,'gloss',C.rose,k*(w/2+.12),(y+h/2+.2)/2,-.06,0,.04);P.box(.2,.14,1.1,'gloss',C.rose,k*(w/2+.12),.07,0,0,.04);}});P.build(g);
  const H=Math.round(512*h/w),t=O.tex(512,H,()=>{}),m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map:t,roughness:.9}));m.position.set(0,y,.075);g.add(m);
  upd.push(()=>{const c=t.image.getContext('2d');c.fillStyle='#fbf1d8';c.fillRect(0,0,512,H);c.strokeStyle='#d8b46a';c.lineWidth=5;c.strokeRect(12,12,488,H-24);c.textBaseline='middle';draw(c,512,H);t.needsUpdate=true;});}
const tx=(c,s,x,y,z,f,a)=>{c.font='500 '+z+'px "VP Mitr", sans-serif';c.fillStyle=f||'#3a1712';c.textAlign=a||'center';c.fillText(s,x,y);};
/* กองของที่จำนวนเปลี่ยนได้ */
const O3=new THREE.Object3D();
function pile(par,max,build,put,tint){const P=new Part(),g=new THREE.Group();build(P);const s=P.build(g)[0],m=new THREE.InstancedMesh(s.geometry,s.material,max);for(let i=0;i<max;i++){O3.position.set(0,0,0);O3.rotation.set(0,0,0);put(O3,i);O3.updateMatrix();m.setMatrixAt(i,O3.matrix);if(tint)m.setColorAt(i,col(tint[i%tint.length]));}m.castShadow=m.receiveShadow=true;m.frustumCulled=false;m.count=0;par.add(m);return n=>{m.count=Math.max(0,Math.min(max,Math.round(n)));m.visible=m.count>0;};}

function build(ctx){
  X=ctx;const R=X.byId;
  /* 1 ท้องพระโรง */
  sign(R.throne.int,-9.2,2.6,-2.2,.45,3.6,2.9,(c,w,h)=>{tx(c,'ชุดรูปวันนี้',w/2,62,46);tx(c,L_(S.total),w/2,190,170,'#a8241c');const k=S.total?S.ok/S.total:0;c.fillStyle='#e6cf9c';c.fillRect(50,290,412,26);c.fillStyle='#1f7a68';c.fillRect(50,290,412*k,26);tx(c,'ครบ '+L_(S.ok),50,356,40,'#176a5c','left');tx(c,'ขาดรูป '+L_(S.miss),462,356,40,'#a8241c','right');},true);
  /* 2 หอตำรา */
  const bk=pile(R.library.int,56,P=>P.box(1,.2,.72,'solid',0xffffff,0,.1,0,0,.03),(o,i)=>{const c=i%2;o.position.set(7.7+c*1.4,Math.floor(i/2)*.21,4.9);o.rotation.y=Math.sin(i*5.3)*.22;},[0x2c5fa8,0xb5281c,0x3f7f5e,0xd09a3a,0x6a4a8f]);upd.push(()=>bk(S.ocr*2));
  /* 4 ห้องขุนนาง */
  sign(R.office.int,0,3.35,-5.8,0,4,2.7,(c,w,h)=>{tx(c,'สถานะงาน',w/2,50,42);[['อยู่ระหว่าง PMD ตรวจสอบ',S.pmd,'#d98a12'],['รอตีกลับ AAA',S.aaa,'#2f86b8'],['รอตีกลับให้ลูกค้า',S.cust,'#7d4fa8']].forEach((r,i)=>{const y=122+i*76;c.fillStyle=r[2];c.fillRect(34,y-28,16,56);tx(c,r[0],66,y,31,'#3a1712','left');tx(c,B_(r[1]),478,y,54,r[2],'right');});});
  {const P=new Part();P.box(3,.5,.9,'gloss',C.rose,0,.25,-4.9,0,.05);P.build(R.office.int);}
  [['pmd',-.95,0xf0a020],['aaa',0,0x3f9fd8],['cust',.95,0x9a62c8]].forEach(a=>{const f=pile(R.office.int,28,P=>{P.box(.74,.085,.6,'solid',0xffffff,0,.045,0,0,.015);},(o,i)=>{o.position.set(a[1]+Math.sin(i*3.1)*.03,.5+i*.095,-4.85);o.rotation.y=Math.sin(i*2.3)*.1;},[a[2]]);upd.push(()=>f(S[a[0]]));});
  /* 5 ห้องประชุม */
  sign(R.meeting.int,0,2.65,-5.26,0,4,2.7,(c,w,h)=>{tx(c,'การตรวจสอบ',w/2,52,42);[['จับคู่ได้',S.yes,'#1f7a52',30],['จับคู่ไม่ได้',S.no,'#c0301f',262]].forEach(r=>{c.fillStyle=r[2];c.fillRect(r[3],96,220,214);tx(c,B_(r[1]),r[3]+110,182,110,'#fff8ea');tx(c,r[0],r[3]+110,274,36,'#fff8ea');});});
  /* 6 ห้องวาดภาพ */
  const cv=pile(R.studio.int,14,P=>{P.box(1.7,1.7,.09,'solid',0xffffff,0,.85,0,0,.02);},(o,i)=>{o.position.set(-4.6+i*.3,0,4.9-i*.1);o.rotation.set(-.2,.7,0,'YXZ');},[0xfbf6ea,0xe8c98a]);upd.push(()=>cv(S.plate));
  sign(R.studio.int,2.4,3,-5.5,0,2.7,2.7,(c,w,h)=>{tx(c,'ยังไม่มี',w/2,80,56);tx(c,'เลขทะเบียน',w/2,150,56);tx(c,B_(S.plate),w/2,310,190,'#a8241c');tx(c,'ชุด',w/2,450,50);});
  /* 7 ครัว: โอ่งข้าว */
  {const g=new THREE.Group();g.position.set(4.6,0,4.2);R.kitchen.int.add(g);const P=new Part();P.lathe([[0,0],[.8,0],[.95,.1],[1.3,.8],[1.3,1.5],[1.12,2],[1.2,2.12],[1.04,2.12],[1,1.95],[1.12,1.4],[1.1,.8],[.7,.15],[0,.12]],'gloss',v=>v.y>1.05&&v.y<1.25?col(C.porc):col(0x2c5fa8),0,0,0,1,28);P.build(g);
   const Q=new Part();Q.lathe([[1.08,0],[.8,.06],[.4,.22],[0,.3]],'matte',0xfffaf0,0,0,0,1,22);rice=new THREE.Group();Q.build(rice);g.add(rice);
   heap=new THREE.Group();const H=new Part();H.lathe([[1.2,0],[.8,.28],[.35,.72],[0,.95]],'matte',0xfffaf0,0,2.02,0,1,22);H.build(heap);g.add(heap);
   spill=pile(g,70,P=>P.ball(.1,'matte',0xfffaf0,0,.06,0,1,.6,1,6),(o,i)=>{const a=i*2.4,r=1.35+Math.sqrt(i)*.13;o.position.set(Math.cos(a)*r,0,Math.sin(a)*r);});
   upd.push(()=>{const f=S.drive>=90;rice.position.y=.3+Math.min(1,S.drive/100)*1.6;heap.visible=f;spill(f?70:0);});}
  /* 8 โรงหมอยา: เตายา */
  {const g=new THREE.Group();g.position.set(5.6,0,4.1);R.pharmacy.int.add(g);const P=new Part();for(let i=0;i<3;i++){const a=i*2.094+.5;P.cyl(.09,.13,1.1,'gold',C.brass,Math.cos(a)*.66,.55,Math.sin(a)*.66,8);}P.lathe([[0,.85],[.5,.9],[.86,1.25],[.92,1.7],[1,1.8],[.86,1.82],[.8,1.6],[0,1.55]],'gold',C.brass,0,0,0,1,24);P.cyl(.8,.8,.03,'gloss',0x4f8a3a,0,1.66,0,22);[-1,1].forEach(k=>P.ring(.2,.06,'gold',C.brass,k*.98,1.6,0,0,PI/2));P.build(g);
   fire=new THREE.Group();g.add(fire);const Q=new Part();for(let i=0;i<9;i++){const a=i*.7,r=i?.34:0;Q.add(new THREE.ConeGeometry(.19,.85-(i%3)*.16,7),'fire',[0xff7a24,0xffc23a,0xff5418][i%3],Math.cos(a)*r,.36,Math.sin(a)*r);}Q.build(fire,{cast:false});}
  /* 9 โรงอาวุธ: กระดานเตือน + หอโคมสัญญาณ */
  sign(R.armory.int,0,3.1,-5.45,0,3.7,2.9,(c,w,h)=>{const a=alerts().length;const d=light&&light.d1,on=d&&d.connected,no=k=>alerts().includes(k),q=g=>!light?'—':on?G_(g):'ไม่ได้เชื่อม';tx(c,!light?'ยังไม่มีข้อมูล':a?'มีเรื่องด่วน':'ทุกอย่างปกติ',w/2,56,44,a?'#a8241c':light?'#176a5c':'#7a5a50');[['พื้นที่ Drive',G_(light&&light.drive),no('drive'),light&&light.drive],['D1 แถวอ่าน',q(d&&d.read),no('d1_read'),on&&d.read],['D1 แถวเขียน',q(d&&d.write),no('d1_write'),on&&d.write],['คอม OCR',L_(S.ocrOn+'/'+S.ocrAll),no('ocr_down'),light]].forEach((r,i)=>{const y=132+i*66;c.fillStyle=r[2]?'#c0301f':r[3]?'#1f7a52':'#b9a27c';c.beginPath();c.arc(52,y,17,0,7);c.fill();tx(c,r[0],88,y,36,'#3a1712','left');tx(c,r[1],474,y,r[1].length>8?27:38,r[2]?'#c0301f':'#3a1712','right');});});
  {const g=new THREE.Group();g.position.set(-41,0,43.6);X.world.add(g);const P=new Part();P.box(3,.7,3,'solid',C.marble,0,.35,0,0,.1);[-1,1].forEach(i=>[-1,1].forEach(k=>P.cyl(.16,.2,8.6,'gloss',C.lac,i*.95,4.9,k*.95,10)));[3.4,6].forEach(y=>[0,1,2,3].forEach(s=>P.at(0,y,0,s*PI/2).box(2.1,.16,.16,'gloss',C.lac,0,0,.95,0,.03)));P.box(2.7,.2,2.7,'gloss',C.rose,0,6.3,0,0,.05);O.roof&&O.roof(P,{x:0,y:9.2,z:0,w:4.6,d:4.6,topW:0,topD:0,h:2,lift:.6,over:1.2});P.build(g);
   const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5,emissive:col(0xff2a12),emissiveIntensity:0}),Q=new Part();Q.ball(1.05,m,0xffffff,0,7.8,0,1,.95,1,20);tower=m;m.color=col(0xb9a27c);Q.build(g);towerGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:X.glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:0xff5a3a}));towerGlow.position.y=7.8;g.add(towerGlow);}
  /* 10 โคมลอยเหนือลาน */
  {const P=new Part();P.lathe([[0,0],[.5,0],[.62,.15],[.95,1.2],[.8,1.8],[.4,2.05],[0,2.1]],'lantern',v=>col(0xffb04a).clone().lerp(col(0xe8401c),Math.min(1,v.y/2)),0,0,0,1,14);P.ring(.52,.06,'gold',C.gold,0,0,0,PI/2);const g0=new THREE.Group();P.build(g0,{cast:false});for(let i=0;i<14;i++){const g=g0.clone(),a=i*2.4,r=5+Math.sqrt(i)*4.4;g.userData={x:Math.cos(a)*r,z:27+Math.sin(a)*r*.62,y:8.5+(i%4)*1.8,k:0};g.visible=false;X.world.add(g);sky.push(g);}}
  /* 11 ตำหนัก: กองม้วนเอกสาร */
  const scr=P=>{P.cyl(.17,.17,1.7,'solid',v=>Math.abs(v.x)>.72?col(C.rose):Math.abs(v.x)<.14?col(C.lac):col(C.paper),0,0,0,12,0,0,PI/2);};
  const sc=pile(R.bedroom.int,24,P=>P.add(new THREE.CylinderGeometry(.17,.17,1.7,12,12),'solid',v=>Math.abs(v.x)>.72?col(C.rose):Math.abs(v.x)<.14?col(C.lac):col(C.paper),0,0,0,0,0,PI/2),(o,i)=>{let r=0,n=6,k=i;while(k>=n){k-=n;n=Math.max(1,n-1);r++;}o.position.set(-6.2,.18+r*.3,3.3+r*.18+k*.36);});upd.push(()=>sc(S.exp*2));
  /* 12 ศาลาชา */
  sign(R.tea.int,0,2.7,-5.2,0,4.4,2.5,(c,w,h)=>{const z=S.closed;if(!z){tx(c,'ปิดยอดวันนี้',w/2,86,54);tx(c,'ยังไม่ได้ดูสรุป',w/2,190,46,'#7a5a50');}else{tx(c,'วันนี้ '+z.total+' ชุด',w/2,64,48,'#176a5c');tx(c,'ขาดรูป '+z.missing+' ชุด',w/2,146,40);tx(c,'ค้างตามต่อ '+(z.follow==null?'—':z.follow)+' ชุด',w/2,214,40);}},true);
  /* ม้วนสารที่ลอยหรือสะพายไป */
  {const P=new Part();P.add(new THREE.CylinderGeometry(.3,.3,2.7,14,14),'solid',v=>Math.abs(v.x)>1.1?col(C.gold):Math.abs(v.x)<.22?col(0xd9301f):col(C.paper),0,0,0,0,0,PI/2);const g=new THREE.Group();carryGeo=P.build(g)[0];}

  /* ป้ายตัวเลขบนจอ */
  W.forEach((w,i)=>{const b=document.createElement('button');b.className='pl-chip';b.onclick=()=>open(i);$('chips').appendChild(b);chips.push(b);
    const c=document.createElement('button');c.className='pl-wk';c.setAttribute('aria-pressed','false');c.onclick=()=>open(i);$('work').appendChild(c);cards.push(c);c.type=b.type='button';
    (w.m||[]).forEach(m=>{const d=document.createElement('div');d.className='pl-mark';$('chips').appendChild(d);marks.push({w,m,d});});});
  const top=k=>V(0,R[k].topY+1.5,0).applyMatrix4(R[k].g.matrixWorld);W.forEach(w=>{w.p=w.k==='gate'?V(0,27,92):w.k==='yard'?V(0,7,30):top(w.k);});
  refresh();if(document.fonts&&document.fonts.load)document.fonts.load('500 40px "VP Mitr"','กข12').then(()=>dirty=true).catch(()=>{});
}
const val=x=>typeof x==='function'?x():x;
function refresh(){dirty=false;upd.forEach(f=>f());W.forEach((w,i)=>{const v=String(w.v()),u=val(w.u),l=w.l();[chips[i],cards[i]].forEach((b,j)=>{b.dataset.l=l;b.toggleAttribute('data-n',v.length>6);b.textContent='';const n=document.createElement('b');n.textContent=v;const s=document.createElement('span');s.textContent=w.n;if(j){const e=document.createElement('i');e.textContent=u||'\u00a0';b.append(s,n,e);}else b.append(s,n);});});}
function open(i){const w=W[i];if(X.pick())return X.openRoom(w.k==='gate'||w.k==='yard'?0:X.roomIndex(w.k),true);
  if(w.k==='gate')X.openSpot(w,V(0,8,90),.35,.42,95);else if(w.k==='yard')X.openSpot(w,V(0,5,24),.95,.82,62);else X.openRoom(X.roomIndex(w.k),true);}

/* ================= เหตุการณ์ ================= */
function carry(p){if(p.bag)return;const m=carryGeo.clone();m.position.set(0,1.75,-.95);p.rig.add(m);p.bag=m;}
function drop(p){if(p.bag){p.rig.remove(p.bag);p.bag=null;}}
function newSet(){
  const g=X.gods[2],rp=X.yard[7];if(!alerts().length&&!g.path&&g.at===X.yard[0]&&rp.by<0){carry(g);X.send(g,rp,null,true);}
  const m=carryGeo.clone();m.scale.setScalar(2.4);X.world.add(m);fly.push({m,k:0});}
function exported(){const g=X.gods[5],s=X.yard.find(s=>s.node==='gn'&&s.by<0);if(s&&!g.bag){carry(g);X.send(g,s,null,true);}}
function alarm(){const a=alerts().length,g=X.gods[2],R=X.byId.armory,s=R.spots[0];if(a&&g.at!==s&&g.dest!==s){if(s.by>=0&&s.by!==2){const q=X.gods[s.by];X.auto(q,true);}drop(g);X.send(g,s,R,true);}dirty=true;}
/* ดูสรุปวันนี้: เก็บไว้ในจอนี้เท่านั้น ไม่ล็อก ไม่บันทึก */
function close(){if(!light)return X.toast('ยังไม่มีข้อมูล ลองใหม่อีกครั้ง');closed=summaryOf(light,backlog);read();dirty=true;const R=X.byId.tea,f=R.spots.filter(s=>s.by<0);[6,0,7,3,4].map(i=>X.gods[i]).filter(p=>p.room!==R&&!(p.dest&&R.spots.includes(p.dest))).slice(0,f.length).forEach((p,i)=>{p.hold=true;X.send(p,f[i],R,true);});}
/* ข้อมูลรอบใหม่: ตั้งตัวเลข แล้วเล่นเหตุการณ์จากส่วนที่ต่างจากรอบก่อน */
let last=null,due=[];
function setLight(v){light=v;if(v)skew=v.at-Date.now();read();dirty=true;O.sky.weather(v&&v.weather);if(!v)return;
  const c=changes(last,v);last=v;for(let i=0;i<c.newSets;i++)due.push(i*1.6);if(c.exported)exported();if(c.alarm)alarm();else if(c.queueDone)duty(7,true);}
function setBacklog(v){backlog=v;read();dirty=true;}
/* เทพที่มีงานค้างอยู่ จะอยู่โต๊ะตัวเองมากกว่าไปเดินเล่น */
function duty(i,now){const R=X.byId,go=(r,s)=>{const g=X.gods[i];if(g.at===s||g.dest===s)return'stay';if(s.by>=0)return null;if(now)X.send(g,s,r,true);return[r,s];};
  if(i===2)return alerts().length?go(R.armory,R.armory.spots[0]):go(null,X.yard[0]);
  if(i===7){const L=R.library;if(!S.ocr)return go(L,L.spots[L.spots.length-1]);if(X.gods[7].at===L.spots[L.spots.length-1])return go(L,L.spots[2]);return L.spots.includes(X.gods[7].at)&&Math.random()<.8?'stay':go(L,L.spots[2]);}
  if(i===3&&S.pmd+S.aaa+S.cust>0){const f=R.office.spots;return f.includes(X.gods[3].at)?(Math.random()<.7?'stay':null):go(R.office,f.find(s=>s.by<0)||f[0]);}
  return null;}

/* ================= วนภาพ ================= */
let tUp=0;const q=V(0,0,0);
function tick(dt,t,v){
  for(let i=due.length-1;i>=0;i--)if((due[i]-=dt)<=0){due.splice(i,1);newSet();}
  if((tUp-=dt)<0){tUp=1;read();measure();}
  if(dirty)refresh();else{const s=I[2].v;if(chips[2].lastChild.textContent!==s){chips[2].lastChild.textContent=s;cards[2].children[1].textContent=s;}}
  X.gods.forEach(p=>{if(p.bag&&!p.path)drop(p);});
  for(let i=fly.length-1;i>=0;i--){const f=fly[i];f.k+=dt/4.5;if(f.k>=1){X.world.remove(f.m);fly.splice(i,1);continue;}const k=f.k*f.k*(3-2*f.k);f.m.position.set(Math.sin(k*9)*4,20+Math.sin(k*PI)*16,96-k*99);f.m.rotation.set(0,Math.sin(k*9)*.5,Math.sin(t*3)*.14);f.m.scale.setScalar(2.4*Math.min(1,(1-f.k)*6,f.k*8+.1));}
  const a=alerts().length;tower.emissiveIntensity=a?1.6+Math.sin(t*7)*1.1:.0;tower.color.copy(col(a?0xff4a2a:0xb9a27c));towerGlow.visible=!!a;if(a)towerGlow.scale.setScalar(11+Math.sin(t*7)*3);
  const h=.35+S.d1/100*1.25;fire.scale.set(.6+h*.55,h*(1+Math.sin(t*11)*.1),.6+h*.55);
  sky.forEach((g,i)=>{const u=g.userData,on=i<S.online?1:0;u.k+=(on-u.k)*Math.min(1,dt*1.2);g.visible=u.k>.03;if(g.visible){g.position.set(u.x+Math.sin(t*.35+i)*.8,u.y*u.k+Math.sin(t*.8+i*1.7)*.4,u.z);g.scale.setScalar(.3+u.k*.75);}});
  /* ป้ายบนจอ: มุมกว้างโชว์ทุกห้อง เข้าห้องแล้วโชว์ข้างของ */
  const far=v.mode==='palace'&&v.d>=125;spread(far,v,1-Math.exp(-dt*9));
  marks.forEach(m=>{const R=X.byId[m.w.k],on=v.mode==='palace'&&v.focus===R&&R.k>.6;if(on){const v=m.w.v(),s=/^(—|ยัง)/.test(v)?v:m.m[3]();if(m.d.textContent!==s){m.d.textContent=s;m.d.w2=0;}q.set(m.m[0],m.m[1]+.9+(m.m[4]?m.m[4]():0),m.m[2]).applyMatrix4(R.int.matrixWorld);}place(m.d,on?q:null,v);});
}
/* ป้ายมุมกว้าง: กันทับกันเองและกันหลบใต้ปุ่มขวา */
const edge=y=>!O.tv&&y<250?76:4;/* ปุ่มขวาบน */
/* ขนาดป้ายวัดเฉพาะตอนข้อความหรือจอเปลี่ยน */
const wide2=e=>e.w2||(e.w2=(e.offsetWidth||90)/2);let low=82,right=1e9;
function measure(){const now=O.tv?null:O.root.querySelector('.pl-now');low=now?now.offsetTop+now.offsetHeight+30:82;right=now?now.offsetLeft+now.offsetWidth+4:1e9;chips.forEach(e=>e.w2=0);marks.forEach(m=>m.d.w2=0);}
function spread(far,v,soft){const L=[];const under=(x,y,w)=>y<low&&x-w<right;W.forEach((w,i)=>{const e=chips[i];if(far)q.copy(w.p).project(v.camera);if(!far||q.z>1||Math.abs(q.x)>1.15||Math.abs(q.y)>1.02){e.style.display='none';e.sy=null;return;}e.style.display='';const W2=wide2(e);let x=(q.x+1)/2*O.vw,y=(1-q.y)/2*O.vh;const rail=edge(y);x=Math.max(W2+4,Math.min(O.vw-rail-W2,x));if(under(x,y,W2))y=low;L.push({e,x,y,y0:y,w:W2});});
  L.sort((a,b)=>b.y-a.y);for(let i=0;i<L.length;i++)for(let n=0;n<4;n++){const h=L.slice(0,i).find(o=>Math.abs(o.x-L[i].x)<o.w+L[i].w+3&&Math.abs(o.y-L[i].y)<25);if(!h)break;L[i].y=h.y-25;}
  /* ถูกดันขึ้นไปใต้ป้ายเวลา: ย้ายลงมาที่ว่างด้านล่างแทน */
  L.forEach(o=>{if(!under(o.x,o.y,o.w))return;o.y=low;for(let n=0;n<L.length;n++){const h=L.find(q=>q!==o&&Math.abs(q.x-o.x)<q.w+o.w+3&&Math.abs(q.y-o.y)<25);if(!h)break;o.y=h.y+25;}});
  /* หลบกันแบบค่อย ๆ เลื่อน ไม่กระโดด */
  L.forEach(o=>{const e=o.e,s=o.y-o.y0;e.sy=e.sy==null?s:e.sy+(s-e.sy)*soft;O.put(e,o.x,o.y0+e.sy);});}
function place(e,p,v){if(p){p.project(v.camera);if(p.z<1&&Math.abs(p.x)<1.05&&Math.abs(p.y)<1.05){e.style.display='';const y=(1-p.y)/2*O.vh,W2=wide2(e);O.put(e,Math.max(W2+4,Math.min(O.vw-W2-edge(y),(p.x+1)/2*O.vw)),y);return;}}e.style.display='none';}
O.work={build,tick,duty,open:k=>open(W.findIndex(w=>w.k===k)),setLight,setBacklog,close,hot:()=>I.filter(i=>i.l>0).sort((a,b)=>b.l-a.l).map(i=>i.k),item:by,mark:k=>cards.forEach((c,i)=>c.setAttribute('aria-pressed',W[i].k===k))};
}
