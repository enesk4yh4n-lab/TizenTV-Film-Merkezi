/* Xtream API and bounded user IPTV state. ES5; never part of a site package. */
(function (root) {
  'use strict';
  var IPTV = root.FilmIPTV, Base = IPTV.Service, P = Base.prototype, oldRefresh = P.refresh,
    oldSource = P.source, oldGuide = P.refreshGuide, oldRemove = P.remove;
  function t(a, b) { return root.FilmI18n && root.FilmI18n.language() === 'en' ? b : a; }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function clean(v, n) { return String(v === undefined || v === null ? '' : v).replace(/[\x00-\x1f]/g, ' ').trim().slice(0, n || 200); }
  function fail(code) { var e = new Error({auth:t('Hesap doğrulanamadı veya etkin değil.', 'Account authentication failed or account is inactive.'), format:t('Sunucu, kullanıcı adı ve şifreyi kontrol edin.', 'Check the server, username and password.'), api:t('Sağlayıcı geçerli bir yanıt vermedi.', 'The provider did not return a valid response.'), network:t('Sağlayıcıya bağlanılamadı; mevcut kayıtlar korundu.', 'Could not connect; existing records were kept.'), size:t('Bu kategori mevcut okuma sınırını aşıyor. Daha küçük bir kategori seçin.', 'This category exceeds the current read limit. Select a smaller category.'), output:t('Sağlayıcının bildirdiği bu yayın biçimi mevcut oynatıcıda desteklenmiyor.', 'This provider format is not supported by the current player.')}[code] || code); e.iptv = true; e.code = code; return e; }
  function defaults(service) {
    var s = service.state;
    s.cache = s.cache || {}; s.recent = s.recent || []; s.order = s.order || {}; s.hiddenGroups = s.hiddenGroups || {};
    var d = {refreshHours:3, cacheKiB:256, sort:'site', startLast:false};
    Object.keys(d).forEach(function (k) { if (s.settings[k] === undefined) s.settings[k] = d[k]; });
    service.transient = {}; service.transientLive = {}; service.previewList = null;
    service.disk=root.FilmIPTVCache?new root.FilmIPTVCache.Cache():null;
    if(!s.settings.iptvRevision){s.settings.refreshHours=72;s.settings.cacheMiB=32;s.settings.iptvRevision=2;}
  }
  function Service(storage, request) { Base.call(this, storage, request); defaults(this); }
  Service.prototype = P; Service.prototype.constructor = Service; IPTV.Service = Service;
  function server(value, port) {
    var text = clean(value, 2048); if (!/^https?:\/\//i.test(text)) text = 'http://' + text;
    try { var u = new root.URL(text); if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash || /[^/]/.test(u.pathname)) throw 0;
      if (port) { if (!/^\d{1,5}$/.test(String(port)) || +port < 1 || +port > 65535) throw 0; u.port = String(port); }
      return u.origin;
    } catch (ignore) { throw fail('format'); }
  }
  function credentials(values) { var u = clean(values.username, 256), p = String(values.password || ''); if (!u || !p || p.length > 256 || /[\x00-\x1f]/.test(p)) throw fail('format'); return {server:server(values.server, values.port), username:u, password:p}; }
  function apiURL(account, action, params) { var query='username='+encodeURIComponent(account.username)+'&password='+encodeURIComponent(account.password);if(action)query+='&action='+encodeURIComponent(action);Object.keys(params||{}).forEach(function(k){query+='&'+encodeURIComponent(k)+'='+encodeURIComponent(params[k]);});return account.server+'/player_api.php?'+query; }
  function canceled(token) { if (token && token.cancelled) throw IPTV.error('cancel'); }
  function decode(value) { try { var raw = root.atob(String(value || '')); return decodeURIComponent(Array.prototype.map.call(raw, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16)).slice(-2); }).join('')); } catch (ignore) { return clean(value, 600); } }
  function cacheKey(id, kind, category) { return id + ':' + kind + ':' + String(category || 'all'); }
  P.api = function (account, action, params, token, job) {
    var address; try { address = apiURL(account, action, params); } catch (e) { return Promise.reject(fail('format')); }
    return this.text(address, token, job).then(function (body) { canceled(token); var data; try { data = JSON.parse(body); } catch (ignore) { throw fail('api'); } if (!data || typeof data !== 'object') throw fail('api'); return data; });
  };
  P.testXtream = function (values) {
    var self = this, account; try { account = credentials(values); } catch (e) { return Promise.reject(e); }
    var job = {token:{cancelled:false}, task:null}, key = 'xtream-test';
    if (self.jobs[key]) { self.jobs[key].token.cancelled = true; if (self.jobs[key].task) self.jobs[key].task.cancel(); }
    self.jobs[key] = job;
    var result = self.api(account, '', {}, job.token, job).then(function (data) {
      var user = data.user_info || {}, info = data.server_info || {};
      if (Number(user.auth) !== 1 || String(user.status).toLowerCase() !== 'active') throw fail('auth');
      account.formats = Array.isArray(user.allowed_output_formats) ? user.allowed_output_formats.map(function(f){return String(f).toLowerCase();}).filter(function (f) { return /^(ts|m3u8|rtmp)$/.test(f); }) : [];
      if (!account.formats.length) throw fail('output');
      account.format = account.formats.indexOf('m3u8') >= 0 ? 'm3u8' : account.formats.indexOf('ts') >= 0 ? 'ts' : account.formats[0];
      account.timezone = clean(info.timezone, 80); account.serverTime = Number(info.timestamp_now) || 0;
      account.maxConnections = Math.max(0, Number(user.max_connections) || 0); account.expires = Number(user.exp_date) || 0;
      account.categories = {};
      return ['live','vod','series'].reduce(function (p, kind) { return p.then(function () { return self.api(account, 'get_' + kind + '_categories', {}, job.token, job).then(function (rows) {
        if (!Array.isArray(rows)) throw fail('api');
        account.categories[kind] = rows.slice(0, 1000).map(function (r) { return {id:clean(r.category_id, 40), name:clean(r.category_name, 120), parent:clean(r.parent_id || r.parent_category_id || '', 40)}; });
      }); }); }, Promise.resolve()).then(function () { canceled(job.token); return account; });
    });
    job.promise = result.then(function (v) { if(self.jobs[key]===job)delete self.jobs[key]; return v; }, function (e) { if(self.jobs[key]===job)delete self.jobs[key]; throw e.iptv ? e : fail('network'); });
    return job.promise;
  };
  P.saveXtream = function (name, account, id) {
    name = clean(name, 100); if (!name || !account || !account.categories) throw fail('format');
    var next = this.copy(), old = id && this.find(id), list = {id:old ? old.id : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2,8), name:name, kind:'xtream', address:'', account:clone(account), enabled:old ? old.enabled : true, channels:[], updatedAt:Date.now(), lastError:'', guide:'', guideMode:old&&old.guideMode||'auto', guideOffset:old&&old.guideOffset||0};
    var guide=account.server+'/xmltv.php?username='+encodeURIComponent(account.username)+'&password='+encodeURIComponent(account.password);list.guide=old&&old.guideCustom?old.guide:guide;list.guideCustom=!!(old&&old.guideCustom);
    if (!old && next.lists.length >= 30) throw IPTV.error('size');
    if (old) { next.lists = next.lists.map(function (l) { return l.id === id ? list : l; }); Object.keys(next.cache).forEach(function (k) { if (k.indexOf(id + ':') === 0) delete next.cache[k]; }); }
    else next.lists.push(list);
    this.commit(next); return list;
  };
  P.noteSource = function (id, message, category) { var next = this.copy(), list = next.lists.filter(function (l) { return l.id === id; })[0]; if (list) { list.lastError = clean(message, 220); if(category!==undefined)list.lastCategory=String(category);try { this.commit(next); } catch (ignore) {} } };
  P.cacheBytes = function (state) { return unescape(encodeURIComponent(JSON.stringify((state || this.state).cache || {}))).length; };
  P.putCache = function (key, rows) {
    var next = this.copy(), budget = Math.min(512, Math.max(64, Number(next.settings.cacheKiB) || 256)) * 1024;
    next.cache[key] = {at:Date.now(), rows:rows};
    function pinned(k){return k.indexOf(':live:')>=0&&(k===key||next.lists.some(function(l){return l.kind==='xtream'&&k===cacheKey(l.id,'live',l.lastCategory);}));}
    while (this.cacheBytes(next) > budget) { var keys = Object.keys(next.cache).sort(function (a,b) { return Number(pinned(a))-Number(pinned(b))||next.cache[a].at - next.cache[b].at; }); if (!keys.length) break; delete next.cache[keys[0]]; }
    try { this.commit(next); } catch (e) { if (e.code !== 'size') throw e; delete next.cache[key]; this.commit(next); }
    // A large category remains session-only; do not grow persistent state or keep all categories in RAM.
    if(key.indexOf(':live:')>=0){this.transientLive={};this.transientLive[key]={at:Date.now(),rows:rows};}else{this.transient={};this.transient[key]={at:Date.now(),rows:rows};}return rows;
  };
  P.clearCache = function () { if(this.disk)this.disk.clear();this.cancel(); var next = this.copy(); next.cache = {}; next.guides = {}; this.transient = {}; this.transientLive={};this.commit(next); };
  P.channelsFor = function (list) {
    if (list.kind !== 'xtream' || this.previewList && list.id === this.previewList.id) return list.channels;
    var self = this, seen = {}, result = [];
    Object.keys(this.state.cache).concat(Object.keys(this.transientLive)).forEach(function (key) { if (key.indexOf(list.id + ':live:') !== 0) return; var entry = self.transientLive[key] || self.state.cache[key]; entry.rows.forEach(function (row) { if (!seen[row.id]) { seen[row.id] = true; result.push(row); } }); }); return result;
  };
  P.fetchXtream = function (id, kind, category, force, accountOverride) {
    var self = this, list = self.find(id) || (accountOverride ? {id:id,account:accountOverride} : null), account = list && list.account, key = cacheKey(id, kind, category), cached = self.transientLive[key] || self.transient[key] || self.state.cache[key], ttl = Math.max(1, Number(self.state.settings.refreshHours) || 3) * 3600000;
    if (!account || ['live','vod','series'].indexOf(kind) < 0) return Promise.reject(fail('format'));
    if (!force && cached && Date.now() - cached.at < ttl) return Promise.resolve(cached.rows);
    if (self.jobs[key]) return self.jobs[key].promise;
    var job = {token:{cancelled:false},task:null}; self.jobs[key] = job;
    var p = self.api(account, kind === 'series' ? 'get_series' : 'get_' + kind + '_streams', category ? {category_id:category} : {}, job.token, job).then(function (data) {
      if (!Array.isArray(data) || data.length > 20000) throw fail('api');
      var groups = account.categories[kind] || [], group = groups.filter(function (r) { return r.id === String(category); })[0], seen = {};
      var rows = data.filter(function (r) { var id = String(kind === 'series' ? r.series_id : r.stream_id); if (!/^\d+$/.test(id) || seen[id]) return false; seen[id] = true; return true; }).map(function (r) { return {id:String(kind === 'series' ? r.series_id : r.stream_id), name:clean(r.name), tvgId:clean(r.epg_channel_id), logo:IPTV.web(r.stream_icon || r.cover), group:group ? group.name : clean(r.category_id), category:String(r.category_id || category || ''), extension:/^[a-z0-9]{1,8}$/i.test(r.container_extension || '') ? r.container_extension : 'mp4', adult:Number(r.is_adult) === 1 || /(?:^|[^a-z])(?:xxx|adult|erotik|18\+)(?:$|[^a-z])/i.test(group&&group.name||'')}; });
      canceled(job.token);
      if (!accountOverride) { if (!self.find(id) || self.find(id).account.username !== account.username || self.find(id).account.server !== account.server) throw IPTV.error('cancel'); if(!self.disk)self.putCache(key, rows);else{if(kind==='live'){self.transientLive={};self.transientLive[key]={at:Date.now(),rows:rows};}else{self.transient={};self.transient[key]={at:Date.now(),rows:rows};}} self.noteSource(id, '',kind==='live'?category:undefined); }
      return rows;
    });
    job.promise = p.then(function (v) { if(self.jobs[key]===job)delete self.jobs[key]; return v; }, function (e) { if(self.jobs[key]===job)delete self.jobs[key]; if (!e.cancelled && !accountOverride) self.noteSource(id, e.iptv ? e.message : fail('network').message); throw e.iptv ? e : fail('network'); }); return job.promise;
  };
  var baseCard=P.card,baseChannel=P.channel;
  P.card=function(list,row){var card=baseCard.call(this,list,row);if(list.kind==='xtream')card.iptvRecord={id:row.id,name:row.name,tvgId:row.tvgId,logo:row.logo,group:row.group,category:row.category,adult:row.adult};return card;};
  P.channel=function(card){var item=baseChannel.call(this,card),list=this.find(card.iptvList);if(item)return item;if(list&&list.enabled&&list.kind==='xtream'&&card.iptvRecord&&String(card.iptvRecord.id)===String(card.iptvChannel))return {list:list,channel:card.iptvRecord};return null;};
  var saveAccount=P.saveXtream;
  P.saveXtream=function(name,account,id){var self=this,old=id&&this.find(id),changed=old&&old.account&&(old.account.server!==account.server||old.account.username!==account.username||old.account.password!==account.password);var result=saveAccount.call(this,name,account,id);if(changed&&this.disk){this.cancel();this.transient={};this.transientLive={};this.diskInvalid=this.diskInvalid||{};this.diskInvalid[id]=true;this.disk.clear(null,id+':').then(function(){delete self.diskInvalid[id];},function(){});}return result;};
  P.cachedRows=function(key){var e=this.transientLive[key]||this.transient[key]||this.state.cache[key];return e&&e.rows;};
  P.browseXtream=function(id,kind,category,force,accountOverride){var self=this,key=cacheKey(id,kind,category),epoch=this.generation;
    if(accountOverride||!this.disk)return this.fetchXtream(id,kind,category,force,accountOverride);
    return (this.diskInvalid&&this.diskInvalid[id]?Promise.resolve(null):this.disk.get(key,force?true:false,this.state.settings.refreshHours*3600000)).then(function(entry){if(epoch!==self.generation)throw IPTV.error('cancel');if(entry&&!force){if(kind==='live'){self.transientLive={};self.transientLive[key]={at:entry.at,rows:entry.value};}else{self.transient={};self.transient[key]={at:entry.at,rows:entry.value};}return entry.value;}
      return self.fetchXtream(id,kind,category,force,accountOverride).then(function(rows){return self.disk.put(key,rows,'data',self.state.settings.cacheMiB).then(function(saved){self.cacheWriteFailed=!saved;return rows;});});});
  };
  P.refresh = function (id, force, options) {
    var self = this, list = self.find(id);
    if (!list || list.kind !== 'xtream') {
            if(id&&self.jobs[id])return self.jobs[id].promise;
      if(list&&!force&&!(options&&options.address)&&Date.now()-list.updatedAt<Math.max(1,Number(self.state.settings.refreshHours)||3)*3600000)return Promise.resolve(list);
      var task=oldRefresh.call(self,id,true,options),tracked=id&&self.jobs[id];
      var result=task.then(function(r){self.noteSource(r.id,'');return r;},function(e){if(id&&!e.cancelled)self.noteSource(id,e.message);throw e;});
      if(tracked)tracked.promise=result;return result;
    }
    return self.testXtream(list.account).then(function (account) { var next = self.copy(), l = next.lists.filter(function (r) { return r.id === id; })[0]; if (!l) throw IPTV.error('cancel'); var format = l.account.format; if (account.formats.indexOf(format) >= 0) account.format = format; l.account = account; l.updatedAt = Date.now(); l.lastError = ''; self.commit(next); return l.lastCategory?self.browseXtream(id,'live',l.lastCategory,true).then(function(){return self.find(id);}):l; }, function (e) { if (!e.cancelled) self.noteSource(id,e.message); throw e; });
  };
  P.streamURL = function (account, kind, id, extension) { if (!/^\d+$/.test(String(id)) || !/^[a-z0-9]{1,8}$/i.test(extension)) throw fail('api'); return account.server+'/'+kind+'/'+encodeURIComponent(account.username)+'/'+encodeURIComponent(account.password)+'/'+id+'.'+extension; };
  P.source = function (card) {
    if(card.xtreamMedia){var media=card.xtreamMedia,list=this.find(media.list);if(!list||!list.enabled||list.kind!=='xtream')throw IPTV.error('missing');return [{id:'xtream-vod-'+media.id,label:'Xtream',url:this.streamURL(list.account,media.kind==='series'?'series':'movie',media.id,media.extension),type:media.extension==='m3u8'?'hls':'mp4',preferredEngine:'avplay',transport:'native',userList:'iptv-'+list.id,iptv:true,subtitles:[]}];}
    var item = this.channel(card); if (!item) throw IPTV.error('missing'); if (item.list.kind !== 'xtream') return oldSource.call(this,card);
    var a = item.list.account, format = a.format; if (a.formats.indexOf(format) < 0 || !/^(ts|m3u8)$/.test(format)) throw fail('output');
    return [{id:'xtream-'+item.channel.id,label:'Xtream · '+format.toUpperCase(),url:this.streamURL(a,'live',item.channel.id,format),type:format==='m3u8'?'hls':'ts',live:true,isLive:true,preferredEngine:format==='ts'?'avplay':'html5',transport:'native',status:'ready',iptv:true,userList:'iptv-'+item.list.id,subtitles:[]}];
  };
  P.offsetFor = function (list) { return list.guideMode === 'manual' ? Number(list.guideOffset || 0) : list.guideMode === 'auto' ? 0 : Number(this.state.settings.guideOffset || 0); };
  P.guideStatus = function (id) { var list=this.find(id),data=this.state.guides[id],channels=this.channelsFor(list),pending=0,unmatched=channels.filter(function(c){var entry=data&&data.channels[c.tvgId||c.id];if(list.kind==='xtream'&&!list.guideCustom&&!entry){pending++;return false;}return !entry||!entry.programmes.length;});return {updatedAt:data&&data.updatedAt||0,pending:pending,unmatched:unmatched.map(function(c){return c.name;})}; };
  P.shortGuide = function (id,channelId,force) {
    var self=this,list=self.find(id),channel=list&&self.channelsFor(list).filter(function(c){return c.id===channelId;})[0],key='epg:'+id+':'+channelId;
    if(!channel||list.kind!=='xtream')return Promise.reject(IPTV.error('guide'));
    var existing=self.state.guides[id],old=existing&&existing.channels[channel.tvgId||channel.id];
    if(!force&&old&&Date.now()-(old.updatedAt||0)<900000)return Promise.resolve(old);
    if(self.jobs[key])return self.jobs[key].promise;
    var job={token:{cancelled:false},task:null};self.jobs[key]=job;
    var p=self.api(list.account,'get_short_epg',{stream_id:channel.id,limit:8},job.token,job).then(function(data){canceled(job.token);if(!Array.isArray(data.epg_listings))throw IPTV.error('guide');var programmes=data.epg_listings.map(function(r){return {start:Number(r.start_timestamp)*1000,stop:Number(r.stop_timestamp||r.end_timestamp)*1000,title:decode(r.title),description:decode(r.description).slice(0,600)};}).filter(function(r){return r.start>0&&r.stop>r.start;}).sort(function(a,b){return a.start-b.start;});var next=self.copy();if(!self.find(id))throw IPTV.error('cancel');var g=next.guides[id]||{channels:{}};g.updatedAt=Date.now();g.channels[channel.tvgId||channel.id]={updatedAt:Date.now(),programmes:programmes,logo:''};next.guides[id]=g;self.commit(next);return g;});
    job.promise=p.then(function(v){if(self.jobs[key]===job)delete self.jobs[key];return v;},function(e){if(self.jobs[key]===job)delete self.jobs[key];throw e.cancelled?e:IPTV.error('guide');});return job.promise;
  };
  P.refreshGuide = function(id,force,progress){var self=this,list=self.find(id);if(!list||list.kind!=='xtream'||list.guideCustom)return oldGuide.call(self,id,force);var channels=self.channelsFor(list).slice(0,force?100:9),until=Date.now()+30000,done=0;return channels.reduce(function(p,c){return p.then(function(){if(Date.now()>=until)return;return self.shortGuide(id,c.id,force).then(function(){done++;if(progress)progress(done,channels.length);});});},Promise.resolve()).then(function(){return self.state.guides[id]||{channels:{}};});};
  P.played = function(card){if(card.iptvList&&this.previewList&&card.iptvList===this.previewList.id)return;var next=this.copy(),key=card.contentId;next.recent=next.recent.filter(function(r){return r.contentId!==key;});next.recent.unshift({contentId:key,providerId:card.providerId,iptvList:card.iptvList||'',iptvChannel:card.iptvChannel||'',title:card.title,category:card.xtreamCategory||'',at:Date.now()});next.recent=next.recent.slice(0,30);this.commit(next);};
  P.moveChannel = function(card,delta){var cards=this.cards(),key=card.iptvList+':'+card.iptvChannel,self=this;cards.sort(function(a,b){return (self.state.order[a.iptvList+':'+a.iptvChannel]||0)-(self.state.order[b.iptvList+':'+b.iptvChannel]||0);});var index=cards.map(function(c){return c.iptvList+':'+c.iptvChannel;}).indexOf(key),target=Math.max(0,Math.min(cards.length-1,index+delta));if(index<0)return;var row=cards.splice(index,1)[0];cards.splice(target,0,row);var next=this.copy();cards.forEach(function(c,i){next.order[c.iptvList+':'+c.iptvChannel]=i+1;});next.settings.sort='custom';this.commit(next);};
  P.remove = function(id){if(this.disk)this.disk.clear(null,id+':');oldRemove.call(this,id);var next=this.copy();Object.keys(next.cache).forEach(function(k){if(k.indexOf(id+':')===0)delete next.cache[k];});next.recent=next.recent.filter(function(r){return r.iptvList!==id;});this.transient={};this.transientLive={};this.commit(next);};
  P.testList = function(name,address){var job={token:{cancelled:false},task:null},self=this;this.jobs['list-test']=job;return self.text(address,job.token,job).then(function(body){job.body=body;return IPTV.parse(body,address,job.token,function(n,total,rows){if(self.reportListProgress)self.reportListProgress('parse',n,total,'',rows);});}).then(function(r){canceled(job.token);if(self.jobs['list-test']===job)delete self.jobs['list-test'];return {name:clean(name,100),address:address,parsed:r,body:job.body};},function(e){if(self.jobs['list-test']===job)delete self.jobs['list-test'];throw e;});};
  P.vodContent = function(id,row,kind){var list=this.find(id);if(!list||!list.account)throw IPTV.error('missing');return {contentId:'iptv:'+id+':'+kind+':'+row.id,providerId:'iptv',title:row.name,type:kind==='series'?'episode':'movie',pageUrl:'',poster:row.logo||'',xtreamMedia:{list:id,id:row.id,kind:kind,extension:row.extension||'mp4'},sources:[{id:'xtream-vod-'+row.id,label:'Xtream',url:this.streamURL(list.account,kind==='series'?'series':'movie',row.id,row.extension||'mp4'),type:/^(m3u8)$/.test(row.extension)?'hls':'mp4',preferredEngine:'avplay',transport:'native',userList:'iptv-'+id,iptv:true,subtitles:[]}]};};
  P.seriesInfo = function(id,seriesId){var list=this.find(id),self=this,job={token:{cancelled:false},task:null},key='series:'+id+':'+seriesId;if(!list)return Promise.reject(IPTV.error('missing'));this.jobs[key]=job;return self.api(list.account,'get_series_info',{series_id:seriesId},job.token,job).then(function(data){if(self.jobs[key]===job)delete self.jobs[key];if(!data.episodes||typeof data.episodes!=='object')throw fail('api');var out=[];Object.keys(data.episodes).forEach(function(season){(data.episodes[season]||[]).forEach(function(r){if(/^\d+$/.test(String(r.id)))out.push({id:String(r.id),name:clean(r.title),extension:clean(r.container_extension||'mp4',8),season:Number(r.season||season),episode:Number(r.episode_num)||0});});});return out.sort(function(a,b){return a.season-b.season||a.episode-b.episode;});},function(e){if(self.jobs[key]===job)delete self.jobs[key];throw e;});};
  P.vodInfo=function(id,row){var list=this.find(id),self=this,job={token:{cancelled:false},task:null},key='vod:'+id+':'+row.id;if(!list)return Promise.reject(IPTV.error('missing'));this.jobs[key]=job;return self.api(list.account,'get_vod_info',{vod_id:row.id},job.token,job).then(function(data){if(self.jobs[key]===job)delete self.jobs[key];var r=clone(row),info=data.info||{},movie=data.movie_data||{};if(movie.stream_id&&String(movie.stream_id)!==String(row.id))throw fail('api');r.description=clean(info.plot||info.description,1200);r.logo=IPTV.web(info.movie_image)||r.logo;r.name=clean(movie.name||r.name);if(/^[a-z0-9]{1,8}$/i.test(movie.container_extension||''))r.extension=movie.container_extension;return r;},function(e){if(self.jobs[key]===job)delete self.jobs[key];throw e;});};
  ['seriesInfo','vodInfo'].forEach(function(method){var read=P[method];P[method]=function(id,arg){var self=this,key=id+':detail:'+method+':'+(typeof arg==='object'?arg.id:arg);if(!self.disk)return read.apply(self,arguments);return (self.diskInvalid&&self.diskInvalid[id]?Promise.resolve(null):self.disk.get(key,false)).then(function(e){if(e)return e.value;return read.call(self,id,arg).then(function(v){return self.disk.put(key,v,'data',self.state.settings.cacheMiB).then(function(){return v;});});});};});
  IPTV.xtream={server:server,credentials:credentials,apiURL:apiURL,error:fail};
})(window);
