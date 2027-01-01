/* User-owned IPTV data. No package impersonation, arbitrary script execution or persistent media cache. ES5. */
(function (root) {
  'use strict';
  var KEY = 'filmmerkezi.iptv.v1', TTL = 10800000, MAX_TEXT = 64 * 1048576, MAX_RECORDS = 200000, MAX_STATE = 1048576;
  function t(a,b) { return root.FilmI18n && root.FilmI18n.language() === 'en' ? b : a; }
  function error(code) {
    var messages = {format:t('Geçerli bir M3U kanal listesi verilmedi.','Not a valid M3U channel list.'),size:t('Liste veya rehber saklama sınırını aşıyor; mevcut kayıtlar korundu.','The list or guide exceeds the storage limit; existing records were kept.'),storage:t('IPTV kayıtları saklanamadı; mevcut kayıtlar korundu.','IPTV records could not be saved; existing records were kept.'),network:t('Adres mevcut uygulamanın ağ yoluyla okunamadı. Bağlantıyı veya WGT uyumunu kontrol edin.','The current application could not load this address. Check connectivity and WGT compatibility.'),unsupported:t('Bu bağlantı mevcut uygulamada doğrudan yayın olarak desteklenmiyor.','This link is not supported as a direct stream in the current application.'),cancel:t('İşlem iptal edildi.','Operation cancelled.'),empty:t('Kullanılabilir kanal bulunamadı.','No usable channels were found.'),guide:t('XMLTV rehberi okunamadı; yayınlar kullanılabilir.','The XMLTV guide could not be read; channels remain available.'),missing:t('Liste veya kanal artık bulunmuyor.','The list or channel is no longer available.')};
    messages['download-size']=t('Liste 64 MiB indirme sınırını aşıyor.','Playlist exceeds the 64 MiB download limit.');
    messages.records=t('Liste 200.000 kayıt sınırını aşıyor.','Playlist exceeds the 200,000 record limit.');
    messages['transport-size']=t('Bu WGT’nin yerel indirme yolu 32 MiB ile sınırlı; tarayıcı da listeyi okuyamadı. 64 MiB’ye kadar dosyayı USB’den ekleyebilirsiniz.','This WGT limits native downloads to 32 MiB and the browser could not load the list. Import files up to 64 MiB from USB.');
    messages.timeout=t('Liste sunucusu zamanında yanıt vermedi. Yeniden deneyin.','Playlist server timed out. Please retry.');
    messages.access=t('Liste sunucusu erişimi reddetti. Hesap veya liste adresini kontrol edin.','Playlist server denied access. Check the account or playlist URL.');
    messages.notfound=t('Liste adresi bulunamadı (404). Adresi kontrol edin.','Playlist URL was not found (404). Check the address.');
    messages.response=t('Sunucu M3U yerine bir web sayfası döndürdü. Doğrudan liste adresini kullanın.','Server returned a web page instead of M3U. Use the direct playlist URL.');
    messages.http=t('Liste sunucusu isteği tamamlayamadı. Daha sonra tekrar deneyin.','Playlist server could not complete the request. Retry later.');
    var e = new Error(messages[code] || messages.network); e.iptv = true; e.code = code; if (code === 'cancel') e.cancelled = true; return e;
  }
  function clean(v) { return String(v || '').replace(/[\x00-\x1f]/g,' ').replace(/\s+/g,' ').replace(/^\s+|\s+$/g,''); }
  function hash(v) { var h = 2166136261; for(var i=0;i<v.length;i++) { h ^= v.charCodeAt(i); h += (h<<1)+(h<<4)+(h<<7)+(h<<8)+(h<<24); } return (h>>>0).toString(16); }
  function bytes(v) { return unescape(encodeURIComponent(v)).length; }
  function decodeText(value){
    if(typeof value==='string')return value;
    var data=new Uint8Array(value),parts=[],chunk='',i=0;
    if(data.byteLength>MAX_TEXT)throw error('download-size');
    while(i<data.length){var first=data[i++],code=first,count=0,min=0;if(first>=194&&first<=223){code=first&31;count=1;min=128;}else if(first>=224&&first<=239){code=first&15;count=2;min=2048;}else if(first>=240&&first<=244){code=first&7;count=3;min=65536;}else if(first>127)throw error('format');
      for(var n=0;n<count;n++){if(i>=data.length||(data[i]&192)!==128)throw error('format');code=(code<<6)|(data[i++]&63);}if(code<min||code>1114111||code>=55296&&code<=57343)throw error('format');
      if(code>65535){code-=65536;chunk+=String.fromCharCode(55296+(code>>10),56320+(code&1023));}else chunk+=String.fromCharCode(code);
      if(chunk.length>=4096){parts.push(chunk);chunk='';}
    }parts.push(chunk);return parts.join('');
  }
  function web(value, base) {
    try { var u = base ? new root.URL(clean(value),base) : new root.URL(clean(value)); return /^https?:$/.test(u.protocol) && u.hostname && !u.hash ? u.href : ''; } catch(ignore) { return ''; }
  }
  function direct(value) { try { var u = new root.URL(value); return /^https?:$/.test(u.protocol) && !/\.(?:html?|php)\/?$/i.test(u.pathname) && !/(^|\.)(?:youtube\.com|youtu\.be|kick\.com|twitch\.tv)$/.test(u.hostname); } catch(ignore) { return false; } }
  function cancelled(token) { if(token && token.cancelled)throw error('cancel'); }
  function attributes(text) { var out={},m,re=/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; while((m=re.exec(text)))out[m[1].toLowerCase()]=m[2]===undefined?m[3]:m[2]; return out; }
  function splitTitle(line) { var quote='',i,c; for(i=0;i<line.length;i++){c=line.charAt(i);if(c===quote)quote='';else if(!quote&&(c==='"'||c==="'"))quote=c;else if(!quote&&c===',')return [line.slice(0,i),line.slice(i+1)];}return [line,'']; }
  function mediaKind(row) {
    if(row.mediaKind==='live'||row.mediaKind==='vod'||row.mediaKind==='series')return row.mediaKind;
    var type=clean(row.mediaType).toLowerCase();
    if(/^(?:live|tv|channel|radio)$/.test(type))return 'live';
    if(/^(?:series|episode)$/.test(type))return 'series';
    if(/^(?:video|movie|movies|film|vod)$/.test(type)||Number(row.duration)>0)return 'vod';
    try{var path=new root.URL(row.url).pathname;if(/\.(?:mp4|m4v|mkv|webm|avi|mov)$/i.test(path)||/^\/movie\//i.test(path))return 'vod';if(/^\/series\//i.test(path))return 'series';}catch(ignore){}
    return 'live';
  }
  function parse(text,base,token,progress) {
    return new Promise(function(resolve,reject){
      if(typeof text!=='string'||text.length>MAX_TEXT){reject(error('download-size'));return;}
      if(/^\s*(?:<!doctype|<html|<head|<body)/i.test(text)){reject(error('response'));return;}
      var scan=/([^\r\n]*)(?:\r\n|\n|\r|$)/g,pos=0,current=null,rows=[],seen={},head={},invalid=0,idCounts={},size=0,first=true;
      function nextLine(){if(pos>=text.length)return null;scan.lastIndex=pos;var m=scan.exec(text);pos=scan.lastIndex;return m;}
      /* Count IDs and bytes without retaining a second array of every line. Yield on both passes. */
      function inspect(){try{cancelled(token);var started=Date.now(),n=0,m;while(n++<400&&Date.now()-started<8&&(m=nextLine())){size+=bytes(m[0]);if(size>MAX_TEXT)throw error('download-size');var line=clean(m[1]).replace(/^\uFEFF/,'');if(first){if(!line)continue;if(!/^#EXTM3U(?:\s|$)/.test(line))throw error('format');head=attributes(line);first=false;}if(/^#EXT-X-(?:TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE):/.test(line))throw error('format');if(line.indexOf('#EXTINF:')===0){var id=clean(attributes(splitTitle(line)[0])['tvg-id']);if(id)idCounts[id]=(idCounts[id]||0)+1;}}if(progress)progress(pos,text.length*2,0);if(pos<text.length)setTimeout(inspect,0);else{if(first)throw error('format');pos=0;step();}}catch(e){reject(e.iptv?e:error('format'));}}
      function step(){try{
        cancelled(token);var started=Date.now(),n=0,m;
        while(n++<400&&Date.now()-started<8&&(m=nextLine())){
          var line=clean(m[1]);if(!line)continue;
          if(line.indexOf('#EXTINF:')===0){var parts=splitTitle(line),seconds=Number((/^#EXTINF:([+-]?\d+(?:\.\d+)?)/i.exec(parts[0])||[])[1]);current={attrs:attributes(parts[0]),name:clean(parts[1]),duration:isFinite(seconds)&&seconds>0?seconds:0,unsupportedOptions:false,headers:{}};}
          else if(line.charAt(0)==='#'){if(current&&/^#(?:EXTVLCOPT|KODIPROP|EXTHTTP):/i.test(line)){var option=/^#EXTVLCOPT:http-(user-agent|referrer|referer)=(.*)$/i.exec(m[1]);if(option){var value=option[2].replace(/^\s+|\s+$/g,'');if(!value||value.length>2048||/[\x00-\x1f\x7f]/.test(value)||option[1].toLowerCase()!=='user-agent'&&!web(value))current.unsupportedOptions=true;else current.headers[option[1].toLowerCase()==='user-agent'?'User-Agent':'Referer']=value;}else current.unsupportedOptions=true;}}
          else if(current){
            var url=web(line,base),a=current.attrs,title=current.name||clean(a['tvg-name']);
            if(!url||!title){invalid++;current=null;continue;}
            var tvg=clean(a['tvg-id']),identity=tvg||url;
            if(tvg&&idCounts[tvg]>1){identity+='|'+title+'|'+url;}
            var id=hash(identity),signature=identity;
            if(seen[id]&&seen[id]!==signature)id+='-'+hash(title+'|'+url);
            if(seen[id]){if(seen[id]===signature){current=null;continue;}throw error('format');}
            seen[id]=signature;
            var row={id:id,tvgId:clean(a['tvg-id']),name:title,group:clean(a['group-title']),logo:web(a['tvg-logo'],base),url:url,duration:current.duration,mediaType:clean(a['tvg-type']||a['media-type']||a['content-type']||a['stream-type']||a.type).toLowerCase(),unsupported:current.unsupportedOptions||!direct(url)};
            if(Object.keys(current.headers).length)row.headers=current.headers;
            row.mediaKind=mediaKind(row);if(root.FilmIPTVMovies)row.movieIdentity=root.FilmIPTVMovies.identity(row.name);rows.push(row);
            current=null;
            if(rows.length>MAX_RECORDS)throw error('records');
          }
        }
        if(progress)progress(text.length+pos,text.length*2,rows.length);if(pos<text.length)setTimeout(step,0);else if(!rows.length)reject(error('empty'));else resolve({channels:rows,guide:web(head['x-tvg-url']||head['url-tvg']||head['tvg-url'],base),invalid:invalid});
      }catch(e){reject(e.iptv?e:error('format'));}}
      inspect();
    });
  }
  function parseTime(value) {
    var m=/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-])(\d{2})(\d{2})$/.exec(value||'');
    if(!m)return null;
    return Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0))-(m[7]==='+'?1:-1)*(+m[8]*60 + +m[9])*60000;
  }
  function xmlGuide(body,channels,token) {
    return new Promise(function(resolve,reject){
      try{if(typeof body!=='string'||bytes(body)>10*1048576||/<!DOCTYPE|<!ENTITY/i.test(body))throw error('guide');var d=new DOMParser().parseFromString(body,'text/xml');if(d.querySelector('parsererror')||!d.documentElement||d.documentElement.nodeName!=='tv')throw error('guide');
        var wanted={},data={},programmes=d.querySelectorAll('programme'),index=0,now=Date.now();
        channels.forEach(function(c){if(c.tvgId)wanted[c.tvgId]=true;});
        Array.prototype.forEach.call(d.querySelectorAll('channel'),function(c){var id=c.getAttribute('id'),icon=c.querySelector('icon');if(wanted[id])data[id]={logo:icon?web(icon.getAttribute('src')):'',programmes:[]};});
        function next(){try{cancelled(token);var end=Math.min(index+100,programmes.length);for(;index<end;index++){
          var p=programmes[index],id=p.getAttribute('channel');if(!wanted[id])continue;var start=parseTime(p.getAttribute('start')),stop=parseTime(p.getAttribute('stop')),title=p.querySelector('title'),desc=p.querySelector('desc');
          if(start===null||stop===null||stop<=start||stop<now-86400000||start>now+172800000||!title)continue;
          if(!data[id])data[id]={logo:'',programmes:[]};if(data[id].programmes.length<150)data[id].programmes.push({start:start,stop:stop,title:clean(title.textContent).slice(0,200),description:clean(desc&&desc.textContent).slice(0,600)});
        }if(index<programmes.length)setTimeout(next,0);else{Object.keys(data).forEach(function(id){data[id].programmes.sort(function(a,b){return a.start-b.start;});});resolve(data);}}catch(e){reject(e);}}
        next();
      }catch(e){reject(e.iptv?e:error('guide'));}
    });
  }
  function fresh(){return {version:1,lists:[],favorites:{},hidden:{},settings:{refreshHours:3,guideOffset:0,sort:'site'},guides:{}};}
  function Service(storage,request) {
    this.storage=storage;this.request=request||function(url,options){return root.MediaNetwork.request(url,options);};this.state=fresh();this.jobs={};this.generation=0;this.notice='';this.blocked=false;this.guideAttemptAt={};
    try{var raw=storage&&storage.getItem(KEY);if(raw){if(bytes(raw)>MAX_STATE)throw error('storage');var v=JSON.parse(raw);if(v.version!==1||!Array.isArray(v.lists)||v.lists.length>30||!v.lists.every(function(l){return l&&typeof l.id==='string'&&typeof l.name==='string'&&Array.isArray(l.channels);}))throw error('storage');this.state=v;this.state.guides=v.guides||{};this.state.settings=v.settings||fresh().settings;this.state.favorites=v.favorites||{};this.state.hidden=v.hidden||{};}}
    catch(ignore){this.blocked=true;this.notice=t('IPTV kaydı okunamadı; mevcut veri değiştirilmedi.','IPTV records could not be read; existing data was not changed.');}
  }
  Service.prototype.commit=function(next){
    if(this.blocked)throw error('storage');var text=JSON.stringify(next);if(bytes(text)>MAX_STATE)throw error('size');
    try{this.storage.setItem(KEY,text);}catch(ignore){throw error('storage');}this.state=next;
  };
  Service.prototype.copy=function(){return JSON.parse(JSON.stringify(this.state));};
  Service.prototype.find=function(id){if(this.previewList&&this.previewList.id===id)return this.previewList;return this.state.lists.filter(function(l){return l.id===id;})[0];};
  Service.prototype.cancel=function(){this.generation++;Object.keys(this.jobs).forEach(function(k){var j=this.jobs[k];j.token.cancelled=true;if(j.task)j.task.cancel();},this);};
  Service.prototype.text=function(url,token,job){
    var self=this;if(self.reportListProgress&&self.listProgressDepth)self.reportListProgress('download');var task=this.request(url,{userList:'user-iptv-import',binary:true,kind:'iptv',timeoutMs:30000,byteLimit:Math.min(MAX_TEXT,32*1048576),deadline:Date.now()+35000,onprogress:function(n,total){if(self.reportListProgress&&self.listProgressDepth)self.reportListProgress('download',n,total,'bytes');}});if(job)job.task=task;
    var self=this;return task.promise.then(function(r){cancelled(token);var status=Number(r.status||r.code||200);if(status>=400)throw error(status===401||status===403?'access':status===404?'notfound':'http');var body=decodeText(r.data===undefined?r.body:r.data);if(bytes(body)>MAX_TEXT)throw error('download-size');return body;},function(e){if(token&&token.cancelled||e.cancelled)throw error('cancel');if(e.iptv)throw e;var message=String(e.message||''),status=Number(e.httpStatus||e.httpCode||e.status)||Number((/\bHTTP(?:\s+(?:Error|status:))?\s*(\d{3})\b/i.exec(message)||[])[1]);if(e.byteLimitExceeded)return self.largeText(url,token,job);if(status)throw error(status===401||status===403?'access':status===404?'notfound':'http');if(/timeout|timed out|zaman aşımı|zaman asimi/i.test(message))throw error('timeout');throw error('network');});
  };
  /* Resolve supported share links before the fixed WGT redirect transport. */
  function listDownloadURL(value){var u=new root.URL(value);if(/^(?:www\.)?dropbox\.com$/i.test(u.hostname)&&/^\/(?:s|scl\/fi)\//.test(u.pathname)){u.hostname='dl.dropboxusercontent.com';u.hash='';}return u.href;}
  Service.prototype.resolveListURL=function(url,token,job){
    var self=this,u=new root.URL(url);if(self.reportListProgress&&self.listProgressDepth)self.reportListProgress('resolve');if(!/^(?:www\.)?tinyurl\.com$/i.test(u.hostname)||!/^\/[a-z0-9_-]+\/?$/i.test(u.pathname))return Promise.resolve(listDownloadURL(url));
    var task=self.request('https://tinyurl.com/preview/'+u.pathname.replace(/^\/|\/$/g,''),{userList:'user-iptv-import',binary:true,kind:'iptv',byteLimit:262144,timeoutMs:12000});if(job)job.task=task;
    return task.promise.then(function(r){cancelled(token);if(Number(r.status||200)>=400)throw error('access');var html=decodeText(r.data===undefined?r.body:r.data),anchor=/<a\b[^>]*\bid\s*=\s*["']long-link["'][^>]*>/i.exec(html),href=anchor&&/\bhref\s*=\s*(["'])([\s\S]*?)\1/i.exec(anchor[0]),target=href&&href[2].replace(/&amp;/gi,'&');if(!target||!web(target))throw error('format');return listDownloadURL(target);});
  };
  var downloadListText=Service.prototype.text;
  Service.prototype.dropboxText=function(url,token,job){
    var self=this,parts=[],carry=[],offset=0,total=null,chunkSize=1048576,deadline=Date.now()+180000;
    function next(){cancelled(token);if(total!==null&&offset===total){if(carry.length)throw error('format');return parts.join('');}if(Date.now()>=deadline)throw error('timeout');var end=total===null?chunkSize:Math.min(total,offset+chunkSize),task=self.request(url,{userList:'user-iptv-import',binary:true,kind:'iptv',rangeStart:offset,rangeEnd:end,byteLimit:2*chunkSize,timeoutMs:Math.min(30000,deadline-Date.now()),deadline:deadline});if(job)job.task=task;
      return task.promise.then(function(r){cancelled(token);var raw=new Uint8Array(r.data===undefined?r.body:r.data),status=Number(r.status||200);if(status===200&&offset===0)return decodeText(raw);if(status!==206)throw error(status===401||status===403?'access':status===404?'notfound':'response');var range=/^bytes (\d+)-(\d+)\/(\d+)$/i.exec(r.contentRange||'');if(!range||+range[1]!==offset||+range[2]+1!==offset+raw.length||+range[3]<offset+raw.length||total!==null&&total!==+range[3]||!raw.length)throw error('response');total=+range[3];if(total>MAX_TEXT)throw error('download-size');var data=new Uint8Array(carry.length+raw.length);data.set(carry);data.set(raw,carry.length);var cut=data.length,lead=cut-1;while(lead>=0&&(data[lead]&192)===128)lead--;if(lead>=0){var first=data[lead],need=first>=240?4:first>=224?3:first>=194?2:1;if(cut-lead<need)cut=lead;}carry=Array.prototype.slice.call(data,cut);parts.push(decodeText(data.subarray(0,cut)));offset+=raw.length;if(self.reportListProgress&&self.listProgressDepth)self.reportListProgress('download',offset,total,'bytes');return new Promise(function(ok){setTimeout(ok,0);}).then(next);});
    }return Promise.resolve().then(next);
  };
  Service.prototype.text=function(url,token,job){var self=this;return self.resolveListURL(url,token,job).then(function(target){cancelled(token);return new root.URL(target).hostname==='dl.dropboxusercontent.com'?self.dropboxText(target,token,job):downloadListText.call(self,target,token,job);});};
  /* Existing WGT transport is capped at 32 MiB. Larger URL imports need browser CORS. */
  Service.prototype.largeText=function(url,token,job){var self=this;return new Promise(function(ok,no){var x,done=false;function finish(e,value){if(done)return;done=true;if(e)no(e);else ok(value);}try{cancelled(token);x=new root.XMLHttpRequest();x.open('GET',url,true);x.responseType='arraybuffer';x.timeout=30000;x.withCredentials=false;x.onprogress=function(e){if(self.reportListProgress&&self.listProgressDepth)self.reportListProgress('download',e.loaded,e.lengthComputable?e.total:0,'bytes');if(e.loaded>MAX_TEXT||e.lengthComputable&&e.total>MAX_TEXT){finish(error('download-size'));x.abort();}};x.onerror=x.ontimeout=function(){finish(error('transport-size'));};x.onabort=function(){finish(error('cancel'));};x.onload=function(){try{cancelled(token);if(x.status<200||x.status>=300)throw error('transport-size');var value=decodeText(x.response);finish(null,value);}catch(e){finish(e.iptv?e:error('transport-size'));}};if(job)job.task={cancel:function(){finish(error('cancel'));x.abort();}};x.send();}catch(e){finish(e.iptv?e:error('transport-size'));}});};
  Service.prototype.importText=function(name,body,address,id,token,importKind){
    var self=this,generation=this.generation;name=clean(name).slice(0,100);if(!name||importKind&&['auto','live','vod','series'].indexOf(importKind)<0)return Promise.reject(error('format'));
    return parse(body,address||undefined,token).then(function(parsed){cancelled(token);if(generation!==self.generation)throw error('cancel');var next=self.copy(),old=id&&self.find(id),listId=old?old.id:'l'+Date.now().toString(36)+hash(name+Math.random());
      if(next.lists.length>=30&&!old)throw error('size');
      var list={id:listId,name:name,address:address||'',enabled:old?old.enabled:true,updatedAt:Date.now(),m3uMediaVersion:1,importKind:importKind||old&&old.importKind||'auto',channels:parsed.channels,guide:old&&old.guideCustom?old.guide:parsed.guide,guideCustom:!!(old&&old.guideCustom),guideMode:old?old.guideMode:'auto',guideOffset:old&&old.guideOffset||0,invalid:parsed.invalid};
      if(old)next.lists=next.lists.map(function(l){return l.id===listId?list:l;});else next.lists.push(list);if(old&&next.guides[listId]&&old.guide!==list.guide)delete next.guides[listId];
      self.commit(next);return list;
    });
  };
  Service.prototype.refresh=function(id,force,options){
    var self=this,list=self.find(id),address=options&&options.address||list&&list.address,name=options&&options.name||list&&list.name,key=id||'add:'+hash(address||'');
    if(!address||!web(address))return Promise.reject(error('format'));
    if(self.jobs[key])return self.jobs[key].promise;
    if(list&&!force&&Date.now()-list.updatedAt<TTL)return Promise.resolve(list);
    var job={token:{cancelled:false},task:null};self.jobs[key]=job;
    var task=self.text(address,job.token,job).then(function(body){return self.importText(name,body,address,id,job.token,options&&options.importKind);});
    job.promise=task.then(function(r){delete self.jobs[key];return r;},function(e){delete self.jobs[key];throw e;});return job.promise;
  };
  Service.prototype.edit=function(id,values){if(values.enabled===false)this.cancel();var next=this.copy(),l=next.lists.filter(function(x){return x.id===id;})[0];if(!l)throw error('missing');if(values.name!==undefined){if(!clean(values.name))throw error('format');l.name=clean(values.name).slice(0,100);}if(values.importKind!==undefined){if(['auto','live','vod','series'].indexOf(values.importKind)<0)throw error('format');l.importKind=values.importKind;}if(values.enabled!==undefined)l.enabled=!!values.enabled;if(values.guide!==undefined){if(values.guide&&!web(values.guide))throw error('format');l.guide=values.guide;l.guideCustom=true;delete next.guides[id];}this.commit(next);};
  Service.prototype.remove=function(id){this.cancel();if(root.FilmNativeTLS&&root.FilmNativeTLS.closeIPTV)root.FilmNativeTLS.closeIPTV('iptv-'+id).catch(function(){});var next=this.copy();next.lists=next.lists.filter(function(l){return l.id!==id;});delete next.guides[id];['favorites','hidden'].forEach(function(k){Object.keys(next[k]).forEach(function(key){if(key.indexOf(id+':')===0)delete next[k][key];});});this.commit(next);};
  Service.prototype.preference=function(kind,key,value){var next=this.copy();if(kind==='settings')next.settings[key]=value;else{if(value)next[kind][key]=true;else delete next[kind][key];}this.commit(next);};
  Service.prototype.card = function (list,c) { var key=list.id+':'+c.id,kind=this.mediaKind(list,c),live=kind==='live'; return {contentId:'iptv:'+key,providerId:'iptv',iptvList:list.id,iptvChannel:c.id,title:c.name,rawTitle:c.name,type:'movie',isLive:live,catalogSection:live?'live':'',iptvMediaKind:live?'':kind,duration:Number(c.duration)||0,pageUrl:'',poster:c.logo||this.guide(list,c).logo||'',liveCategory:c.group,liveSource:list.name,unsupported:c.unsupported,sources:[],favorite:!!this.state.favorites[key],adult:c.adult===true,categories:[c.group||''],xtreamCategory:c.category||''}; };
  Service.prototype.mediaKind=function(list,row){return list.kind==='xtream'?'live':['live','vod','series'].indexOf(list.importKind)>=0?list.importKind:mediaKind(row);};
  Service.prototype.hasKind=function(list,kind){var self=this;return this.channelsFor(list).some(function(r){return self.mediaKind(list,r)===kind;});};
  Service.prototype.channelsFor=function(list){return list.channels;};
  Service.prototype.cards = function (includeHidden) { var self=this,out=[];this.state.lists.filter(function(l){return l.enabled;}).forEach(function(l){self.channelsFor(l).forEach(function(c){if(self.mediaKind(l,c)==='live'&&(includeHidden||!self.state.hidden[l.id+':'+c.id]&&!(self.state.hiddenGroups||{})[c.group]))out.push(self.card(l,c));});});return out; };
  Service.prototype.channel = function (card) { var list = this.find(card.iptvList), channel = list && list.enabled && this.channelsFor(list).filter(function (c) { return c.id === card.iptvChannel; })[0]; return channel ? {list:list,channel:channel} : null; };
  var MEDIA_AGENT='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  Service.prototype.mediaSource=function(source){var out={},headers={};Object.keys(source).forEach(function(k){out[k]=source[k];});Object.keys(source.requestHeaders||{}).forEach(function(k){headers[k]=source.requestHeaders[k];});out.userAgent=headers['User-Agent']||source.userAgent||MEDIA_AGENT;headers['User-Agent']=out.userAgent;out.requestHeaders=headers;out.referer=source.referer||headers.Referer||'';return out;};
  Service.prototype.source=function(card){var item=this.channel(card);if(!item)throw error('missing');var c=item.channel,live=this.mediaKind(item.list,c)==='live',headers={};if(c.unsupported||!direct(c.url))throw error('unsupported');Object.keys(c.headers||{}).forEach(function(k){headers[k]=c.headers[k];});if(!headers['User-Agent'])headers['User-Agent']=MEDIA_AGENT;return [{id:'iptv-direct',label:live?t('IPTV canlı yayın','IPTV live stream'):t('IPTV video','IPTV video'),url:c.url,type:/\.mkv(?:$|[?])/i.test(c.url)?'mkv':/\.mp4(?:$|[?])/i.test(c.url)?'mp4':'hls',live:live,isLive:live,preferredEngine:/^3(?:\.|$)/.test(root.FilmDeviceProfile&&root.FilmDeviceProfile.version||'')&&new root.URL(c.url).protocol==='http:'&&!new root.URL(c.url).port?'avplay':'html5',transport:'native',status:'ready',iptv:true,userList:'iptv-'+item.list.id,subtitles:[],referer:headers.Referer||'',userAgent:headers['User-Agent'],requestHeaders:headers,playbackRequirements:{requiredHeaders:Object.keys(c.headers||{})}}];};
  /* Probe only the selected unknown media URL, never every catalogue entry. */
  Service.prototype.detectSource=function(source,deadline){
    source=this.mediaSource(source);
    var self=this,task=null,timer=null,settled=false,stop=false,resolveJob,rejectJob,copy={},key=source.url+'|'+String(source.userAgent||'')+'|'+String(source.referer||'');
    Object.keys(source).forEach(function(k){copy[k]=source[k];});
    function apply(result){copy.iptvMediaChecked=true;if(result.type){copy.type=result.type;copy.mediaContainer=result.type;if(result.type==='mp4'||result.type==='mkv')copy.preferredEngine='avplay';}if(result.error)copy.iptvProbeError=result.error;return copy;}
    function finish(result){if(settled)return;settled=true;clearTimeout(timer);resolveJob(apply(result));}
    var promise=new Promise(function(ok,no){resolveJob=ok;rejectJob=no;}),job={promise:promise,cancel:function(){if(settled)return;settled=true;stop=true;clearTimeout(timer);if(task&&task.cancel)task.cancel();rejectJob(error('cancel'));}};
    var cache=self.mediaTypeCache||(self.mediaTypeCache=[]),found;cache.some(function(e){if(e.key===key&&Date.now()-e.at<e.ttl){found=e;return true;}return false;});if(found){finish(found);return job;}
    function remember(result){if(stop||settled)return;result.key=key;result.at=Date.now();result.ttl=result.type?300000:20000;cache.push(result);if(cache.length>64)cache.shift();finish(result);}
    function inspect(response){var raw=response.data===undefined?response.body:response.data,data,head='';if(typeof raw==='string')head=raw.slice(0,32);else{data=new Uint8Array(raw);head=String.fromCharCode.apply(null,data.subarray(0,32));}if(data&&data.length>=4&&data[0]===26&&data[1]===69&&data[2]===223&&data[3]===163)return {type:'mkv'};if(data&&data.length>=8&&head.slice(4,8)==='ftyp')return {type:'mp4'};head=head.replace(/^\xEF\xBB\xBF|^\uFEFF/,'').replace(/^\s+/,'');if(head.indexOf('#EXTM3U')===0)return {type:'hls'};var mime=String(response.mimeType||'').split(';')[0].toLowerCase();if(head.charAt(0)!=='<'&&head.charAt(0)!=='{'&&mime==='video/mp4')return {type:'mp4'};return {type:''};}
    var budget=Math.min(6000,deadline?Math.max(1,deadline-Date.now()):6000);
    timer=setTimeout(function(){if(task&&task.cancel)task.cancel();remember({type:'',error:'Medya türü kontrolü zaman aşımına uğradı.'});},budget);
    try{task=self.request(source.url,{userList:source.userList,headers:source.requestHeaders||{},referer:source.referer||'',kind:'iptv',binary:true,rangeStart:0,rangeEnd:32,byteLimit:2097152,timeoutMs:budget,deadline:Date.now()+budget});task.promise.then(function(r){if(stop||settled)return;var status=Number(r.status||r.code||200);if(status>=400){remember({type:'',error:'HTTP '+status});return;}try{remember(inspect(r));}catch(e){remember({type:''});}},function(e){if(!stop)remember({type:'',error:String(e.stage||e.code||'network')});});}catch(e){remember({type:'',error:'network'});}return job;
  };
  Service.prototype.guide = function (list,c) { var data=this.state.guides[list.id],v=data&&data.channels[c.tvgId || c.id],now=Date.now()-(this.offsetFor?this.offsetFor(list):Number(this.state.settings.guideOffset||0))*60000,programmes=v&&v.programmes||[];return {logo:v&&v.logo||'',current:programmes.filter(function(p){return p.start<=now&&p.stop>now;})[0],next:programmes.filter(function(p){return p.start>now;})[0]}; };
  Service.prototype.refreshGuide=function(id,force){
    var self=this,list=self.find(id),key='guide:'+id,existing=self.state.guides[id];if(!list||!list.guide)return Promise.reject(error('guide'));if(existing&&!force&&Date.now()-existing.updatedAt<TTL)return Promise.resolve(existing);if(self.jobs[key])return self.jobs[key].promise;
    var job={token:{cancelled:false},task:null};self.jobs[key]=job;self.guideAttemptAt[id]=Date.now();
    var p=self.text(list.guide,job.token,job).then(function(body){return xmlGuide(body,self.channelsFor(list),job.token);}).then(function(channels){cancelled(job.token);var current=self.find(id);if(!current||current.guide!==list.guide||current.updatedAt!==list.updatedAt)throw error('cancel');var next=self.copy();next.guides[id]={updatedAt:Date.now(),channels:channels};self.commit(next);return next.guides[id];});
    job.promise=p.then(function(r){delete self.jobs[key];return r;},function(e){delete self.jobs[key];throw e.iptv&&e.code==='cancel'?e:error('guide');});return job.promise;
  };
  Service.prototype.due = function () { var self = this, generation=self.generation, ttl = Math.max(1, Number(self.state.settings.refreshHours) || 3)*3600000; return self.state.lists.filter(function (l) { return l.enabled && (l.address || l.kind === 'xtream') && Date.now()-l.updatedAt >= ttl; }).reduce(function (p,l) { return p.then(function () { if(generation!==self.generation)throw error('cancel');return self.refresh(l.id,true).catch(function (e) { if (!e.cancelled) self.notice = e.message; }); }); },Promise.resolve()); };
  root.FilmIPTV={Service:Service,parse:parse,parseGuide:xmlGuide,parseTime:parseTime,key:KEY,error:error,web:web,ttl:TTL,maxText:MAX_TEXT,maxRecords:MAX_RECORDS,decodeText:decodeText};
})(window);
