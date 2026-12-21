/* Toolbox saku: Status card tool. */

const FONTS=[
  {f:'Quicksand',label:'Cozy',note:'Quicksand'},
  {f:'Literata',note:'mirip Bookerly'},
  {f:'Bitter',note:'mirip Caecilia'},
  {f:'Fraunces',note:'cozy'},
  {f:'Nunito',note:'bulat'},
  {f:'DM Serif Display',note:'judul'},
  {f:'Caveat',note:'tulisan tangan'}
];
const PRESETS=[
  {mode:'g',c1:'#141e30',c2:'#35577d',angle:180,ink:'#ffffff'},
  {mode:'g',c1:'#1b2448',c2:'#3a1e14',angle:180,ink:'#f4efe9'},
  {mode:'g',c1:'#ff7e5f',c2:'#feb47b',angle:180,ink:'#ffffff'},
  {mode:'g',c1:'#0f4c81',c2:'#3fb6c8',angle:180,ink:'#ffffff'},
  {mode:'g',c1:'#3b2a22',c2:'#8a5a3c',angle:180,ink:'#f7efe6'},
  {mode:'g',c1:'#8ec5fc',c2:'#e0c3fc',angle:180,ink:'#1d1d2b'},
  {mode:'g',c1:'#f857a6',c2:'#ff5858',angle:180,ink:'#ffffff'},
  {mode:'g',c1:'#471069',c2:'#30c5d2',angle:180,ink:'#ffffff'},
  {mode:'g',c1:'#42047e',c2:'#07f49e',angle:180,ink:'#ffffff'},
  {mode:'s',c1:'#f5f1e8',c2:'#f5f1e8',angle:180,ink:'#222222'},
  {mode:'s',c1:'#d7263d',c2:'#d7263d',angle:180,ink:'#ffffff'},
  {mode:'s',c1:'#6a2c91',c2:'#6a2c91',angle:180,ink:'#ffffff'},
  {mode:'s',c1:'#1f6f5c',c2:'#1f6f5c',angle:180,ink:'#ffffff'},
  {mode:'s',c1:'#111111',c2:'#111111',angle:180,ink:'#ffffff'}
];
const INKS=['#ffffff','#111111','#f5f1e8','#ffd84a','#feb47b','#ff5a4e','#f857a6','#25d366','#3fb6c8','#8ec5fc','#e0c3fc'];
const ALIGN={left:'M4 6h16M4 10h10M4 14h16M4 18h10',center:'M4 6h16M7 10h10M4 14h16M7 18h10',right:'M4 6h16M10 10h10M4 14h16M10 18h10'};
const DEF={text:'Paling anti dengar "sekarang bolanya di kita atau di mereka?"\nKalau memang mau hasilnya, ya ambil bolanya.\n\nTerlalu banyak hal yang tidak perlu dikerjakan, akhirnya malah tidak fokus ke yang penting.\n\nMindset menentukan hasil, jauh sebelum hasilnya kelihatan.',
  runs:null,cap:'',font:'Literata',size:58,lh:1.45,align:'left',bold:false,ital:false,mode:'g',c1:'#141e30',c2:'#35577d',angle:180,ink:'#ffffff'};

const KEY='toolbox.card.v1';
const loadLS=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return {}}};
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};

let S={...DEF},editing=false,panel=null,fitSize=DEF.size,k=.3;
const hist=[];let lastPush=0;
const cv=$('cv'),cx=cv.getContext('2d'),ed=$('ed'),box=$('box'),stage=$('stage'),W=1080,H=1920,P=120;



function set(p){
  const now=Date.now();
  if(now-lastPush>700){hist.push(JSON.stringify(S));if(hist.length>80)hist.shift()}
  lastPush=now;
  Object.assign(S,p);S.updated=Date.now();persist();sync();draw();
  markDirty('card');
}

