/* วังจิ๋ว: ม็อกอัป "เปิดบนจออื่น" ด้วยรหัสดูอย่างเดียว (จำลองในหน้านี้ ไม่ได้ตรวจรหัสจริง) */
'use strict';
(function(){
const $=id=>document.getElementById(id),D=O.demo,W=O.work.W,MAX=5;
const el=(t,c,s)=>{const e=document.createElement(t);if(c)e.className=c;if(s!=null)e.textContent=s;return e;};
const fmt=c=>c.slice(0,3)+' '+c.slice(3,6)+' '+c.slice(6);
let L=[{n:'ทีวีออฟฟิศ',code:'4829157036',on:true,s:'กำลังเปิดอยู่'},{n:'จอหน้าโกดัง',code:'7150386294',on:false,s:'เปิดล่าสุด 3 วันก่อน'}];

/* ---------- หน้าต่างจัดการ (ผู้ดูแลสูงสุดเท่านั้น) ---------- */
function list(){const u=$('d-list');u.textContent='';
  if(!L.length)u.append(el('li','d-empty','ยังไม่มีจอ ตั้งชื่อจอด้านล่างแล้วกดสร้างรหัส'));
  L.forEach((r,i)=>{const li=el('li'),a=el('div');a.append(el('b','',r.n),el('span','',r.on?r.s:'ปิดอยู่ · ดูไม่ได้'));
    const t=el('button','sw',r.on?'เปิดใช้':'ปิดอยู่');t.setAttribute('role','switch');t.setAttribute('aria-checked',r.on);t.setAttribute('aria-label','ให้ '+r.n+' ดูได้');t.onclick=()=>{r.on=!r.on;list();$('d-list').children[i].querySelector('.sw').focus();};
    const x=el('button','d-del','ลบ');x.setAttribute('aria-label','ลบ '+r.n);x.onclick=()=>{if(x.dataset.s){L.splice(i,1);$('d-new').hidden=true;list();}else{x.dataset.s=1;x.textContent='ยืนยันลบ';}};
    li.append(a,t,x);u.append(li);});
  const full=L.length>=MAX;$('d-make').disabled=full;$('d-hint').textContent=full?'ครบ '+MAX+' จอแล้ว ลบจอที่ไม่ใช้ก่อน':'สร้างได้สูงสุด '+MAX+' จอ';}
$('screens').onclick=()=>{$('d-new').hidden=true;list();$('dlg').showModal();};
$('d-close').onclick=()=>$('dlg').close();
$('d-form').onsubmit=e=>{e.preventDefault();const n=$('d-name').value.trim();if(!n){$('d-hint').textContent='ใส่ชื่อจอก่อน เช่น ทีวีออฟฟิศ';$('d-name').focus();return;}if(L.length>=MAX)return;
  const a=crypto.getRandomValues(new Uint32Array(10));const code=[...a].map(v=>v%10).join('');L.push({n,code,on:true,s:'ยังไม่เคยเปิด'});$('d-name').value='';$('d-code').textContent=fmt(code);$('d-for').textContent='รหัสของ '+n;$('d-new').hidden=false;list();$('d-new').scrollIntoView({block:'nearest'});};
$('d-try').onclick=()=>{$('dlg').close();lock('');};

/* ---------- จออื่น: ใส่รหัส ---------- */
let buf='',fails=0,wait=0,cur=null,timer=0,step=0;
function lock(msg){stopTour();cur=null;buf='';document.body.classList.add('tv','locked');$('gate').hidden=false;$('rest').hidden=true;D.home();show();say(msg);const r=L.find(r=>r.on);$('g-demo').textContent=r?'ม็อกอัป: ลองรหัส '+fmt(r.code):'ม็อกอัป: ยังไม่มีจอที่เปิดใช้';}
function say(m){$('g-msg').textContent=m||'ใส่ครั้งเดียว จอนี้จะจำไว้';$('g-msg').classList.toggle('bad',!!m);}
function show(){[...$('g-dots').children].forEach((d,i)=>{d.textContent=buf[i]||'';d.classList.toggle('on',i===buf.length);});}
for(let i=0;i<10;i++)$('g-dots').append(el('i',i===3||i===6?'gap':''));
['1','2','3','4','5','6','7','8','9','ล้าง','0','ลบ'].forEach(k=>{const b=el('button','',k);b.type='button';b.onclick=()=>key(k);$('g-pad').append(b);});
function key(k){if(Date.now()<wait)return;if(k==='ล้าง')buf='';else if(k==='ลบ')buf=buf.slice(0,-1);else if(buf.length<10)buf+=k;say('');show();if(buf.length===10)check();}
function check(){const r=L.find(r=>r.code===buf);buf='';
  if(!r){fails++;if(fails>=5){wait=Date.now()+15*6e4;show();return say('ใส่ผิด 5 ครั้ง ลองใหม่ได้ในอีก 15 นาที');}show();return say('รหัสไม่ถูกต้อง เหลืออีก '+(5-fails)+' ครั้ง');}
  if(!r.on){show();return say('รหัสนี้ถูกปิดแล้ว ติดต่อผู้ดูแล');}
  fails=0;cur=r;r.s='กำลังเปิดอยู่';enter();}
addEventListener('keydown',e=>{if(!document.body.classList.contains('locked'))return;if(/^\d$/.test(e.key))key(e.key);else if(e.key==='Backspace')key('ลบ');});

/* ---------- จออื่น: วังเต็มจอ วนดูเอง ---------- */
const spinOn=()=>{if($('spin').getAttribute('aria-pressed')!=='true')$('spin').click();};
function enter(){document.body.classList.remove('locked');$('gate').hidden=true;$('rest').hidden=true;$('tv-n').textContent=cur.n;step=0;tour();}
/* ทั้งวัง 25 วินาที แล้วแวะเฉพาะห้องที่ควรดูหรือด่วน ห้องละ 10 วินาที */
function tour(){clearTimeout(timer);const hot=W.map((w,i)=>[i,w.l()]).filter(a=>a[1]>0).sort((a,b)=>b[1]-a[1]);if(step===0||step>hot.length){step=1;D.home();spinOn();timer=setTimeout(tour,25000);}else{O.work.open(hot[step-1][0]);step++;timer=setTimeout(tour,10000);}}
function stopTour(){clearTimeout(timer);timer=0;}
$('tv-rest').onclick=()=>{stopTour();D.home();$('rest').hidden=false;};
$('rest').onclick=()=>{$('rest').hidden=true;step=0;tour();};
$('tv-exit').onclick=()=>{stopTour();document.body.classList.remove('tv','locked');$('gate').hidden=$('rest').hidden=true;D.home();};
const hm=()=>new Date().toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'});
const clock=()=>{$('tv-c').textContent=$('r-c').textContent=hm();$('tv-u').textContent='อัปเดต '+hm();};clock();setInterval(clock,10000);
O.display={L,lock,key,tour,get step(){return step;}};
})();
