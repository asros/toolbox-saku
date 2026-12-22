/* Toolbox saku: routing, shortcuts and start-up. Loaded last. */
addEventListener('keydown',e=>{if(e.key==='Escape'){closeSheet();endEdit();openPanel(null);if(jCur)jClose();else $('jSet').classList.add('hide');$('setS').classList.add('hide')}});

/* ---------- routing ---------- */
const VIEWS=['home','card','journal'];
let vNow='home';
function route(){
  const h=location.hash.slice(1),v=VIEWS.includes(h)?h:'home';
  vNow=v;
  for(const x of VIEWS)$('v-'+x).classList.toggle('on',x===v);
  if(v==='card'){fit();draw()}
  if(v==='journal'&&!jLoaded)jLoad();
  if(v==='home')gUi();
  document.querySelector('meta[name=theme-color]').content=v==='journal'?(matchMedia('(prefers-color-scheme: dark)').matches?'#000000':'#f2f2f7'):'#0b0b0d';
}
addEventListener('hashchange',route);
/* move between pages without adding history entries, so the phone back button is handled by onBack below */
function go(v){history.replaceState(history.state,'','#'+v);route()}
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;const v=a.getAttribute('href').slice(1);if(VIEWS.includes(v)){e.preventDefault();go(v)}});

/* ---------- phone back button ----------
   One extra "guard" history entry sits on top. Back removes it; we then close the top layer
   (sheet, editor, settings, then the page) and put the guard back. On the home page we ask before leaving. */
const shown=id=>!$(id).classList.contains('hide');
const curView=()=>vNow;
function onBack(){
  if(shown('sheet')){closeSheet();return true}
  if(shown('setS')){$('setS').classList.add('hide');return true}
  if(shown('jSet')){$('jSet').classList.add('hide');return true}
  if(jCur){jClose();return true}
  if(curView()==='card'&&(editing||panel)){endEdit();openPanel(null);return true}
  if(curView()!=='home'){endEdit();openPanel(null);go('home');return true}
  return false;
}
const pushGuard=()=>history.pushState({tbGuard:1},'',location.href);
addEventListener('popstate',e=>{
  if(e.state&&e.state.tbGuard)return;           /* moved forward onto the guard: nothing to do */
  if(shown('exitD')){$('exitD').classList.add('hide');return}  /* back again while asking: let it leave */
  history.replaceState(null,'','#'+vNow);      /* the entry under the guard may still hold an older page in its URL */
  if(onBack()){pushGuard();return}
  $('exitD').classList.remove('hide');$('exitNo').focus();
});
/* Chrome skips history entries added before the user touched the page, so the guard is (re)added on a touch */
addEventListener('pointerdown',()=>{if(!(history.state&&history.state.tbGuard)&&!shown('exitD'))pushGuard()},true);
$('exitNo').addEventListener('click',()=>{$('exitD').classList.add('hide');pushGuard()});
$('exitYes').addEventListener('click',()=>{
  $('exitD').classList.add('hide');
  /* installed app: close the window. In a browser tab: go back to the page before the app */
  window.close();
  setTimeout(()=>{if(history.length>1)history.back();else toast('Tekan tombol kembali sekali lagi untuk keluar')},300);
});

/* ---------- boot ---------- */
function start(d){
  S={...DEF,...loadLS(),...(d&&typeof d.text==='string'?d:{})};
  if(!Array.isArray(S.runs))S.runs=[{t:S.text}];
  /* clear the old sample text if the saved card still holds it unchanged (matched by fingerprint, not by the text) */
  {let h=5381;for(const c of String(S.text))h=((h*33)^c.charCodeAt(0))>>>0;
   if(S.text.length===259&&h===3627141032&&S.runs.length===1){S.text='';S.runs=[{t:''}];S.updated=Date.now();persist();markDirty('card')}}
  sync();route();
  document.fonts?.ready.then(()=>draw());
  document.fonts?.addEventListener?.('loadingdone',()=>draw());
  $('gf').addEventListener('load',()=>draw());
  restoreFonts();
  if(driveOn()&&driveLinked())loadGsi().catch(()=>{});
}
window.claude?.hot?.snapshot?.(()=>S);
window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data??{});
if(!inClaude&&'serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
