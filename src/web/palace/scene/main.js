/* วังจิ๋ว: ฉาก กล้อง การเดิน และปุ่ม */
import * as THREE from 'three';
import {SHOTS,ease,mix,travel,travelSec,eye} from './shots';
/** สร้างฉากใน O.root · โยน error เมื่อเครื่องเปิด WebGL ไม่ได้ */
export default function(O){
const {V,col,M,CAST,ROOMS,nodes}=O,PI=Math.PI,$=O.$;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer=O.renderer;
/* จอใหญ่ความละเอียดสูง: จำกัดจำนวนจุดที่ต้องวาดไว้ราว 2.6 ล้าน */
let cut=1;const dpr=()=>Math.min(devicePixelRatio||1,2,Math.max(1,Math.sqrt(26e5/Math.max(1,O.root.clientWidth*O.root.clientHeight))))*cut;renderer.setPixelRatio(dpr());renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
/* เงาใช้เฉพาะชิ้นใหญ่ ภาพที่ต้องคำนวณเงาจะได้ไม่หนักกว่าภาพอื่นมาก */
let fine=true;{const sm=renderer.shadowMap,draw=sm.render;if(draw)sm.render=(...a)=>{const on=sm.needsUpdate&&a[0].length;if(on)O.detail(false,!fine);draw.apply(sm,a);if(on)O.detail(fine);};}

/* ท้องฟ้าไล่สี ใช้เป็นแสงสะท้อนของทองด้วย */
const skyU={a:{value:new THREE.Color(0x6db8e0)},b:{value:new THREE.Color(0xfdeedd)},n:{value:0},sd:{value:new THREE.Vector3(0,1,0)},md:{value:new THREE.Vector3(0,-1,0)},mp:{value:.5},cl:{value:0}};
const skyMat=()=>new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:skyU,vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec3 p;uniform vec3 a,b;uniform float n,mp,cl;uniform vec3 sd,md;float h(vec2 q){return fract(sin(dot(q,vec2(12.98,78.23)))*43758.5);}void main(){float t=smoothstep(-.35,.6,p.y);vec3 c=mix(b,a,t);vec2 g=floor(p.xz/(abs(p.y)+.4)*90.);c+=n*step(.9965,h(g))*smoothstep(.0,.3,p.y)*.8;vec3 d=normalize(p);float v=1.-cl;float s=dot(d,sd);c+=v*(vec3(1.,.93,.7)*smoothstep(.9988,.9993,s)+vec3(1.,.6,.3)*pow(max(s,0.),60.)*.35);float m=dot(d,md);if(m>.9985&&md.y>-.05){vec3 ux=normalize(cross(md,vec3(0.,1.,0.)));float q=dot(d,ux)/.0548;float w=sqrt(max(0.,1.-q*q));float lit=mp<.5?step(cos(mp*6.283)*w,-q):step(cos(mp*6.283)*w,q);c=mix(c,vec3(1.,.97,.86),v*smoothstep(.9985,.9987,m)*(.12+.88*lit)*(.25+.75*n));}gl_FragColor=vec4(c,1.);}'});
function light(scene,shadow){const hemi=new THREE.HemisphereLight(0xdff1ff,0xd9a67c,.3);scene.add(hemi);const sun=new THREE.DirectionalLight(0xffeccb,1.75);sun.position.set(60,95,70);scene.add(sun,sun.target);if(shadow){sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0006;sun.shadow.normalBias=.06;sun.shadow.radius=2.4;}const fill=new THREE.DirectionalLight(0xbcd8ff,.32);fill.position.set(-60,40,-50);scene.add(fill);return{hemi,sun,fill};}
const env=(()=>{const s=new THREE.Scene();s.add(new THREE.Mesh(new THREE.SphereGeometry(50,24,16),new THREE.ShaderMaterial({side:THREE.BackSide,vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 p;void main(){vec3 c=mix(vec3(.62,.46,.34),vec3(.62,.82,1.),smoothstep(-.2,.7,p.y));c+=vec3(1.9,1.6,1.1)*pow(max(0.,dot(p,normalize(vec3(.5,.7,.5)))),24.);c+=vec3(.5,.42,.32)*(1.-smoothstep(0.,.12,abs(p.y-.12)));gl_FragColor=vec4(c*.42,1.);\n#include <encodings_fragment>\n}'})));const g=new THREE.PMREMGenerator(renderer),t=g.fromScene(s,.03).texture;g.dispose();return t;})();

const world=new THREE.Scene();world.environment=env;const WL=light(world,true);
const sky=new THREE.Mesh(new THREE.SphereGeometry(900,32,20),skyMat());world.add(sky);world.fog=new THREE.Fog(0xf3e6da,380,1000);
const lamp=new THREE.PointLight(0xffb060,0,42,1.6);world.add(lamp);
O.buildWorld(world);
const halls=O.halls,byId={};ROOMS.forEach(r=>byId[r.id]=r.hall);

/* เมฆลอยรอบฐาน */
const puff=O.tex(256,128,g=>{for(const a of [[70,78,46],[112,58,54],[160,70,50],[198,86,34],[40,94,28],[130,92,44]]){const r=g.createRadialGradient(a[0],a[1],2,a[0],a[1],a[2]);r.addColorStop(0,'rgba(255,255,255,.95)');r.addColorStop(.55,'rgba(255,255,255,.6)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,256,128);}});
const cloudM=new THREE.SpriteMaterial({map:puff,transparent:true,opacity:.92,depthWrite:false,fog:false}),clouds=[];
for(let i=0;i<46;i++){const a=i/46*PI*2,s=new THREE.Sprite(cloudM),k=1.02+(i%4)*.13;s.position.set(Math.cos(a)*108*k,-13-(i%3)*5,-31+Math.sin(a)*186*k);const w=58+(i*13)%34;s.scale.set(w,w*.46,1);world.add(s);clouds.push(s);s.userData.x=s.position.x;}
/* แสงโคม กลีบดอกไม้ ควัน */
const glowT=O.tex(64,64,g=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,190,100,.9)');r.addColorStop(.4,'rgba(255,140,50,.35)');r.addColorStop(1,'rgba(255,110,30,0)');g.fillStyle=r;g.fillRect(0,0,64,64);});
const glowM=new THREE.SpriteMaterial({map:glowT,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0}),glows=O.lanternPos.map(p=>{const s=new THREE.Sprite(glowM);s.position.copy(p);s.scale.setScalar(6);s.visible=false;world.add(s);return s;});
const petN=190,pet=new Float32Array(petN*3);for(let i=0;i<petN;i++){pet[i*3]=(Math.random()-.5)*120;pet[i*3+1]=Math.random()*24;pet[i*3+2]=-165+Math.random()*265;}
const petG=new THREE.BufferGeometry();petG.setAttribute('position',new THREE.BufferAttribute(pet,3));const petals=new THREE.Points(petG,new THREE.PointsMaterial({color:0xffa9c0,size:.5,transparent:true,opacity:.95,map:O.tex(32,32,g=>{g.fillStyle='#fff';g.beginPath();g.ellipse(16,16,13,7,.6,0,7);g.fill();}),alphaTest:.4}));petals.frustumCulled=false;world.add(petals);
const smT=O.tex(64,64,g=>{const r=g.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);});
const smokes=[];O.steam.forEach(a=>{for(let i=0;i<4;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:smT,transparent:true,depthWrite:false}));s.userData={b:V(a[1],a[2],a[3]),o:i/4,k:a[4],r:a[0]};a[0].int.add(s);smokes.push(s);}});

/* ================= เทพกับการเดินทาง ================= */
const SPD=4.6;
const gods=CAST.map((c,i)=>{const p=O.buildChar(i);p.mount=O.buildMount(c.mk);p.mount.root.scale.setScalar(.92);world.add(p.root,p.mount.root);Object.assign(p,{path:null,ride:true,wait:6+i*2.3,room:null,at:null,node:'ct',lift:0,ry:0,seatK:1,lane:((i*7)%3-1)*.85,mg:null,t0:i*1.37});return p;});
const loc=(R,x,y,z)=>R.g.localToWorld(V(x,y,z));
const inside=(R,s)=>{const q=[[0,R.o.d/2-1.3]].concat(s.via).map(a=>({v:loc(R,a[0],.52+(a[2]||0),a[1]),hall:R}));q.push({v:loc(R,s.x,.52+(s.lift||0),s.z),hall:R});return q;};
const doorOut=R=>({v:loc(R,0,.1,R.o.d/2+2.7),hall:R});
const free=l=>l.filter(s=>s.by<0);
function parkSpot(p,R){const n=nodes[O.DOOR[R.o.id]],used=gods.filter(q=>q!==p&&q.park&&q.park.R===R).map(q=>q.park.k);let k=0;while(used.includes(k))k++;const d=[5,-5,9.4,-9.4,13.8,-13.8,17.6,-17.6][k%8];const side=Math.abs(R.g.rotation.y)>.1&&R.o.id!=='tea';p.park={R,k};const v=n.clone();if(side)v.z+=d*.95,v.x+=Math.sign(v.x)*-.4;else if(R.o.id==='tea'){v.x-=1;v.z+=d;}else v.x+=d;return v;}
function doing(p){return p.at?{act:p.over&&p.over[0]||p.at.act,say:p.over&&p.over[1]||p.at.say}:null;}
function release(p){p.over=null;if(p.at){p.at.by=-1;p.at=null;}if(p.dest)p.dest.by=-1;p.dest=null;}
function send(p,s,R,run){
  const from=p.room,pts=[];
  let start;
  if(from){const cur=p.at;if(cur)cur.via.slice().reverse().forEach(a=>pts.push({v:loc(from,a[0],.52+(a[2]||0),a[1]),hall:from}));
    if(from===R){release(p);s.by=p.i;p.dest=s;p.path=pts.concat(inside(R,s).slice(1));p.k=0;p.spd=run?6:3.4;return;}
    pts.push({v:loc(from,0,.52,from.o.d/2-1.3),hall:from},doorOut(from));start=O.DOOR[from.o.id];pts.push({v:nodes[start],n:start,mountUp:true});}
  else{start=p.path&&p.path[p.k]&&p.path[p.k].n||p.node;if(p.path&&p.path[p.k]&&p.path[p.k].n)pts.push({v:nodes[start],n:start});}
  release(p);s.by=p.i;p.dest=s;
  const end=R?O.DOOR[R.o.id]:s.node,rt=O.route(start,end);rt.slice(from||pts.length?1:0).forEach(n=>pts.push({v:nodes[n],n}));
  if(R){pts.push({v:nodes[end],n:end,off:true},doorOut(R));inside(R,s).forEach(q=>pts.push(q));}else pts.push({v:s.p,yard:s});
  let len=0;for(let i=1;i<pts.length;i++)len+=pts[i].v.distanceTo(pts[i-1].v);
  p.spd=run?Math.max(7,Math.min(17,len/9)):SPD;p.path=pts;p.k=0;p.run=run;
}
function auto(p,leave){
  const du=leave?null:O.work.duty(p.i);if(du==='stay'){p.wait=12+Math.random()*10;return;}if(du)return send(p,du[1],du[0],false);
  const li=leave?null:O.life.god(p);if(li==='stay'){p.wait=20+Math.random()*20;return;}if(li){if(p.at===li[1]){p.wait=20;}else send(p,li[1],li[0],false);p.over=[li[2],li[3]];return;}
  const r=Math.random(),home=byId[CAST[p.i].home];let R=null,s;
  if(r<.42){const f=free(O.YARD);s=f[Math.floor(Math.random()*f.length)];}
  if(!s){R=r<.8&&p.room!==home?home:halls.filter(h=>h.spots.length)[Math.floor(Math.random()*10)];const f=free(R.spots);if(!f.length)return p.wait=4;s=f[Math.floor(Math.random()*Math.min(f.length,3))];}
  send(p,s,R,false);
}
/* จัดที่ยืนเริ่มต้น: ครึ่งหนึ่งทำงานอยู่ อีกครึ่งขี่สัตว์อยู่ในลาน */
function place(p,s,R){release(p);s.by=p.i;p.at=s;p.path=null;p.lift=s.lift||0;if(R){p.room=R;p.ride=false;p.seatK=0;p.root.position.copy(loc(R,s.x,.52+(s.lift||0),s.z));p.ry=R.g.rotation.y+s.ry;const v=parkSpot(p,R);p.mount.root.position.copy(v);p.mount.root.rotation.y=R.g.rotation.y;p.mg=v;}else{p.room=null;p.ride=true;p.seatK=1;p.node=s.node;p.park=null;p.root.position.copy(s.p);p.ry=s.ry;}p.root.rotation.y=p.ry;}
[0,3,4,5,9,8].forEach(i=>{const R=byId[CAST[i].home];place(gods[i],R.spots[i===5?1:0],R);gods[i].wait=16+i*5;});
place(gods[2],O.YARD[0]);place(gods[1],O.YARD[2]);place(gods[6],O.YARD[1]);place(gods[7],O.YARD[4]);

function stepGod(p,dt,t){
  const r=p.root.position,m=p.mount.root;let mode='at',mv=false,face=p.ry,mmv=false;
  if(p.path){
    let q=p.path[p.k];
    /* ถึงหน้าห้องแล้ว รอสัตว์เทพเดินมารับก่อนไปต่อ */
    if(q.mountUp&&!p.ride&&r.distanceTo(q.v)<.3){p.mg=q.v;if(m.position.distanceTo(r)>1.2)q=null;else{p.ride=true;p.park=null;p.mg=null;}}
    if(q){
      const out=q.n&&!q.off&&!q.mountUp,tx=q.v.x+(out?p.lane:0),tz=q.v.z,dx=tx-r.x,dz=tz-r.z,dy=q.v.y-r.y,d=Math.hypot(dx,dz),st=dt*(p.ride?p.spd:Math.min(p.spd,p.run?7:3.6));
      if(d<=Math.max(st,.12)&&q.mountUp&&!p.ride)r.copy(q.v);
      else if(d<=Math.max(st,.12)){r.set(tx,q.v.y,tz);if(q.n)p.node=q.n;if(q.off){p.ride=false;p.mg=parkSpot(p,q.v&&p.path[p.k+1].hall);}
        p.room=q.hall&&p.path[p.k+1]?q.hall:q.hall||null;if(q.hall&&p.path[p.k+1]&&p.path[p.k+1].n)p.room=null;
        p.k++;if(p.k>=p.path.length){p.path=null;p.at=p.dest;p.dest=null;p.lift=p.at.lift||0;p.ry=p.room?p.room.g.rotation.y+p.at.ry:0;p.wait=p.hold?40:14+Math.random()*16;p.hold=false;if(follow===p.i)arrived(p);}}
      else if(d>0){r.x+=dx/d*st;r.z+=dz/d*st;r.y+=dy*Math.min(1,st/d);p.ry=Math.atan2(dx,dz);mv=true;mode=p.ride?'ride':'walk';}
      if(q.hall)p.room=(p.path&&p.path[p.k]&&p.path[p.k].hall)||p.room;
    }
  }else if(!reduce){p.wait-=dt;if(p.wait<0&&follow!==p.i&&!(sel===p.i&&view==='god'))auto(p);}
  if(!p.path&&p.ride){mode='ride';if(!p.room)p.ry=Math.atan2(camera.position.x-r.x,camera.position.z-r.z);}
  let df=p.ry-p.root.rotation.y;df=Math.atan2(Math.sin(df),Math.cos(df));p.root.rotation.y+=df*Math.min(1,dt*(p.ride?5:9));
  p.seatK+=((p.ride?1:0)-p.seatK)*Math.min(1,dt*7);
  if(p.ride){m.position.copy(r);m.rotation.y=p.root.rotation.y;mmv=mv;}
  else if(p.mg){const dx=p.mg.x-m.position.x,dz=p.mg.z-m.position.z,d=Math.hypot(dx,dz);m.position.y+=(p.mg.y-m.position.y)*Math.min(1,dt*4);if(d>.15){const st=Math.min(d,dt*Math.max(4.5,d*.8));m.position.x+=dx/d*st;m.position.z+=dz/d*st;mmv=true;let e=Math.atan2(dx,dz)-m.rotation.y;m.rotation.y+=Math.atan2(Math.sin(e),Math.cos(e))*Math.min(1,dt*6);}else if(p.park){let e=p.park.R.g.rotation.y-m.rotation.y;m.rotation.y+=Math.atan2(Math.sin(e),Math.cos(e))*Math.min(1,dt*3);}}
  O.animMount(p.mount,t+p.t0,mmv);
  p.rig.position.set(0,p.seatK*((p.mount.seat+p.mount.y)*.92)+Math.sin(p.seatK*PI)*.8,p.seatK*p.mount.sz*.92);
  if(p.seatK>.5&&p.mount.b)p.rig.rotation.x=p.mount.b.rotation.x*p.seatK;else p.rig.rotation.x=0;
  O.animChar(p,t+p.t0,p.at&&doing(p).act,mode==='at'&&!p.at?'walk':mode);
}

/* ================= เวทีโชว์ ================= */
const stage=new THREE.Scene();stage.environment=env;{const l=light(stage,false);l.sun.intensity=1.35;}stage.add(new THREE.Mesh(new THREE.SphereGeometry(300,24,16),skyMat()));
const show=CAST.map((c,i)=>{const p=O.buildChar(i);p.mount=O.buildMount(c.mk);const g=new THREE.Group();g.add(p.mount.root,p.root);p.grp=g;stage.add(g);p.t0=i*1.37;return p;});
const discs=show.map(p=>{const P=new O.Part();P.lathe([[0,-.5],[2.1,-.5],[2.45,-.32],[2.5,-.1],[2.3,0],[0,0]],'gloss',0xb3241b,0,0,0,1,40);P.ring(2.42,.08,'gold',O.C.gold,0,-.06,0,PI/2);for(let i=0;i<7;i++){const a=i*.9;P.ball(1.3+(i%3)*.3,'fur',v=>col(0xf3cdb9).clone().lerp(col(0xffffff),Math.min(1,Math.max(0,v.y+1.6))),Math.cos(a)*1.9,-1.15,Math.sin(a)*1.9,1.2,.55,1.1,18);}P.build(p.grp,{cast:false});});
function arrange(){const nar=O.vw/O.vh<.9,rows=nar?[3,4,3]:[5,5];let i=0;rows.forEach((n,r)=>{for(let k=0;k<n;k++,i++){const g=show[i].grp;g.position.set((k-(n-1)/2)*(nar?5.4:6.6),(rows.length-1-r)*(nar?5.4:4.6),(r-1)*6.4);g.rotation.y=-(k-(n-1)/2)*.1+.5;}});}
arrange();

/* ================= ภาพย่อบนแถบ ================= */
function thumbs(){
  const N=192,rt=new THREE.WebGLRenderTarget(N,N,{encoding:THREE.sRGBEncoding}),buf=new Uint8Array(N*N*4),cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d');
  const grab=(sc,cam)=>{renderer.setRenderTarget(rt);renderer.setClearColor(0,0);renderer.clear();renderer.render(sc,cam);renderer.readRenderTargetPixels(rt,0,0,N,N,buf);renderer.setRenderTarget(null);const im=g.createImageData(N,N);for(let y=0;y<N;y++)im.data.set(buf.subarray((N-1-y)*N*4,(N-y)*N*4),y*N*4);g.putImageData(im,0,0);return cv.toDataURL('image/png');};
  const sc=new THREE.Scene();sc.environment=env;light(sc,false);const cam=new THREE.PerspectiveCamera(26,1,.1,900);const tm=renderer.toneMapping;
  const add=(par,src,name,fn)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-pressed','false');const im=new Image();im.alt='';im.src=src;const sp=document.createElement('span');sp.textContent=name;b.append(im,sp);b.onclick=fn;par.appendChild(b);};
  CAST.forEach((c,i)=>{const p=show[i],o=p.grp.position.clone(),ry=p.grp.rotation.y;pose(p,1.2);const old=discs[i];sc.add(p.grp);p.grp.position.set(0,0,0);p.grp.rotation.y=.5;cam.position.set(0,7,16.5);cam.lookAt(0,2.85,0);add($('gods'),grab(sc,cam),c.s,()=>selectGod(i));stage.add(p.grp);p.grp.position.copy(o);p.grp.rotation.y=ry;});
  gods.forEach(p=>{p.root.visible=p.mount.root.visible=false;});
  ROOMS.forEach((r,i)=>{const R=r.hall;R.roof.visible=false;R.walls[0].visible=R.walls[1].visible=false;const a=R.g.rotation.y+.5,c=loc(R,0,1,-.5);cam.position.set(c.x+Math.sin(a)*30,c.y+27,c.z+Math.cos(a)*30);cam.lookAt(c);const hid=halls.filter(h=>h!==R);hid.forEach(h=>h.g.visible=false);sky.visible=false;add($('rooms'),grab(world,cam),r.n,()=>openRoom(i));hid.forEach(h=>h.g.visible=true);sky.visible=true;R.roof.visible=true;R.walls.forEach(w=>w.visible=true);});
  gods.forEach(p=>{p.root.visible=p.mount.root.visible=true;});rt.dispose();
}
function pose(p,t){O.animMount(p.mount,t+p.t0,false);p.rig.position.set(0,(p.mount.seat+p.mount.y)*.92,p.mount.sz*.92);O.animChar(p,t+p.t0,null,'ride');}

/* ================= กล้อง ================= */
const camera=new THREE.PerspectiveCamera(34,1,1,2200),orbit={t:V(0,0,-10),az:.6,el:.6,d:300};
let idle=0,shot=null,goal=null,mode='palace',view='all',sel=-1,focus=null,follow=-1,spin=!reduce;
const asp=()=>O.vw/O.vh,nar=()=>asp()<.9;
const ALL=()=>({t:V(0,0,nar()?-22:-26),az:nar()?.52:.62,el:nar()?.72:.56,d:nar()?520:350});
const STAGE=()=>({t:V(0,nar()?6.6:3.6,0),az:0,el:.3,d:nar()?72:58});
const roomCam=R=>{const w=R.o.w;return{t:loc(R,0,nar()?1.2:1.6,nar()?-.4:-.6),az:R.g.rotation.y+(nar()?.62:.42),el:nar()?.86:.74,d:nar()?Math.min(82,30+w*1.55):Math.min(66,26+w*1.05)};};
function fly(v){let az=v.az;while(az-orbit.az>PI)az-=PI*2;while(orbit.az-az>PI)az+=PI*2;goal={t:v.t.clone(),az,el:v.el,d:v.d,r:0};}
const press=(id,on)=>$(id).setAttribute('aria-pressed',on);
function setSpin(on){spin=on;idle=0;if(!on)endShot();press('spin',on);}
function tab(k){['work','gods','rooms'].forEach(n=>{press('tab-'+n,k===n);$(n).hidden=k!==n;});}
function mark(){[...$('gods').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===sel));[...$('rooms').children].forEach((b,i)=>b.setAttribute('aria-pressed',focus===ROOMS[i].hall));O.work.mark(at?at.k:focus?focus.info.id:'');}
function setMode(m){mode=m;press('stage',m==='stage');press('home',m==='palace'&&view==='all');}
function card(o){if(view!=='folk'&&O.life)O.life.sel=null;const c=$('card');c.hidden=!o;if(!o)return;$('c-n').textContent=o.n;$('c-h').textContent=o.h;$('c-w').textContent=o.w||'';$('c-d').textContent=o.d;$('c-s').textContent=o.s||'';const a=$('c-a');a.textContent='';(o.a||[]).forEach(x=>{if(!x){const i=document.createElement('i');a.appendChild(i);return;}const b=document.createElement('button');b.textContent=x[0];b.type='button';if(x[2])b.className='pl-go';b.onclick=x[1];a.appendChild(b);});}
function godCard(){const c=CAST[sel],p=gods[sel];card({n:c.n,h:c.h,w:'ดูแลงาน: '+O.work.item(c.home).n,d:'ขี่'+c.m+' · '+c.bio,s:mode==='stage'?'':status(p),a:mode==='stage'?[['ไปหาในวัง',()=>{setMode('palace');selectGod(sel);},1]]:[['พาไป'+ROOMS.find(r=>r.id===c.home).n,()=>goRoom(sel,ROOMS.findIndex(r=>r.id===c.home)),1],['เลือกห้องอื่น',()=>{pickFor=sel;tab('rooms');toast('แตะห้องที่จะให้ '+c.s+' ไป');}]]});}
function status(p){if(p.path)return p.dest&&p.path[p.path.length-1].hall?(p.ride?'กำลังขี่'+CAST[p.i].m+'ไป':'กำลังเดินเข้า')+p.path[p.path.length-1].hall.info.n:'กำลังเดินทางในวัง';return p.at?(p.room?p.room.info.n+' · ':'ลานวัง · ')+doing(p).say:'';}
let pickFor=-1,toastT=0;function toast(s){$('toast').textContent=s;$('toast').hidden=false;toastT=3.2;}
/* เลื่อนเฉพาะแถบ ไม่เลื่อนทั้งหน้า */
function reveal(e){if(e)e.parentNode.scrollTo({left:e.offsetLeft-e.parentNode.offsetLeft-(e.parentNode.clientWidth-e.offsetWidth)/2,behavior:'smooth'});}
function selectGod(i){at=null;sel=i;view='god';focus=null;pickFor=-1;setSpin(false);tab('gods');mark();
  reveal($('gods').children[i]);
  if(mode==='stage'){const q=show[i].grp.position;fly({t:V(q.x,q.y+2.3,q.z),az:0,el:.3,d:nar()?21:17});}
  else{follow=i;const p=gods[i];if(p.room&&!p.path){focus=p.room;fly(roomCam(p.room));follow=-1;}else fly({t:p.root.position.clone().add(V(0,2.6,0)),az:orbit.az,el:.5,d:nar()?40:32});}
  press('home',false);godCard();}
function roomCard(){const r=focus.info,who=gods.filter(p=>p.at&&p.room===focus);const w=O.work.item(r.id);card({n:w.n,h:r.h,w:w.t(),d:r.n+' · '+w.see,s:who.length?'อยู่ข้างใน: '+who.map(p=>CAST[p.i].s+' ('+doing(p).say+')').join(', '):'ตอนนี้ยังไม่มีใครอยู่',a:(r.id==='tea'?[['ดูสรุปวันนี้',()=>{O.work.close();roomCard();},1]]:[]).concat([['เรียกเจ้าของห้อง',()=>{const i=CAST.findIndex(c=>c.home===r.id);if(gods[i].room===focus)return toast(CAST[i].s+' อยู่ในห้องนี้แล้ว');goRoom(i,ROOMS.indexOf(r));},r.id!=='tea'],['เรียกทุกคนมา',()=>{const f=free(focus.spots),l=gods.filter(p=>p.room!==focus).slice(0,f.length);l.forEach((p,k)=>{p.hold=true;send(p,f[k],focus,true);});toast('กำลังมา '+l.length+' องค์');}]])});}
/* จุดกลางแจ้ง: ประตูวังกับลานวัง */
let at=null;
function openSpot(w,p,az,el,d){if(mode==='stage')setMode('palace');view='spot';at=w;focus=null;follow=-1;sel=-1;setSpin(false);tab('work');mark();fly({t:p,az,el,d:nar()?d*1.35:d});press('home',false);card({n:w.n,h:w.k==='gate'?'午门':'广场',w:w.t(),d:w.see,a:[]});}
function openFolk(p){view='folk';at=null;focus=null;follow=-1;sel=-1;O.life.sel=p;setSpin(false);mark();press('home',false);fly({t:p.pos.clone().add(V(0,1.6,0)),az:orbit.az,el:.42,d:nar()?30:24});card(O.life.card(p));}
function openRoom(i,keep){if(mode==='stage')setMode('palace');if(pickFor>=0){const g=pickFor;pickFor=-1;return goRoom(g,i);}
  view='room';at=null;focus=ROOMS[i].hall;follow=-1;sel=-1;setSpin(false);tab(keep?'work':'rooms');mark();reveal(keep?$('work').querySelector('[aria-pressed=true]'):$('rooms').children[i]);fly(roomCam(focus));press('home',false);roomCard();}
function goRoom(g,i){const R=ROOMS[i].hall,p=gods[g];if(p.room===R&&!p.path){return openRoom(i);}const f=free(R.spots);if(!f.length)return toast('ห้องนี้เต็มแล้ว');
  sel=g;view='god';focus=null;p.hold=true;send(p,f[0],R,true);follow=g;setSpin(false);tab('gods');mark();fly({t:p.root.position.clone().add(V(0,2.4,0)),az:orbit.az,el:.56,d:nar()?46:36});press('home',false);godCard();}
function arrived(p){if(!p.room)return godCard();focus=p.room;follow=-1;fly(roomCam(p.room));mark();godCard();}
/* ================= พาชมวัง ================= */
const NAR=v=>nar()?Object.assign({},v,{d:Math.min(560,v.d*1.35)}):v;
/* ตามเทพที่กำลังขี่สัตว์ ชาววังที่กำลังเดิน หรือเรือในคู */
const LIVE=[
 {n:'เทพออกตรวจวัง',s:12,az:.9,el:.3,d:30,live:()=>{const l=gods.filter(p=>p.path&&p.ride&&!p.room),p=l[Math.floor(Math.random()*l.length)];return p&&{n:CAST[p.i].n+' ขี่'+CAST[p.i].m,at:v=>v.copy(p.root.position).setY(p.root.position.y+3)};}},
 {n:'ชาววัง',s:11,az:-.8,el:.34,d:20,live:()=>{const l=O.life.folk.filter(p=>p.vis&&!p.home&&(p.path||p.st)),p=l[Math.floor(Math.random()*l.length)];return p&&{n:O.life.card(p).n+' · '+O.life.card(p).w,at:v=>v.set(p.hx,p.pos.y+1.5,p.hz)};}},
 {n:'เรือแจวในคูวัง',s:12,az:1.9,el:.5,d:30,live:()=>({n:'เรือแจวในคูวัง',at:v=>v.copy(O.life.boat.position).setY(1.5)})},
];
/* มีอาคารบังระหว่างกล้องกับจุดที่มองไหม */
function blocked(v){const e=eye(v),q=V(0,0,0);for(let i=0;i<=16;i++){q.copy(v.t).lerp(e,i/16);for(const R of halls){if(Math.abs(q.x-R.g.position.x)+Math.abs(q.z-R.g.position.z)>50)continue;tv.copy(q).applyMatrix4(R.inv);if(Math.abs(tv.x)<R.o.w/2+2.4&&Math.abs(tv.z)<R.o.d/2+2.4&&tv.y>-1&&tv.y<R.topY)return true;}}return false;}
/* ทิศที่เห็นตัวละครชัดที่สุด: เริ่มจากทิศเดิม แล้วค่อยหมุนและยกกล้อง */
function clearView(t,az,el,d){for(const up of [0,.25,.5,.75])for(let i=0;i<12;i++){const v={t,az:az+(i%2?1:-1)*Math.ceil(i/2)*PI/6,el:Math.min(1.35,el+up),d};if(!blocked(v))return v;}return{t,az,el:1.35,d};}
const shots=SHOTS.concat(LIVE);let bag=[],visits=[];
const shuffle=l=>{const a=l.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
/* สุ่มลำดับ แต่ไม่ซ้ำจนกว่าจะครบทุกจุด */
function nextShot(){if(!bag.length)bag=shuffle(shots);return bag.pop();}
const pose0=()=>({t:orbit.t.clone(),az:orbit.az,el:orbit.el,d:orbit.d});
function endShot(){if(view==='shot')view='free';if(shot){shot=null;if(toastT>90)toastT=0,$('toast').hidden=true;}}
function scenic(){let s=nextShot(),l=null;while(s.live&&!(l=s.live()))s=nextShot();
  setMode('palace');view='shot';at=null;sel=-1;focus=null;follow=-1;goal=null;card(null);mark();press('home',false);
  let a,b;if(l){const p=l.at(V(0,0,0));const w=nar()?1.35:1;a=clearView(p,orbit.az,s.el,s.d*1.15*w);b=Object.assign({},a,{az:a.az+s.az*.6,d:s.d*.9*w});if(blocked(b))b.az=a.az-s.az*.6;}
  else{a=NAR(s.a);b=NAR(s.b);if(Math.random()<.5)[a,b]=[b,a];}
  const from=pose0(),go=travelSec(from,a);while(a.az-from.az>PI)a=Object.assign({},a,{az:a.az-PI*2}),b=Object.assign({},b,{az:b.az-PI*2});while(from.az-a.az>PI)a=Object.assign({},a,{az:a.az+PI*2}),b=Object.assign({},b,{az:b.az+PI*2});
  shot={from,a,b,go,s:s.s,at:l&&l.at,k:0,up:0,p:V(0,0,0)};toast(l?l.n:s.n);toastT=99;return(go+s.s)*1000;}
function stepShot(dt){const s=shot;s.k+=dt;if(s.at){s.at(s.p);const l=Math.min(1,dt*3);s.a.t.lerp(s.p,l);s.b.t.copy(s.a.t);}
  const u=(s.k-s.go)/s.s,v=u<0?travel(s.from,s.a,s.k/s.go):mix(s.a,s.b,Math.min(1,u*.55+ease(u)*.45));orbit.t.copy(v.t);orbit.az=v.az;orbit.el=v.el;orbit.d=v.d;
  if(s.at&&u>-.1){const hid=blocked(Object.assign({},v,{el:Math.min(1.38,v.el+s.up)}));s.up=Math.max(0,Math.min(1.38-v.el,s.up+(hid?.9:-.08)*dt));orbit.el=v.el+s.up;}
  if(u>=1){endShot();return true;}}
/* แวะห้องที่ไม่มีเรื่องด่วน ไม่ซ้ำจนครบ */
function visit(){if(!visits.length)visits=shuffle(ROOMS.map((r,i)=>i));openRoom(visits.pop(),true);}
/* แดชบอร์ด: ไม่มีใครแตะสักพัก ปุ่ม "หมุนเอง" จะพาชม 2 จุด แล้วกลับมุมเต็มวัง */
let left=0;const IDLE=30;
function autoTour(dt){if(O.tv||!spin||mode!=='palace')return;if(shot){if(stepShot(dt)){if(--left>0)scenic();else{home();idle=0;}}return;}
  if(view!=='all'){idle=0;return;}idle+=dt;if(idle>IDLE){left=2;scenic();}}
O.root.addEventListener('pointermove',()=>{idle=0;});
/* จออื่น: มุมเต็มวังสลับมุมให้ไม่ซ้ำเดิม */
let wideN=0;const WIDE=[[0,0,1],[2.4,-.16,.92],[-1.1,.3,1.02],[3.6,.06,.96],[1.2,-.22,.86]];
function home(vary){endShot();idle=0;at=null;setMode('palace');view='all';sel=-1;focus=null;follow=-1;pickFor=-1;card(null);mark();const v=ALL(),w=WIDE[vary===true?wideN++%WIDE.length:0];fly({t:v.t,az:v.az+w[0],el:v.el+w[1],d:v.d*w[2]});press('home',true);}
$('c-x').onclick=()=>{if(mode==='stage'){sel=-1;card(null);mark();fly(STAGE());}else home();};
$('tab-work').onclick=()=>tab('work');$('tab-gods').onclick=()=>tab('gods');$('tab-rooms').onclick=()=>tab('rooms');$('home').onclick=()=>{const was=mode;home();if(was==='stage'){Object.assign(orbit,ALL());orbit.t=ALL().t;goal=null;}};
$('stage').onclick=()=>{if(mode==='stage')return home();setMode('stage');view='all';sel=-1;focus=null;follow=-1;card(null);mark();setSpin(false);tab('gods');const s=STAGE();Object.assign(orbit,s);goal=null;press('home',false);};
$('spin').onclick=()=>setSpin(!spin);

/* นิ้วและเมาส์ */
const cv=$('gl'),pts=new Map();let moved=0,pinch=null;
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey});if(pts.size===1)moved=0;pinch=null;});
cv.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);if(moved>7){setSpin(false);if(follow<0)goal=null;else if(goal){goal.az=orbit.az;goal.el=orbit.el;goal.d=orbit.d;}}
  if(pts.size===1){if(p.pan)pan(dx,dy);else{orbit.az-=dx*.0065;orbit.el+=dy*.005;}}else{const [a,b]=[...pts.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;moved+=10;if(pinch){orbit.d*=pinch.d/Math.max(d,1);pan(mx-pinch.mx,my-pinch.my);}pinch={d,mx,my};}clamp();});
function pan(dx,dy){if(follow>=0){follow=-1;}const k=orbit.d/O.vh*.62,s=Math.sin(orbit.az),c=Math.cos(orbit.az);orbit.t.x+=(-dx*c-dy*s)*k;orbit.t.z+=(dx*s-dy*c)*k;orbit.t.x=Math.max(-80,Math.min(80,orbit.t.x));orbit.t.z=Math.max(-175,Math.min(115,orbit.t.z));}
function clamp(){orbit.el=Math.max(.06,Math.min(1.42,orbit.el));orbit.d=Math.max(10,Math.min(620,orbit.d));}
const ray=new THREE.Raycaster(),bx=new THREE.Box3(),lr=new THREE.Ray();
function up(e){const had=pts.delete(e.pointerId);pinch=null;if(!had||pts.size||moved>8||e.type==='pointercancel')return;
  const b=cv.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),camera);const h=V(0,0,0);
  let best=-1,bd=1e9;(mode==='stage'?show:gods).forEach((p,i)=>{const c=(mode==='stage'?p.grp:p.root).position.clone();c.y+=p.ride===false?2:3;if(mode==='palace'&&p.room&&p.room.k<.5)return;const s=new THREE.Sphere(c,(p.ride===false?1.7:2.7)*(mode==='palace'?Math.max(1,orbit.d/130):1));if(ray.ray.intersectSphere(s,h)){const d=h.distanceTo(camera.position);if(d<bd){bd=d;best=i;}}});
  if(best>=0)return selectGod(best);if(mode==='stage')return;
  if(orbit.d<175){const f=O.life.hit(ray.ray,h,camera.position,orbit.d);if(f)return openFolk(f);}
  let R=null;bd=1e9;halls.forEach(H=>{if(!H.info)return;lr.copy(ray.ray).applyMatrix4(H.inv);bx.min.set(-H.o.w/2-2,0,-H.o.d/2-2);bx.max.set(H.o.w/2+2,H.topY*.8,H.o.d/2+2);if(lr.intersectBox(bx,h)){const d=h.applyMatrix4(H.g.matrixWorld).distanceTo(camera.position);if(d<bd){bd=d;R=H;}}});
  if(R&&R!==focus)openRoom(ROOMS.indexOf(R.info));}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('wheel',e=>{e.preventDefault();if(shot)setSpin(false);if(follow<0)goal=null;else if(goal)goal.d*=Math.exp(e.deltaY*.001);orbit.d*=Math.exp(e.deltaY*.001);clamp();},{passive:false});

