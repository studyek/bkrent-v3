import {createServer} from 'node:http';
import {readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import {networkInterfaces} from 'node:os';
import {app} from '../src/server.mjs';
const state=new URL('../.data/',import.meta.url);
mkdirSync(state,{recursive:true});
const db=new DatabaseSync(new URL('bkrent.sqlite',state));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='rooms'").get()){
  db.exec('BEGIN');
  try{db.exec(readFileSync(new URL('../drizzle/0000_bkrent.sql',import.meta.url),'utf8'));db.exec('COMMIT');}
  catch(e){db.exec('ROLLBACK');throw e;}
}
const DB={prepare(sql){const s=db.prepare(sql);return {bind(...a){return {first:async()=>s.get(...a),all:async()=>({results:s.all(...a)}),run:async()=>s.run(...a)};}};}};
const folder=new URL('../public/',import.meta.url);
const assets=Object.fromEntries(readdirSync(folder).map(name=>[name,readFileSync(new URL(name,folder),name.endsWith('.png')?'base64':'utf8')]));
const handler=app(assets);
const flag=name=>{const i=process.argv.indexOf(name);return i===-1?undefined:process.argv[i+1];};
const port=Number(flag('--port')||process.env.PORT||8787);
const host=flag('--host')||'0.0.0.0';
createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://'+req.headers.host);
    const init={method:req.method,headers:req.headers};
    if(!['GET','HEAD'].includes(req.method)){init.body=Readable.toWeb(req);init.duplex='half';}
    const response=await handler.fetch(new Request(url,init),{DB});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if(response.body) Readable.fromWeb(response.body).pipe(res); else res.end();
  } catch { if(!res.headersSent)res.writeHead(500);res.end(); }
}).listen(port,host,()=>{
  console.log('Máy tính: http://localhost:'+port+'/quay');
  let interfaces={};
  try{interfaces=networkInterfaces();}catch{}
  for(const entries of Object.values(interfaces))for(const entry of entries??[]){
    if(entry.family==='IPv4'&&!entry.internal) console.log('Cùng Wi-Fi: http://'+entry.address+':'+port+'/quay');
  }
});
