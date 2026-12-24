/* ================= OpenAI, with the person's own key =================
   The key stays in this browser. It is never added to SYNC, so it does not go to Google Drive,
   and it is only ever sent to api.openai.com. */
const AIKEY='toolbox.ai.key',AIMODEL='gpt-6-luna',AIURL='https://api.openai.com/v1/';
const aiKey=()=>{try{return localStorage.getItem(AIKEY)||''}catch(e){return ''}};
async function aiFetch(path,key,body){
  let r;
  try{r=await fetch(AIURL+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(body?120000:20000)})}
  catch(e){throw new Error(e.name==='TimeoutError'?'OpenAI terlalu lama menjawab':'Tidak bisa terhubung ke OpenAI')}
  if(r.ok)return r.json();
  let why='';try{why=String((await r.json()).error.message||'').replace(/sk-\S+/g,'[key]').slice(0,160)}catch(e){}
  const e=new Error(r.status===401?'API key ditolak OpenAI':r.status===403?'API key tidak punya izin untuk ini':r.status===429?'Saldo atau batas OpenAI habis, atau terlalu sering':r.status===404?`Model ${AIMODEL} tidak tersedia untuk akun ini`:r.status>=500?`OpenAI sedang bermasalah (${r.status})`:`Ditolak OpenAI (${r.status}): ${why}`);
  e.status=r.status;throw e;
}
/* the last result stays readable in Pengaturan, because a toast is gone in two seconds */
let aiLast='Belum dipakai';
async function aiAsk(q){
  try{
    let o;
    try{o=await aiRun(q)}catch(e){
      /* if the page-reading tool is refused, still summarise from the snippet */
      if(e.status!==400||!q.tools)throw e;
      o=await aiRun({...q,tools:null});
    }
    aiLast='Berhasil, '+fTime.format(new Date());return o;
  }catch(e){aiLast=e.message;throw e}finally{$('aiLast').textContent=aiLast}
}
/* returns {data, calls}: data follows the schema, calls lists the pages the model opened */
async function aiRun({instructions,input,schema,tools}){
  const o=await aiFetch('responses',aiKey(),{model:AIMODEL,instructions,input:JSON.stringify(input),store:false,reasoning:{effort:'low'},max_output_tokens:24000,
    ...(tools?{tools,max_tool_calls:3}:{}),text:{format:{type:'json_schema',name:'hasil',strict:true,schema}}});
  const out=o.output||[],t=out.filter(x=>x.type==='message').flatMap(x=>x.content||[]).filter(c=>c.type==='output_text').map(c=>c.text).join('');
  if(o.status!=='completed'||!t)throw new Error('Jawaban AI tidak selesai, coba lagi');
  try{return {data:JSON.parse(t),calls:out.filter(x=>x.type==='web_search_call')}}catch(e){throw new Error('Jawaban AI tidak terbaca, coba lagi')}
}
function aiUi(){
  const k=aiKey();
  $('aiSt').textContent=k?`Aktif, key ...${k.slice(-4)}`:'Belum ada API key';
  $('aiLast').textContent=aiLast;
  $('aiKey').value='';$('aiKey').placeholder=k?'Tempel untuk mengganti':'sk-...';
  $('aiSave').textContent=k?'Ganti API key':'Simpan API key';$('aiOff').classList.toggle('hide',!k);
}
$('aiSave').addEventListener('click',async()=>{
  const k=$('aiKey').value.trim(),b=$('aiSave');
  if(!/^[\x21-\x7e]{20,}$/.test(k)){toast('Tempel API key yang lengkap');$('aiKey').focus();return}
  b.disabled=true;b.textContent='Memeriksa...';
  try{
    /* free check; a restricted key may not be allowed to read models, but can still work */
    try{await aiFetch('models/'+AIMODEL,k)}catch(e){if(e.status!==403)throw e}
    localStorage.setItem(AIKEY,k);toast('API key tersimpan');aiUi();nKeyChanged();
  }catch(e){toast(e.message);b.textContent=aiKey()?'Ganti API key':'Simpan API key'}
  b.disabled=false;
});
$('aiOff').addEventListener('click',()=>{try{localStorage.removeItem(AIKEY)}catch(e){}aiUi();toast('API key dihapus dari perangkat ini')});
$('setB').addEventListener('click',aiUi);
aiUi();
