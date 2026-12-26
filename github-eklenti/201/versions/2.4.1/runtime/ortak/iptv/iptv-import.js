/* Durable user playlists are separate from the disposable catalogue cache. ES5. */
(function(root){
 'use strict';
 var I=root.FilmIPTV,Base=I.Service,P=Object.create(Base.prototype),smallImport=Base.prototype.importText,channels=Base.prototype.channelsFor,remove=Base.prototype.remove;
 function bytes(s){return unescape(encodeURIComponent(s)).length;}
 function fail(code){return I.error(code);}
 function disk(){
  var d=new root.FilmIPTVCache.Disk();
  d.open=function(){var self=this;return new Promise(function(ok,no){
   function database(){if(!root.indexedDB){no(fail('storage'));return;}var r;try{r=root.indexedDB.open('film-iptv-lists',1);r.onupgradeneeded=function(){r.result.createObjectStore('files');};r.onsuccess=function(){self.db=r.result;ok();};r.onerror=function(){no(fail('storage'));};}catch(e){no(fail('storage'));}}
   if(root.tizen&&root.tizen.filesystem)try{root.tizen.filesystem.resolve('wgt-private',function(dir){try{try{self.dir=dir.resolve('film-iptv-lists');}catch(e){self.dir=dir.createDirectory('film-iptv-lists');}ok();}catch(e){database();}},database,'rw');}catch(e){database();}else database();
  });};return d;
 }
 function Service(storage,request){
  Base.call(this,storage,request);this.largeChannels={};this.listDisk=disk();var self=this;
  this.ready=this.listDisk.open().then(function(){return self.state.lists.reduce(function(p,l){return p.then(function(){if(!l.channelFile)return;if(!/^m3u-[a-z0-9-]+\.json$/i.test(l.channelFile)){self.notice='Kaydedilen IPTV listesi okunamad?.';return;}return self.listDisk.read(l.channelFile).then(function(text){var data;if(typeof text!=='string'||text.length>33554432)throw fail('storage');try{data=JSON.parse(text);}catch(e){throw fail('storage');}if(!data||data.id!==l.id||!Array.isArray(data.channels)||data.channels.length>I.maxRecords)throw fail('storage');self.largeChannels[l.id]=data.channels;}).catch(function(){self.notice='Kaydedilen IPTV listesi okunamad?. Mevcut kay?t korunuyor; kayna?? yenileyebilirsiniz.';});});},Promise.resolve());}).then(function(){return true;},function(){self.notice='Kaydedilen IPTV listesi okunamadı. Mevcut kayıt korunuyor; kaynağı yenileyebilirsiniz.';return false;});
 }
 Service.prototype=P;P.constructor=Service;
 P.channelsFor=function(l){return l&&l.channelFile?(this.largeChannels[l.id]||[]):channels.call(this,l);};
 P.importText=function(name,body,address,id,token){
  var self=this,generation=this.generation;name=String(name||'').replace(/^\s+|\s+$/g,'').slice(0,100);if(!name)return Promise.reject(fail('format'));
  return this.ready.then(function(){return I.parse(body,address||undefined,token);}).then(function(parsed){
   if(token&&token.cancelled||generation!==self.generation)throw fail('cancel');
   var data=JSON.stringify(parsed.channels);if(bytes(data)<262144&&!((id&&self.find(id))||{}).channelFile)return smallImport.call(self,name,body,address,id,token);
   var old=id&&self.find(id),listId=old?old.id:'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),filename='m3u-'+listId+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7)+'.json';
   if(self.state.lists.length>=30&&!old)throw fail('size');
   return self.listDisk.write(filename,JSON.stringify({id:listId,channels:parsed.channels})).then(function(){
    if(token&&token.cancelled||generation!==self.generation)throw fail('cancel');
    var next=self.copy(),current=old&&self.find(id);if(old&&(!current||current.channelFile!==old.channelFile||current.updatedAt!==old.updatedAt))throw fail('cancel');
    var list={id:listId,name:name,address:address||'',enabled:old?old.enabled:true,updatedAt:Date.now(),m3uMediaVersion:1,channels:[],channelFile:filename,channelCount:parsed.channels.length,guide:old&&old.guideCustom?old.guide:parsed.guide,guideCustom:!!(old&&old.guideCustom),guideMode:old?old.guideMode:'auto',guideOffset:old&&old.guideOffset||0,invalid:parsed.invalid};
    if(old)next.lists=next.lists.map(function(l){return l.id===listId?list:l;});else next.lists.push(list);
    if(old&&next.guides[listId]&&old.guide!==list.guide)delete next.guides[listId];
    self.commit(next);self.largeChannels[listId]=parsed.channels;if(old&&old.channelFile)self.listDisk.remove(old.channelFile).catch(function(){});return list;
   }).catch(function(e){self.listDisk.remove(filename).catch(function(){});throw e.iptv?e:fail('storage');});
  });
 };
 P.remove=function(id){var old=this.find(id);remove.call(this,id);delete this.largeChannels[id];if(old&&old.channelFile)this.listDisk.remove(old.channelFile).catch(function(){});};
 I.Service=Service;
})(window);