/* ================= เปิดหลังคา ลดผนังที่บังสายตา ================= */
const tv=V(0,0,0),cvw=V(0,0,0),foot=V(0,0,0);
function fade(R,k){if(!R.fm){R.fm=[];R.roof.traverse(o=>{if(!o.isMesh)return;const m0=o.material,cl=m=>{const c=m.clone();c.onBeforeCompile=m.onBeforeCompile;c.transparent=true;return c;};R.fm.push([o,m0,Array.isArray(m0)?m0.map(cl):cl(m0)]);});}
  const on=k>.01;R.roof.visible=k<.97;R.roof.position.y=.5+R.h+k*k*9;if(on!==R.fo){R.fo=on;R.fm.forEach(a=>a[0].material=on?a[2]:a[1]);}if(on)R.fm.forEach(a=>{const o=[].concat(a[1]);[].concat(a[2]).forEach((m,i)=>{m.opacity=1-k;m.envMapIntensity=o[i].envMapIntensity;m.emissiveIntensity=o[i].emissiveIntensity;});});}
/* อาคารที่ปิดอยู่ วาดเป็นชิ้นเดียวต่อวัสดุ พอเปิดหลังคาหรือประตูค่อยกลับไปใช้ชิ้นแยก */
halls.forEach(R=>{const l=[],pick=o=>{if(o.isMesh&&!Array.isArray(o.material)&&o.geometry.index&&o.geometry.userData.big!=null&&o.castShadow)l.push(o);};R.g.updateMatrixWorld(true);[R.roof].concat(R.walls).forEach(g=>g.traverse(pick));R.parts=l;R.solid=O.fuse(l,R.g);R.solid.forEach(m=>m.visible=false);R.rest=false;});
function rest(R,on){if(on===R.rest)return;R.rest=on;R.solid.forEach(m=>m.visible=on);R.parts.forEach(m=>m.visible=!on);}
function openings(dt){
  const fr=follow>=0?gods[follow].room:null,near=orbit.d<150&&view!=='shot';/* ชมวิว: หลังคาปิดไว้ */
  /* ขอบหน้าของห้องที่ดูอยู่ ต้องไม่ถูกอาคารหน้าบัง */
  if(focus)foot.set(0,.6,focus.o.d/2).applyMatrix4(focus.g.matrixWorld);
  halls.forEach(R=>{
    let want=near&&(R===focus||R===fr)?1:0,oc=0;
    if(near&&!want){/* อาคารที่คั่นระหว่างกล้องกับเป้าหมาย เปิดหลังคาให้ด้วย */
      for(let i=1;i<=28&&!oc;i++){if(i>14&&!focus)break;if(i>14)tv.copy(foot);else tv.copy(orbit.t);tv.lerp(camera.position,((i-1)%14+1)/15);tv.applyMatrix4(R.inv);if(Math.abs(tv.x)<R.o.w/2+1.5&&Math.abs(tv.z)<R.o.d/2+1.5&&tv.y>-1&&tv.y<R.topY)oc=1;}
      if(oc)want=1;}
    const k0=R.k;R.k+=(want-R.k)*Math.min(1,dt*4.2);if(Math.abs(want-R.k)<.004)R.k=want;if(R.k!==k0||R.fo===undefined)fade(R,R.k);
    cvw.copy(camera.position).applyMatrix4(R.inv);const n=[[0,1,R.o.d],[1,0,R.o.w],[0,-1,R.o.d],[-1,0,R.o.w]];
    R.walls.forEach((w,s)=>{const face=(cvw.x*n[s][0]+cvw.z*n[s][1])>n[s][2]/2+1,ws=want&&(face||oc)?(R.o.id==='tea'?.2:.1):1;if(Math.abs(w.scale.y-ws)>.002){w.scale.y+=(ws-w.scale.y)*Math.min(1,dt*5);}else w.scale.y=ws;});
    if(R.leaves.length){let op=R===focus||oc||O.life.open.has(R)?1:0;if(!op)for(const p of gods){if(Math.abs(p.root.position.x-R.g.position.x)+Math.abs(p.root.position.z-R.g.position.z)>30)continue;tv.copy(p.root.position).applyMatrix4(R.inv);if(Math.abs(tv.x)<3&&Math.abs(tv.z-R.o.d/2)<4.2){op=1;break;}}R.doorK+=(op-R.doorK)*Math.min(1,dt*5);R.leaves.forEach(l=>l.rotation.y=l.userData.k*R.doorK*-1.75);}
    R.int.visible=R.k>.02||R.doorK>.05;rest(R,R.k===0&&R.doorK<.01&&R.walls.every(w=>w.scale.y===1));
  });
}

