/* Collects news, GitHub Trending and economic figures into data/news.json.
   No API key here: summaries are made in the app, with the key each person saves in Pengaturan.
   Run: npm run news */
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const OUT=fileURLToPath(new URL('../data/news.json',import.meta.url));
const PER_TOPIC=10,PER_SOURCE=3,MAX_AGE_H=72;

const FEEDS=[
  ['AI','TechCrunch','https://techcrunch.com/category/artificial-intelligence/feed/'],
  ['AI','The Verge','https://www.theverge.com/rss/ai-artificial-intelligence/index.xml'],
  ['AI','Ars Technica','https://arstechnica.com/ai/feed/'],
  ['AI','MIT Technology Review','https://www.technologyreview.com/topic/artificial-intelligence/feed'],
  ['AI','OpenAI','https://openai.com/news/rss.xml'],
  ['AI','Hugging Face','https://huggingface.co/blog/feed.xml'],
  ['Ekonomi','BBC','https://feeds.bbci.co.uk/news/business/economy/rss.xml'],
  ['Ekonomi','CNBC','https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258'],
  ['Ekonomi','The Economist','https://www.economist.com/finance-and-economics/rss.xml'],
  ['Ekonomi','Antara','https://www.antaranews.com/rss/ekonomi.xml',true],
  ['Ekonomi','CNBC Indonesia','https://www.cnbcindonesia.com/market/rss',true]
];
/* only used to count how many outlets cover the same story */
const BUZZ={
  AI:['https://news.google.com/rss/search?q=AI+OR+%22artificial+intelligence%22+when:2d&hl=en-US&gl=US&ceid=US:en'],
  Ekonomi:['https://news.google.com/rss/search?q=inflation+OR+%22interest+rates%22+OR+economy+when:2d&hl=en-US&gl=US&ceid=US:en',
    'https://news.google.com/rss/search?q=ekonomi+OR+inflasi+OR+rupiah+when:2d&hl=id&gl=ID&ceid=ID:id']
};
/* the general Indonesian feeds also carry company and lifestyle news; keep the macro stories */
const MACRO=/\b(inflasi|deflasi|suku bunga|bi[- ]rate|bank indonesia|rupiah|kurs|dolar|ekonomi|pdb|apbn|fiskal|moneter|ekspor|impor|neraca|defisit|surplus|utang|pajak|tarif|the fed|resesi|cadangan devisa|daya beli|umr|ump|subsidi|harga (minyak|emas|pangan|bbm)|ihsg|investasi|kemiskinan|pengangguran)\b/i;

const ENT={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',ndash:'–',mdash:'—',hellip:'…'};
const decode=s=>s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi,(m,e)=>{
  if(e[0]!=='#')return ENT[e]??m;
  const n=/^#x/i.test(e)?parseInt(e.slice(2),16):+e.slice(1);
  return n>0&&n<=0x10ffff?String.fromCodePoint(n):''});
