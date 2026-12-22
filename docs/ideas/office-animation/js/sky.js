/* วังจิ๋ว: วันที่ เวลา ดวงอาทิตย์ ดวงจันทร์ และอากาศ
   เวลาและวันที่ใช้เวลาไทยจริง ดวงอาทิตย์คำนวณตามตำแหน่ง LAT/LON ส่วนอากาศในม็อกอัปเป็นตัวอย่าง */
'use strict';
(function(){
const LAT=13.75,LON=100.5,PI=Math.PI,R=PI/180,sin=Math.sin,cos=Math.cos,{V,col}=O,cl=(x,a,b)=>Math.max(a,Math.min(b,x));
/* [ชื่อ, เมฆ, ฝน, หมอก, ฟ้าแลบ, อุณหภูมิตัวอย่าง] */
const WX={clear:['ฟ้าโปร่ง',0,0,0,0,29],partly:['มีเมฆบางส่วน',.35,0,0,0,30],cloudy:['เมฆมาก',.78,0,.12,0,28],rain:['ฝนตก',.88,.75,.35,0,25],storm:['ฝนฟ้าคะนอง',1,1,.45,1,24],fog:['หมอกลง',.5,0,1,0,22]};
let X,fake=null,lapse=0,wx='clear',flash=0,bolt=6,el=99,force=true,rainM,sunB,moonB;const c={cloud:0,rain:0,fog:0},mats=[];
const real=()=>new Date(Date.now()+7*36e5);
/* เวลาไทยที่ใช้วาดฉาก เป็นชั่วโมงทศนิยม */
const hour=()=>{if(fake!=null)return fake;const d=real();return d.getUTCHours()+d.getUTCMinutes()/60+d.getUTCSeconds()/3600;};
const doy=()=>{const d=real();return Math.floor((d-Date.UTC(d.getUTCFullYear(),0,0))/864e5);};
const decl=()=>-23.44*R*cos(2*PI/365*(doy()+10));
const eot=()=>{const b=2*PI*(doy()-81)/364;return 9.87*sin(2*b)-7.53*cos(b)-1.5*sin(b);};
const shift=()=>(4*(LON-105)+eot())/60;
function body(ha,d){const f=LAT*R,e=Math.asin(sin(f)*sin(d)+cos(f)*cos(d)*cos(ha)),a=Math.atan2(-cos(d)*sin(ha),sin(d)*cos(f)-cos(d)*sin(f)*cos(ha));return[e/R,a];}
const sunAt=h=>body((h+shift()-12)*15*R,decl());
const phase=()=>{const p=((Date.now()/864e5+2440587.5-2451550.1)/29.530588853)%1;return p<0?p+1:p;};
const moonAt=h=>body((h+shift()-12)*15*R-phase()*2*PI,0);
const dir=(e,a)=>V(sin(a)*cos(e*R),sin(e*R),-cos(a)*cos(e*R));
const riseSet=()=>{const f=LAT*R,d=decl(),H=Math.acos((sin(-.833*R)-sin(f)*sin(d))/(cos(f)*cos(d)))/R/15;return[12-H-shift(),12+H-shift()];};
const hm=h=>{const m=Math.floor(((h%24)+24)%24*60);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
const PH=()=>{const h=hour();return h<5?'L':h<7?'D':h<11?'M':h<13?'N':h<17?'A':h<20?'E':h<23?'G':'L';};
const PN={L:'ดึก',D:'เช้าตรู่',M:'ช่วงเช้า',N:'พักเที่ยง',A:'ช่วงบ่าย',E:'ช่วงเย็น',G:'หัวค่ำ'};

/* สีฟ้าและแสงตามมุมดวงอาทิตย์: มุม, ฟ้าบน, ขอบฟ้า, แสงหลัก, ความแรง, แสงฟ้า, แสงสะท้อน, ความมืด */
const K=[[-16,0x050919,0x1b1c3d,0x90a8ff,.36,.09,.13,1],[-7,0x141c48,0x5a4478,0xa9a0ff,.36,.17,.26,.86],[-1,0x46599e,0xe9a48c,0xff9468,.7,.28,.55,.5],[6,0x6b9ad0,0xffc794,0xffb870,1.45,.3,.82,.14],[20,0x6db8e0,0xfdeedd,0xffeccb,1.75,.3,1,0],[62,0x55aee6,0xf3f4f0,0xfff3e0,1.85,.34,1,0]];
const WC=O.M.water.color.clone(),mix=(a,b,k)=>new THREE.Color(a).lerp(new THREE.Color(b),k);
function apply(e){let i=0;while(i<K.length-2&&e>K[i+1][0])i++;const a=K[i],b=K[i+1],k=cl((e-a[0])/(b[0]-a[0]),0,1),m=j=>a[j]+(b[j]-a[j])*k,n=m(7),g=1-n*.86,L=X.WL;
  const grey=(x,cc,q)=>x.lerp(new THREE.Color(cc).multiplyScalar(g),q);
  const top=grey(mix(a[1],b[1],k),0x8d9eac,c.cloud*.85),bot=grey(mix(a[2],b[2],k),0xcdd3d6,Math.max(c.cloud*.8,c.fog*.75));
  if(flash>0){top.lerp(new THREE.Color(0xdfe6ff),flash*.6);bot.lerp(new THREE.Color(0xe8ecff),flash*.6);}
  X.skyU.a.value=top;X.skyU.b.value=bot;X.skyU.n.value=n*(1-c.cloud);X.world.fog.color=bot.clone().convertSRGBToLinear();
  /* ใกล้ขอบฟ้าสลับจากแสงอาทิตย์เป็นแสงจันทร์ */
  const h=hour(),day=e>-4,s=sunAt(h),mo=moonAt(h),lit=(1-cos(phase()*2*PI))/2,D=day?dir(Math.max(17,s[0]),s[1]):dir(cl(mo[0],38,70),mo[1]);
  L.dir=D;L.sun.color=mix(a[3],b[3],k);L.sun.intensity=m(4)*(1-.92*c.cloud)*cl(Math.abs(e+4)/2.5,0,1)*(day?1:.65+.35*lit)+flash*1.6;
  L.hemi.intensity=m(5)+c.cloud*.14*g+flash*.7;L.hemi.color=mix(0x7f92e0,0xdff1ff,1-n);L.fill.intensity=.32*(1-n*.55);
  const ev=m(6)*(1-.24*c.cloud-.36*c.rain);mats.forEach(q=>q[0].envMapIntensity=q[1]?ev:.35+.65*ev);
  O.M.lantern.emissiveIntensity=.22+2.6*n;O.M.door.emissiveIntensity=.04+1.25*n;X.glowM.opacity=n*.95;X.glows.forEach(q=>q.visible=n>.02);X.cloudM.color=mix(0xffffff,0x272a52,n).multiplyScalar(1-c.cloud*.25*g);
  O.M.brick.roughness=.92-.55*c.rain;O.M.slab.roughness=.85-.55*c.rain;O.M.water.bumpScale=.18+c.rain*.35;O.M.water.color.copy(WC).multiplyScalar(1-.72*n);O.M.grass.color.setScalar(1-.5*n);
  X.skyU.sd.value.copy(dir(s[0],s[1]));X.skyU.md.value.copy(dir(mo[0],mo[1]));X.skyU.mp.value=phase();X.skyU.cl.value=c.cloud;SK.n=n;SK.el=e;}

/* เม็ดฝน: เส้นสั้นรอบจุดที่กล้องมอง เว้นในห้องที่เปิดหลังคาดู */
function rain(){const N=2400,p=new Float32Array(N*6),e=new Float32Array(N*2);for(let i=0;i<N;i++){const a=[Math.random()*2-1,Math.random(),Math.random()*2-1];for(let j=0;j<2;j++){p.set(a,i*6+j*3);e[i*2+j]=j;}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('e',new THREE.BufferAttribute(e,1));
  rainM=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0},c:{value:V(0,0,0)},r:{value:60},k:{value:0},h:{value:V(0,0,-1)}},
   vertexShader:'attribute float e;uniform float t,r;uniform vec3 c,h;varying float a;void main(){float s=1.5+fract(position.x*37.)*.5;vec3 q=position;q.y=fract(q.y-t*s);float H=r*.95;vec3 w=vec3(c.x+q.x*r-q.y*r*.1,q.y*H,c.z+q.z*r);w.y+=e*r*.038;w.x-=e*r*.004;a=(h.z>0.&&distance(w.xz,h.xy)<h.z)?0.:.4+.5*e;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
   fragmentShader:'varying float a;uniform float k;void main(){gl_FragColor=vec4(.86,.92,1.,a*k);}'});
  const l=new THREE.LineSegments(g,rainM);l.frustumCulled=false;l.visible=false;X.world.add(l);return l;}
