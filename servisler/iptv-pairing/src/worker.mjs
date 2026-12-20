import { DurableObject } from 'cloudflare:workers';
import qrcode from 'qrcode-generator';
import { phonePage } from './phone.mjs';

const TTL=300000,MAX_FILE=10*1048576,CHUNK=64*1024;
const encoder=new TextEncoder();
const fail=(status,code)=>Object.assign(new Error(code),{status,code});
function json(value,status=200){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8'}});}
function token(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');}
async function digest(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))),n=>n.toString(16).padStart(2,'0')).join('');}
async function bounded(request,max){
  if(Number(request.headers.get('Content-Length'))>max)throw fail(413,'size');
  const reader=request.body?.getReader();if(!reader)return new Uint8Array();let size=0,parts=[];
  try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw fail(413,'size');}parts.push(value);}}finally{reader.releaseLock();}
  const result=new Uint8Array(size);let offset=0;for(const part of parts){result.set(part,offset);offset+=part.length;}return result;
}
async function small(request){try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bounded(request,4096)));}catch(e){if(e.status)throw e;throw fail(400,'format');}}
function cleanName(value){const name=String(value||'').replace(/[\x00-\x1f\x7f]/g,' ').trim();if(!name||name.length>100)throw fail(400,'name');return name;}
function playlistURL(value){if(typeof value!=='string'||value.length>2048)throw fail(400,'url');let u;try{u=new URL(value.trim());}catch{throw fail(400,'url');}if(!/^https?:$/.test(u.protocol)||!u.hostname||u.hash)throw fail(400,'url');return u.href;}
function headers(response){
  const h=new Headers(response.headers);h.set('Cache-Control','no-store, private');h.set('Pragma','no-cache');h.set('Referrer-Policy','no-referrer');h.set('X-Content-Type-Options','nosniff');h.set('Access-Control-Allow-Origin','*');h.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');h.set('Access-Control-Allow-Headers','Content-Type');h.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');return new Response(response.body,{status:response.status,headers:h});
}

export class PairingSession extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.ctx=ctx;this.sql=ctx.storage.sql;this.schema();}
  schema(){this.sql.exec('CREATE TABLE IF NOT EXISTS session (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');this.sql.exec('CREATE TABLE IF NOT EXISTS chunks (id INTEGER PRIMARY KEY, value BLOB NOT NULL)');}
  read(){return JSON.parse(this.sql.exec('SELECT value FROM session WHERE id=1').toArray()[0]?.value||'null');}
  save(value){this.sql.exec('INSERT OR REPLACE INTO session VALUES (1,?)',JSON.stringify(value));}
  clear(state){this.ctx.storage.transactionSync(()=>{this.sql.exec('DELETE FROM chunks');this.sql.exec('DELETE FROM session');if(state)this.save(state);});}
  async alarm(){this.schema();const state=this.read();if(state&&state.expires>Date.now()){await this.ctx.storage.setAlarm(state.expires);return;}await this.ctx.storage.deleteAll();}
  async fetch(request){try{
    this.schema();
    const path=new URL(request.url).pathname;
    if(path==='/limit'){
      const {max}=await small(request),now=Date.now();let allowed=false;
      this.ctx.storage.transactionSync(()=>{const old=this.read(),state=old&&old.expires>now?old:{count:0,expires:now+60000};if(state.count<max){state.count++;allowed=true;}this.save(state);});await this.ctx.storage.setAlarm(Date.now()+120000);return json({allowed});
    }
    if(path==='/create'){
      const body=await small(request),now=Date.now();let conflict=false;
      this.ctx.storage.transactionSync(()=>{const old=this.read();if(old&&old.expires>now){conflict=true;return;}this.sql.exec('DELETE FROM chunks');this.sql.exec('DELETE FROM session');this.save({hash:body.hash,expires:now+TTL,state:'waiting'});});if(conflict)return json({error:'busy'},409);await this.ctx.storage.setAlarm(now+TTL);return json({expiresAt:now+TTL});
    }
    let state=this.read();if(!state||state.expires<=Date.now()){this.clear();return json({error:'expired'},410);}
    if(path==='/available')return json({available:state.state==='waiting'},state.state==='waiting'?200:409);
    if(path==='/offer'){
      if(state.state!=='waiting')throw fail(409,'already-sent');
      const kind=request.headers.get('X-Kind'),name=cleanName(decodeURIComponent(request.headers.get('X-Name')||'')),body=await bounded(request,MAX_FILE),now=Date.now();
      if(kind!=='url'&&kind!=='file')throw fail(400,'format');
      this.ctx.storage.transactionSync(()=>{state=this.read();if(!state||state.expires<=now)throw fail(410,'expired');if(state.state!=='waiting')throw fail(409,'already-sent');this.sql.exec('DELETE FROM chunks');for(let i=0;i<body.length;i+=CHUNK)this.sql.exec('INSERT INTO chunks VALUES (?,?)',i/CHUNK,body.slice(i,i+CHUNK));this.save({...state,state:'offered',name,kind,size:body.length});});return json({status:'offered'});
    }
    const body=await small(request);if(typeof body.token!=='string'||body.token.length!==64)throw fail(403,'denied');const tokenHash=await digest(body.token);
    // Expiry and completion may change while hashing; re-read before returning any data.
    state=this.read();if(!state||state.expires<=Date.now()||!state.hash)throw fail(410,'expired');if(tokenHash!==state.hash)throw fail(403,'denied');
    if(path==='/status')return json({state:state.state,expiresAt:state.expires,remainingSeconds:Math.max(0,Math.floor((state.expires-Date.now())/1000)),offer:state.state==='offered'?{name:state.name,kind:state.kind,size:state.size}:null});
    if(path==='/payload'){
      if(state.state!=='offered')throw fail(409,'not-ready');
      const chunks=this.sql.exec('SELECT value FROM chunks ORDER BY id').toArray(),parts=chunks.map(r=>r.value);
      return new Response(new Blob(parts),{headers:{'Content-Type':state.kind==='url'?'application/json; charset=utf-8':'application/octet-stream','Content-Length':String(state.size)}});
    }
    if(path==='/complete'||path==='/cancel'){this.clear({state:'closed',expires:state.expires});return json({status:'closed'});}
    throw fail(404,'not-found');
  }catch(e){return json({error:e.code||'unavailable'},e.status||503);}}
}