/* ================= วนภาพ ================= */
/* ย้ายป้ายด้วย transform เบราว์เซอร์ไม่ต้องจัดหน้าใหม่ทุกภาพ */
O.put=(e,x,y)=>{e.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-100%)';};
const tags=CAST.map(c=>{const d=document.createElement('div');d.className='pl-tag';$('tags').appendChild(d);return d;});
function resize(){O.vw=Math.max(1,O.root.clientWidth);O.vh=Math.max(1,O.root.clientHeight);renderer.setSize(O.vw,O.vh,false);camera.aspect=asp();camera.updateProjectionMatrix();arrange();}
O.resized=()=>{renderer.setPixelRatio(dpr());resize();if(view==='all')goal=null,Object.assign(orbit,mode==='stage'?STAGE():Object.assign(ALL(),{az:orbit.az}));};
const clock=new THREE.Clock();let t=0,fc=0,slow=0,ct=0,was=0,vain=0;
/* ต่ำกว่าราว 42 ภาพต่อวินาที: ลดความละเอียดทีละขั้น · ลดแล้วไม่ช่วย 2 ครั้ง (เช่นจอ 30 Hz) คืนภาพคมเหมือนเดิม */
function tune(){if(vain>1)return;if(was){if(slow>was*.92)vain++;else vain=0;was=0;if(vain>1){cut=1;renderer.setPixelRatio(dpr());return resize();}}
  if(slow>.024&&dpr()>(O.tv?.7:.8)){was=slow;cut*=.82;renderer.setPixelRatio(dpr());resize();}}