let drops;
function build(x){X=x;drops=rain();const own=new Set(Object.values(O.M));X.world.traverse(o=>{if(o.isMesh)[].concat(o.material).forEach(m=>{if(m.isMeshStandardMaterial&&!mats.some(q=>q[0]===m))mats.push([m,own.has(m)]);});});step(9);setInterval(label,1000);label();}
function step(dt){
  if(lapse>0){lapse-=dt;fake=(fake+dt*24/60)%24;if(lapse<=0){fake=null;X.toast('กลับเป็นเวลาจริงแล้ว');X.panel();}}
  const w=WX[wx],q=dt>1?1:Math.min(1,dt*1.1),was=c.cloud+c.rain+c.fog;c.cloud+=(w[1]-c.cloud)*q;c.rain+=(w[2]-c.rain)*q;c.fog+=(w[3]-c.fog)*q;
  if(w[4]&&!X.reduce&&dt<1){bolt-=dt;if(bolt<0){bolt=7+Math.random()*9;flash=1;}}if(flash>0){flash=Math.max(0,flash-dt*2.4);force=true;}
  const T=sunAt(hour())[0];if(el===99)el=T;const e0=el;el+=(T-el)*(lapse>0?1:q);if(Math.abs(T-el)<.02)el=T;
  if(force||Math.abs(el-e0)>.001||Math.abs(was-c.cloud-c.rain-c.fog)>.0005){force=flash>0;apply(el);}
}
function tick(dt,t,v){step(dt);const f=X.world.fog,d=v.d;f.near=380+(d*.45-380)*c.fog;f.far=1000+(d*2.1-1000)*c.fog;
  drops.visible=c.rain>.03;if(drops.visible){const u=rainM.uniforms;u.t.value=t%1000;u.k.value=c.rain;u.r.value=cl(d*.62,24,210);u.c.value.copy(v.t);const R0=v.focus;if(R0)u.h.value.set(R0.g.position.x,R0.g.position.z,Math.max(R0.o.w,R0.o.d)*.56);else u.h.value.z=-1;}}