const text=s=>decode(decode(String(s||'').replace(/<!\[CDATA\[|\]\]>/g,'').replace(/<[^>]+>/g,' ')).replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
const cut=(s,n)=>s.length<=n?s:s.slice(0,n).replace(/\s+\S*$/,'')+'…';
const tag=(x,t)=>(x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`))||[])[1]||'';
const id=u=>createHash('sha1').update(u).digest('hex').slice(0,12);
const safeUrl=u=>{try{const x=new URL(u);return x.protocol==='https:'?x.href:null}catch{return null}};

async function get(url){
  const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (compatible; feed-reader)'},signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw new Error(`HTTP ${r.status}`);
  return r.text();
}
function parseFeed(xml){
  return (xml.match(/<(item|entry)[ >][\s\S]*?<\/\1>/g)||[]).map(x=>({
    title:text(tag(x,'title')),
    url:safeUrl(text(tag(x,'link'))||decode((x.match(/<link[^>]*href="([^"]+)"/)||[])[1]||'')),
    snip:cut(text(tag(x,'description')||tag(x,'summary')),260),
    at:Date.parse(text(tag(x,'pubDate')||tag(x,'published')||tag(x,'updated'))),
    outlet:text(tag(x,'source')),
    img:safeUrl(decode((x.match(/<(?:media:content|media:thumbnail|enclosure)[^>]*url="([^"]+)"/)||x.match(/<img[^>]*src="([^"]+)"/)||[])[1]||''))
  })).filter(x=>x.title&&x.url&&x.at);
}

const STOP=new Set('the and for with from that this are was has have will its his her their you your how why what who when says said after over into than more about new could can not but out now yang dan untuk dari dengan ini itu pada akan tidak juga jadi saat bisa hingga oleh dalam lebih sudah atau para naik turun artificial intelligence'.split(' '));
const words=t=>new Set((t.toLowerCase().match(/[\p{L}\d.%]+/gu)||[]).map(w=>w.replace(/^\.+|\.+$/g,'')).filter(w=>w.length>2&&!STOP.has(w)));
const same=(a,b)=>{let n=0;for(const w of a)if(b.has(w))n++;return n>=3&&n/Math.min(a.size,b.size)>=.4};

async function news(topic,errors){
  const all=[];
  await Promise.all(FEEDS.filter(f=>f[0]===topic).map(async([,src,url,filter])=>{
    try{
      const got=parseFeed(await get(url));
      if(!got.length)throw new Error('feed kosong');
      all.push(...got.filter(x=>!filter||MACRO.test(x.title+' '+x.snip)).map(x=>({...x,src})));
    }catch(e){errors.push(`${src}: ${e.message}`)}
  }));
  const buzz=[];
  await Promise.all(BUZZ[topic].map(async u=>{try{for(const x of parseFeed(await get(u)))buzz.push({src:x.outlet||x.title.split(' - ').pop(),w:words(x.title.replace(/ - [^-]+$/,''))})}catch(e){errors.push(`Google News: ${e.message}`)}}));
  let hn=[];
  if(topic==='AI')try{hn=JSON.parse(await get('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=60')).hits.map(h=>({w:words(h.title||''),url:h.url,p:h.points||0}))}catch(e){errors.push(`Hacker News: ${e.message}`)}
  const now=Date.now(),cand=all.filter(x=>x.at<=now+36e5&&now-x.at<MAX_AGE_H*36e5).map(x=>({...x,w:words(x.title)}));
  for(const x of cand){
    const who=new Set([x.src]);
    for(const y of [...cand,...buzz])if(!who.has(y.src)&&same(x.w,y.w))who.add(y.src);
    const h=hn.find(h=>h.url===x.url||same(x.w,h.w));
    x.hot=who.size;x.score=3*(who.size-1)+Math.min(6,(h?.p||0)/80)-(now-x.at)/36e5/12;
  }
  cand.sort((a,b)=>b.score-a.score);
  const out=[],n={};
  for(const x of cand){
    if(out.length>=PER_TOPIC)break;
    if((n[x.src]||0)>=PER_SOURCE||out.some(y=>y.url===x.url||same(x.w,y.w)))continue;
    n[x.src]=(n[x.src]||0)+1;out.push(x);
  }
  return Promise.all(out.map(async x=>({id:id(x.url),topic,title:x.title,src:x.src,url:x.url,at:x.at,hot:x.hot,snip:x.snip,img:await picture(x)})));
}

/* the page's own share picture is bigger than the one in the feed */
async function picture(x){
  try{
    const m=(await get(x.url)).match(/<meta[^>]+(?:property|name)="(?:og:image|twitter:image)"[^>]*>/);
    return safeUrl(decode((m?.[0].match(/content="([^"]+)"/)||[])[1]||''))||x.img;
  }catch{return x.img}
}

async function trending(since){
  const list=(await get(`https://github.com/trending?since=${since}`)).split('<article').slice(1).map(a=>{
    const name=(a.match(/<h2[\s\S]*?href="\/([\w.-]+\/[\w.-]+)"/)||[])[1];
    return name&&{name,url:`https://github.com/${name}`,desc:cut(text(tag(a,'p')),220),
      lang:text((a.match(/itemprop="programmingLanguage">([^<]*)/)||[])[1]),
      stars:+((a.match(/([\d,]+)\s+stars?\s+(?:today|this week|this month)/)||[])[1]||'0').replace(/,/g,'')};
  }).filter(Boolean);
  if(!list.length)throw new Error('halaman berubah, repo tidak terbaca');
  return list.sort((a,b)=>b.stars-a.stars).slice(0,10);
}

/* hidden gems: repos that Hacker News readers liked in the last 90 days but that still have few stars.
   Both sources are open and need no key. A pool of up to 30 is split over the days, 10 a day. */
