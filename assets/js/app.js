/* Toolbox saku: routing, shortcuts and start-up. Loaded last. */
addEventListener('keydown',e=>{if(e.key==='Escape'){closeSheet();endEdit();openPanel(null);if(jCur)jClose();else $('jSet').classList.add('hide');$('setS').classList.add('hide')}});

/* ---------- routing ---------- */
const VIEWS=['home','card','journal'];
function route(){
  const h=location.hash.slice(1),v=VIEWS.includes(h)?h:'home';
  for(const x of VIEWS)$('v-'+x).classList.toggle('on',x===v);
  if(v==='card'){fit();draw()}
  if(v==='journal'&&!jLoaded)jLoad();
  if(v==='home')gUi();
  document.querySelector('meta[name=theme-color]').content=v==='journal'?(matchMedia('(prefers-color-scheme: dark)').matches?'#000000':'#f2f2f7'):'#0b0b0d';
}
addEventListener('hashchange',route);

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
