/* วังจิ๋ว: ประกอบฉากเข้ากับหน้าเว็บ (โครงหน้าจอ ขนาด และการคืนหน่วยความจำ) */
import * as THREE from 'three';
import core from './core';
import rooms from './rooms';
import world from './world';
import cast from './cast';
import work from './work';
import sky from './sky';
import life from './life';
import main from './main';

const icon=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
/* เงื่อนไขของ MET Norway: ต้องให้เครดิตและลิงก์สัญญาอนุญาต ทุกครั้งที่โชว์อากาศ */
const CREDIT='<small id="pl-n-c" hidden>อากาศ: <a href="https://api.met.no/" target="_blank" rel="noopener noreferrer">MET Norway</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></small>';
const NOW='<b id="pl-n-t"></b><span id="pl-n-d"></span><span id="pl-n-w"></span>'+CREDIT;
const html=(tv,screens)=>`
<canvas id="pl-gl" aria-label="ฉากสามมิติของพระราชวังกับเทพจีนและสัตว์เทพ ลากเพื่อหมุน"></canvas>
<div id="pl-tags"></div><div id="pl-chips"></div>
${tv?`<div class="pl-tvbar"><b id="pl-tv-n"></b><span class="pl-ro">ดูอย่างเดียว</span><span id="pl-n-d"></span><span id="pl-n-w"></span>${CREDIT}<span id="pl-tv-u"></span><strong id="pl-n-t"></strong></div>`:`<div class="pl-now">${NOW}</div>`}
<div class="pl-rail"${tv?' hidden':''}>
  <button type="button" id="pl-home" aria-pressed="true">${icon('<path d="M3 10c4 0 7-2 9-6 2 4 5 6 9 6M6 10v9h12v-9M10 19v-5h4v5"/>')}ทั้งวัง</button>
  <button type="button" id="pl-stage" aria-pressed="false">${icon('<circle cx="12" cy="7" r="3"/><circle cx="5" cy="11" r="2"/><circle cx="19" cy="11" r="2"/><path d="M7 20c0-4 2-7 5-7s5 3 5 7M2 19c0-3 1-4 3-4M22 19c0-3-1-4-3-4"/>')}โชว์ตัว</button>
  <button type="button" id="pl-spin" aria-pressed="true">${icon('<path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5"/>')}หมุนเอง</button>
  ${screens?`<button type="button" id="pl-screens" aria-haspopup="dialog">${icon('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>')}จออื่น</button>`:''}
</div>
<div class="pl-dock">
  <div id="pl-toast" role="status" hidden></div>
  <section class="pl-card" id="pl-card" hidden>
    <header><h2 id="pl-c-n"></h2><span id="pl-c-h"></span><button type="button" id="pl-c-x">ปิด</button></header>
    <p id="pl-c-w"></p><p id="pl-c-d"></p><p id="pl-c-s"></p><div id="pl-c-a"></div>
  </section>
  <div class="pl-tabs"><button type="button" id="pl-tab-work" aria-pressed="true">งานวันนี้</button><button type="button" id="pl-tab-gods" aria-pressed="false">เทพ 10 องค์</button><button type="button" id="pl-tab-rooms" aria-pressed="false">ห้องในวัง</button></div>
  <div class="pl-strip" id="pl-work"></div><div class="pl-strip" id="pl-gods" hidden></div><div class="pl-strip" id="pl-rooms" hidden></div>
</div>`;

export function mountPalace(root,{tv,onScreens,onLost}={}){
  root.innerHTML=html(tv,onScreens);root.classList.toggle('is-tv',!!tv);
  const $=id=>root.querySelector('#pl-'+id),cv=$('gl');let renderer;
  const timers=[],stopTimers=()=>timers.forEach(clearInterval);
  try{
    renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
    const O={root,$,tv:!!tv,renderer,every:(fn,ms)=>timers.push(setInterval(fn,ms))};
    const size=()=>{root.classList.toggle('is-wide',root.clientWidth>=900);root.classList.toggle('is-xl',root.clientWidth>=1100);};size();
    [core,rooms,world,cast,work,sky,life].forEach(f=>f(O));
    const scene=main(O);
    if(onScreens)$('screens').onclick=onScreens;
    if(tv)$('tv-n').textContent=tv;
    let w=root.clientWidth,h=root.clientHeight;
    const ro=new ResizeObserver(()=>{if(root.clientWidth===w&&root.clientHeight===h||!root.clientWidth)return;w=root.clientWidth;h=root.clientHeight;size();O.resized();});ro.observe(root);
    const lost=e=>{e.preventDefault();onLost&&onLost();};cv.addEventListener('webglcontextlost',lost);
    let at='';const hm=ms=>new Date(ms+7*36e5).toISOString().slice(11,16);
    return{
      setLight(v){O.work.setLight(v);$('n-c').hidden=!(v&&v.weather);if(tv){if(v)at=hm(v.at);$('tv-u').textContent=v?'อัปเดต '+at:at?'ต่อเน็ตไม่ได้ · อัปเดตล่าสุด '+at:'';}},
      setBacklog:v=>O.work.setBacklog(v),
      wide(){scene.home(true);scene.spin();},scenic:()=>scene.scenic(),visit:()=>scene.visit(),
      open:k=>O.work.open(k),hot:()=>O.work.hot(),pause:scene.pause,
      destroy(){stopTimers();ro.disconnect();cv.removeEventListener('webglcontextlost',lost);scene.destroy();root.textContent='';},
      debug:{O,scene},
    };
  }catch(e){stopTimers();if(renderer)renderer.dispose();root.textContent='';throw e;}
}
