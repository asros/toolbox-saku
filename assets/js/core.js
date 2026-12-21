/* Toolbox saku: shared helpers. Loaded first; the other files use these names. */
let dl=null;
const $=i=>document.getElementById(i);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(m){const t=$('toast');t.textContent=m;t.classList.remove('hide');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.add('hide'),2200)}
let dbp=null;
const idb=()=>dbp||(dbp=new Promise((res,rej)=>{
  const r=indexedDB.open('toolbox',2);
  r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('fonts'))d.createObjectStore('fonts',{keyPath:'name'});if(!d.objectStoreNames.contains('entries'))d.createObjectStore('entries',{keyPath:'id'})};
  r.onsuccess=()=>res(r.result);r.onerror=()=>{dbp=null;rej(r.error)};
}));
const inClaude=!!window.claude?.use;
if(inClaude)window.claude.use('downloads').then(d=>{dl=d},()=>{});
/* tools that sync to Google Drive add themselves here (see drive-sync.js) */
const SYNC={};
const pad=n=>String(n).padStart(2,'0');
/* ---------- install (standalone version only) ---------- */
let ip=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ip=e;$('inst').classList.remove('hide')});
$('inst').addEventListener('click',async()=>{if(!ip)return;ip.prompt();try{await ip.userChoice}catch(e){}ip=null;$('inst').classList.add('hide')});
addEventListener('appinstalled',()=>$('inst').classList.add('hide'));