/* ป้ายวันที่ เวลา อากาศ */
const DAY=['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'],MON=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const date=()=>{const d=real();return DAY[d.getUTCDay()]+' '+d.getUTCDate()+' '+MON[d.getUTCMonth()]+' '+(d.getUTCFullYear()+543);};
const temp=()=>Math.round(WX[wx][5]+3*sin((hour()-9)/24*2*PI)-1);
function label(){const g=id=>document.getElementById(id);g('n-t').textContent=hm(hour());g('n-d').textContent=date();g('n-w').textContent=WX[wx][0]+' '+temp()+'°';g('n-x').hidden=fake==null;g('tv-d').textContent=date()+' · '+WX[wx][0]+' '+temp()+'°';}
const set=(h,quiet)=>{lapse=0;fake=h;label();O.life&&O.life.reset();if(!quiet)X.panel();};
const SK=O.sky={n:0,el:0,build,tick,hour,phase:PH,phaseName:()=>PN[PH()],get wx(){return wx;},get rain(){return c.rain;},get wet(){return WX[wx][2]>0;},get fake(){return fake;},set,
  weather(k){wx=k;label();O.life&&O.life.nudge();X.panel();},snap(){step(9);},lapse(){fake=hour();lapse=60;X.panel();},
  card(){const [a,b]=riseSet(),on=(h,n)=>[n,()=>set(h),lapse<=0&&fake===h];
    return{n:'เวลาและอากาศ',h:'天',w:date()+' · '+hm(hour())+' · '+WX[wx][0],d:'เวลาไทยจริง วันนี้พระอาทิตย์ขึ้น '+hm(a)+' ตก '+hm(b)+' น. · อากาศในม็อกอัปเป็นตัวอย่าง กดลองได้',
     a:[on(null,'เวลาจริง'),on(6.3,'เช้าตรู่'),on(9,'สาย'),on(12.2,'เที่ยง'),on(17.8,'เย็น'),on(20.5,'ค่ำ'),on(1,'ดึก'),['เร่งดู 1 วัน',()=>SK.lapse(),lapse>0],null].concat(Object.keys(WX).map(k=>[WX[k][0],()=>SK.weather(k),wx===k]))};}};
})();
