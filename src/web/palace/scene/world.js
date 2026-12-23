/* วังจิ๋ว: ผังวัง ภูมิประเทศ ต้นไม้ และเส้นทางเดินของตัวละคร */
import * as THREE from 'three';

export default function(O){
const {V,col,rnd,M,Part,uvs,plane,roof,rbox,C,FIT}=O,PI=Math.PI;
O.buildWorld=function(scene){
  const P=new Part(true);
  /* ฐานวัง: แผ่นลอยขอบมน */
  const slab=(w,d,r,h,y,z,mat,c)=>{const s=new THREE.Shape(),a=w/2,b=d/2;s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
    const g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelSize:.8,bevelThickness:.8,bevelSegments:3,curveSegments:10});const u=g.attributes.uv,p=g.attributes.position;for(let i=0;i<u.count;i++)u.setXY(i,p.getX(i)/18,p.getY(i)/18);P.add(g,mat,c,0,y,z,PI/2,0,0,1,1,1,0);};
  const CZ=-31;
  slab(178,320,22,3.4,-1.9,CZ,'grass',0xffffff);slab(174,316,21,5,-5.6,CZ,'solid',0xa9815c);slab(160,300,18,7,-10.6,CZ,'solid',0x7f5c43);
  /* คูน้ำรอบวัง */
  const moat=(w,d,x,z)=>{const m=new THREE.Mesh(uvs(new THREE.PlaneGeometry(w,d),w/14,d/14),M.water);m.rotation.x=-PI/2;m.position.set(x,-.75,z);m.receiveShadow=true;scene.add(m);
    P.box(w+1.6,.5,d+1.6,'solid',C.marble2,x,-1.02,z,0,.1);};
  moat(11,284,-68.5,-32);moat(11,284,68.5,-32);moat(126,11,0,-179.5);moat(29,11,-48.5,104.5);moat(29,11,48.5,104.5);
  [-62.4,-74.6,62.4,74.6].forEach(x=>rail(P,x,-172,x,108,-.95));rail(P,-62,-173.4,62,-173.4,-.95);
  P.box(124,1,266,'solid',C.marble2,0,-.62,-37,0,.2);plane(P,'brick',122,264,0,-.1,-37,9);
  plane(P,'slab',30,30,0,-.88,112,8);P.box(31,.4,31,'solid',C.marble2,0,-1.1,112,0,.1);[0,1].forEach(i=>P.box(16,.36,1.4,'solid',C.marble,0,-.7+i*.3,97.6-i*1,0,.06));
  plane(P,'slab',7,176,0,-.06,-4,6);

  /* กำแพงและป้อมมุม */
  const wall=(x0,z0,x1,z1,h,c)=>{const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz),ry=-Math.atan2(dz,dx),x=(x0+x1)/2,z=(z0+z1)/2;P.box(l,h,1.9,'solid',c||0xb0301f,x,h/2,z,ry,.05);P.box(l,.9,2.3,'solid',0xb7ab97,x,.4,z,ry,.06);P.box(l,.34,2.2,'gloss',0x1f7a68,x,h-.1,z,ry,.05);roof(P,{x,y:h+.25,z,w:l+1,d:3.8,topW:l-.6,topD:0,h:1.25,lift:.12,ry,over:1.1});};
  const X=56,S=92,N=-166;
  wall(-X,S,-22,S,7);wall(22,S,X,S,7);wall(-X,N,-13,N,7);wall(13,N,X,N,7);wall(-X,N,-X,S,7);wall(X,N,X,S,7);
  [[-X,S],[X,S],[-X,N],[X,N]].forEach(p=>{P.box(11,8,11,'solid',0xb0301f,p[0],4,p[1],0,.1);P.box(11.6,1.1,11.6,'solid',0xb7ab97,p[0],.5,p[1],0,.1);P.box(11.8,.4,11.8,'solid',C.marble,p[0],8.1,p[1],0,.08);
    railRect(P,p[0],p[1],11,11,8.2);O.hall(scene,{x:p[0],z:p[1],y:8.2,w:6.4,d:6.4,bays:3,h:3,shape:'pyr',double:true,rh:2.6,ov:2.2});});

  /* ประตูอู่เหมิน: ฐานเจาะซุ้มเดินลอดได้จริง */
  const gateBase=(x,z,w,d,h,xs,aw,ah)=>{const s=new THREE.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(w/2,h);s.lineTo(-w/2,h);s.lineTo(-w/2,0);
    xs.forEach(a=>{const q=new THREE.Path();q.moveTo(a-aw/2,.01);q.lineTo(a-aw/2,ah-aw/2);q.absarc(a,ah-aw/2,aw/2,PI,0,true);q.lineTo(a+aw/2,.01);q.lineTo(a-aw/2,.01);s.holes.push(q);});
    const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false,curveSegments:16});P.add(g,'solid',0xb0301f,x,0,z-d/2,0,0,0,1,1,1,.12);
    xs.forEach(a=>[-1,1].forEach(k=>{P.ring(aw/2+.2,.22,'solid',C.marble,x+a,ah-aw/2,z+k*d/2,0,0,0,PI);[-1,1].forEach(i=>P.box(.44,ah-aw/2,.44,'solid',C.marble,x+a+i*(aw/2+.2),(ah-aw/2)/2,z+k*d/2,0,.05));
      const l=P.at(x+a+0,0,z-d/2+1.4);if(k>0)[-1,1].forEach(i=>{const e=l.at(i*(aw/2-.12),0,0,0);e.box(.16,ah-aw/2,aw/2-.2,'gloss',0x8e1f16,0,(ah-aw/2)/2,-(aw/4),0,.03);for(let r=0;r<5;r++)for(let c=0;c<3;c++)e.ball(.1,'gold',C.gold,-i*.1,.6+r*.62,-.45-c*.6,1,1,1,7);});}));
    P.box(w+.6,.5,d+.6,'solid',C.marble,x,h+.05,z,0,.08);railRect(P,x,z,w,d,h+.3);};
  gateBase(0,S,42,13,9,[-9.5,0,9.5],4.6,6.4);
  O.hall(scene,{x:0,z:S,y:9.3,w:27,d:8,h:4,double:true,rh:4,name:'午门',shape:'hip'});
  [-1,1].forEach(k=>{P.box(10,9,24,'solid',0xb0301f,k*25.8,4.5,S+9,0,.1);P.box(10.7,1.1,24.7,'solid',0xb7ab97,k*25.8,.5,S+9,0,.1);P.box(10.6,.5,24.6,'solid',C.marble,k*25.8,9.05,S+9,0,.08);railRect(P,k*25.8,S+9,10,24,9.3);
    [S+1,S+17].forEach(z=>O.hall(scene,{x:k*25.8,z,y:9.3,w:6,d:6,bays:3,h:3,shape:'pyr',rh:2.8,ov:2.1}));P.box(5,2.6,8,'solid',C.red,k*25.8,10.6,S+9,0,.05);roof(P,{x:k*25.8,y:12.1,z:S+9,w:8.6,d:11,topW:0,topD:8,h:1.8,lift:.4,over:1.6});
    [5,14.2].forEach(a=>{const p=[k*a,6.4,S+7.7];O.lantern(P,p[0],p[1],p[2],.8);O.lanternPos.push(V(...p));});lion(P,k*7.2,S+13,-.9);});
  gateBase(0,N,26,9,7,[0],4.4,5.6);O.hall(scene,{x:0,z:N,y:7.3,w:16,d:5.4,h:3.2,double:true,rh:3,name:'神武门'});

  /* แม่น้ำทองและสะพานห้าแห่ง */
  const rv=x=>73-7.5*(1-Math.pow(x/52,2)),sh=[];for(let i=0;i<=40;i++){const x=-53+i*2.65;sh.push([x,rv(x)]);}
  {const w=[],u=[],ix=[];sh.forEach(([x,z],i)=>{[-2.6,2.6].forEach(o=>{w.push(x,.06,z+o);u.push(x/9,(z+o)/9);});if(i)ix.push(i*2-2,i*2-1,i*2+1,i*2-2,i*2+1,i*2);});const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(w,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));g.setIndex(ix);g.computeVertexNormals();const m=new THREE.Mesh(g,M.water);m.receiveShadow=true;scene.add(m);
    for(let i=0;i<40;i++){const [x,z]=sh[i],[x2,z2]=sh[i+1],ry=-Math.atan2(z2-z,x2-x),mx=(x+x2)/2,mz=(z+z2)/2,on=[-17,-8.5,0,8.5,17].some(b=>Math.abs(mx-b)<2.9);[-2.8,2.8].forEach(o=>{P.box(2.85,.5,.5,'solid',C.marble,mx,.12,mz+o,ry,.06);if(!on){P.box(2.7,.5,.14,'solid',C.marble,mx,.72,mz+o,ry,.03);P.box(.3,1.15,.3,'solid',C.marble,x,.75,z+o,ry,.05);P.ball(.2,'solid',C.marble,x,1.42,z+o,1,1.2,1,8);}});}
    for(let i=0;i<20;i++){const x=(i%2?1:-1)*(23+rnd()*26),z=rv(x)+(rnd()-.5)*3.6;P.cyl(.5,.5,.04,'matte',0x4f9a55,x,.1,z,10);if(i%3===0){for(let k=0;k<6;k++)P.ball(.15,'matte',0xf79ab8,x+Math.cos(k)*.16,.3,z+Math.sin(k)*.16,.7,1.5,.7,7);}}}
  [-17,-8.5,0,8.5,17].forEach(b=>{const cz=rv(b),w=b?3.6:5,n=14;for(let i=0;i<n;i++){const t=(i+.5)/n*2-1,y=1.35*(1-t*t);P.box(w,.42,.86,'solid',C.marble,b,y,cz+t*5.6,0,.05,2.7*t/5.6*.9);[-1,1].forEach(k=>{P.box(.2,.55,.84,'solid',C.marble,b+k*w/2,y+.6,cz+t*5.6,0,.03,2.7*t/5.6*.9);if(i%2===0){P.box(.32,1.15,.32,'solid',C.marble,b+k*w/2,y+.65,cz+t*5.6,0,.05);P.ball(.21,'solid',C.marble,b+k*w/2,y+1.35,cz+t*5.6,1,1.2,1,8);}});}});

  /* ประตูไท่เหอ เดินทะลุได้ */
  terr(P,0,50,34,18,0,1.2,5);steps(P,0,59,8,1.2,0,1);steps(P,0,41,8,1.2,0,-1);
  O.hall(scene,{x:0,z:50,y:1.2,w:25,d:10,h:5.7,double:true,open:true,through:true,sideWall:true,name:'太和门',shape:'gable',rh:3.8});
  [-1,1].forEach(k=>{lion(P,k*9,63);wall(k*18.5,50,k*X,50,5);});

  /* ฐานหินอ่อนสามชั้น */
  terr(P,0,-26,66,80,0,1.2,6);terr(P,0,-26,60,74,1.2,1.2,6);terr(P,0,-26,54,68,2.4,1.2,6);
  [[14,0],[11,1.2],[8,2.4]].forEach(a=>steps(P,0,a[0],10,1.2,a[1],1));[[-66,0],[-63,1.2],[-60,2.4]].forEach(a=>steps(P,0,a[0],10,1.2,a[1],-1));
  const room=(id,p)=>{const r=O.ROOMS.find(a=>a.id===id);const h=O.hall(scene,Object.assign({id,name:r.plaque,fit:FIT[id]},p));r.hall=h;h.info=r;};
  room('throne',{x:0,z:-7,y:3.6,w:32,d:16,h:6,double:true,shape:'hip',rh:6.4,bays:7});
  room('meeting',{x:0,z:-28,y:3.6,w:13.4,d:12.6,h:5,shape:'pyr',rh:4,bays:3});
  room('office',{x:0,z:-47.5,y:3.6,w:28,d:13.4,h:5.4,double:true,shape:'gable',rh:4.8,bays:7});
  [-1,1].forEach(k=>{burn(P,k*7.5,5.6,3.6);burn(P,k*13,5.6,3.6);vat(P,k*22.5,4.6,3.6);vat(P,k*22.5,-30,3.6);
    for(const z of [20,30]){lampPost(P,k*7.5,z);}lampPost(P,k*7.5,40);vat(P,k*24,36,0);vat(P,k*24,22,0);});
  room('kitchen',{x:45.5,z:29,ry:-PI/2,w:20,d:12.4,h:5,shape:'gable',rh:4,bays:5});
  room('armory',{x:-45.5,z:29,ry:PI/2,w:20,d:12.4,h:5,shape:'gable',rh:4,bays:5});
  room('studio',{x:45.5,z:0,ry:-PI/2,w:20,d:12.4,h:5,shape:'gable',rh:4,bays:5});
  room('pharmacy',{x:-45.5,z:0,ry:PI/2,w:20,d:12.4,h:5,shape:'gable',rh:4,bays:5});
  [-1,1].forEach(k=>[-29,-55].forEach(z=>O.hall(scene,{x:k*46,z,ry:-k*PI/2,w:18,d:9,h:4.2,shape:'gable',rh:3.4,bays:5})));

  /* ชั้นใน */
  wall(-X,-76,-9.6,-76,5.4);wall(9.6,-76,X,-76,5.4);
  O.hall(scene,{x:0,z:-76,w:14,d:6.4,h:5.6,open:true,through:true,sideWall:true,name:'乾清门',shape:'gable',rh:3.2,bays:3});
  terr(P,0,-110.5,40,51,0,1.2,5);steps(P,0,-85,8,1.2,0,1);steps(P,0,-136,8,1.2,0,-1);
  room('library',{x:0,z:-97,y:1.2,w:26,d:13.2,h:5.6,double:true,shape:'gable',rh:4.6,bays:5,tint:0x3a9b78});
  room('bedroom',{x:0,z:-122,y:1.2,w:24,d:12.4,h:5.2,shape:'gable',rh:4.4,bays:5});
  [-1,1].forEach(k=>{[-91,-112].forEach(z=>O.hall(scene,{x:k*43,z,ry:-k*PI/2,w:13,d:8,h:4,shape:'gable',rh:3,bays:3}));vat(P,k*8,-83.4,0);lampPost(P,k*26,-102);lampPost(P,k*26,-124);blossom(P,k*29,-83,1.3);cypress(P,k*30,-112,1.1);blossom(P,k*49,-101,1.1);cypress(P,k*30,-131,1);});

  /* อุทยาน */
  [-1,1].forEach(k=>{P.box(44,.3,25,'matte',C.marble2,k*31,.02,-149.5,0,.12);plane(P,'grass',43,24,k*31,.19,-149.5,12);});
  P.box(12,.12,4,'matte',0xd9ccb0,13,.18,-150,0,.05);P.box(12,.12,4,'matte',0xd9ccb0,-11,.18,-150,0,.05);
  room('tea',{x:28,z:-150,y:.15,ry:-PI/2,w:12.4,d:12,h:4.6,open:true,shape:'pyr',rh:3.8,bays:3,double:false});
  {const s=new THREE.Shape();for(let i=0;i<=40;i++){const a=i/40*PI*2,r=8.2+Math.sin(a*3)*1.1+Math.cos(a*2)*.9;i?s.lineTo(Math.cos(a)*r*1.15,Math.sin(a)*r*.95):s.moveTo(r*1.15,0);if(i%2===0)P.ball(.75+rnd()*.5,'solid',i%4?0x9a9a92:0x86867f,-34+Math.cos(a)*r*1.2,.2,-150+Math.sin(a)*r,1.2,.7,1,8);}
    const g=new THREE.ShapeGeometry(s),m=new THREE.Mesh(uvs(g,.1,.1),M.water);m.rotation.x=-PI/2;m.position.set(-34,.3,-150);m.receiveShadow=true;scene.add(m);
    for(let i=0;i<16;i++){const a=rnd()*6.28,r=rnd()*6.5,x=-34+Math.cos(a)*r,z=-150+Math.sin(a)*r;P.cyl(.7,.7,.05,'matte',i%2?0x4f9a55:0x68ae62,x,.36,z,11);if(i%3===0)for(let k=0;k<7;k++)P.ball(.2,'matte',0xf79ab8,x+Math.cos(k*.9)*.22,.62,z+Math.sin(k*.9)*.22,.7,1.6,.7,7);}
    /* เขาหิน */
    for(let i=0;i<22;i++){const a=i*.7,r=(i%5)*.55;P.ball(1+rnd()*.9,'solid',[0x8f918c,0xa3a59e,0x7d807b][i%3],-47+Math.cos(a)*r,.6+(22-i)*.17,-157+Math.sin(a)*r,1,1.25,.9,7);}}
  [[14,-140.5],[43,-141],[50,-150],[43,-158.5],[16,-159],[-17,-140],[-47,-141],[-21,-159]].forEach((p,i)=>i%2?cypress(P,p[0],p[1],1.15):blossom(P,p[0],p[1],1.35));
  for(let i=0;i<34;i++){const k=i%2?1:-1,x=k*(12+rnd()*38),z=-139-rnd()*21;if(Math.abs(x+34)<12||Math.abs(x-28)<9)continue;P.ball(.5+rnd()*.3,'matte',v=>v.y>.6?col(0x8fcf6a):col(0x4f8f4a),x,.45,z,1.2,.9,1.1,9);for(let j=0;j<4;j++)P.ball(.1,'matte',[0xffe08a,0xf79ab8,0xffffff,0xf0644a][(i+j)%4],x+Math.cos(j*1.6)*.42,.85,z+Math.sin(j*1.6)*.4,1,1,1,6);}

  /* ต้นไม้ในลานและรอบคู */
  [-1,1].forEach(k=>{blossom(P,k*47,80,1.4);cypress(P,k*38,84,1.2);blossom(P,k*30,80,1.2);cypress(P,k*50,58,1);blossom(P,k*47,-14.5,1);cypress(P,k*37,-42,1);blossom(P,k*49,13.5,1.1);});
  for(let i=0;i<54;i++){const k=i%2?1:-1,z=-178+Math.floor(i/2)*11.4,x=k*(80+(i*7)%5);if(z>118)continue;i%3?cypress(P,x,z,.95+(i%4)*.13,-1.1):blossom(P,x,z,1.3,-1.1);}
  P.build(scene,{tile:{n:6,z0:-180,size:50}});
};
/* ---------- ชิ้นส่วนกลางแจ้ง ---------- */
function rail(P,x0,z0,x1,z1,y){const l=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.round(l/2.5)),ry=-Math.atan2(z1-z0,x1-x0);const pg=new THREE.BoxGeometry(.36,1.25,.36),b=new THREE.SphereGeometry(.24,7,4);for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n,z=z0+(z1-z0)*i/n;P.add(pg,'solid',C.marble,x,y+.62,z,0,ry,0);P.add(b,'solid',C.marble,x,y+1.4,z,0,0,0,1,1.25,1);}
  P.box(l,.22,.24,'solid',C.marble,(x0+x1)/2,y+.95,(z0+z1)/2,ry,.05);P.add(new THREE.BoxGeometry(l,.42,.12),'solid',C.marble2,(x0+x1)/2,y+.42,(z0+z1)/2,0,ry,0);}
