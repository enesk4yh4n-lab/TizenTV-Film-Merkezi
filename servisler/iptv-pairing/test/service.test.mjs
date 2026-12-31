import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import esbuild from 'esbuild';
const {outputFiles}=await esbuild.build({entryPoints:[fileURLToPath(new URL('../src/worker.mjs',import.meta.url))],bundle:true,format:'esm',external:['cloudflare:workers'],write:false});
const script=outputFiles[0].text;
function instance(text=script){return new Miniflare(convertV4MiniflareOptions({modules:true,script:text,compatibilityDate:'2026-11-04',durableObjects:{SESSIONS:{className:'PairingSession',useSQLite:true}}}));}
const mf=instance();after(()=>mf.dispose());let sequence=0;
const fetch=(path,body,ip,method='POST')=>mf.dispatchFetch('https://pair.example'+path,{method,headers:{'CF-Connecting-IP':ip||'192.0.2.'+(++sequence),'Content-Type':'application/json'},body:body===undefined?'{}':JSON.stringify(body)});
async function upload(s,form,ip='192.0.2.100'){const r=new Request('https://pair.example/api/sessions/'+s.code+'/offer',{method:'POST',body:form});return mf.dispatchFetch(r.url,{method:'POST',headers:{...Object.fromEntries(r.headers),'CF-Connecting-IP':ip},body:new Uint8Array(await r.arrayBuffer())});}
async function create(){const response=await fetch('/api/sessions');assert.equal(response.status,201,await response.clone().text());return response.json();}
const action=(s,name,body={})=>fetch('/api/sessions/'+s.code+'/'+name,{token:s.token,...body});
async function chunkSession(size=1048576,modern=true){const r=await fetch('/api/sessions',modern?{transfer:2}:{}),s=await r.json();assert.equal(r.status,201);const begin=await fetch('/api/sessions/'+s.code+'/upload-start',{name:'Chunked playlist',filename:'playlist.m3u',size});return {s,begin,upload:await begin.json()};}
function chunk(s,upload,offset,bytes){return mf.dispatchFetch('https://pair.example/api/sessions/'+s.code+'/upload-chunk?offset='+offset,{method:'POST',headers:{'X-Upload-Token':upload.uploadToken,'Content-Type':'application/octet-stream'},body:bytes});}
test('64 MiB uploads/downloads in 1 MiB parts; duplicate retries are idempotent and missing/extra ranges reject',async()=>{
 const size=64*1048576,{s,begin,upload}=await chunkSession(size);assert.equal(begin.status,200);assert.equal(s.maxFile,size);assert.equal(upload.chunkBytes,1048576);
 const sample=index=>{const bytes=new Uint8Array(upload.chunkBytes);bytes.fill(32);if(index===0)bytes.set(new TextEncoder().encode('#EXTM3U\n#EXTINF:-1,File\nhttps://example.com/a.m3u8\n'));return bytes;};
 assert.equal((await chunk(s,upload,upload.chunkBytes,sample(1))).status,409);
 assert.equal((await chunk(s,{uploadToken:'0'.repeat(64)},0,sample(0))).status,403);
 for(let i=0;i<64;i++){const r=await chunk(s,upload,i*upload.chunkBytes,sample(i));assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).received,(i+1)*upload.chunkBytes);if(i===0||i===63)assert.equal((await chunk(s,upload,i*upload.chunkBytes,sample(i))).status,200);if(i===0)assert.equal((await (await action(s,'status')).json()).state,'waiting');}
 assert.equal((await action(s,'status')).status,200);assert.equal((await action(s,'payload')).status,413);
 for(let i=0;i<64;i++){const r=await action(s,'payload',{offset:i*upload.chunkBytes,length:upload.chunkBytes});assert.equal(r.status,200);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),sample(i));}
 assert.equal((await action(s,'payload',{offset:size,length:1})).status,400);assert.equal((await action(s,'payload',{offset:0,length:2*upload.chunkBytes})).status,400);
 await action(s,'complete');assert.equal((await action(s,'status')).status,410);
});
test('partial upload cancels, refuses stale chunks and can restart on the same TV code',async()=>{
 const {s,upload}=await chunkSession(2*1048576),bytes=new Uint8Array(1048576);bytes.set(new TextEncoder().encode('#EXTM3U\n'));assert.equal((await chunk(s,upload,0,bytes)).status,200);
 const r=await mf.dispatchFetch('https://pair.example/api/sessions/'+s.code+'/upload-cancel',{method:'POST',headers:{'X-Upload-Token':upload.uploadToken},body:''});assert.equal(r.status,200);assert.equal((await chunk(s,upload,1048576,bytes)).status,403);assert.equal((await (await action(s,'status')).json()).state,'waiting');
 const restart=await fetch('/api/sessions/'+s.code+'/upload-start',{name:'Again',filename:'again.m3u',size:1048576});assert.equal(restart.status,200);await action(s,'cancel');
});
test('old TV stays at 10 MiB and new sessions reject above 64 MiB before accepting bytes',async()=>{
 let result=await chunkSession(10*1048576+1,false);assert.equal(result.begin.status,413);assert.equal(result.upload.error,'tv-limit');await action(result.s,'cancel');
 result=await chunkSession(64*1048576+1);assert.equal(result.begin.status,413);assert.equal(result.upload.error,'size');await action(result.s,'cancel');
});
test('session, QR and phone page contain no TV token; metadata does not reveal URL before approval',async()=>{
 const s=await create();assert.match(s.code,/^\d{6}$/);assert.equal(s.token.length,64);assert(s.expiresAt>Date.now()+290000);assert(!s.phoneUrl.includes(s.token));
 const qr=await mf.dispatchFetch(s.qrUrl);assert.equal(qr.status,200);assert.match(qr.headers.get('content-type'),/svg/);assert(!(await qr.text()).includes(s.token));
 const page=await mf.dispatchFetch('https://pair.example/');assert.equal(page.status,200);assert(page.headers.get('content-security-policy').includes("frame-ancestors 'none'"));
 const offered=await fetch('/api/sessions/'+s.code+'/offer',{name:'My playlist',url:'https://example.com/get.php?username=private&password=secret'});assert.equal(offered.status,200);
 const status=await action(s,'status'),text=await status.text();assert(!text.includes('secret'));assert.equal(JSON.parse(text).offer.name,'My playlist');
 const denied=await fetch('/api/sessions/'+s.code+'/payload',{token:'0'.repeat(64)});assert.equal(denied.status,403);
 const received=await action(s,'payload');assert((await received.json()).url.includes('password=secret'));
 assert.equal((await action(s,'complete')).status,200);assert.equal((await action(s,'payload')).status,410);assert.equal((await fetch('/api/sessions/'+s.code+'/offer',{name:'Second',url:'https://example.com/a'})).status,409);
});
test('10 MiB M3U file is transferred byte for byte and removed on cancellation',async()=>{
 const s=await create(),bytes=new Uint8Array(10*1048576);bytes.fill(32);bytes.set(new TextEncoder().encode('#EXTM3U\n#EXTINF:0 type="video",Film\nhttps://example.com/a.m3u8\n'));
 const form=new FormData();form.set('name','Türkçe dosya');form.set('file',new File([bytes],'list.m3u'));const offered=await upload(s,form);assert.equal(offered.status,200,await offered.clone().text());
 const received=await action(s,'payload');assert.equal(Number(received.headers.get('content-length')),bytes.length);assert.deepEqual(new Uint8Array(await received.arrayBuffer()),bytes);await action(s,'cancel');assert.equal((await action(s,'status')).status,410);
});
test('invalid input, oversized body, unknown code and cross-origin submissions are rejected',async()=>{
 const s=await create();for(const url of ['javascript:alert(1)','file:///private.m3u','https://example.com/a#token'])assert.equal((await fetch('/api/sessions/'+s.code+'/offer',{name:'x',url})).status,400);
 const form=new FormData();form.set('name','Fake');form.set('file',new File(['<html>not a playlist</html>'],'fake.m3u'));assert.equal((await upload(s,form,'192.0.2.101')).status,400);
 const large=new FormData();large.set('name','Large');large.set('file',new File([new Uint8Array(10*1048576+1)],'large.m3u'));assert.equal((await upload(s,large,'192.0.2.102')).status,413);
 assert.equal((await fetch('/api/sessions/000000/status',{token:'0'.repeat(64)})).status,410);
 const bad=await mf.dispatchFetch('https://pair.example/api/sessions',{method:'POST',headers:{Origin:'https://attacker.example'},body:'{}'});assert.equal(bad.status,403);
 assert.equal((await mf.dispatchFetch('https://pair.example/anything')).status,404);
});
test('only one concurrent offer wins; payload is retryable until completion',async()=>{
 const s=await create(),url='/api/sessions/'+s.code+'/offer';const results=await Promise.all([fetch(url,{name:'One',url:'https://example.com/one'}),fetch(url,{name:'Two',url:'https://example.com/two'})]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.deepEqual(await (await action(s,'payload')).json(),await (await action(s,'payload')).json());await action(s,'complete');
});
test('rate limiting is bounded and a null TV origin is supported',async()=>{
 for(let i=0;i<4;i++)assert.equal((await fetch('/api/sessions',{},'198.51.100.9')).status,201);assert.equal((await fetch('/api/sessions',{},'198.51.100.9')).status,429);
 const response=await mf.dispatchFetch('https://pair.example/api/sessions',{method:'POST',headers:{Origin:'null','CF-Connecting-IP':'198.51.100.10'},body:'{}'});assert.equal(response.status,201);assert.equal(response.headers.get('cache-control'),'no-store, private');
});
test('expired sessions cannot return the payload',async()=>{
 const fast=instance(script.replace('TTL = 3e5','TTL = 50').replace('TTL = 300000','TTL = 50'));try{const r=await fast.dispatchFetch('https://pair.example/api/sessions',{method:'POST',body:'{}'});const s=await r.json();assert(s.expiresAt-Date.now()<1000,'short TTL fixture must apply');await new Promise(ok=>setTimeout(ok,120));const expired=await fast.dispatchFetch('https://pair.example/api/sessions/'+s.code+'/status',{method:'POST',body:JSON.stringify({token:s.token})});assert.equal(expired.status,410);}finally{await fast.dispose();}
});