function room(env,name){return env.SESSIONS.get(env.SESSIONS.idFromName(name));}
async function rate(request,env,kind,max){const ip=request.headers.get('CF-Connecting-IP')||'local';const id=await digest(kind+':'+ip);const response=await room(env,'rate:'+id).fetch('https://internal/limit',{method:'POST',body:JSON.stringify({max})});if(!(await response.json()).allowed)throw fail(429,'rate');}
export default {async fetch(request,env){try{
  const url=new URL(request.url),origin=request.headers.get('Origin');
  if(origin&&origin!=='null'&&origin!==url.origin)throw fail(403,'origin');
  if(request.method==='OPTIONS')return headers(new Response(null,{status:204}));
  if(request.method==='GET'&&url.pathname==='/'){
    const response=new Response(phonePage,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"}});return headers(response);
  }
  if(request.method==='GET'&&url.pathname==='/phone.js')return headers(new Response(phoneScript,{headers:{'Content-Type':'application/javascript; charset=utf-8'}}));
  if(request.method==='GET'&&url.pathname==='/phone.css')return headers(new Response(phoneStyle,{headers:{'Content-Type':'text/css; charset=utf-8'}}));
  if(request.method==='GET'&&url.pathname==='/health')return headers(json({service:'film-merkezi-iptv-pairing',protocol:1}));
  if(request.method==='GET'&&url.pathname==='/qr'){
    const code=url.searchParams.get('code');if(!/^\d{6}$/.test(code||''))throw fail(400,'code');const qr=qrcode(0,'M');qr.addData(url.origin+'/#'+code);qr.make();return headers(new Response(qr.createSvgTag({cellSize:6,margin:24,scalable:true}),{headers:{'Content-Type':'image/svg+xml; charset=utf-8'}}));
  }
  if(request.method!=='POST')throw fail(404,'not-found');
  if(url.pathname==='/api/sessions'){
    await bounded(request,512);await rate(request,env,'create',4);
    for(let tries=0;tries<8;tries++){const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0'),tvToken=token(),response=await room(env,'session:'+code).fetch('https://internal/create',{method:'POST',body:JSON.stringify({hash:await digest(tvToken)})});if(response.status===409)continue;if(!response.ok)throw fail(503,'unavailable');const result=await response.json();return headers(json({protocol:1,code,token:tvToken,expiresAt:result.expiresAt,expiresIn:300,phoneUrl:url.origin+'/#'+code,qrUrl:url.origin+'/qr?code='+code},201));}throw fail(503,'busy');
  }
  const match=/^\/api\/sessions\/(\d{6})\/(status|payload|complete|cancel|offer)$/.exec(url.pathname);if(!match)throw fail(404,'not-found');
  const session=room(env,'session:'+match[1]);
  if(match[2]==='offer'){
    await rate(request,env,'offer',8);const open=await session.fetch('https://internal/available');if(!open.ok)return headers(open);
    const type=request.headers.get('Content-Type')||'';let payload,name,kind;
    if(type.startsWith('multipart/form-data')){
      const raw=await bounded(request,MAX_FILE+32768),form=await new Request('https://internal/',{method:'POST',headers:{'Content-Type':type},body:raw}).formData(),file=form.get('file');name=cleanName(form.get('name'));kind='file';
      if(!(file instanceof File)||!file.size||file.size>MAX_FILE||!/\.m3u8?$/i.test(file.name))throw fail(file?.size>MAX_FILE?413:400,'file');payload=new Uint8Array(await file.arrayBuffer());const head=new TextDecoder().decode(payload.slice(0,64)).replace(/^\uFEFF/,'').trimStart();if(!/^#EXTM3U(?:\s|$)/.test(head))throw fail(400,'format');
    }else if(type.startsWith('application/json')){const data=await small(request);name=cleanName(data.name);kind='url';payload=encoder.encode(JSON.stringify({url:playlistURL(data.url)}));}else throw fail(400,'format');
    return headers(await session.fetch('https://internal/offer',{method:'POST',headers:{'X-Kind':kind,'X-Name':encodeURIComponent(name)},body:payload}));
  }
  const body=await bounded(request,4096);return headers(await session.fetch('https://internal/'+match[2],{method:'POST',body}));
}catch(e){return headers(json({error:e.code||'unavailable'},e.status||503));}}};

import { phoneScript,phoneStyle } from './phone.mjs';