function railRect(P,x,z,w,d,y){const a=w/2-.3,b=d/2-.3;rail(P,x-a,z+b,x+a,z+b,y);rail(P,x-a,z-b,x+a,z-b,y);rail(P,x-a,z-b,x-a,z+b,y);rail(P,x+a,z-b,x+a,z+b,y);}
function terr(P,x,z,w,d,y,h,gap){P.box(w,h,d,'solid',C.marble,x,y+h/2,z,0,.06);P.box(w+.5,.24,d+.5,'solid',C.marble,x,y+h-.1,z,0,.08);P.box(w+.6,.3,d+.6,'solid',C.marble2,x,y+.15,z,0,.08);plane(P,'slab',w-.8,d-.8,x,y+h+.03,z,7);
  const a=w/2-.4,b=d/2-.4;[[-a,b,-gap,b],[gap,b,a,b],[-a,-b,-gap,-b],[gap,-b,a,-b],[-a,-b,-a,b],[a,-b,a,b]].forEach(s=>rail(P,x+s[0],z+s[1],x+s[2],z+s[3],y+h));
  /* หัวมังกรพ่นน้ำ */
  const n=Math.floor(d/5);for(let i=0;i<=n;i++)[-1,1].forEach(k=>P.box(.8,.3,.32,'solid',C.marble,x+k*(w/2+.35),y+h-.25,z-d/2+.6+(d-1.2)*i/n,0,.1));}
