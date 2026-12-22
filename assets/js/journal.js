/* ================= journal ================= */
const MOODS=[{k:'senang',n:'Senang',c:'#ffb340'},{k:'semangat',n:'Semangat',c:'#ff6a3d'},{k:'tenang',n:'Tenang',c:'#34c759'},{k:'biasa',n:'Biasa',c:'#8e8e93'},{k:'capek',n:'Capek',c:'#5e5ce6'},{k:'sedih',n:'Sedih',c:'#0a84ff'},{k:'kesal',n:'Kesal',c:'#ff3b30'}];
let J=[],jCur=null,jSaveT=null,jOK=true,jLoaded=false,jFileReady=null;
const purl=new Map();
/* deleted entries are remembered so a sync does not bring them back */
const DELKEY='toolbox.journal.deleted';
const getDel=()=>{try{return JSON.parse(localStorage.getItem(DELKEY))||{}}catch(e){return {}}};
const setDel=o=>{try{localStorage.setItem(DELKEY,JSON.stringify(o))}catch(e){}};
const markDel=id=>{const d=getDel();d[id]=Date.now();setDel(d);markDirty('journal')};
const jdb=async(mode,fn)=>{const d=await idb();return new Promise((res,rej)=>{const tx=d.transaction('entries',mode),r=fn(tx.objectStore('entries'));tx.oncomplete=()=>res(r&&r.result);tx.onerror=()=>rej(tx.error)})};
const jPut=e=>jdb('readwrite',st=>st.put(e)).catch(()=>toast('Gagal menyimpan'));
const jDrop=id=>jdb('readwrite',st=>st.delete(id)).catch(()=>{});
async function jLoad(){
  try{J=(await jdb('readonly',st=>st.getAll()))||[];jOK=true}catch(e){J=[];jOK=false}
  jLoaded=true;jRender();
  try{if(navigator.storage?.persist&&!(await navigator.storage.persisted()))await navigator.storage.persist()}catch(e){}
}
const nowLocal=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`};
const parseLocal=v=>{const [a,b='0:0']=String(v).split('T'),[y,m,d]=a.split('-').map(Number),[h,mi]=b.split(':').map(Number);return new Date(y,(m||1)-1,d||1,h||0,mi||0)};
const fDay=new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'numeric',month:'short'});
const fMon=new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric'});
const fTime=new Intl.DateTimeFormat('id-ID',{hour:'2-digit',minute:'2-digit'});
const fShort=new Intl.DateTimeFormat('id-ID',{weekday:'short',day:'numeric',month:'short'});
const fFull=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
const photoUrl=ph=>{if(!purl.has(ph.id))purl.set(ph.id,URL.createObjectURL(ph.blob));return purl.get(ph.id)};

function jRender(){
  const q=$('jQ').value.trim().toLowerCase();
  const list=J.filter(e=>!q||(e.title+' '+e.text).toLowerCase().includes(q)).sort((a,b)=>b.created.localeCompare(a.created));
  if(!J.length)$('jList').innerHTML='<div class="jempty"><b>Mulai menulis</b><span>Ketuk + untuk menulis jurnal pertamamu. Semuanya tersimpan di HP ini.</span></div>';
  else if(!list.length)$('jList').innerHTML='<div class="jempty"><span>Tidak ada jurnal yang cocok.</span></div>';
  else{
    let h='',mon='';
    for(const e of list){
      const d=parseLocal(e.created),m=fMon.format(d),md=MOODS.find(x=>x.k===e.mood),ph=e.photos&&e.photos[0];
      if(m!==mon){if(mon)h+='</div>';h+=`<h2 class="jmh">${esc(m)}</h2><div class="jgrp">`;mon=m}
      h+=`<button class="jcard" data-id="${esc(e.id)}">${ph?`<img src="${photoUrl(ph)}" alt="">`:''}<span class="jmeta">${esc(fDay.format(d))} · ${esc(fTime.format(d))}${md?`<i style="--m:${md.c}">${md.n}</i>`:''}</span>${e.title?`<b>${esc(e.title)}</b>`:''}${e.text?`<span class="jsnip">${esc(e.text)}</span>`:''}</button>`;
    }
    $('jList').innerHTML=h+'</div>';
  }
  jBanner();
}
const getLB=()=>{try{return +localStorage.getItem('toolbox.journal.lastBackup')||0}catch(e){return 0}};
const setLB=()=>{try{localStorage.setItem('toolbox.journal.lastBackup',String(Date.now()))}catch(e){}};
function jBanner(){
  const w=$('jWarn'),lb=getLB(),days=lb?Math.floor((Date.now()-lb)/864e5):null;
  if(!jOK){w.innerHTML='<span>Penyimpanan tidak tersedia di sini. Buka versi aplikasi di HP supaya jurnal tersimpan.</span>';w.classList.remove('hide');return}
  if(inClaude){w.innerHTML='<span>Ini pratinjau di Claude. Jurnal di sini hanya tersimpan di browser ini. Pakai versi aplikasi di HP untuk jurnal yang sebenarnya.</span>';w.classList.remove('hide');return}
  const g=DS.get();
  if(g.email){
    if(g.dirty&&g.dirty.journal&&!tokOk()){w.innerHTML='<span>Ada tulisan yang belum tersimpan ke Drive.</span><button data-act="sync">Sinkron</button>';w.classList.remove('hide')}
    else w.classList.add('hide');
    return;
  }
  if(J.length&&(days===null||days>=7)){w.innerHTML=`<span>${days===null?'Jurnal belum pernah di-backup.':`Sudah ${days} hari belum backup.`}</span><button data-act="backup">Backup</button>`;w.classList.remove('hide')}
  else w.classList.add('hide');
}
$('jWarn').addEventListener('click',e=>{if(e.target.closest('[data-act=backup]'))jOpenSet();if(e.target.closest('[data-act=sync]'))syncNow(true)});
$('jQ').addEventListener('input',jRender);
$('jList').addEventListener('click',e=>{const b=e.target.closest('.jcard');if(b)jOpen(J.find(x=>x.id===b.dataset.id))});
$('jBack').addEventListener('click',()=>{go('home')});

/* editor */
const isEmptyE=e=>!e.title.trim()&&!e.text.trim()&&!e.photos.length;
/* journal body: a small set of tags only */
const OKT={B:'b',STRONG:'b',I:'i',EM:'i',U:'u',S:'s',STRIKE:'s',DEL:'s',UL:'ul',OL:'ol',LI:'li',BR:'br',DIV:'div',P:'div'};
const cleanNode=n=>{let h='';for(const c of n.childNodes){if(c.nodeType===3)h+=esc(c.data);else if(c.nodeType===1){const t=OKT[c.nodeName],inner=cleanNode(c);h+=!t?inner:t==='br'?'<br>':`<${t}>${inner}</${t}>`}}return h};
const cleanHtml=h=>cleanNode(new DOMParser().parseFromString('<body>'+h,'text/html').body);
const textToHtml=t=>esc(t||'').replace(/\n/g,'<br>');
const fTiny=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short'});
const jDateLabel=()=>{const d=parseLocal(jCur.created);$('jDateL').textContent=`${(innerWidth<430?fTiny:fShort).format(d)}, ${fTime.format(d)}`};
function jOpen(e){
  jCur=e?{...e,photos:[...(e.photos||[])]}:{id:'j'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),created:nowLocal(),updated:Date.now(),title:'',text:'',mood:'',photos:[]};
  $('jDate').value=jCur.created;jDateLabel();$('jTitle').value=jCur.title;
  $('jBody').innerHTML=typeof jCur.html==='string'?cleanHtml(jCur.html):textToHtml(jCur.text);
  $('jDel').classList.toggle('hide',!e);$('jDel').textContent='Hapus jurnal';
  $('jFmt').classList.add('hide');$('jFonts').classList.add('hide');$('jAa').setAttribute('aria-pressed','false');
  jRenderEd();$('jEd').classList.remove('hide');
  if(!e)$('jTitle').focus();
}
function jRenderEd(){
  $('jMood').innerHTML=MOODS.map(m=>`<button class="jm" data-k="${m.k}" aria-pressed="${jCur.mood===m.k}" style="--m:${m.c}">${m.n}</button>`).join('');
  $('jPh').innerHTML=jCur.photos.map(ph=>`<span class="jp"><img src="${photoUrl(ph)}" alt=""><button data-id="${esc(ph.id)}" aria-label="Hapus foto">&times;</button></span>`).join('');
}
function jTouch(){jCur.updated=Date.now();clearTimeout(jSaveT);jSaveT=setTimeout(jFlush,400)}
function jFlush(){
  clearTimeout(jSaveT);
  if(!jCur||isEmptyE(jCur))return;
  const e={...jCur};jPut(e);
  const i=J.findIndex(x=>x.id===e.id);if(i<0)J.push(e);else J[i]=e;
  markDirty('journal');
}
function jClose(){
  if(!jCur)return;
  jFlush();
  if(isEmptyE(jCur)&&J.some(x=>x.id===jCur.id)){J=J.filter(x=>x.id!==jCur.id);jDrop(jCur.id);markDel(jCur.id)}
  jCur=null;$('jEd').classList.add('hide');jRender();
  syncIfOn();
}
$('jClose').addEventListener('click',jClose);
$('jOk').addEventListener('click',jClose);
$('jNew').addEventListener('click',()=>jOpen(null));
$('jTitle').addEventListener('input',e=>{jCur.title=e.target.value;jTouch()});
const jb=$('jBody');
jb.addEventListener('input',()=>{
  if(!jb.innerText.trim()&&!jb.querySelector('li'))jb.innerHTML='';
  jCur.html=cleanHtml(jb.innerHTML);jCur.text=jb.innerText.replace(/\n{3,}/g,'\n\n').trim();jTouch();jFmtState();
});
jb.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))});
$('jDate').addEventListener('change',e=>{if(e.target.value){jCur.created=e.target.value;jDateLabel();jTouch()}});
$('jDate').addEventListener('click',e=>{try{e.target.showPicker()}catch(x){}});
$('jAa').addEventListener('pointerdown',e=>{if(document.activeElement===jb)e.preventDefault()});
$('jAa').addEventListener('click',()=>{const on=$('jFmt').classList.toggle('hide');$('jFonts').classList.toggle('hide',on);$('jAa').setAttribute('aria-pressed',!on);jFmtState()});
$('jFmt').addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()});
$('jFmt').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(document.activeElement!==jb){jb.focus();const r=document.createRange();r.selectNodeContents(jb);r.collapse(false);const sl=getSelection();sl.removeAllRanges();sl.addRange(r)}
  try{document.execCommand('styleWithCSS',false,false)}catch(x){}
  document.execCommand(b.dataset.c,false,null);
  jb.dispatchEvent(new Event('input'));
});
function jFmtState(){
  if($('jFmt').classList.contains('hide'))return;
  for(const b of $('jFmt').children){let on=false;try{on=document.activeElement===jb&&document.queryCommandState(b.dataset.c)}catch(x){}b.setAttribute('aria-pressed',on)}
}
document.addEventListener('selectionchange',()=>{if(jCur)jFmtState()});
$('jMood').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;jCur.mood=jCur.mood===b.dataset.k?'':b.dataset.k;jRenderEd();jTouch()});
$('jPh').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;jCur.photos=jCur.photos.filter(ph=>ph.id!==b.dataset.id);jRenderEd();jTouch()});
async function shrink(file){
  const bmp=await createImageBitmap(file),sc=Math.min(1,1600/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas');c.width=Math.round(bmp.width*sc);c.height=Math.round(bmp.height*sc);
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  return new Promise(r=>c.toBlob(r,'image/jpeg',.85));
}
async function jAddFiles(e){
  const files=[...e.target.files];e.target.value='';
  for(const f of files){try{jCur.photos.push({id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),blob:await shrink(f)})}catch(err){toast('Foto tidak bisa dibaca')}}
  jRenderEd();jTouch();
}
$('jFile').addEventListener('change',jAddFiles);
$('jCam').addEventListener('change',jAddFiles);
$('jDel').addEventListener('click',()=>{
  const b=$('jDel');
  if(b.textContent==='Hapus jurnal'){b.textContent='Ketuk lagi untuk menghapus';clearTimeout(b.t);b.t=setTimeout(()=>{b.textContent='Hapus jurnal'},3000);return}
  const id=jCur.id;J=J.filter(x=>x.id!==id);jDrop(id);markDel(id);clearTimeout(jSaveT);syncIfOn();jCur=null;$('jEd').classList.add('hide');jRender();toast('Jurnal dihapus');
});

/* backup and restore */
const blobToData=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(b)});
const dataToBlob=u=>{const [h,d]=u.split(','),mime=(h.match(/data:([^;]+)/)||[])[1]||'image/jpeg',bin=atob(d),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return new Blob([a],{type:mime})};
async function exportObj(){
  const entries=[];
  for(const e of J)entries.push({...e,photos:await Promise.all((e.photos||[]).map(async ph=>({id:ph.id,data:await blobToData(ph.blob)})))});
  return {app:'toolbox-saku-jurnal',v:1,at:Date.now(),entries,deleted:getDel()};
}
async function backupFile(){
  const d=new Date(),txt=JSON.stringify(await exportObj());
  return new File([txt],`jurnal-backup-${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}.txt`,{type:'text/plain'});
}
async function jOpenSet(){
  $('jSet').classList.remove('hide');gUi();
  const lb=getLB();
  $('jLast').textContent=lb?fFull.format(new Date(lb)):'Belum pernah';
  $('jCount').textContent=String(J.length);
  try{$('jPers').textContent=navigator.storage?.persisted?((await navigator.storage.persisted())?'Aktif':'Belum aktif'):'Tidak didukung'}catch(e){$('jPers').textContent='Tidak diketahui'}
  /* build the file now, so the share tap opens the menu straight away */
  $('jShare').disabled=$('jDl').disabled=true;jFileReady=null;
  try{jFileReady=await backupFile()}catch(e){toast('Gagal menyiapkan backup')}
  let can=false;try{can=!inClaude&&!!jFileReady&&!!navigator.canShare?.({files:[jFileReady]})}catch(e){}
  $('jShare').classList.toggle('hide',!can);
  $('jDl').classList.toggle('hide',inClaude&&!dl);
  $('jShare').disabled=$('jDl').disabled=!jFileReady||!J.length;
}
$('jSetB').addEventListener('click',jOpenSet);
$('jSetClose').addEventListener('click',()=>$('jSet').classList.add('hide'));
$('jShare').addEventListener('click',async()=>{
  if(!jFileReady)return;
  try{await navigator.share({files:[jFileReady],title:'Backup jurnal'});setLB();toast('Backup terkirim');$('jSet').classList.add('hide');jRender()}
  catch(e){if(e.name!=='AbortError')toast('Tidak bisa membagikan. Pakai Unduh file backup.')}
});
$('jDl').addEventListener('click',async()=>{
  if(!jFileReady)return;
  if(inClaude){if(!dl)return;try{await dl.save({filename:jFileReady.name,data:jFileReady});setLB();toast('File backup disimpan')}catch(e){toast('Unduhan dibatalkan')}return}
  const u=URL.createObjectURL(jFileReady),a=document.createElement('a');a.href=u;a.download=jFileReady.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);
  setLB();toast('File backup diunduh ke folder Download');
});
const normEntry=x=>{
  if(!x||typeof x.id!=='string'||typeof x.created!=='string')return null;
  return {id:x.id,created:x.created,updated:+x.updated||0,title:String(x.title||''),text:String(x.text||''),html:typeof x.html==='string'?cleanHtml(x.html):textToHtml(String(x.text||'')),mood:MOODS.some(m=>m.k===x.mood)?x.mood:'',
    photos:(Array.isArray(x.photos)?x.photos:[]).filter(ph=>ph&&typeof ph.data==='string'&&ph.data.startsWith('data:image/')).map(ph=>({id:String(ph.id),blob:dataToBlob(ph.data)}))};
};
/* merge another copy in: newer edits win, deletions stay deleted */
async function mergeIn(o){
  const del=getDel();let n=0;
  for(const [id,t] of Object.entries(o.deleted||{}))if(!(del[id]>=+t))del[id]=+t||0;
  setDel(del);
  for(const x of o.entries){
    const e=normEntry(x);if(!e||del[e.id]>=e.updated)continue;
    const cur=J.find(y=>y.id===e.id);
    if(!cur||cur.updated<e.updated){await jPut(e);if(cur)J[J.indexOf(cur)]=e;else J.push(e);n++}
  }
  for(const e of [...J])if(del[e.id]>=e.updated){J=J.filter(y=>y!==e);jDrop(e.id)}
  jRender();return n;
}
$('jRestore').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const o=JSON.parse(await f.text());if(!o||!Array.isArray(o.entries))throw new Error('bad');
    const n=await mergeIn(o);
    $('jCount').textContent=String(J.length);toast(n?`${n} jurnal dipulihkan`:'Semua jurnal sudah ada');
    if(n)markDirty('journal');
  }catch(err){toast('File backup tidak bisa dibaca')}
});

/* sync: one file per tool in the Drive folder */
async function jEnsure(){if(!jLoaded)await jLoad();if(!jOK)throw new Error('storage')}
SYNC.journal={file:'jurnal.json',legacy:'jurnal-sync.json',label:'Jurnal',
  what:()=>jLoaded?`${J.length} tulisan`:'Tulisan dan foto',
  exp:async()=>{await jEnsure();return exportObj()},
  merge:async o=>{await jEnsure();return o&&Array.isArray(o.entries)?mergeIn(o):0}};
$('jToSet').addEventListener('click',()=>{$('jSet').classList.add('hide');go('home');openSettings()});

/* ---------- font for writing (one choice for all entries, kept on this device) ---------- */
/* Caecilia and Bookerly are paid fonts, so each one is tried from the device first and falls back to a free look alike */
const JFONTS=[
  {k:'lexend',n:'Lexend Deca',d:'Bawaan',f:"'Lexend Deca',system-ui,sans-serif"},
  {k:'sistem',n:'Font HP',d:'Sans sistem',f:"-apple-system,BlinkMacSystemFont,Inter,system-ui,sans-serif"},
  {k:'bookerly',n:'Literata',d:'Mirip Bookerly',f:"Bookerly,Literata,Georgia,serif"},
  {k:'caecilia',n:'Bitter',d:'Mirip Caecilia',f:"'PMN Caecilia',Caecilia,Bitter,'Roboto Slab',serif"}];
const JFKEY='toolbox.journal.font';
function jSetFont(k){
  const f=JFONTS.find(x=>x.k===k)||JFONTS[0];
  try{localStorage.setItem(JFKEY,f.k)}catch(e){}
  for(const el of [$('v-journal'),$('jEd')])el.style.setProperty('--jf',f.f);
  $('jFonts').innerHTML=JFONTS.map(x=>`<button role="radio" data-k="${x.k}" aria-checked="${x.k===f.k}" style="font-family:${x.f.replace(/"/g,'')}">${x.n}<small>${x.d}</small></button>`).join('');
}
$('jFonts').addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()});
$('jFonts').addEventListener('click',e=>{const b=e.target.closest('button');if(b)jSetFont(b.dataset.k)});
jSetFont((()=>{try{return localStorage.getItem(JFKEY)}catch(e){return null}})());