/* ---------- drawing ---------- */
const fam=()=>`"${S.font}", Georgia, serif`;
const sty=()=>(S.ital?'italic ':'')+(S.bold?'600 ':'400 ');
/* runs: [{t, b?, i?, c?}]; b/i/c only when different from the whole-text style */
const fontOf=(st,size)=>`${(st.i??S.ital)?'italic ':''}${(st.b??S.bold)?600:400} ${size}px ${fam()}`;
function layout(runs,size,max){
  const items=[];
  for(const r of runs){
    const st={b:r.b,i:r.i,c:r.c};
    for(const piece of r.t.split(/(\n| +)/)){
      if(!piece)continue;
      if(piece==='\n')items.push({k:'nl'});
      else if(/^ +$/.test(piece))items.push({k:'sp',parts:[{t:piece,st}]});
      else{const L=items[items.length-1];if(L&&L.k==='w')L.parts.push({t:piece,st});else items.push({k:'w',parts:[{t:piece,st}]})}
    }
  }
  const meas=p=>{cx.font=fontOf(p.st,size);return {...p,w:cx.measureText(p.t).width}};
  const lines=[[]];let cw=0,pend=[];
  for(const it of items){
    if(it.k==='nl'){lines.push([]);cw=0;pend=[];continue}
    const parts=it.parts.map(meas),w=parts.reduce((a,p)=>a+p.w,0);
    if(it.k==='sp'){pend=parts;continue}
    const line=lines[lines.length-1],pw=pend.reduce((a,p)=>a+p.w,0);
    if(line.length&&cw+pw+w>max){lines.push(parts);cw=w}
    else{line.push(...(line.length?pend:[]),...parts);cw+=(line.length>parts.length?pw:0)+w}
    pend=[];
  }
  return lines;
}
const tried=new Set();
function ensure(f){
  if(!document.fonts||tried.has(f))return;
  tried.add(f);document.fonts.load(f).then(()=>draw(),()=>{});
}
function draw(o={}){
  if(S.mode==='g'){
    const a=S.angle*Math.PI/180,vx=Math.sin(a),vy=-Math.cos(a);
    const len=(Math.abs(W*vx)+Math.abs(H*vy))/2;
    const g=cx.createLinearGradient(W/2-vx*len,H/2-vy*len,W/2+vx*len,H/2+vy*len);
    g.addColorStop(0,S.c1);g.addColorStop(1,S.c2);cx.fillStyle=g;
  }else cx.fillStyle=S.c1;
  cx.fillRect(0,0,W,H);

  const empty=!S.text.trim();
  const runs=empty?[{t:o.exp?'':'Ketuk untuk menulis'}]:S.runs;
  let size=S.size,lines,cap,total;
  for(;;){
    lines=layout(runs,size,W-2*P);
    cap=Math.round(size*.6);
    total=lines.length*size*S.lh+(S.cap?cap*2.4:0);
    if(total<=H-2*P-200||size<=22)break;
    size-=2;
  }
  fitSize=size;ensure(fontOf({},size));ensure(fontOf({b:!S.bold},size));
  const x=S.align==='left'?P:S.align==='right'?W-P:W/2;
  cx.textBaseline='middle';
  let y=(H-total)/2+size*S.lh/2;
  if(!editing&&!(empty&&o.exp)){
    cx.globalAlpha=empty?.5:1;cx.textAlign='left';
    for(const l of lines){
      const lw=l.reduce((a,p)=>a+p.w,0);
      let px=S.align==='left'?P:S.align==='right'?W-P-lw:(W-lw)/2;
      for(const p of l){cx.font=fontOf(p.st,size);cx.fillStyle=p.st.c||S.ink;cx.fillText(p.t,px,y);px+=p.w}
      y+=size*S.lh;
    }
    cx.globalAlpha=1;
  }else y+=lines.length*size*S.lh;
  cx.textAlign=S.align;cx.fillStyle=S.ink;
  if(S.cap){
    cx.globalAlpha=.75;cx.font=`400 ${cap}px ${fam()}`;
    cx.fillText(S.cap,x,y-size*S.lh/2+cap*1.6);cx.globalAlpha=1;
  }
  layoutEd();
}

