/* Durable user playlists are separate from the disposable catalogue cache. ES5. */
(function(root){
 'use strict';
 var I=root.FilmIPTV,Base=I.Service,P=Object.create(Base.prototype),smallImport=Base.prototype.importText,channels=Base.prototype.channelsFor,remove=Base.prototype.remove;
 function valid(file){return /^m3u-[a-z0-9-]+\.json$/i.test(file);}
 function pause(){return new Promise(function(ok){setTimeout(ok,0);});}
 function readList(store,l,progress){
  return store.read(l.channelFile).then(function(text){if(typeof text!=='string'||text.length>I.maxText*6)throw fail('storage');var data=JSON.parse(text);
   if(!data||data.id!==l.id)throw fail('storage');
   if(Array.isArray(data.channels)){if(data.channels.length>I.maxRecords)throw fail('storage');return data.channels;}
   if(!Array.isArray(data.parts)||data.parts.length>1024||!data.parts.every(valid)||data.channelCount>I.maxRecords)throw fail('storage');
   var rows=[];return data.parts.reduce(function(p,file){return p.then(function(){return store.read(file);}).then(function(body){if(typeof body!=='string'||body.length>8*1048576)throw fail('storage');var part=JSON.parse(body);if(!Array.isArray(part)||part.length>1000||rows.length+part.length>I.maxRecords)throw fail('storage');for(var i=0;i<part.length;i++)rows.push(part[i]);if(progress)progress(rows.length,l.channelCount);return pause();});},Promise.resolve()).then(function(){if(rows.length!==data.channelCount)throw fail('storage');return rows;});
  });
 }
 function deleteList(store,file){if(!valid(file))return Promise.resolve();return store.read(file).then(function(text){var data;try{data=JSON.parse(text);}catch(e){}var files=data&&Array.isArray(data.parts)?data.parts.filter(valid):[];return files.reduce(function(p,f){return p.then(function(){return store.remove(f);});},Promise.resolve());}).catch(function(){}).then(function(){return store.remove(file);});}
 function fail(code){return I.error(code);}
 function disk(){
  var d=new root.FilmIPTVCache.Disk();
  d.open=function(){var self=this;return new Promise(function(ok,no){
   function database(){if(!root.indexedDB){no(fail('storage'));return;}var r;try{r=root.indexedDB.open('film-iptv-lists',1);r.onupgradeneeded=function(){r.result.createObjectStore('files');};r.onsuccess=function(){self.db=r.result;ok();};r.onerror=function(){no(fail('storage'));};}catch(e){no(fail('storage'));}}
   if(root.tizen&&root.tizen.filesystem)try{root.tizen.filesystem.resolve('wgt-private',function(dir){try{try{self.dir=dir.resolve('film-iptv-lists');}catch(e){self.dir=dir.createDirectory('film-iptv-lists');}ok();}catch(e){database();}},database,'rw');}catch(e){database();}else database();
  });};return d;
 }
 function Service(storage,request){
  Base.call(this,storage,request);this.largeChannels={};this.listDisk=disk();var self=this,restoreEpoch=self.listProgressEpoch||0;
  this.ready=this.listDisk.open().then(function(){return self.state.lists.reduce(function(p,l){return p.then(function(){if(!l.channelFile)return;if(!/^m3u-[a-z0-9-]+\.json$/i.test(l.channelFile)){self.notice='Kaydedilen IPTV listesi okunamadı.';return;}if(self.reportListProgress&&!self.listProgressDepth&&(self.listProgressEpoch||0)===restoreEpoch)self.reportListProgress('load',0,l.channelCount,'records');return readList(self.listDisk,l,function(n,total){if(self.reportListProgress&&!self.listProgressDepth&&(self.listProgressEpoch||0)===restoreEpoch)self.reportListProgress('load',n,total,'records');}).then(function(rows){self.largeChannels[l.id]=rows;}).catch(function(){self.notice='Kaydedilen IPTV listesi okunamadı. Mevcut kayıt korunuyor; kaynağı yenileyebilirsiniz.';});});},Promise.resolve());}).then(function(){if(self.reportListProgress&&!self.listProgressDepth&&(self.listProgressEpoch||0)===restoreEpoch){var count=self.state.lists.reduce(function(n,l){return n+self.channelsFor(l).length;},0);self.reportListProgress('ready',count,count,'records');}return true;},function(){if(self.reportListProgress&&!self.listProgressDepth&&(self.listProgressEpoch||0)===restoreEpoch)self.reportListProgress('error');self.notice='Kaydedilen IPTV listesi okunamadı. Mevcut kayıt korunuyor; kaynağı yenileyebilirsiniz.';return false;});
 }
 Service.prototype=P;P.constructor=Service;
 P.channelsFor=function(l){return l&&l.channelFile?(this.largeChannels[l.id]||[]):channels.call(this,l);};
 P.importText=function(name,body,address,id,token,importKind){
  var self=this,generation=this.generation;name=String(name||'').replace(/^\s+|\s+$/g,'').slice(0,100);if(!name||importKind&&['auto','live','vod','series'].indexOf(importKind)<0)return Promise.reject(fail('format'));
  return this.ready.then(function(){return I.parse(body,address||undefined,token,function(n,total){if(self.reportListProgress)self.reportListProgress('parse',n,total);});}).then(function(parsed){
   if(token&&token.cancelled||generation!==self.generation)throw fail('cancel');
   if(parsed.channels.length<400&&unescape(encodeURIComponent(JSON.stringify(parsed.channels))).length<262144&&!((id&&self.find(id))||{}).channelFile)return smallImport.call(self,name,body,address,id,token,importKind);
   var old=id&&self.find(id),listId=old?old.id:'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),filename='m3u-'+listId+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7)+'.json';
   if(self.state.lists.length>=30&&!old)throw fail('size');
   var files=[],parts=[],offset=0;
   function writePart(){if(token&&token.cancelled||generation!==self.generation)throw fail('cancel');if(offset>=parsed.channels.length)return Promise.resolve();var count=Math.min(1000,parsed.channels.length-offset),text=JSON.stringify(parsed.channels.slice(offset,offset+count));while(text.length>2*1048576&&count>1){count=Math.ceil(count/2);text=JSON.stringify(parsed.channels.slice(offset,offset+count));}if(text.length>2*1048576)throw fail('storage');var file=filename.replace(/\.json$/,'-'+parts.length+'.json');offset+=count;files.push(file);parts.push(file);return self.listDisk.write(file,text).then(function(){if(self.reportListProgress)self.reportListProgress('save',offset,parsed.channels.length,'records');}).then(pause).then(writePart);}
   return Promise.resolve().then(writePart).then(function(){files.push(filename);return self.listDisk.write(filename,JSON.stringify({id:listId,parts:parts,channelCount:parsed.channels.length}));}).then(function(){
    if(token&&token.cancelled||generation!==self.generation)throw fail('cancel');
    var next=self.copy(),current=old&&self.find(id);if(old&&(!current||current.channelFile!==old.channelFile||current.updatedAt!==old.updatedAt))throw fail('cancel');
    var list={id:listId,name:name,address:address||'',enabled:old?old.enabled:true,updatedAt:Date.now(),m3uMediaVersion:1,importKind:importKind||old&&old.importKind||'auto',channels:[],channelFile:filename,channelCount:parsed.channels.length,guide:old&&old.guideCustom?old.guide:parsed.guide,guideCustom:!!(old&&old.guideCustom),guideMode:old?old.guideMode:'auto',guideOffset:old&&old.guideOffset||0,invalid:parsed.invalid};
    if(old)next.lists=next.lists.map(function(l){return l.id===listId?list:l;});else next.lists.push(list);
    if(old&&next.guides[listId]&&old.guide!==list.guide)delete next.guides[listId];
    self.commit(next);self.largeChannels[listId]=parsed.channels;if(old&&old.channelFile)deleteList(self.listDisk,old.channelFile).catch(function(){});return list;
   }).catch(function(e){return files.reduce(function(p,f){return p.then(function(){return self.listDisk.remove(f).catch(function(){});});},Promise.resolve()).then(function(){throw e.iptv?e:fail('storage');});});
  });
 };
 P.remove=function(id){var old=this.find(id);remove.call(this,id);delete this.largeChannels[id];if(old&&old.channelFile)deleteList(this.listDisk,old.channelFile).catch(function(){});};
 I.Service=Service;
})(window);