async function gems(){
  const now=Date.now(),by=new Map();
  for(const page of [0,1,2]){
    const h=JSON.parse(await get(`https://hn.algolia.com/api/v1/search?tags=story&query=github.com&restrictSearchableAttributes=url&numericFilters=points>=50,created_at_i>${Math.floor(now/1e3)-90*86400}&hitsPerPage=100&page=${page}`));
    for(const x of h.hits){const n=(String(x.url||'').match(/^https?:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?(?:[?#].*)?$/)||[])[1];
      if(n&&!((by.get(n.toLowerCase())||{}).hn>=x.points))by.set(n.toLowerCase(),{n,hn:+x.points||0,hnId:+x.objectID||0})}
    if(page+1>=h.nbPages)break;
  }
  /* GitHub answers several repos in one search; without a key it allows about 10 searches a minute */
  const qs=[];for(const x of [...by.values()].sort((a,b)=>b.hn-a.hn).slice(10,75)){const a='repo:'+x.n,q=qs.at(-1);if(q&&(q+' '+a).length<=240)qs[qs.length-1]=q+' '+a;else qs.push(a)}
  const found=[];
  for(const [i,q] of qs.slice(0,8).entries()){
    if(i)await new Promise(z=>setTimeout(z,6500));
    try{found.push(...JSON.parse(await get('https://api.github.com/search/repositories?per_page=50&q='+encodeURIComponent(q))).items)}catch{}
  }
  const pool=found.map(g=>({g,h:by.get(g.full_name.toLowerCase())})).filter(({g,h})=>h&&g.stargazers_count>=50&&g.stargazers_count<=3000&&g.description&&g.license&&!g.fork&&!g.archived
      &&now-Date.parse(g.pushed_at)<60*864e5&&!/exploit|jailbreak|crack|cheat|malware|bypass/i.test(g.full_name+' '+g.description))
    .sort((a,b)=>b.h.hn/Math.sqrt(b.g.stargazers_count)-a.h.hn/Math.sqrt(a.g.stargazers_count)).slice(0,30)
    .map(({g,h})=>({name:g.full_name,url:`https://github.com/${g.full_name}`,desc:cut(text(g.description),220),lang:text(g.language),stars:g.stargazers_count,hn:h.hn,hnId:h.hnId}));
  const k=Math.max(1,Math.floor(pool.length/10)),day=Math.floor(now/864e5)%k;
  return pool.filter((x,i)=>i%k===day).slice(0,10);
}

const rows=h=>(h.match(/<tr[\s\S]*?<\/tr>/g)||[]).map(text);
const num=s=>parseFloat(s.replace(/\./g,'').replace(',','.'));
const INDI={
  bi:async()=>{const m=rows(await get('https://www.bi.go.id/id/statistik/indikator/bi-rate.aspx')).map(r=>r.match(/^\d+ (\d+ \p{L}+ \d{4}) ([\d,]+) ?%/u)).filter(Boolean);return {v:num(m[0][2]),prev:num(m[1][2]),date:m[0][1]}},
  inf:async()=>{const m=rows(await get('https://www.bi.go.id/id/statistik/indikator/data-inflasi.aspx')).map(r=>r.match(/^(\p{L}+ \d{4}) (-?[\d,]+) ?%/u)).filter(Boolean);return {v:num(m[0][2]),prev:num(m[1][2]),date:m[0][1]}},
  fx:async()=>{const d=new Date(Date.now()-12*864e5).toISOString().slice(0,10),r=Object.entries(JSON.parse(await get(`https://api.frankfurter.dev/v1/${d}..?base=USD&symbols=IDR`)).rates).sort();const [a,b]=r.slice(-2);
    return {v:b[1].IDR,prev:a[1].IDR,date:new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(b[0]))}}
};

/* ---------- run ---------- */
export async function run(){
  let old=null;try{old=JSON.parse(await readFile(OUT,'utf8'))}catch{}
  const errors=[],d={at:Date.now(),topics:{},repos:{},indi:{},sources:FEEDS.map(([topic,name])=>({topic,name}))};
  let ok=0;
  const part=async(box,key,label,f)=>{try{const v=await f();if(Array.isArray(v)&&!v.length)throw new Error('tidak ada hasil');d[box][key]=v;ok++}catch(e){errors.push(`${label}: ${e.message}`);if(old?.[box]?.[key])d[box][key]=old[box][key]}};
  await Promise.all([
    ...['AI','Ekonomi'].map(t=>part('topics',t,t,()=>news(t,errors))),
    ...[['Harian','daily'],['Mingguan','weekly'],['Bulanan','monthly']].map(([k,s])=>part('repos',k,`GitHub ${k}`,()=>trending(s))),
    part('repos','Hidden gem','GitHub Hidden gem',gems),
    ...Object.entries(INDI).map(([k,f])=>part('indi',k,`Angka ${k}`,f))
  ]);
  if(d.repos['Hidden gem']){const hot=new Set(['Harian','Mingguan','Bulanan'].flatMap(k=>(d.repos[k]||[]).map(x=>x.name)));d.repos['Hidden gem']=d.repos['Hidden gem'].filter(x=>!hot.has(x.name))}
  if(!d.topics.AI&&!d.topics.Ekonomi||!ok)throw new Error('Semua sumber gagal: '+errors.join('; '));
  await mkdir(new URL('../data/',import.meta.url),{recursive:true});
  await writeFile(OUT+'.tmp',JSON.stringify(d));await rename(OUT+'.tmp',OUT);
  const items=Object.values(d.topics).flat();
  console.log(`Berita: ${items.length} artikel, ${Object.values(d.repos).flat().length} repo.`);
  for(const e of errors)console.log('  ! '+e);
}
if(process.argv[1]===fileURLToPath(import.meta.url))run().catch(e=>{console.error(e.message);process.exit(1)});