/* ---------- fit card to screen ---------- */
function fit(){
  const r=stage.getBoundingClientRect();
  let h=r.height-20,w=h*9/16;
  if(w>r.width-24){w=r.width-24;h=w*16/9}
  if(w<=0)return;
  box.style.width=w+'px';box.style.height=h+'px';k=w/W;layoutEd();
}
const ro=new ResizeObserver(fit);ro.observe(stage);

/* ---------- in-place text editor ---------- */
function layoutEd(){
  if(!editing)return;
  const s=fitSize*k,max=(H-2*P)*k;
  Object.assign(ed.style,{font:`${sty()}${s}px ${fam()}`,lineHeight:S.lh,left:P*k+'px',width:(W-2*P)*k+'px',maxHeight:max+'px',textAlign:S.align,color:S.ink,caretColor:S.ink});
}
const hex=c=>{const m=c.match(/\d+/g);return m?'#'+m.slice(0,3).map(n=>(+n).toString(16).padStart(2,'0')).join(''):null};
const okC=c=>/^#[0-9a-f]{6}$/i.test(c||'');
function runsToHtml(runs){
  return runs.map(r=>{
    const t=esc(r.t).replace(/\n/g,'<br>'),st=[];
    if(r.b!==undefined)st.push('font-weight:'+(r.b?700:400));
    if(r.i!==undefined)st.push('font-style:'+(r.i?'italic':'normal'));
    if(okC(r.c))st.push('color:'+r.c);
    return st.length?`<span style="${st.join(';')}">${t}</span>`:t;
  }).join('');
}
function parseEd(){
  const baseC=getComputedStyle(ed).color,out=[];let plain='';
  const push=(t,st)=>{plain+=t;const L=out[out.length-1];if(L&&L.b===st.b&&L.i===st.i&&L.c===st.c)L.t+=t;else out.push({t,...st})};
  const stOf=el=>{
    const cs=getComputedStyle(el),b=parseInt(cs.fontWeight)>=600,i=cs.fontStyle!=='normal',st={};
    if(b!==S.bold)st.b=b;if(i!==S.ital)st.i=i;if(cs.color!==baseC)st.c=hex(cs.color);
    return st;
  };
  const walk=n=>{for(const c of n.childNodes){
    if(c.nodeType===3){if(c.data)push(c.data.replace(/\u00a0/g,' '),stOf(c.parentElement))}
    else if(c.nodeName==='BR')push('\n',{});
    else if(c.nodeType===1){if(/^(DIV|P)$/.test(c.nodeName)&&plain&&!plain.endsWith('\n'))push('\n',{});walk(c)}
  }};
  walk(ed);
  while(out.length&&/\n$/.test(out[out.length-1].t)){const L=out[out.length-1];L.t=L.t.replace(/\n+$/,'');plain=plain.replace(/\n+$/,'');if(!L.t)out.pop()}
  return {runs:out.length?out:[{t:''}],text:plain};
}
function startEdit(){
  if(editing)return;
  openPanel(null);editing=true;
  ed.classList.remove('hide');$('done').classList.remove('hide');
  $('fmt').classList.remove('hide');$('bot').classList.add('hide');
  for(const id of ['bInk','bBg'])$(id).classList.add('hide');
  updVs();draw();
  ed.innerHTML=S.text.trim()?runsToHtml(S.runs):'';
  ed.focus();
  try{const r=document.createRange();r.selectNodeContents(ed);r.collapse(false);const sel=getSelection();sel.removeAllRanges();sel.addRange(r)}catch(e){}
  try{document.execCommand('styleWithCSS',false,true)}catch(e){}
}
function endEdit(){
  if(!editing)return;
  editing=false;ed.blur();ed.classList.add('hide');$('done').classList.add('hide');
  $('fmt').classList.add('hide');$('bot').classList.remove('hide');
  for(const id of ['bInk','bBg'])$(id).classList.remove('hide');
  updVs();draw();
}
cv.addEventListener('click',startEdit);
ed.addEventListener('input',()=>{const r=parseEd();set({runs:r.runs,text:r.text})});
ed.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))});
/* format bar: only the selected text changes */
const fmtCmd=(c,v)=>{ed.focus();document.execCommand(c,false,v);const r=parseEd();set({runs:r.runs,text:r.text});fmtState()};
function fmtState(){
  if(!editing)return;
  try{$('fB').setAttribute('aria-pressed',document.queryCommandState('bold'));$('fI').setAttribute('aria-pressed',document.queryCommandState('italic'))}catch(e){}
}
document.addEventListener('selectionchange',fmtState);
$('fmt').addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()});
$('fB').addEventListener('click',()=>fmtCmd('bold'));
$('fI').addEventListener('click',()=>fmtCmd('italic'));
$('clr').addEventListener('click',()=>fmtCmd('removeFormat'));
$('fC').innerHTML=INKS.map(c=>`<button class="dot" data-c="${c}" aria-label="Warnai teks yang diblok ${c}" style="background:${c}"></button>`).join('');
$('fC').addEventListener('click',e=>{const b=e.target.closest('button');if(b)fmtCmd('foreColor',b.dataset.c)});
$('done').addEventListener('click',endEdit);
stage.addEventListener('click',e=>{if(e.target===stage){endEdit();openPanel(null)}});
/* keep the keyboard up when changing size or alignment while typing */
for(const id of ['bAlign','bFont'])$(id).addEventListener('pointerdown',e=>{if(editing)e.preventDefault()});