function steps(P,x,z,w,h,y,dir){const n=6,run=2.4;for(let i=0;i<n;i++){const sh=h*(n-i)/n;P.box(w,sh,run/n+.02,'solid',i%2?C.marble:C.marble2,x,y+sh/2,z+dir*(i+.5)*run/n,0,.03);}
  const a=Math.atan2(h,run),l=Math.hypot(h,run);P.add(new THREE.BoxGeometry(w*.26,.14,l),'carve',0xffffff,x,y+h/2+.2,z+dir*run/2,dir*a);[-1,1].forEach(k=>P.box(.4,.6,l,'solid',C.marble,x+k*w/2,y+h/2+.3,z+dir*run/2,0,.06,dir*a));}
function lion(P,x,z,y){const q=P.at(x,y||0,z,0,1.15);q.box(2.3,1.4,2.6,'solid',C.marble,0,.7,0,0,.1);q.box(2.6,.24,2.9,'solid',C.marble2,0,1.4,0,0,.08);const c=0xd9a441,D=0xa87420;q.ball(.85,'gold',c,0,2.2,-.45,.95,1,1.1);q.ball(.72,'gold',c,0,2.9,.1,1,1.15,.9);q.ball(.66,'gold',c,0,3.85,.3);for(let i=0;i<13;i++){const a=i*.483;q.ball(.24,'gold',D,Math.cos(a)*.66,3.92+Math.sin(a)*.6,.02,1,1,1,8);}q.ball(.32,'gold',c,0,3.66,.86,1.2,.75,.8);q.ball(.1,'gloss',0x2a1a10,0,3.8,1.12);[-1,1].forEach(k=>{q.ball(.1,'gloss',0x2a1a10,k*.26,4.05,.86,1,1,1,8);q.cyl(.23,.27,1.4,'gold',c,k*.42,2.1,.62,10);q.ball(.3,'gold',c,k*.42,1.62,.82,1,.6,1.2);q.ball(.2,'gold',D,k*.5,4.42,.2,1,1,.6);});q.ball(.36,'gold',0xffd873,.42,1.75,1,1,1,1);q.tube([[0,2,-1.1],[0,2.8,-1.4],[0,3.3,-1]],.16,'gold',D,8);}
function vat(P,x,z,y){const q=P.at(x,y,z);q.box(1.7,.4,1.7,'solid',C.marble2,0,.2,0,0,.08);q.lathe([[0,.4],[.7,.4],[1.05,.9],[1.1,1.3],[.98,1.6],[1.08,1.72],[.9,1.72],[.86,1.5],[0,1.5]],'gold',0xd0a04a,0,0,0,1,20);q.cyl(.86,.86,.02,'gloss',0x3f8ea0,0,1.52,0,18);[-1,1].forEach(k=>q.ring(.2,.05,'gold',C.brass,k*1.1,1.15,0,0,PI/2));}
function burn(P,x,z,y){const q=P.at(x,y,z,0,1.2);[0,1,2].forEach(i=>{const a=i*2.094+.5;q.cyl(.08,.12,.8,'gold',C.brass,Math.cos(a)*.4,.4,Math.sin(a)*.4,7);});q.lathe([[0,.65],[.45,.7],[.62,1],[.62,1.3],[.7,1.4],[.6,1.42],[0,1.35]],'gold',C.brass,0,0,0,1,18);[-1,1].forEach(k=>q.ring(.2,.05,'gold',C.brass,k*.62,1.6,0,0,PI/2));}
function lampPost(P,x,z){P.box(.9,.5,.9,'solid',C.marble,x,.25,z,0,.08);P.cyl(.13,.16,3.6,'gloss',C.lac,x,2.2,z,10);P.box(1.5,.12,.14,'gloss',C.lac,x,3.9,z,0,.03);O.lantern(P,x,4.7,z,.62);O.lanternPos.push(V(x,4.7,z));}
function cypress(P,x,z,s,y){const q=P.at(x,y||0,z,rnd()*6,s);q.cyl(.28,.42,1.8,'solid',0x6b4a33,0,.9,0,8);const n=5;for(let i=0;i<n;i++){const r=1.75-i*.3,Y=1.7+i*1.12;q.add(new THREE.ConeGeometry(r,2,11),'matte',v=>{const t=Math.min(1,Math.max(0,(v.y-(y||0)-(Y-1)*s)/(2*s)));return col(0x24583f).clone().lerp(col(0x63a765),t*.75);},(rnd()-.5)*.12,Y+.3,(rnd()-.5)*.12,(rnd()-.5)*.08);}}
function blossom(P,x,z,s,y){const q=P.at(x,y||0,z,rnd()*6,s);q.tube([[0,0,0],[.15,1.1,.1],[-.1,2.2,0],[.1,3.1,.1]],.24,'solid',0x5e4030,10);q.tube([[0,1.9,0],[.8,2.6,.2],[1.3,3.1,.2]],.12,'solid',0x5e4030,8);q.tube([[0,1.7,0],[-.8,2.4,-.2],[-1.3,3,-.2]],.12,'solid',0x5e4030,8);
  [[0,4,0,1.35],[1.35,3.4,.3,1],[-1.35,3.3,-.2,1.05],[.5,3.3,-1.15,.95],[-.4,3.3,1.15,1],[.7,4.6,.3,.85],[-.7,4.5,-.4,.8]].forEach((p,j)=>{const g=new THREE.IcosahedronGeometry(p[3],2),a=g.attributes.position;for(let i=0;i<a.count;i++){const X=a.getX(i),Y=a.getY(i),Z=a.getZ(i),k=1+.1*Math.sin(X*7+j)*Math.cos(Y*6)+.07*Math.sin(Z*9);a.setXYZ(i,X*k,Y*k*.86,Z*k);}
    q.add(g,'matte',v=>{const t=Math.min(1,Math.max(0,((v.y-(y||0))/s-2.4)/3));return col(0xe5718f).clone().lerp(col(0xffd9e2),t);},p[0],p[1],p[2]);});}