function frame(){
  const raw=clock.getDelta(),dt=Math.min(raw,.05);t+=dt;fc++;O.uT.value=reduce?0:t;const now=reduce?1:t;
  /* เครื่องช้า: ลดความละเอียดเองทีละขั้น */
  if(raw<.5)slow=slow*.95+raw*.05;if(fc>120&&fc%90===0)tune();
  if(view==='folk'&&goal&&O.life.sel){const q=O.life.sel;goal.t.set(q.hx,q.pos.y+1.6,q.hz);}
  if(follow>=0&&goal){const q=gods[follow];goal.t.copy(q.root.position);goal.t.y+=2.6;}
  if(goal){goal.r=Math.min(1,goal.r+dt*1.6);const k=(1-Math.pow(.012,dt))*goal.r;orbit.t.lerp(goal.t,follow>=0||view==='folk'?Math.min(1,k*2.2):k);['az','el','d'].forEach(n=>orbit[n]+=(goal[n]-orbit[n])*k);if(follow<0&&view!=='folk'&&Math.abs(goal.d-orbit.d)<.05&&orbit.t.distanceTo(goal.t)<.05)goal=null;}
  {const r=Math.min(raw,.5);/* เวลาจริง ไม่ให้ช้าตามเครื่อง */if(O.tv){if(shot)stepShot(r);}else autoTour(r);}
  /* จออื่น: ในห้องกล้องเลื่อนช้า ๆ ไม่นิ่งค้าง */
  if(spin&&!shot)orbit.az+=dt*.055*Math.min(1,goal&&goal.r!=null?goal.r:1);else if(O.tv&&view==='room'&&!goal)orbit.az+=dt*.02;
  {const f=orbit.d<230;if(f!==fine&&mode==='palace'){fine=f;O.detail(f);}else if(mode==='stage'&&!fine){fine=true;O.detail(true);}}
  const ce=Math.cos(orbit.el);camera.position.set(orbit.t.x+Math.sin(orbit.az)*ce*orbit.d,orbit.t.y+Math.sin(orbit.el)*orbit.d,orbit.t.z+Math.cos(orbit.az)*ce*orbit.d);camera.near=Math.max(.5,orbit.d*.02);camera.updateProjectionMatrix();camera.lookAt(orbit.t);camera.updateMatrixWorld();
  /* เลื่อนภาพขึ้นเล็กน้อย เพราะแถบล่างบัง */
  const off=(mode==='stage'&&sel<0?.03:!$('card').hidden&&nar()?.15:.085)*O.vh;camera.setViewOffset(O.vw,O.vh,0,off,O.vw,O.vh);
  if(mode==='palace'){
    O.sky.tick(dt,now,{d:orbit.d,t:orbit.t,focus});O.life.tick(dt,now);gods.forEach(p=>stepGod(p,dt,now));openings(dt);sky.position.copy(camera.position);
    halls.forEach(R=>{if(R.k>.3)R.anim.forEach(f=>f(now));});
    smokes.forEach(s=>{const u=s.userData;if(u.r.k<.4){s.visible=false;return;}s.visible=true;const q=(now*.32+u.o)%1;s.position.set(u.b.x+Math.sin(now*1.3+u.o*9)*.14*q*2,u.b.y+q*(u.k?2.4:2),u.b.z);s.scale.setScalar((u.k?.5:.9)+q*1.5);s.material.opacity=(1-q)*Math.min(1,q*6)*.7;});
    if(!reduce){for(let i=0;i<petN;i++){pet[i*3]+=Math.sin(t*.8+i)*dt*.9+dt*.5;pet[i*3+1]-=dt*(.9+(i%5)*.15);if(pet[i*3+1]<0){pet[i*3+1]=22;pet[i*3]=(Math.random()-.5)*120;}}petG.attributes.position.needsUpdate=true;clouds.forEach((c,i)=>c.position.x=c.userData.x+Math.sin(t*.06+i)*7);M.water.bumpMap.offset.set(t*.012,t*.02);}
    const L=focus||(follow>=0?gods[follow].room:null);if(L){lamp.position.copy(loc(L,0,6.4,1));lamp.intensity+=((.35+O.sky.n*1.9)-lamp.intensity)*.1;}else lamp.intensity*=.9;
    /* เงาคมขึ้นเมื่อซูมใกล้ */
    const S=Math.max(26,Math.min(205,orbit.d*(nar()?.55:.62))),sc=WL.sun.shadow.camera;if(Math.abs(sc.right-S)>S*.06){sc.left=-S;sc.right=S;sc.top=S;sc.bottom=-S;sc.near=10;sc.far=520;sc.updateProjectionMatrix();}
    const g=S/60;WL.sun.target.position.set(Math.round(orbit.t.x/g)*g,0,Math.round(orbit.t.z/g)*g);WL.sun.position.copy(WL.sun.target.position).add(WL.dir.clone().multiplyScalar(270));if(fc%(orbit.d>150?15:3)===0||fc<4)renderer.shadowMap.needsUpdate=true;
  }else show.forEach((p,i)=>{p.grp.visible=sel<0||sel===i;if(p.grp.visible)pose(p,now);if(sel===i&&spin)p.grp.rotation.y+=dt*.5;});
  ct+=dt;if(ct>.5&&!$('card').hidden&&mode==='palace'){ct=0;if(view==='spot'&&at)$('c-w').textContent=at.t();else if(view==='room'&&focus){$('c-w').textContent=O.work.item(focus.info.id).t();const who=gods.filter(p=>p.at&&p.room===focus);$('c-s').textContent=who.length?'อยู่ข้างใน: '+who.map(p=>CAST[p.i].s+' ('+doing(p).say+')').join(', '):'ตอนนี้ยังไม่มีใครอยู่';}else if(sel>=0)$('c-s').textContent=status(gods[sel]);else if(view==='folk'&&O.life.sel)$('c-w').textContent=O.life.card(O.life.sel).w;}
  if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').hidden=true;}
  (mode==='stage'?show:gods).forEach((p,i)=>{const st=mode==='stage',v=(st?p.grp:p.root).position.clone();v.y+=st?-.9:(p.seatK*2.5+4.5+(p.i===0?.5:0)-(p.at&&p.at.act==='sleep'?2.4:0));const near=st?sel<0:orbit.d<125&&(!p.room||p.room.k>.6)&&camera.position.distanceTo(v)<110;v.project(camera);const on=near&&v.z<1&&Math.abs(v.x)<1.02&&Math.abs(v.y)<1.02;const e=tags[i];e.style.display=on?'':'none';if(on){O.put(e,(v.x+1)/2*O.vw,(1-v.y)/2*O.vh);const tx=CAST[i].s+(!st&&p.at&&p.room&&focus===p.room?' · '+doing(p).say:'');if(e.textContent!==tx)e.textContent=tx;}});
  O.work.tick(dt,now,{mode,d:orbit.d,focus,camera});
  renderer.render(mode==='stage'?stage:world,camera);
  if(!stop)raf=requestAnimationFrame(frame);
}
let stop=false,raf=0;
/* อุ่นเครื่อง: ส่งของในห้องและหลังคาแบบโปร่งขึ้นการ์ดจอไว้ก่อน จะได้ไม่สะดุดตอนเปิดห้องครั้งแรก */
function warm(){const rt=new THREE.WebGLRenderTarget(32,32,{encoding:THREE.sRGBEncoding}),v=eye(ALL());camera.position.copy(v);camera.lookAt(ALL().t);camera.updateMatrixWorld();
  halls.forEach(R=>{R.int.visible=true;fade(R,.5);});renderer.setRenderTarget(rt);renderer.render(world,camera);halls.forEach(R=>{fade(R,0);R.int.visible=false;rest(R,true);});renderer.render(world,camera);renderer.setRenderTarget(null);rt.dispose();}