/* ---------- panels ---------- */
function openPanel(p){
  panel=p&&panel===p?null:p;
  for(const x of ['Font','Ink','Bg']){$('p'+x).classList.toggle('hide',panel!==x);$('b'+x).setAttribute('aria-pressed',panel===x)}
  updVs();
}
const updVs=()=>$('vs').classList.toggle('hide',!(editing||panel==='Font'));
$('bFont').addEventListener('click',()=>openPanel('Font'));
$('bInk').addEventListener('click',()=>openPanel('Ink'));
$('bBg').addEventListener('click',()=>openPanel('Bg'));
$('bAlign').addEventListener('click',()=>{const o=['left','center','right'];set({align:o[(o.indexOf(S.align)+1)%3]})});

const bgCss=p=>p.mode==='g'?`linear-gradient(${p.angle}deg,${p.c1},${p.c2})`:p.c1;
function renderFonts(){
  $('fonts').innerHTML=FONTS.map((f,i)=>`<button class="fo" data-i="${i}" aria-pressed="${f.f===S.font}"><b style="font-family:'${esc(f.f)}',Georgia,serif">Aa</b>${esc(f.label||f.f.replace('DM Serif Display','DM Serif'))}<br>${esc(f.note)}</button>`).join('')
    +`<button class="fo up" id="upF"><b>+</b>Upload<br>font</button>`;
  const cur=FONTS.find(f=>f.f===S.font);
  $('rmFont').classList.toggle('hide',!(cur&&cur.custom));
}
function renderInks(){
  $('inks').innerHTML=INKS.map(c=>`<button class="dot" data-c="${c}" aria-label="Warna ${c}" aria-pressed="${c===S.ink}" style="background:${c}"></button>`).join('')
    +`<label class="dot rainbow" aria-label="Warna lain"><input type="color" id="inkC" value="${esc(S.ink)}"></label>`;
}
function renderPresets(){
  $('presets').innerHTML=PRESETS.map((p,i)=>{
    const on=p.mode===S.mode&&p.c1===S.c1&&(p.mode==='s'||p.c2===S.c2);
    return `<button class="dot" data-i="${i}" aria-label="Latar ${i+1}" aria-pressed="${on}" style="background:${bgCss(p)}"></button>`;
  }).join('');
}
function sync(){
  if($('cap').value!==S.cap)$('cap').value=S.cap;
  $('vs').value=S.size;$('lh').value=S.lh;$('ang').value=S.angle;
  $('c1').value=S.c1;$('c2').value=S.c2;
  $('c1d').style.background=S.c1;$('c2d').style.background=S.c2;
  $('alPath').setAttribute('d',ALIGN[S.align]);
  $('inkBar').style.background=S.ink;
  $('bgDot').style.background=bgCss(S);
  $('bold').setAttribute('aria-pressed',S.bold);$('ital').setAttribute('aria-pressed',S.ital);
  $('mS').setAttribute('aria-pressed',S.mode==='s');$('mG').setAttribute('aria-pressed',S.mode==='g');
  $('c2d').classList.toggle('hide',S.mode==='s');$('angW').classList.toggle('hide',S.mode==='s');
  $('undo').disabled=!hist.length;
  renderFonts();renderInks();renderPresets();
}

