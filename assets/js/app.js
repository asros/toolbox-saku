/* Toolbox saku: routing, shortcuts and start-up. Loaded last. */
addEventListener('keydown',e=>{if(e.key==='Escape'){closeSheet();endEdit();openPanel(null);if(jCur)jClose();else $('jSet').classList.add('hide');$('setS').classList.add('hide')}});

/* ---------- home: only counts and dates are shown here, never the text of a journal entry or card ---------- */
async function hUi(){
  let n=0;
  for(const a of $('hSc').querySelectorAll('[data-t]')){const off=!!nSt.off['t:'+a.dataset.t];a.classList.toggle('hide',off)}
  try{
    const l=jLoaded?J:(await jdb('readonly',st=>st.getAll()))||[];
    $('hJur').textContent=!l.length?'Mulai menulis':l.some(e=>String(e.created).slice(0,10)===nDay())?'Sudah ditulis':'Belum ditulis';
  }catch(e){}
  try{if(NTRACK.some(c=>nLearn(c).n)){if(!nLessons.AI)await nLoad();n=nQueue().length}}catch(e){}
  $('hRevN').textContent=n+' pertanyaan menunggu';$('hRev').classList.toggle('hide',!n);
}
/* Back from Tersimpan returns here when it was opened from here */
$('hSc').addEventListener('click',e=>{const a=e.target.closest('a');if(a&&a.dataset.t==='tersimpan')nCame=a.getAttribute('href')});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$('v-home').classList.contains('on'))hUi()});

/* ---------- routing ---------- */
const VIEWS=['home','card','journal','news'];
let vNow='home',hNow='#home';
function route(){
  if(hSkip)return;
  const h=location.hash.slice(1).split('/')[0],v=VIEWS.includes(h)?h:'home';
  vNow=v;hNow=v==='home'?'#home':location.hash;
  for(const x of VIEWS)$('v-'+x).classList.toggle('on',x===v);
  if(v==='card'){fit();draw()}
  if(v==='journal'&&!jLoaded)jLoad();
  if(v==='news')nOpen();
  if(v==='home'){gUi();hUi()}
  document.querySelector('meta[name=theme-color]').content=v==='journal'||v==='news'?(matchMedia('(prefers-color-scheme: dark)').matches?'#101518':'#ffffff'):v==='home'?'#cfe0ff':'#0b0b0d';
}
addEventListener('hashchange',route);

/* ---------- history and the phone back button ----------
   The first entry is the "base". On the first touch a "guard" entry is put on top of it, and the main pages replace
   each other on that guard. Pages inside Wawasan add real entries above it; tbD is how far above the guard they are.
   Back first closes an open layer, then walks through Wawasan, then goes to the home page, and there asks before leaving. */
let hD=0,hSkip=false,hGo=null;
if(!history.state)history.replaceState({tbBase:1},'');else hD=history.state.tbD||0;
/* show another page in the current entry */
function here(v){history.replaceState(history.state,'','#'+v);route()}
/* go to a main page: first step back to the guard, so nothing is left behind it */
function go(v){if(hD>0){hGo=v;history.go(-hD)}else here(v)}
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a||e.metaKey||e.ctrlKey||e.shiftKey)return;const v=a.getAttribute('href').slice(1);if(VIEWS.includes(v)){e.preventDefault();go(v)}});
const shown=id=>!$(id).classList.contains('hide');
function closeTop(){
  if(shown('sheet')){closeSheet();return true}
  if(shown('setS')){$('setClose').click();return true}
  if(shown('jSet')){$('jSet').classList.add('hide');return true}
  if(jCur){jClose();return true}
  if(vNow==='card'&&(editing||panel)){endEdit();openPanel(null);return true}
  return false;
}
function onBack(){
  if(closeTop())return true;
  if(/^#news\/(baca|materi|buku|repo)\/.|^#news\/(tersimpan|atur)$/.test(hNow)){here('news/'+nParent(hNow));return true}
  if(vNow!=='home'){here('home');return true}
  return false;
}
const pushGuard=()=>{hD=0;history.pushState({tbGuard:1},'',location.href)};
addEventListener('popstate',e=>{
  const s=e.state,was=hD;
  if(!s){hD++;history.replaceState({tbD:hD},'');return}                      /* a link was followed: new entry */
  hD=s.tbD||0;
  if(hSkip){hSkip=false;return}
  if(hGo!==null){const v=hGo;hGo=null;here(v);return}
  if(s.tbBase&&!was){                                                        /* the guard was removed: a real back press */
    if(shown('exitD')){$('exitD').classList.add('hide');return}
    history.replaceState(s,'',hNow);                                         /* the base may still hold an older page */
    if(onBack()){pushGuard();return}
    $('exitD').classList.remove('hide');$('exitNo').focus();return;
  }
  if(hD<was&&closeTop()){hSkip=true;history.go(was-hD)}                      /* only the layer closes, the page stays */
});
/* Chrome skips history entries added before the user touched the page, so the guard is added on a touch */
addEventListener('pointerdown',()=>{if(history.state&&history.state.tbBase&&!shown('exitD'))pushGuard()},true);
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