resize();{const X={world,byId,gods,WL,skyU,glowM,glows,cloudM,glow:glowT,toast,reduce};O.sky.build(X);O.life.build(X);}O.work.build({world,byId,gods,send,auto,yard:O.YARD,toast,glow:glowT,openRoom,openSpot,pick:()=>pickFor>=0,roomIndex:k=>ROOMS.findIndex(r=>r.id===k)});if(!O.tv)thumbs();resize();Object.assign(orbit,ALL());warm();setSpin(spin);tab('work');press('home',true);
if(document.fonts&&document.fonts.load)document.fonts.load('72px "VP Brush"','太和中保文渊阁坤宁宫御膳房武备院如意馆药千秋亭午门神乾清殿').then(()=>O.plaques.forEach(f=>f())).catch(()=>{});
frame();
return{home,spin:()=>setSpin(!reduce),
  pause(on){cancelAnimationFrame(raf);stop=on;if(!on){clock.getDelta();frame();}},gods,halls,goRoom,openRoom,scenic,visit,shots,nextShot,touring:()=>!!shot,blocked,clearView,force(i){bag.push(shots[i]);return scenic();},shotEye:(s,k)=>eye(mix(s.a,s.b,k)),rooms:ROOMS,
  /* ดูจากมุมที่กำหนด (ใช้ตรวจภาพ) */
  look(v){endShot();goal=null;spin=false;view='shot';focus=null;Object.assign(orbit,{t:v.t.clone(),az:v.az,el:v.el,d:v.d});},
  /* เดินฉากล่วงหน้าโดยไม่วาด (ใช้ทดสอบว่าเทพเดินถึงทุกห้อง) */
  skip(sec){for(let i=0;i<sec*20;i++){t+=.05;gods.forEach(p=>stepGod(p,.05,t));O.life.tick(.05,t);O.work.tick(.05,t,{mode,d:orbit.d,focus,camera});}},
  destroy(){stop=true;cancelAnimationFrame(raf);const seen=new Set(),free=m=>{if(!m||seen.has(m))return;seen.add(m);for(const k in m)if(m[k]&&m[k].isTexture)m[k].dispose();m.dispose();};
    [world,stage].forEach(s=>s.traverse(o=>{if(o.geometry)o.geometry.dispose();[].concat(o.material||[]).forEach(free);if(o.isInstancedMesh)o.dispose();}));halls.forEach(R=>(R.fm||[]).forEach(a=>[].concat(a[1],a[2]).forEach(free)));Object.values(O.M).forEach(free);Object.values(O.T).forEach(x=>x.dispose());env.dispose();renderer.dispose();renderer.forceContextLoss();}};
}