$('cap').addEventListener('input',e=>set({cap:e.target.value}));
$('vs').addEventListener('input',e=>set({size:+e.target.value}));
$('lh').addEventListener('input',e=>set({lh:+e.target.value}));
$('ang').addEventListener('input',e=>set({angle:+e.target.value}));
$('c1').addEventListener('input',e=>set({c1:e.target.value}));
$('c2').addEventListener('input',e=>set({c2:e.target.value}));
$('bold').addEventListener('click',()=>set({bold:!S.bold}));
$('ital').addEventListener('click',()=>set({ital:!S.ital}));
$('mS').addEventListener('click',()=>set({mode:'s'}));
$('mG').addEventListener('click',()=>set({mode:'g',c2:S.c2===S.c1?'#35577d':S.c2}));
$('reset').addEventListener('click',()=>{set({...DEF,runs:[{t:DEF.text}]});toast('Kembali ke awal. Bisa diurungkan.')});
$('inks').addEventListener('click',e=>{const b=e.target.closest('button');if(b)set({ink:b.dataset.c})});
$('inks').addEventListener('input',e=>{if(e.target.id==='inkC')set({ink:e.target.value})});
$('presets').addEventListener('click',e=>{const b=e.target.closest('button');if(b)set({...PRESETS[b.dataset.i]})});
$('fonts').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.id==='upF'){$('ff').click();return}
  set({font:FONTS[b.dataset.i].f});
});
$('undo').addEventListener('click',()=>{const p=hist.pop();if(p){S=JSON.parse(p);lastPush=0;persist();if(editing)ed.innerHTML=runsToHtml(S.runs);sync();draw()}});
$('close').addEventListener('click',()=>{endEdit();openPanel(null);location.hash='home'});

/* ---------- own fonts, kept in this browser ---------- */
async function storeFont(name,buf){try{const d=await idb();d.transaction('fonts','readwrite').objectStore('fonts').put({name,buf})}catch(e){}}
async function dropFont(name){try{const d=await idb();d.transaction('fonts','readwrite').objectStore('fonts').delete(name)}catch(e){}}
async function addFace(name,buf){
  const ff=new FontFace(name,buf);await ff.load();document.fonts.add(ff);
  if(!FONTS.some(f=>f.f===name))FONTS.push({f:name,note:'font kamu',custom:true});
}
async function restoreFonts(){
  try{
    const d=await idb();
    const all=await new Promise((res,rej)=>{const q=d.transaction('fonts').objectStore('fonts').getAll();q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});
    for(const x of all){try{await addFace(x.name,x.buf)}catch(e){}}
    renderFonts();draw();
  }catch(e){}
}
$('ff').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  const name=f.name.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ').replace(/["'\\<>]/g,'').trim().slice(0,40)||'Font saya';
  try{const buf=await f.arrayBuffer();await addFace(name,buf);storeFont(name,buf);set({font:name});toast('Font ditambahkan')}
  catch(err){toast('File font tidak bisa dibaca')}
});
$('rmFont').addEventListener('click',()=>{
  const i=FONTS.findIndex(f=>f.f===S.font&&f.custom);if(i<0)return;
  dropFont(FONTS[i].f);FONTS.splice(i,1);set({font:DEF.font});toast('Font dihapus');
});

