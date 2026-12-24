/* Local server, this computer only. Refreshes the news at start and every morning after 06.00. Run: npm start */
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {extname} from 'node:path';
import {run} from './fetch-news.mjs';

const ROOT=new URL('../',import.meta.url),PORT=+process.env.PORT||8080;
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};
/* only the app itself is served, never .env, scripts or .git */
const ALLOWED=/^\/(index\.html|manifest\.webmanifest|sw\.js|(assets|data)\/[\w-]+(\/[\w-]+)*\.\w+)$/;
createServer(async(q,s)=>{
  let p=q.url.split('?')[0];if(p==='/')p='/index.html';
  try{
    if(!ALLOWED.test(p))throw 0;
    const b=await readFile(fileURLToPath(new URL('.'+p,ROOT)));
    s.writeHead(200,{'Content-Type':TYPES[extname(p)]||'application/octet-stream','Cache-Control':'no-cache'}).end(b);
  }catch{s.writeHead(404).end('Tidak ditemukan')}
}).listen(PORT,'127.0.0.1',()=>console.log(`Toolbox: http://localhost:${PORT}`));

const mtime=f=>stat(new URL(f,ROOT)).then(x=>x.mtimeMs,()=>0);
let busy=false,tried=0;
async function refresh(){
  if(busy)return;busy=true;
  try{
    const last=await mtime('data/news.json');
    const six=new Date();six.setHours(6,0,0,0);if(Date.now()<six)six.setDate(six.getDate()-1);
    /* due: a new morning. After a failure wait 15 minutes. */
    if(last<+six&&Date.now()-tried>15*60e3){tried=Date.now();await run()}
  }catch(e){console.error(e.message)}finally{busy=false}
}
refresh();setInterval(refresh,60e3);