/* ---------- เส้นทางเดิน ---------- */
const N={out:[0,-.85,108],gs:[0,-.05,97],gn:[0,0,84],b1:[0,.05,72.4],bm:[0,1.62,65.5],b2:[0,.05,58.8+.8],t1:[0,1.72,56.6],t2:[0,1.72,43.4],t3:[0,0,38],ct:[0,0,29],cE:[35,0,29],cW:[-35,0,29],c2:[0,0,17],eE:[35.5,0,15],eW:[-35.5,0,15],sE:[35.8,0,0],sW:[-35.8,0,0],
 up:[0,3.65,5.4],aE:[21.5,3.65,5.4],aW:[-21.5,3.65,5.4],aE2:[21.5,3.65,-18.3],aW2:[-21.5,3.65,-18.3],m0:[0,3.65,-18.6],aE3:[21.5,3.65,-37.4],aW3:[-21.5,3.65,-37.4],o0:[0,3.65,-37.4],aE4:[21.5,3.65,-58],aW4:[-21.5,3.65,-58],d0:[0,3.65,-58.6],
 g1:[0,0,-69.4],g2:[0,.55,-72],g3:[0,.55,-80],i0:[0,0,-82.4],l0:[0,1.25,-86.6],lE:[17.4,1.25,-87],lW:[-17.4,1.25,-87],lE2:[17.4,1.25,-109.6],lW2:[-17.4,1.25,-109.6],w0:[0,1.25,-111],lE3:[17.4,1.25,-133.6],lW3:[-17.4,1.25,-133.6],w1:[0,1.25,-134.6],k0:[0,0,-139.4],k1:[0,.1,-150],pE:[17.8,.25,-150],pW:[-17.5,.25,-150],k2:[0,0,-159]};