/* ---------- save and share ---------- */
let blob=null,url=null;
const fname=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return `status-${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.png`};
const pngFile=b=>new File([b],fname(),{type:'image/png'});
/* label the main button for what it can really do here */
{let ok=false;try{ok=!inClaude&&!!navigator.canShare?.({files:[new File([new Uint8Array(8)],'t.png',{type:'image/png'})]})}catch(e){}
 $('sendL').textContent=ok?'Bagikan':'Simpan';
 if(!ok)$('send').querySelector('svg').innerHTML='<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>';}
const canShareFile=b=>{try{return !!navigator.canShare?.({files:[pngFile(b)]})}catch(e){return false}};
function openSheet(b){
  blob=b;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(b);
  $('shImg').src=url;
  const share=canShareFile(b);
  $('shareBtn').classList.toggle('hide',!share);
  $('dlBtn').classList.toggle('hide',inClaude&&!dl);
  $('shTip').textContent=share?'Pilih WhatsApp lalu Status saya, atau simpan dulu ke Galeri.'
    :inClaude?'Bagikan langsung ke WhatsApp hanya bisa di versi aplikasi (PWA). Di sini, simpan gambarnya dulu lalu pasang dari Galeri.'
    :'Simpan gambarnya, lalu pasang di status WhatsApp dari Galeri.';
  $('sheet').classList.remove('hide');$('shClose').focus();
}
async function shareBlob(b){
  try{await navigator.share({files:[pngFile(b)]});return true}
  catch(e){return e.name==='AbortError'}
}
$('send').addEventListener('click',()=>{
  endEdit();openPanel(null);
  draw({exp:true});
  cv.toBlob(async b=>{
    blob=b;
    /* like WhatsApp: one tap opens the share menu straight away */
    if(canShareFile(b)&&await shareBlob(b))return;
    openSheet(b);
  },'image/png');
  draw();
});
$('shareBtn').addEventListener('click',async()=>{if(blob&&!(await shareBlob(blob)))toast('Tidak bisa membagikan')});
$('dlBtn').addEventListener('click',async()=>{
  if(!blob)return;
  if(inClaude){
    if(!dl)return;
    try{await dl.save({filename:fname(),data:blob});toast('Gambar disimpan')}catch(e){toast('Unduhan dibatalkan')}
    return;
  }
  const a=document.createElement('a');a.href=url;a.download=fname();document.body.appendChild(a);a.click();a.remove();toast('Gambar diunduh ke folder Download');
});
const closeSheet=()=>$('sheet').classList.add('hide');
$('shClose').addEventListener('click',closeSheet);
$('sheet').addEventListener('click',e=>{if(e.target.id==='sheet')closeSheet()});

/* sync: the last card and its settings */
SYNC.card={file:'status-card.json',label:'Status card',what:()=>'Kartu terakhir',
  exp:()=>({app:'toolbox-saku-status-card',v:1,S}),
  merge:o=>{
    const r=o&&o.S;
    if(!r||typeof r!=='object'||!((+r.updated||0)>(+S.updated||0)))return 0;
    S={...DEF,...r};if(!Array.isArray(S.runs))S.runs=[{t:String(S.text||'')}];
    persist();sync();draw();return 1;
  }};
