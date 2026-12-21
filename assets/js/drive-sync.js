/* ================= Google Drive sync, shared by every tool =================
   Each tool adds itself to SYNC (see core.js) with:
     file    name of its file in the Drive folder "Toolbox saku"
     legacy  optional older file name to pull once (anywhere this app can see)
     exp()   returns a JSON-safe object of its data
     merge(o) merges such an object in, returns how many items changed
   Tools call markDirty(name) after a change. */
const GCID='706956161925-5fuv0mt6i901vbm50ctbj9qcdei147fo.apps.googleusercontent.com';
const FOLDER='Toolbox saku';
const DKEY='toolbox.drive';
const DS={get(){try{return JSON.parse(localStorage.getItem(DKEY))||{}}catch(e){return {}}},set(o){try{localStorage.setItem(DKEY,JSON.stringify(o))}catch(e){}}};
/* move the account over from the journal-only version */
try{const old=JSON.parse(localStorage.getItem('toolbox.journal.drive')||'null');if(old&&old.email&&!DS.get().email)DS.set({email:old.email,dirty:{journal:true},last:old.last||0});localStorage.removeItem('toolbox.journal.drive')}catch(e){}

let tok=null,tokExp=0,gsiP=null,syncing=false,syncT=null;
const pulled={};
const driveOn=()=>!!GCID&&!inClaude;
const tokOk=()=>!!tok&&Date.now()<tokExp-60000;
const driveLinked=()=>!!DS.get().email;
const hasDirty=g=>Object.keys(g.dirty||{}).length>0;
const syncIfOn=()=>{if(driveOn()&&driveLinked())syncNow(true)};
function markDirty(name){
  const g=DS.get();if(!g.email)return;
  g.dirty={...(g.dirty||{}),[name]:true};DS.set(g);
  clearTimeout(syncT);syncT=setTimeout(()=>syncNow(false),4000);
}
const loadGsi=()=>gsiP||(gsiP=new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='https://accounts.google.com/gsi/client';sc.async=true;sc.onload=res;sc.onerror=()=>{gsiP=null;rej(new Error('gsi'))};document.head.appendChild(sc)}));
async function getToken(interactive){
  if(tokOk())return tok;
  if(!interactive)return null;
  await loadGsi();
  const g=DS.get();
  return new Promise((res,rej)=>{
    const c=google.accounts.oauth2.initTokenClient({client_id:GCID,scope:'https://www.googleapis.com/auth/drive.file email',login_hint:g.email||undefined,
      callback:r=>{if(r.error){rej(new Error(r.error));return}tok=r.access_token;tokExp=Date.now()+(+r.expires_in||3600)*1000;res(tok)},
      error_callback:e=>rej(new Error(e&&e.type||'popup'))});
    c.requestAccessToken({prompt:g.email?'':'select_account'});
  });
}
async function gapi(path,opt={}){
  const r=await fetch('https://www.googleapis.com'+path,{...opt,headers:{Authorization:'Bearer '+tok,...(opt.headers||{})}});
  if(r.status===401){tok=null;const e=new Error('auth');e.auth=true;throw e}
  if(!r.ok){const e=new Error('http '+r.status);e.status=r.status;throw e}
  return r;
}
const qs=x=>encodeURIComponent(x);
const firstId=async query=>{const l=await (await gapi(`/drive/v3/files?q=${qs(query)}&fields=files(id)&orderBy=modifiedTime desc`)).json();return l.files&&l.files[0]?l.files[0].id:null};
async function alive(id){
  if(!id)return false;
  try{return !(await (await gapi(`/drive/v3/files/${id}?fields=trashed`)).json()).trashed}catch(e){if(e.auth)throw e;return false}
}
async function ensureFolder(g){
  if(await alive(g.folderId))return;
  g.folderId=await firstId(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  if(g.folderId)return;
  g.folderId=(await (await gapi('/drive/v3/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:FOLDER,mimeType:'application/vnd.google-apps.folder'})})).json()).id;
}
async function fileFor(g,name,p){
  g.files=g.files||{};
  if(await alive(g.files[name]))return g.files[name];
  return g.files[name]=await firstId(`name='${p.file}' and '${g.folderId}' in parents and trashed=false`);
}
async function upload(g,name,p,body){
  const id=g.files[name];
  if(id){await gapi(`/upload/drive/v3/files/${id}?uploadType=media`,{method:'PATCH',headers:{'Content-Type':'application/json'},body});return}
  const bd='tbx'+Date.now(),meta=JSON.stringify({name:p.file,parents:[g.folderId],mimeType:'application/json'});
  g.files[name]=(await (await gapi('/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+bd},
    body:`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${bd}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${bd}--`})).json()).id;
}
async function syncNow(interactive){
  if(!driveOn()||syncing)return;
  const g=DS.get();
  if(!g.email&&!interactive)return;
  if(!navigator.onLine){gUi();return}
  syncing=true;gUi('Menyinkronkan...');
  let failed=false;
  try{
    if(!(await getToken(interactive)))return;
    if(!g.email){try{g.email=(await (await gapi('/oauth2/v3/userinfo')).json()).email||'Akun Google'}catch(e){g.email='Akun Google'}}
    g.dirty=g.dirty||{};
    await ensureFolder(g);
    for(const [name,p] of Object.entries(SYNC)){
      const id=await fileFor(g,name,p);
      let fresh=false;
      /* first sync of each session also pulls what is in Drive (new phone, other device) */
      if(!pulled[name]){
        const src=id||(p.legacy?await firstId(`name='${p.legacy}' and trashed=false`):null);
        if(src){try{const o=await (await gapi(`/drive/v3/files/${src}?alt=media`)).json();const n=await p.merge(o);if(n&&p.label)toast(`${p.label} diambil dari Drive`)}catch(e){if(e.auth)throw e}}
        pulled[name]=true;fresh=true;
      }
      if(g.dirty[name]||fresh||!id){await upload(g,name,p,JSON.stringify(await p.exp()));delete g.dirty[name]}
    }
    g.last=Date.now();
  }catch(e){
    failed=true;
    if(!e.auth)toast(g.last||g.folderId?'Sinkron Drive gagal, dicoba lagi nanti':'Gagal terhubung ke Google Drive');
  }finally{
    if(g.email){if(failed)for(const n of Object.keys(SYNC))if(!pulled[n])g.dirty={...(g.dirty||{}),[n]:true};DS.set({...DS.get(),...g})}
    syncing=false;gUi();if(typeof jRender==='function'&&jLoaded)jRender();
  }
}

/* settings screen on the home page */
function gUi(msg){
  const g=DS.get(),on=!!g.email;
  $('gAcc').textContent=on?g.email:'Belum terhubung';
  $('gLast').textContent=msg||(g.last?fFull.format(new Date(g.last)):'Belum pernah')+(on&&hasDirty(g)&&!msg?' (ada perubahan baru)':'');
  $('gConn').classList.toggle('hide',on);$('gSync').classList.toggle('hide',!on);$('gOff').classList.toggle('hide',!on);
  $('gConn').disabled=!driveOn()||syncing;$('gSync').disabled=syncing;
  $('gNote').textContent=inClaude?'Sinkron Google Drive hanya bisa di versi aplikasi (PWA), tidak di Claude.'
    :!GCID?'Sinkron Google Drive belum aktif.'
    :on?`Semua tool tersimpan otomatis ke folder ${FOLDER} di Google Drive akun ini, beberapa detik setelah ada perubahan.`
    :`Hubungkan sekali, lalu semua tool otomatis tersimpan ke folder ${FOLDER} di Google Drive. Aplikasi hanya bisa membuka file yang dibuatnya sendiri.`;
  $('gTools').innerHTML=Object.values(SYNC).map(p=>`<div class="jrow"><span>${esc(p.label)}</span><span class="jm2">${esc(p.what())}</span></div>`).join('');
  $('homeDrive').textContent=on?(hasDirty(g)?'Drive: ada perubahan':'Drive: tersinkron'):'';
  if($('jDrv'))$('jDrv').textContent=on?g.email:'Belum terhubung';
}
function openSettings(){$('setS').classList.remove('hide');gUi();if(driveOn())loadGsi().catch(()=>{})}
$('setB').addEventListener('click',openSettings);
$('setClose').addEventListener('click',()=>$('setS').classList.add('hide'));
$('gConn').addEventListener('click',()=>syncNow(true));
$('gSync').addEventListener('click',()=>syncNow(true));
$('gOff').addEventListener('click',()=>{
  const b=$('gOff');
  if(b.textContent!=='Ketuk lagi untuk memutuskan'){b.textContent='Ketuk lagi untuk memutuskan';clearTimeout(b.t);b.t=setTimeout(()=>{b.textContent='Putuskan Google Drive'},3000);return}
  try{if(tok&&window.google)google.accounts.oauth2.revoke(tok,()=>{})}catch(e){}
  tok=null;for(const k in pulled)delete pulled[k];DS.set({});b.textContent='Putuskan Google Drive';gUi();
  if(jLoaded)jRender();
  toast('Google Drive diputuskan. Data tetap ada di HP.');
});
addEventListener('online',()=>{if(hasDirty(DS.get()))syncNow(false)});