const Ed='out-gs gs-gn gn-b1 b1-bm bm-b2 b2-t1 t1-t2 t2-t3 t3-ct ct-cE ct-cW ct-c2 c2-eE c2-eW cE-eE cW-eW eE-sE eW-sW c2-s1 s1-s2 s2-s3 s3-s4 s4-s5 s5-up up-aE up-aW aE-aE2 aW-aW2 aE2-m0 aW2-m0 aE2-aE3 aW2-aW3 aE3-o0 aW3-o0 aE3-aE4 aW3-aW4 aE4-d0 aW4-d0 d0-z1 z1-z2 z2-z3 z3-z4 z4-z5 z5-g1 g1-g2 g2-g3 g3-i0 i0-l0 l0-lE l0-lW lE-lE2 lW-lW2 lE2-w0 lW2-w0 lE2-lE3 lW2-lW3 lE3-w1 lW3-w1 w1-k0 k0-k1 k1-pE k1-pW k1-k2'.split(' ');
[[ 's1',16.5,0],['s2',14,1.25],['s3',13.4,1.25],['s4',11,2.45],['s5',10.4,2.45]].forEach(a=>N[a[0]]=[0,a[2],a[1]]);
[['z1',-60,3.6],['z2',-62.4,2.45],['z3',-63,2.45],['z4',-65.4,1.25],['z5',-66,1.25]].forEach(a=>N[a[0]]=[0,a[2],a[1]]);
const nodes={};Object.keys(N).forEach(k=>nodes[k]=V(...N[k]));
const adj={};Ed.forEach(e=>{const [a,b]=e.split('-'),d=nodes[a].distanceTo(nodes[b]);(adj[a]=adj[a]||[]).push([b,d]);(adj[b]=adj[b]||[]).push([a,d]);});
O.nodes=nodes;
O.route=function(a,b){const D={[a]:0},prev={},q=new Set(Object.keys(nodes));while(q.size){let u=null;q.forEach(k=>{if(D[k]!=null&&(u===null||D[k]<D[u]))u=k;});if(u===null||u===b)break;q.delete(u);adj[u].forEach(([v,d])=>{const n=D[u]+d;if(D[v]==null||n<D[v]){D[v]=n;prev[v]=u;}});}
  const r=[b];while(r[0]!==a)r.unshift(prev[r[0]]);return r;};
O.DOOR={throne:'up',meeting:'m0',office:'o0',library:'l0',bedroom:'w0',kitchen:'cE',armory:'cW',studio:'sE',pharmacy:'sW',tea:'pE'};
/* จุดยืนเล่นกลางแจ้ง */
O.YARD=[['gs',4,3,'guard','เฝ้าประตู'],['ct',-8,3,'sign','ทักทาย'],['ct',9,-3,'sign','เดินเล่น'],['ct',-14,-6,'sign','คุยเล่น'],['ct',15,5,'sign','ดูดอกไม้'],['gn',-7,-4,'sign','ชมสะพาน'],['gn',8,-3,'sign','รับลม'],['up',6,.6,'sign','ชมลานวัง'],['pW',-1,4,'sign','ดูปลา'],['k1',5,6,'sign','ชมสวน'],['cE',-5,6,'sign','รอของ'],['cW',6,-6,'sign','พักผ่อน']].map(a=>({node:a[0],p:nodes[a[0]].clone().add(V(a[1],0,a[2])),act:a[3],say:a[4],by:-1,ry:0,lift:0,via:[]}));
}
