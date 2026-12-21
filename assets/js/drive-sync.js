/* ================= Google Drive sync =================
   Fill GCID with the OAuth client ID (web application, origin https://asros.github.io). */
const GCID='706956161925-5fuv0mt6i901vbm50ctbj9qcdei147fo.apps.googleusercontent.com';
const DKEY='toolbox.journal.drive',DELKEY='toolbox.journal.deleted';
const DS={get(){try{return JSON.parse(localStorage.getItem(DKEY))||{}}catch(e){return {}}},set(o){try{localStorage.setItem(DKEY,JSON.stringify(o))}catch(e){}}};
const getDel=()=>{try{return JSON.parse(localStorage.getItem(DELKEY))||{}}catch(e){return {}}};
const setDel=o=>{try{localStorage.setItem(DELKEY,JSON.stringify(o))}catch(e){}};
const markDel=id=>{const d=getDel();d[id]=Date.now();setDel(d);markDirty()};
let tok=null,tokExp=0,gsiP=null,syncing=false,pulled=false,syncT=null;
const syncIfOn=()=>{if(driveOn()&&DS.get().email)syncNow(true)};
const tokOk=()=>!!tok&&Date.now()<tokExp-60000;
const driveOn=()=>!!GCID&&!inClaude;
function markDirty(){
  const g=DS.get();if(!g.email)return;
  g.dirty=true;DS.set(g);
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
const q=x=>encodeURIComponent(x);
async function ensureFolder(g){
  if(g.folderId){try{const j=await (await gapi(`/drive/v3/files/${g.folderId}?fields=id,trashed`)).json();if(!j.trashed)return}catch(e){if(e.auth)throw e}}
  const l=await (await gapi(`/drive/v3/files?q=${q("name='Toolbox Jurnal' and mimeType='application/vnd.google-apps.folder' and trashed=false")}&fields=files(id)`)).json();
  if(l.files&&l.files.length){g.folderId=l.files[0].id;return}
  const c=await (await gapi('/drive/v3/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Toolbox Jurnal',mimeType:'application/vnd.google-apps.folder'})})).json();
  g.folderId=c.id;
}
async function findFile(g){
  if(g.fileId){try{const j=await (await gapi(`/drive/v3/files/${g.fileId}?fields=id,trashed`)).json();if(!j.trashed)return}catch(e){if(e.auth)throw e}}
  const l=await (await gapi(`/drive/v3/files?q=${q(`name='jurnal-sync.json' and '${g.folderId}' in parents and trashed=false`)}&fields=files(id)`)).json();
  g.fileId=l.files&&l.files[0]?l.files[0].id:null;
}
async function syncNow(interactive){
  if(!driveOn()||syncing)return;
  const g=DS.get();
  if(!g.email&&!interactive)return;
  if(!navigator.onLine){if(g.email){g.dirty=true;DS.set(g)}gUi();return}
  syncing=true;gUi('Menyinkronkan...');
  try{
    if(!(await getToken(interactive))){g.dirty=true;DS.set(g);return}
    if(!g.email){try{g.email=(await (await gapi('/oauth2/v3/userinfo')).json()).email||'Akun Google'}catch(e){g.email='Akun Google'}}
    await ensureFolder(g);await findFile(g);
    /* first sync of each session also pulls what is in Drive (new phone, other device) */
    if(g.fileId&&!pulled){
      try{const o=await (await gapi(`/drive/v3/files/${g.fileId}?alt=media`)).json();if(o&&Array.isArray(o.entries)){const n=await mergeIn(o);if(n)toast(`${n} jurnal diambil dari Drive`)}}catch(e){if(e.auth)throw e}
      pulled=true;
    }
    const body=JSON.stringify(await exportObj());
    if(g.fileId)await gapi(`/upload/drive/v3/files/${g.fileId}?uploadType=media`,{method:'PATCH',headers:{'Content-Type':'application/json'},body});
    else{
      const bd='tbx'+Date.now(),meta=JSON.stringify({name:'jurnal-sync.json',parents:[g.folderId],mimeType:'application/json'});
      const j=await (await gapi('/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+bd},
        body:`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${bd}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${bd}--`})).json();
      g.fileId=j.id;pulled=true;
    }
    g.last=Date.now();g.dirty=false;
  }catch(e){
    g.dirty=true;
    if(interactive&&!g.last&&!g.fileId&&!g.email)toast('Gagal terhubung ke Google Drive');
    else if(!e.auth)toast('Sinkron Drive gagal, dicoba lagi nanti');
  }finally{
    const cur=DS.get();if(cur.email||g.email)DS.set({...cur,...g});
    syncing=false;gUi();jRender();
  }
}
function gUi(msg){
  const g=DS.get(),on=!!g.email;
  $('gAcc').textContent=on?g.email:'Belum terhubung';
  $('gLast').textContent=msg||(g.last?fFull.format(new Date(g.last)):'Belum pernah')+(on&&g.dirty&&!msg?' (ada perubahan baru)':'');
  $('gConn').classList.toggle('hide',on);$('gSync').classList.toggle('hide',!on);$('gOff').classList.toggle('hide',!on);
  $('gConn').disabled=!driveOn()||syncing;$('gSync').disabled=syncing;
  $('gNote').textContent=inClaude?'Sinkron Google Drive hanya bisa di versi aplikasi (PWA), tidak di Claude.'
    :!GCID?'Sinkron Google Drive belum aktif. Aplikasi ini masih perlu Google Client ID.'
    :on?'Jurnal tersimpan otomatis ke folder Toolbox Jurnal di Google Drive akun ini, beberapa detik setelah kamu berhenti menulis dan setiap kali menutup jurnal.'
    :'Hubungkan sekali, lalu jurnal otomatis tersimpan ke folder Toolbox Jurnal di Google Drive. Aplikasi hanya bisa membuka file yang dibuatnya sendiri.';
}
$('gConn').addEventListener('click',()=>syncNow(true));
$('gSync').addEventListener('click',()=>syncNow(true));
$('gOff').addEventListener('click',()=>{
  const b=$('gOff');
  if(b.textContent!=='Ketuk lagi untuk memutuskan'){b.textContent='Ketuk lagi untuk memutuskan';clearTimeout(b.t);b.t=setTimeout(()=>{b.textContent='Putuskan Google Drive'},3000);return}
  try{if(tok&&window.google)google.accounts.oauth2.revoke(tok,()=>{})}catch(e){}
  tok=null;pulled=false;DS.set({});b.textContent='Putuskan Google Drive';gUi();jRender();toast('Google Drive diputuskan. Jurnal tetap ada di HP.');
});
addEventListener('online',()=>{if(DS.get().dirty)syncNow(false)});
