/* Remote-first live browser. One shared player; previews start only on explicit OK. */
(function(root){
 'use strict';
 var active=null;
 function t(a,b){return root.FilmI18n&&root.FilmI18n.language()==='en'?b:a;}
 function el(id){return document.getElementById(id);}
 function node(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
 function button(text,key,fn,cls){var b=node('button',cls||'',text);b.type='button';b.setAttribute('data-focus',key);b.onclick=fn;return b;}
 function focus(key){var n=document.querySelector('[data-focus="'+key+'"]');if(n){n.focus();if(n.scrollIntoView)n.scrollIntoView(false);}}
 function UI(app,service){
  this.app=app;this.a=app.catalog;this.service=service;this.tab='channels';this.query='';this.group='';this.source='';this.start=0;this.index=0;this.rows=[];this.selected=null;this.playing=null;this.preview=false;this.fullscreen=false;this.host=null;this.dialog=null;this.held={};this.notice='';this.returnKey='live-manage';this.favoriteKey='filmmerkezi.live-favorites.v1';this.siteFavorites={};this.refreshing=false;this.generation=0;
  try{this.siteFavorites=JSON.parse(root.localStorage.getItem(this.favoriteKey)||'{}');}catch(ignore){}
  this.siteHidden={};try{this.siteHidden=JSON.parse(root.localStorage.getItem('filmmerkezi.live-hidden.v1')||'{}');}catch(ignoreHidden){}
  var self=this;
  app.controller.on('open',function(c){if(self.playing&&root.FilmLiveChannels.identity(c)===root.FilmLiveChannels.identity(self.playing)){self.preview=true;self.layout();self.a.suspended=self.fullscreen;var returnKey=self.previewReturnKey||'live-channel-'+self.index;setTimeout(function(){if(!self.preview||self.fullscreen||!self.visible()||!self.playing||root.FilmLiveChannels.identity(self.playing)!==root.FilmLiveChannels.identity(c))return;var current=document.activeElement&&document.activeElement.getAttribute('data-focus');if(current&&current!==returnKey&&/^(?:live-|nav-|catalog-tools$|catalog-support$|site-change$)/.test(current))return;focus(returnKey);},0);}});
  app.controller.on('close',function(r){var id=r.content&&r.content.iptvList;if(id&&/^preview-/.test(id)&&!(r.reason==='replace'&&self.playing&&self.playing.iptvList===id)){if(root.FilmNativeTLS&&root.FilmNativeTLS.closeIPTV)root.FilmNativeTLS.closeIPTV('iptv-'+id).catch(function(){});if(self.service.previewList&&self.service.previewList.id===id)self.service.previewList=null;}if(r.reason==='replace')return;self.preview=false;self.fullscreen=false;self.playing=null;document.body.classList.remove('fm-live-preview');self.restorePlayerRect();self.info();});
  app.controller.on('change',function(){if(self.preview){if(app.controller.phase==='playing'&&!self.recorded&&self.playing){self.recorded=true;try{self.service.played(self.playing);}catch(ignore){self.message(t('Son kanal kaydedilemedi.','Could not save recent channel.'));}}self.layout();self.info();}});
  root.addEventListener('resize',function(){if(self.preview)self.layout();});
  this.timer=setInterval(function(){if(document.hidden||self.dialog)return;if(self.visible()){self.info();self.refresh(false);}},60000);
 }
 UI.prototype.visible=function(){return !!(this.a.screen&&this.a.screen.section==='live');};
 UI.prototype.restorePlayerRect=function(){['browser-video','av-player'].forEach(function(id){var n=el(id);if(n)['left','top','width','height','z-index','pointer-events','position'].forEach(function(k){n.style.removeProperty(k);});});};
 UI.prototype.clearLogos=function(){(this.logoTasks||[]).forEach(function(task){task.cancel();});(this.logoURLs||[]).forEach(function(url){root.URL.revokeObjectURL(url);});this.logoTasks=[];this.logoURLs=[];this.logoGeneration=(this.logoGeneration||0)+1;};
 UI.prototype.loadLogo=function(img,card){
  img.src='header-logo.png';
  if(!card.poster)return;
  if(!card.iptvList||!root.FilmNativeTLS||!root.FilmNativeTLS.requestIPTV||!root.FilmNativeTLS.supported()){img.src=card.poster;return;}
  var self=this,token=this.logoGeneration,task=root.MediaNetwork.request(card.poster,{userList:'iptv-'+card.iptvList,binary:true,kind:'logo',timeoutMs:8000,byteLimit:262144});this.logoTasks.push(task);
  task.promise.then(function(response){if(token!==self.logoGeneration||!img.parentNode)return;var type=(response.mimeType||'').split(';')[0];if(!/^image\/(?:png|jpeg|webp|gif|svg\+xml)$/.test(type))return;var url=root.URL.createObjectURL(new Blob([response.data],{type:type}));self.logoURLs.push(url);img.src=url;},function(){});
 };
 UI.prototype.leave=function(){this.endQuery(false);this.clearLogos();this.generation++;this.service.cancel();clearTimeout(this.guideTimer);if(this.preview||this.fullscreen){this.app.controller.stop('user');}this.service.previewList=null;this.preview=false;this.fullscreen=false;this.playing=null;document.body.classList.remove('fm-live-preview');document.body.classList.remove('fm-live-mode');this.host=null;};
 UI.prototype.favorite=function(card){if(card.providerId==='iptv')return !!this.service.state.favorites[card.iptvList+':'+card.iptvChannel];return !!this.siteFavorites[card.providerId+':'+card.contentId];};
 UI.prototype.toggle=function(card){if(!card)return;try{if(card.providerId==='iptv')this.service.preference('favorites',card.iptvList+':'+card.iptvChannel,!this.favorite(card));else{var next=JSON.parse(JSON.stringify(this.siteFavorites)),key=card.providerId+':'+card.contentId;if(next[key])delete next[key];else next[key]=true;root.localStorage.setItem(this.favoriteKey,JSON.stringify(next));this.siteFavorites=next;}this.drawRows();}catch(ignore){this.message(t('Favori kaydedilemedi.','Could not save favorite.'));}};
 UI.prototype.message=function(value){this.notice=value;var n=el('live-notice');if(n)n.textContent=value;};
 UI.prototype.data=function(){
  var self=this,s=this.a.screen,rows=[];
  var key=[this.tab,this.query,this.group,this.source,this.service.state.settings.sort,s.catalogRevision,(s.items||[]).length].join('|');
  if(this.dataItems===s.items&&this.dataState===this.service.state&&this.dataFavorites===this.siteFavorites&&this.dataKey===key)return this.rows;
  this.dataItems=s.items;this.dataState=this.service.state;this.dataFavorites=this.siteFavorites;this.dataKey=key;
  (s.items||[]).forEach(function(c){var list=c.variants||[c];list.forEach(function(v){if(v.isLive||v.catalogSection==='live'){var item={};Object.keys(v).forEach(function(k){item[k]=v[k];});item.liveSource=item.liveSource||item.providerId.toUpperCase();rows.push(item);}});});
  rows=rows.concat(this.service.cards(true));var unique={};rows=rows.filter(function(c){var key=c.providerId+'|'+c.contentId;if(unique[key])return false;unique[key]=true;return true;});
  if(root.ContentSafety)rows=root.ContentSafety.filter(rows);this.all=rows;
  rows=rows.filter(function(c){return (!self.group||c.liveCategory===self.group)&&(!self.source||(c.iptvList?'iptv:'+c.iptvList:c.providerId)===self.source);});rows=root.FilmLiveChannels.merge(rows);
  var terms=this.query.toLowerCase().replace(/\u0131/g,'i').replace(/\u0307/g,'').split(/\s+/).filter(Boolean);
  rows=rows.filter(function(c){return (self.tab==='hidden'?self.hidden(c):!self.hidden(c))&&(self.tab!=='recent'||root.FilmLiveChannels.members(c).some(function(v){return self.service.state.recent.some(function(r){return r.contentId===v.contentId;});}))&&(self.tab!=='favorites'||self.favorite(c))&&(self.tab!=='events'||c.liveKind==='event')&&terms.every(function(q){return c.title.toLowerCase().replace(/\u0131/g,'i').replace(/\u0307/g,'').indexOf(q)>=0;});});
  if(this.tab==='recent'){var recent=this.service.state.recent.map(function(r){return r.contentId;});rows.sort(function(a,b){return root.FilmLiveChannels.recentIndex(a,recent)-root.FilmLiveChannels.recentIndex(b,recent);});}else if(this.service.state.settings.sort==='name')rows.sort(function(a,b){return a.title.localeCompare(b.title);});else if(this.service.state.settings.sort==='custom')rows.sort(function(a,b){return (self.service.state.order[a.iptvList+':'+a.iptvChannel]||999999)-(self.service.state.order[b.iptvList+':'+b.iptvChannel]||999999);});
  this.rows=rows;this.index=Math.max(0,Math.min(this.index,rows.length-1));
  if(this.selected){var id=this.selected.contentId,found=rows.filter(function(c){return c.contentId===id;})[0];if(found)this.selected=found;else this.selected=rows[this.index]||null;}else this.selected=rows[this.index]||null;
  return rows;
 };
 UI.prototype.render=function(parent,s){
  var self=this,key=document.activeElement&&document.activeElement.getAttribute('data-focus');this.data();document.body.classList.add('fm-live-mode');
  var language=root.FilmI18n&&root.FilmI18n.language()||'tr';
  if(this.host&&this.host.parentNode===parent&&this.language===language){this.drawRows();return;}
  this.language=language;
  parent.textContent='';parent.classList.add('fm-live-content');this.rowSignature=null;this.categorySignature=null;
  this.host=node('section','fm-live-browser');parent.appendChild(this.host);
  var bar=node('div','fm-live-filters');this.host.appendChild(bar);
  var queryButton=button(this.query||t('Kanal ara','Search channels'),'live-query',function(){self.beginQuery();},'fm-live-query');bar.appendChild(queryButton);
  var search=node('input');search.type='search';search.maxLength=100;search.placeholder=t('Kanal ara','Search channels');search.setAttribute('data-focus','live-query-input');search.value=this.query;search.style.display='none';search.oninput=function(){self.query=search.value;queryButton.textContent=self.query||t('Kanal ara','Search channels');self.start=0;self.index=0;self.selected=null;self.drawRows();};search.onblur=function(){setTimeout(function(){if(self.queryEditing&&document.activeElement!==search)self.endQuery(false);},0);};bar.appendChild(search);
  bar.appendChild(button(t('Tüm kaynaklar','All sources'),'live-source',function(){var sources=[['',t('Tüm kaynaklar','All sources')]],seen={};self.all.forEach(function(c){var id=c.iptvList?'iptv:'+c.iptvList:c.providerId;if(!seen[id]){sources.push([id,c.liveSource||id]);seen[id]=true;}});self.choices(t('Kaynak','Source'),sources,self.source,function(v){self.source=v;self.start=0;self.selected=null;self.drawRows();});}));
  bar.appendChild(button(t('IPTV ayarları','IPTV settings'),'live-manage',function(){self.settings();}));
  var body=node('div','fm-live-body');this.host.appendChild(body);
  var categories=node('aside','fm-live-categories');categories.id='live-categories';body.appendChild(categories);
  var left=node('section','fm-live-left');body.appendChild(left);var listHead=node('div','fm-live-list-header');left.appendChild(listHead);
  var heading=node('div','fm-live-count');heading.id='live-count';listHead.appendChild(heading);
  listHead.appendChild(button(t('Sırala','Sort'),'live-sort',function(){self.choices(t('Kanal sırası','Channel order'),[['site',t('Kaynak sırası','Source order')],['name','A?Z'],['custom',t('Kullanıcı sırası','Custom order')]],self.service.state.settings.sort,function(v){self.service.preference('settings','sort',v);self.drawRows();});}));
  listHead.appendChild(button(t('Yenile','Refresh'),'live-refresh',function(){self.refresh(true);}));
  var rows=node('div','fm-live-rows');rows.id='live-rows';left.appendChild(rows);
  var right=node('div','fm-live-right');body.appendChild(right);var info=node('section','fm-live-info');info.id='live-info';right.appendChild(info);
  var preview=node('div','fm-live-video');preview.id='live-video-space';preview.appendChild(node('span','',t('Kanalı seçin ve izlemek için OK tuşuna basın','Select a channel and press OK to watch')));right.appendChild(preview);
  var actions=node('div','fm-live-actions');right.appendChild(actions);
  actions.appendChild(button(t('Tam ekran','Full screen'),'live-fullscreen',function(){if(!self.preview){if(self.selected)self.play(self.selected);}else self.expand();}));
  actions.appendChild(button(t('Favori','Favorite'),'live-favorite',function(){self.toggle(self.selected);}));
  actions.appendChild(button(t('Gizle','Hide'),'live-hide',function(){self.hide();}));
  var notice=node('p','fm-live-notice',this.notice||this.service.notice);notice.id='live-notice';notice.setAttribute('aria-live','polite');this.host.appendChild(notice);
  this.drawRows();if(key&&key.indexOf('live-')===0)focus(key);this.refresh(false);
 };
 UI.prototype.groups=function(){var seen={};this.all.forEach(function(c){if(c.liveCategory)seen[c.liveCategory]=true;});return Object.keys(seen).sort();};
 UI.prototype.hidden=function(c){return !!(this.service.state.hiddenGroups[c.liveCategory]||(c.providerId==='iptv'?this.service.state.hidden[c.iptvList+':'+c.iptvChannel]:this.siteHidden[c.providerId+':'+c.contentId]));};
 UI.prototype.categoryKey=function(){var index=this.groups().indexOf(this.group);return this.group&&index>=0?'live-category-'+index:'live-tab-'+this.tab;};
 UI.prototype.drawCategories=function(){
  var self=this,host=el('live-categories'),groups=this.groups(),signature=JSON.stringify([groups,this.tab,this.group,this.language]);if(!host||signature===this.categorySignature)return;this.categorySignature=signature;var focused=document.activeElement&&document.activeElement.getAttribute('data-focus');host.textContent='';host.appendChild(node('h2','',t('Kategoriler','Categories')));var list=node('div','fm-live-category-list');host.appendChild(list);
  [['channels',t('Tüm kanallar','All channels')],['events',t('Maçlar','Matches')],['favorites',t('Favoriler','Favorites')],['recent',t('Son izlenenler','Recent')]].forEach(function(v){var b=button(v[1],'live-tab-'+v[0],function(){self.tab=v[0];self.group='';self.start=0;self.index=0;self.selected=null;self.drawRows();focus('live-tab-'+v[0]);},'live-category-button');b.classList.toggle('selected',!self.group&&self.tab===v[0]);list.appendChild(b);});
  groups.forEach(function(group,i){var b=button(group,'live-category-'+i,function(){self.group=group;self.tab='channels';self.start=0;self.index=0;self.selected=null;self.drawRows();focus('live-category-'+i);},'live-category-button');b.classList.toggle('selected',self.group===group);list.appendChild(b);});
  var hidden=button(t('Gizlenenler','Hidden'),'live-tab-hidden',function(){self.tab='hidden';self.group='';self.start=0;self.index=0;self.selected=null;self.drawRows();focus('live-tab-hidden');},'live-category-button live-hidden-category');hidden.classList.toggle('selected',this.tab==='hidden');host.appendChild(hidden);
  if(focused&&/^live-(?:tab|category)-/.test(focused))focus(focused);
 };
 UI.prototype.beginQuery=function(){var input=this.host&&this.host.querySelector('[data-focus="live-query-input"]'),trigger=this.host&&this.host.querySelector('[data-focus="live-query"]');if(!input||!trigger)return;this.queryEditing=true;trigger.style.display='none';input.style.display='';input.focus();};
 UI.prototype.endQuery=function(returnFocus){if(!this.queryEditing)return;this.queryEditing=false;var input=this.host&&this.host.querySelector('[data-focus="live-query-input"]'),trigger=this.host&&this.host.querySelector('[data-focus="live-query"]');if(!input||!trigger)return;var active=document.activeElement;input.blur();input.style.display='none';trigger.style.display='';if(returnFocus||active===input||active===document.body)focus('live-query');};
 UI.prototype.drawRows=function(){
  if(!this.host||!el('live-rows'))return;var self=this,rows=this.data(),oldKey=document.activeElement&&document.activeElement.getAttribute('data-focus');this.start=Math.max(0,Math.min(this.start,Math.max(0,rows.length-9)));var host=el('live-rows');
  this.drawCategories();
  var signature=JSON.stringify([this.start,rows.length,this.tab,this.group,this.source,this.language,rows.slice(this.start,this.start+9).map(function(c){return [c.contentId,c.title,c.poster,c.liveSource,c.liveCategory,self.favorite(c)];})]);
  if(signature===this.rowSignature){this.info();return;}this.clearLogos();this.rowSignature=signature;host.textContent='';
  var sourceButton=this.host.querySelector('[data-focus="live-source"]'),sortButton=this.host.querySelector('[data-focus="live-sort"]');
  if(sourceButton){var current=this.all.filter(function(c){return (c.iptvList?'iptv:'+c.iptvList:c.providerId)===self.source;})[0];sourceButton.textContent=current?current.liveSource:t('Tüm kaynaklar','All sources');}
  if(sortButton)sortButton.textContent=t('Sırala','Sort');
  rows.slice(this.start,this.start+9).forEach(function(c,local){var index=self.start+local,b=button('', 'live-channel-'+index,function(){self.select(index);self.play(c);},'fm-live-row');b.setAttribute('data-live-index',index);var logo=node('img');logo.alt='';logo.loading='lazy';self.loadLogo(logo,c);logo.onerror=function(){if(logo.getAttribute('src')!=='header-logo.png')logo.src='header-logo.png';};b.appendChild(node('span','live-number',('0'+(index+1)).slice(index+1<100?-2:0)));b.appendChild(logo);var label=node('span','live-row-name');label.appendChild(node('strong','',c.title));label.appendChild(node('small','',c.liveSource+(c.liveCategory?' · '+c.liveCategory:'')));b.appendChild(label);b.appendChild(node('span','live-star',self.favorite(c)?'★':'☆'));b.onfocus=function(){self.select(index);};host.appendChild(b);});
  if(!rows.length)host.appendChild(node('p','',t('Gösterilecek kanal yok. IPTV ayarlarından liste ekleyebilirsiniz.','No channels to display. Add a list in IPTV settings.')));
  var title=this.group||(this.tab==='events'?t('Maçlar','Matches'):this.tab==='favorites'?t('Favoriler','Favorites'):this.tab==='hidden'?t('Gizlenenler','Hidden'):this.tab==='recent'?t('Son izlenenler','Recent'):t('Tüm kanallar','All channels')),count=el('live-count');count.textContent='';count.appendChild(node('strong','',title));count.appendChild(node('small','',rows.length+' '+t('kanal','channels')));
  var hideButton=this.host.querySelector('[data-focus=live-hide]');if(hideButton)hideButton.textContent=this.tab==='hidden'?t('Geri getir','Restore'):t('Gizle','Hide');
  
  this.info();if(oldKey&&oldKey.indexOf('live-channel-')===0)focus('live-channel-'+this.index);
 };
 UI.prototype.select=function(index){this.index=index;this.selected=this.rows[index]||null;this.info();var self=this,c=this.selected,item=c&&c.providerId==='iptv'&&this.service.channel(c);if(item&&item.list.kind==='xtream'&&this.guideChannel!==c.contentId){this.guideChannel=c.contentId;clearTimeout(this.guideTimer);this.guideTimer=setTimeout(function(){if(!self.visible()||!self.selected||self.selected.contentId!==c.contentId)return;self.service.shortGuide(item.list.id,item.channel.id,false).then(function(){if(self.visible())self.info();},function(){});},600);}};
 UI.prototype.info=function(){
  var n=el('live-info'),c=this.selected;if(!n)return;
  var infoKey=JSON.stringify([c&&c.contentId,c&&c.title,c&&c.description,this.playing&&this.playing.contentId,this.app.controller.phase,this.language,Math.floor(Date.now()/60000)]);
  if(n.getAttribute('data-info-key')===infoKey&&this.infoState===this.service.state)return;this.infoState=this.service.state;n.setAttribute('data-info-key',infoKey);n.textContent='';if(!c){n.appendChild(node('h2','',t('Canlı yayınlar','Live broadcasts')));return;}
  n.appendChild(node('h2','',c.title));n.appendChild(node('p','',c.liveSource+(c.liveCategory?' · '+c.liveCategory:'')));
  if(c.unsupported)n.appendChild(node('p','',t('Bu kayıt özel çözümleyici veya istek başlıkları gerektiriyor.','This entry requires a resolver or custom request headers.')));
  if(c.providerId==='iptv'){var item=this.service.channel(c),g=item&&this.service.guide(item.list,item.channel),offset=item?this.service.offsetFor(item.list)*60000:0;
    var clockView=this.app.view;
    function clock(time){var d=new Date(time+offset);return clockView&&clockView.formatEndTime?clockView.formatEndTime(d):('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}
    if(g&&g.current){n.appendChild(node('strong','',g.current.title));n.appendChild(node('p','',clock(g.current.start)+' – '+clock(g.current.stop)));n.appendChild(node('p','live-description',g.current.description));}else n.appendChild(node('p','',t('Program bilgisi yok; yayın izlenebilir.','No programme information; the stream is available.')));
    if(g&&g.next)n.appendChild(node('small','',t('Sıradaki: ','Next: ')+g.next.title+' · '+clock(g.next.start)));
  }else if(c.description)n.appendChild(node('p','live-description',c.description));
  if(this.playing)n.appendChild(node('small','',t('Oynayan: ','Playing: ')+this.playing.title));
  if(this.preview&&this.app.controller.phase==='error')n.appendChild(node('p','',t('Yayın açılamadı. Bağlantı veya mevcut WGT desteği sınırlı olabilir; başka kanal deneyebilirsiniz.','The stream could not be played. Connectivity or WGT support may be limited; try another channel.')));
 };
 UI.prototype.play=function(card,refresh){
  if(this.playing&&root.FilmLiveChannels.identity(this.playing)===root.FilmLiveChannels.identity(card)&&this.preview&&!refresh){this.expand();return;}
  var keepFullscreen=!!(this.preview&&this.fullscreen),content=root.PlayerCore.copy(card);content.isLive=true;content.catalogSection='live';content.iptvPreview=card.providerId==='iptv'&&!keepFullscreen;delete content.iptvViewport;var viewport=el('live-video-space');if(viewport&&!keepFullscreen){var vr=viewport.getBoundingClientRect();content.iptvViewport={x:Math.floor(vr.left*960/root.innerWidth)*2,y:Math.floor(vr.top*540/root.innerHeight)*2,width:Math.max(2,Math.floor(vr.width*960/root.innerWidth)*2),height:Math.max(2,Math.floor(vr.height*540/root.innerHeight)*2)};}content.sources=[];
  try{if(card.providerId==='iptv')this.service.source(card);}catch(e){this.message(e.message);return;}
  if(this.playing&&root.FilmLiveChannels.identity(this.playing)!==root.FilmLiveChannels.identity(card))this.previousChannel=this.playing;
  this.recorded=false;
  this.previewReturnKey=document.activeElement&&document.activeElement.getAttribute('data-focus')||'live-channel-'+this.index;
  this.playing=card;this.preview=true;this.fullscreen=keepFullscreen;
  this.app.open(content);this.a.suspended=keepFullscreen;this.layout();
 };
 UI.prototype.layout=function(){
  if(this.previewQuality)this.previewQuality();
  document.body.classList.toggle('fm-live-preview',this.preview&&!this.fullscreen);
  if(this.preview&&!this.fullscreen){el('shell').style.display='block';if(el('player-ui'))el('player-ui').style.display='block';}
  var av=root.webapis&&root.webapis.avplay,space=el('live-video-space');if(space&&this.preview){var r=space.getBoundingClientRect(),sx=1920/root.innerWidth,sy=1080/root.innerHeight;
    ['browser-video','av-player'].forEach(function(id){var n=el(id);if(!n)return;if(this.fullscreen){['left','top','width','height','z-index','pointer-events','position'].forEach(function(k){n.style.removeProperty(k);});}else{var nativeSurface=id==='av-player';n.style.setProperty('left',(nativeSurface?0:r.left)+'px','important');n.style.setProperty('top',(nativeSurface?0:r.top)+'px','important');n.style.setProperty('width',(nativeSurface?root.innerWidth:r.width)+'px','important');n.style.setProperty('height',(nativeSurface?root.innerHeight:r.height)+'px','important');n.style.setProperty('position','fixed','important');n.style.setProperty('z-index',nativeSurface?'0':'10','important');}},this);
    if(av&&this.app.controller.engineId&&this.app.controller.engineId()==='avplay'){try{var snapshot=this.app.controller.snapshot||{},signature=[this.fullscreen,r.left,r.top,r.width,r.height,this.app.controller.phase,snapshot.videoWidth,snapshot.videoHeight].join('|');if(this.lastRectSignature===signature)return;this.lastRectSignature=signature;if(this.fullscreen){av.setDisplayRect(0,0,1920,1080);if(av.setDisplayMethod)av.setDisplayMethod(this.app.controller.settings.aspect==='zoom'?'PLAYER_DISPLAY_MODE_FULL_SCREEN':'PLAYER_DISPLAY_MODE_LETTER_BOX');}else{var x=r.left*sx,y=r.top*sy,w=r.width*sx,h=r.height*sy;if(snapshot.videoWidth&&snapshot.videoHeight&&this.app.controller.settings.aspect!=='zoom'){var ratio=snapshot.videoWidth/snapshot.videoHeight;if(w/h>ratio){var width=h*ratio;x+=(w-width)/2;w=width;}else{var height=w/ratio;y+=(h-height)/2;h=height;}}av.setDisplayRect(Math.floor(x/2)*2,Math.floor(y/2)*2,Math.max(2,Math.floor(w/2)*2),Math.max(2,Math.floor(h/2)*2));if(av.setDisplayMethod)av.setDisplayMethod('PLAYER_DISPLAY_MODE_FULL_SCREEN');}}catch(ignore){}}

  }
 };
 UI.prototype.expand=function(){this.fullscreen=true;this.layout();el('shell').style.display='none';this.app.view.show();};
 UI.prototype.startLast=function(){
  if(this.startupTried||!this.service.state.settings.startLast||!this.service.state.recent.length)return Promise.resolve(false);
  if(root.FilmSetupWizard&&root.FilmSetupWizard.running()||root.FilmRepositorySetup&&root.FilmRepositorySetup.pending())return Promise.resolve(false);
  this.startupTried=true;var self=this,last=this.service.state.recent[0],list=last.iptvList&&this.service.find(last.iptvList);
  if(last.iptvList&&(!list||!list.enabled))return Promise.resolve(false);
  var ready=list&&list.kind==='xtream'&&last.category?this.service.browseXtream(list.id,'live',last.category,false):Promise.resolve();
  return ready.then(function(){self.a.navigate('live');var attempts=0;return new Promise(function(resolve){function find(){if(self.app.controller.content){resolve(false);return;}self.data();var card=self.all.filter(function(c){return c.contentId===last.contentId;})[0];if(card){self.play(card);resolve(true);}else if(++attempts<8)setTimeout(find,250);else{self.message(t('Son kanal bulunamadı; kanal listesinden seçim yapabilirsiniz.','Last channel is unavailable; choose one from the channel list.'));resolve(false);}}find();});},function(){self.message(t('Son kanal açılamadı; kayıtlar korundu.','Last channel could not be opened; records were kept.'));return false;});
 };
 UI.prototype.collapse=function(){this.fullscreen=false;this.layout();this.app.view.menu=null;this.app.view.menuParents=[];el('menu-shade').style.display='none';focus('live-channel-'+this.index);};
 UI.prototype.hide=function(){var c=this.selected;if(!c)return;var hidden=this.hidden(c);try{if(c.providerId==='iptv'){this.service.preference('hidden',c.iptvList+':'+c.iptvChannel,!hidden);if(hidden&&this.service.state.hiddenGroups[c.liveCategory])this.service.preference('hiddenGroups',c.liveCategory,false);}else{var next=JSON.parse(JSON.stringify(this.siteHidden)),key=c.providerId+':'+c.contentId;if(hidden)delete next[key];else next[key]=true;root.localStorage.setItem('filmmerkezi.live-hidden.v1',JSON.stringify(next));this.siteHidden=next;this.dataState=null;}if(!hidden&&this.playing&&this.playing.contentId===c.contentId)this.app.controller.stop('discard');this.selected=null;this.drawRows();focus('live-hide');}catch(e){this.message(e.message);}};
 UI.prototype.refresh=function(force){
  if(this.refreshing)return;var self=this,generation=this.service.generation;this.refreshing=true;
  if(force)this.message(t('IPTV listeleri yenileniyor…','Refreshing IPTV lists…'));
  var lists=this.service.state.lists.filter(function(l){return l.enabled&&(l.address||l.kind==='xtream');});var p=force?lists.reduce(function(p,l){return p.then(function(){if(generation!==self.service.generation)throw root.FilmIPTV.error('cancel');return self.service.refresh(l.id,true).catch(function(){self.notice=t('Bazı listeler yenilenemedi; eski kanallar korundu.','Some lists could not be refreshed; previous channels were kept.');});});},Promise.resolve()):this.service.due();
  p.then(function(){if(generation!==self.service.generation)throw root.FilmIPTV.error('cancel');return self.service.state.lists.filter(function(l){var g=self.service.state.guides[l.id],attempt=self.service.guideAttemptAt[l.id]||0;return l.enabled&&l.guide&&(force||Date.now()-attempt>=root.FilmIPTV.ttl&&(!g||Date.now()-g.updatedAt>=root.FilmIPTV.ttl));}).reduce(function(p,l){return p.then(function(){if(generation!==self.service.generation)throw root.FilmIPTV.error('cancel');return self.service.refreshGuide(l.id,force).catch(function(e){if(!e.cancelled)self.notice=e.message;});});},Promise.resolve());}).then(function(){self.refreshing=false;if(self.visible()){self.message(self.notice||t('Listeler hazır.','Lists ready.'));self.drawRows();}},function(){self.refreshing=false;self.message(t('İşlem tamamlanamadı; mevcut kanallar korundu.','Could not complete; previous channels were kept.'));});
  if(force&&this.a.screen&&!this.a.screen.loading)this.a.refreshCatalog();
 };
 UI.prototype.overlay=function(title,returnKey){
  if(this.dialog)this.service.cancel();
  if(this.dialog&&this.dialog.parentNode)this.dialog.parentNode.removeChild(this.dialog);
  this.returnKey=returnKey||'settings-iptv-xtream';var host=el('settings-options');
  if(!host||!this.a.panel||this.a.panel.kind!=='tools'||this.a.panel.settingsCategory!=='iptv'){this.settings();host=el('settings-options');}
  if(!host)return node('section','fm-iptv-dialog');
  host.textContent='';host.classList.add('fm-iptv-settings');var shade=node('div','fm-iptv-inline'),box=node('section','fm-iptv-dialog');shade.appendChild(box);box.appendChild(node('h2','',title));host.appendChild(shade);this.dialog=shade;return box;
 };
 UI.prototype.closeDialog=function(){var key=this.returnKey,liveChoice=this.dialog&&this.dialog.classList.contains('fm-live-choice');this.disposeSettings();if(liveChoice){focus(key);return;}var settings=this.a.experience&&this.a.experience.settings;if(settings&&settings.active()&&this.a.panel.settingsCategory==='iptv')settings.drawOptions(key&&key.indexOf('settings-iptv-')===0?key:'settings-iptv-xtream');};
 UI.prototype.choices=function(title,values,current,save){var self=this,box;if(!this.a.panel&&this.visible()){this.returnKey=document.activeElement&&document.activeElement.getAttribute('data-focus');var shade=node('div','fm-live-choice');box=node('section','fm-iptv-dialog');box.appendChild(node('h2','',title));shade.appendChild(box);this.host.appendChild(shade);this.dialog=shade;}else box=this.overlay(title,document.activeElement&&document.activeElement.getAttribute('data-focus'));values.forEach(function(pair,i){if(typeof pair==='string')pair=[pair,pair||t('Tümü','All')];box.appendChild(button((pair[0]===current?'✓ ':'')+pair[1],'iptv-choice-'+i,function(){try{var dialog=self.dialog;save(pair[0]);if(self.dialog===dialog)self.closeDialog();}catch(e){self.message(e.message);}},'iptv-choice'));});box.appendChild(button(t('Geri','Back'),'iptv-back',function(){self.closeDialog();}));focus('iptv-choice-0');};
 UI.prototype.formError=function(message){var target=this.dialog&&this.dialog.querySelector('.iptv-error');if(target)target.textContent=message;};
 UI.prototype.importLocal=function(name,text){var self=this,dialog=this.dialog,job={token:{cancelled:false},task:null};this.service.jobs.localImport=job;this.service.importText(name,text,'',null,job.token).then(function(){delete self.service.jobs.localImport;if(self.dialog!==dialog)return;self.settings();self.drawRows();},function(e){delete self.service.jobs.localImport;if(self.dialog===dialog)self.formError(e.message);});};
 UI.prototype.files=function(){
  var self=this,box=this.overlay(t('Cihazdaki M3U dosyaları','M3U files on device'),'iptv-device-files');box.appendChild(node('p','',t('Dosyalar aranıyor…','Looking for files…')));var found=[],remaining=2;
  function done(){if(--remaining)return;if(!self.dialog||!self.dialog.contains(box))return;box.textContent='';box.appendChild(node('h2','',t('M3U dosyaları','M3U files')));found.slice(0,60).forEach(function(f,i){box.appendChild(button(f.name,'iptv-local-'+i,function(){f.readAsText(function(text){if(self.dialog&&self.dialog.contains(box))self.importLocal(f.name,text);},function(){self.formError(t('Dosya okunamadı.','Could not read file.'));},'UTF-8');}));});if(!found.length)box.appendChild(node('p','',t('Erişilebilir dosya bulunamadı. Liste adresiyle ekleyebilirsiniz.','No accessible files found. You can add a list URL.')));box.appendChild(node('p','iptv-error',''));box.appendChild(button(t('Geri','Back'),'iptv-back',function(){self.settings();}));focus(found.length?'iptv-local-0':'iptv-back');}
  ['downloads','documents'].forEach(function(dir){try{root.tizen.filesystem.resolve(dir,function(d){d.listFiles(function(files){files.forEach(function(f){if(!f.isDirectory&&/\.m3u8?$/i.test(f.name)&&f.fileSize<=2097152)found.push(f);});done();},done);},done,'r');}catch(ignore){done();}});
 };
 UI.prototype.key=function(e){
  if(e.__liveHandled)return true;
  if(e.defaultPrevented)return false;var code=e.keyCode||e.which,key=document.activeElement&&document.activeElement.getAttribute('data-focus'),self=this;
  function handled(){e.__liveHandled=true;e.preventDefault();return true;}
  if(this.a.panel&&this.a.panel.kind==='tools'&&(!this.dialog||!key||key.indexOf('settings-')===0))return false;
  if(this.dialog){
    if(document.activeElement&&document.activeElement.tagName==='INPUT'){
      if([13,65376,27,10009,65385].indexOf(code)>=0){document.activeElement.blur();focus('iptv-save');if(!this.dialog.querySelector('[data-focus="iptv-save"]'))focus('iptv-back');return handled();}return true;
    }
    if(code===37&&this.dialog.classList.contains('fm-iptv-inline')){focus('settings-category-iptv');return handled();}
    if(code===27||code===10009){var back=this.dialog.querySelector('[data-focus="iptv-back"]');if(back)back.click();else this.closeDialog();return handled();}
    var buttons=Array.prototype.filter.call(this.dialog.querySelectorAll('button,input'),function(b){return !b.disabled&&b.type!=='file'&&b.getClientRects().length;}),i=buttons.indexOf(document.activeElement);
    if([37,38,39,40].indexOf(code)>=0){var target=buttons[Math.max(0,Math.min(buttons.length-1,i+(code===38||code===37?-1:1)))];if(target)target.focus();return handled();}
    if(code===13){if(e.repeat||this.held[13])return handled();this.held[13]=true;if(document.activeElement&&document.activeElement.click)document.activeElement.click();return handled();}return false;
  }
  if(!this.visible())return false;
  if(code===427||code===428||code===10190){
    if(e.repeat||this.held[code])return handled();this.held[code]=true;
    if(code===10190){if(this.previousChannel)this.play(this.previousChannel,true);}
    else if(this.rows.length){var current=this.playing?this.rows.map(function(c){return root.FilmLiveChannels.identity(c);}).indexOf(root.FilmLiveChannels.identity(this.playing)):this.index;var next=(Math.max(0,current)+(code===427?1:-1)+this.rows.length)%this.rows.length;this.index=next;this.start=Math.max(0,next-4);this.selected=this.rows[next];this.drawRows();this.play(this.selected);}
    return handled();
  }
  if(this.fullscreen){if(code===27||code===10009){this.collapse();return handled();}return false;}
  if(this.a.panel)return false;
  if(this.queryEditing){
    if([13,65376,27,10009,65385].indexOf(code)>=0){if(code===13)this.held[13]=true;this.endQuery(true);return handled();}
    return true;
  }
  if(key==='live-query'){
    if(code===13){if(e.repeat||this.held[13])return handled();this.held[13]=true;this.beginQuery();return handled();}
    if([37,38,39,40,27,10009].indexOf(code)>=0){focus(code===40?(this.rows.length?'live-channel-'+this.index:this.categoryKey()):code===39?'live-source':'nav-live');return handled();}
  }
  if(this.preview){
    if(code===27||code===10009){this.app.controller.stop('discard');focus('live-channel-'+this.index);return handled();}
    // Player errors/auto-hide can focus invisible transport buttons or blur the
    // document. Preview navigation belongs to the channel browser in both cases.
    if([13,37,38,39,40].indexOf(code)>=0&&(!key||!/^live-|^nav-|^catalog-tools$|^site-change$/.test(key))){
      focus('live-channel-'+this.index);key=document.activeElement&&document.activeElement.getAttribute('data-focus');
      if(code===13)return handled();
    }
  }
  if(key&&key.indexOf('nav-')===0){
    if(code===13){if(e.repeat||this.held[13])return handled();this.held[13]=true;document.activeElement.click();return handled();}
    if(code===37||code===39){var nav=Array.prototype.filter.call(document.querySelectorAll('.catalog-nav button'),function(n){return n.getClientRects().length&&root.getComputedStyle(n).display!=='none';}),index=nav.indexOf(document.activeElement),next=nav[Math.max(0,Math.min(nav.length-1,index+(code===37?-1:1)))];if(next)next.focus();return handled();}
    if(code===40){focus('live-tab-channels');return handled();}
    if(code===38){focus('catalog-tools');return handled();}
  }
  if(this.preview&&(key==='catalog-tools'||key==='site-change')){
    if(code===13){if(e.repeat||this.held[13])return handled();this.held[13]=true;this.app.controller.stop('user');document.activeElement.click();return handled();}
    if([37,38,39,40].indexOf(code)>=0){focus(code===40?'nav-live':key==='catalog-tools'?'site-change':'catalog-tools');return handled();}
  }
  if(code===405){this.toggle(this.selected);return handled();}
  if(key&&key.indexOf('live-')===0){
    if(code===13){if(e.repeat||this.held[13])return handled();this.held[13]=true;document.activeElement.click();return handled();}
    if(code===27||code===10009){this.leave();this.a.navigate('home');return handled();}
    if([37,38,39,40].indexOf(code)<0)return false;
    var firstChannel=this.rows.length?'live-channel-'+this.index:'live-sort';
    if(key.indexOf('live-channel-')===0){
      if(code===38||code===40){var index=Math.max(0,Math.min(this.rows.length-1,this.index+(code===38?-1:1)));if(this.index===0&&code===38){focus('live-sort');return handled();}this.index=index;if(index<this.start)this.start=index;if(index>=this.start+9)this.start=index-8;this.drawRows();focus('live-channel-'+index);}
      else focus(code===39?'live-fullscreen':this.categoryKey());
    }else if(/^live-(?:tab|category)-/.test(key)){
      var categories=Array.prototype.slice.call(this.host.querySelectorAll('#live-categories button')),at=categories.indexOf(document.activeElement);
      if(code===39)focus(firstChannel);else if(code===37)focus('nav-live');else if(code===38&&at===0)focus('live-query');else{var category=categories[Math.max(0,Math.min(categories.length-1,at+(code===38?-1:1)))];if(category)focus(category.getAttribute('data-focus'));}
    }else if(['live-fullscreen','live-favorite','live-hide'].indexOf(key)>=0){var actions=['live-fullscreen','live-favorite','live-hide'],pos=actions.indexOf(key);if(code===38)focus(pos===1?'live-source':pos===2?'live-manage':firstChannel);else if(code===37&&pos===0)focus(firstChannel);else if(code===40)focus(actions[pos]);else focus(actions[Math.max(0,Math.min(2,pos+(code===37?-1:1)))]);
    }else if(key==='live-sort'||key==='live-refresh'){
      if(code===40)focus(firstChannel);else if(code===38)focus('live-query');else if(code===37)focus(key==='live-sort'?this.categoryKey():'live-sort');else focus(key==='live-sort'?'live-refresh':'live-fullscreen');
    }else if(key==='live-source'||key==='live-manage'){
      if(code===40)focus(key==='live-source'?'live-favorite':'live-hide');else if(code===38)focus('site-change');else if(code===37)focus(key==='live-manage'?'live-source':'live-query');else focus('live-manage');
    }
    return handled();
  }
  if(key==='nav-live'&&code===40){focus('live-tab-channels');return handled();}
  return false;
 };
 root.FilmLiveUI={UI:UI,attach:function(app,storage){var service=new root.FilmIPTV.Service(storage);app.iptv=service;active=new UI(app,service);app.liveUI=active;document.addEventListener('keyup',function(e){delete active.held[e.keyCode];});return active;},key:function(e){return active&&active.key(e);},settings:function(app){app.liveUI.settings();}};
})(window);
