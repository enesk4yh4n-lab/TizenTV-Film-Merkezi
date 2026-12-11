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
  var self=this;
  app.controller.on('open',function(c){if(self.playing&&c.contentId===self.playing.contentId){self.preview=true;self.fullscreen=false;self.layout();self.a.suspended=false;setTimeout(function(){if(self.preview&&!self.fullscreen)focus('live-fullscreen');},0);}});
  app.controller.on('close',function(r){if(r.reason==='replace')return;self.preview=false;self.fullscreen=false;self.playing=null;document.body.classList.remove('fm-live-preview');self.restorePlayerRect();self.info();});
  app.controller.on('change',function(){if(self.preview){self.layout();self.info();}});
  root.addEventListener('resize',function(){if(self.preview)self.layout();});
  this.timer=setInterval(function(){if(document.hidden)return;if(self.visible()){self.info();self.refresh(false);}},60000);
 }
 UI.prototype.visible=function(){return !!(this.a.screen&&this.a.screen.section==='live');};
 UI.prototype.restorePlayerRect=function(){['browser-video','av-player'].forEach(function(id){var n=el(id);if(n)['left','top','width','height','z-index','pointer-events','position'].forEach(function(k){n.style.removeProperty(k);});});};
 UI.prototype.leave=function(){this.endQuery(false);this.generation++;this.service.cancel();if(this.preview||this.fullscreen){this.app.controller.stop('user');}this.preview=false;this.fullscreen=false;this.playing=null;document.body.classList.remove('fm-live-preview');document.body.classList.remove('fm-live-mode');this.host=null;};
 UI.prototype.favorite=function(card){if(card.providerId==='iptv')return !!this.service.state.favorites[card.iptvList+':'+card.iptvChannel];return !!this.siteFavorites[card.providerId+':'+card.contentId];};
 UI.prototype.toggle=function(card){if(!card)return;try{if(card.providerId==='iptv')this.service.preference('favorites',card.iptvList+':'+card.iptvChannel,!this.favorite(card));else{var next=JSON.parse(JSON.stringify(this.siteFavorites)),key=card.providerId+':'+card.contentId;if(next[key])delete next[key];else next[key]=true;root.localStorage.setItem(this.favoriteKey,JSON.stringify(next));this.siteFavorites=next;}this.drawRows();}catch(ignore){this.message(t('Favori kaydedilemedi.','Could not save favorite.'));}};
 UI.prototype.message=function(value){this.notice=value;var n=el('live-notice');if(n)n.textContent=value;};
 UI.prototype.data=function(){
  var self=this,s=this.a.screen,rows=[];
  var key=[this.tab,this.query,this.group,this.source,this.service.state.settings.sort,s.catalogRevision,(s.items||[]).length].join('|');
  if(this.dataItems===s.items&&this.dataState===this.service.state&&this.dataFavorites===this.siteFavorites&&this.dataKey===key)return this.rows;
  this.dataItems=s.items;this.dataState=this.service.state;this.dataFavorites=this.siteFavorites;this.dataKey=key;
  (s.items||[]).forEach(function(c){var list=c.variants||[c];list.forEach(function(v){if(v.isLive||v.catalogSection==='live'){var item={};Object.keys(v).forEach(function(k){item[k]=v[k];});item.liveSource=item.liveSource||item.providerId.toUpperCase();rows.push(item);}});});
  rows=rows.concat(this.service.cards());var unique={};rows=rows.filter(function(c){var key=c.providerId+'|'+c.contentId;if(unique[key])return false;unique[key]=true;return true;});
  this.all=rows;
  var terms=this.query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  rows=rows.filter(function(c){return (self.tab!=='favorites'||self.favorite(c))&&(self.tab!=='events'||c.liveKind==='event')&&(!self.group||c.liveCategory===self.group)&&(!self.source||(c.iptvList?'iptv:'+c.iptvList:c.providerId)===self.source)&&terms.every(function(q){return c.title.toLocaleLowerCase().indexOf(q)>=0;});});
  if(this.service.state.settings.sort==='name')rows.sort(function(a,b){return a.title.localeCompare(b.title);});
  this.rows=rows;this.index=Math.max(0,Math.min(this.index,rows.length-1));
  if(this.selected){var id=this.selected.contentId,found=rows.filter(function(c){return c.contentId===id;})[0];if(found)this.selected=found;else this.selected=rows[this.index]||null;}else this.selected=rows[this.index]||null;
  return rows;
 };
 UI.prototype.render=function(parent,s){
  var self=this,key=document.activeElement&&document.activeElement.getAttribute('data-focus');this.data();document.body.classList.add('fm-live-mode');
  var language=root.FilmI18n&&root.FilmI18n.language()||'tr';
  if(this.host&&this.host.parentNode===parent&&this.language===language){this.drawRows();return;}
  this.language=language;
  parent.textContent='';parent.classList.add('fm-live-content');this.rowSignature=null;
  this.host=node('section','fm-live-browser');parent.appendChild(this.host);
  var top=node('div','fm-live-top');this.host.appendChild(top);top.appendChild(node('h1','','CANLI'));
  [['channels',t('Kanallar','Channels')],['events',t('Maçlar','Matches')],['favorites',t('Favoriler','Favorites')]].forEach(function(pair){top.appendChild(button(pair[1],'live-tab-'+pair[0],function(){self.tab=pair[0];self.start=0;self.index=0;self.selected=null;self.drawRows();focus('live-tab-'+pair[0]);},'live-tab'));});
  top.appendChild(button(t('IPTV ayarları','IPTV settings'),'live-manage',function(){self.settings();}));
  var bar=node('div','fm-live-filters');this.host.appendChild(bar);
  var queryButton=button(this.query||t('Kanal adı ara · OK ile klavye','Search channels · OK for keyboard'),'live-query',function(){self.beginQuery();},'fm-live-query');bar.appendChild(queryButton);
  var search=node('input');search.type='search';search.maxLength=100;search.placeholder=t('Kanal adı ara','Search channel name');search.setAttribute('data-focus','live-query-input');search.value=this.query;search.style.display='none';search.oninput=function(){self.query=search.value;queryButton.textContent=self.query||t('Kanal adı ara · OK ile klavye','Search channels · OK for keyboard');self.start=0;self.index=0;self.selected=null;self.drawRows();};search.onblur=function(){setTimeout(function(){if(self.queryEditing)self.endQuery(false);},0);};bar.appendChild(search);
  bar.appendChild(button(t('Kategori','Category'),'live-group',function(){self.choices(t('Kategori','Category'),[''].concat(self.groups()),self.group,function(v){self.group=v;self.start=0;self.selected=null;self.drawRows();});}));
  bar.appendChild(button(t('Kaynak','Source'),'live-source',function(){var sources=[['',t('Tüm kaynaklar','All sources')]],seen={};self.all.forEach(function(c){var id=c.iptvList?'iptv:'+c.iptvList:c.providerId;if(!seen[id]){sources.push([id,c.liveSource||id]);seen[id]=true;}});self.choices(t('Kaynak','Source'),sources,self.source,function(v){self.source=v;self.start=0;self.selected=null;self.drawRows();});}));
  bar.appendChild(button('A–Z','live-sort',function(){self.service.preference('settings','sort',self.service.state.settings.sort==='name'?'site':'name');self.drawRows();}));
  bar.appendChild(button(t('Yenile','Refresh'),'live-refresh',function(){self.refresh(true);}));
  var notice=node('p','fm-live-notice',this.notice||this.service.notice);notice.id='live-notice';notice.setAttribute('aria-live','polite');this.host.appendChild(notice);
  var body=node('div','fm-live-body');this.host.appendChild(body);var left=node('div','fm-live-left');body.appendChild(left);var heading=node('div','fm-live-count');heading.id='live-count';left.appendChild(heading);var rows=node('div','fm-live-rows');rows.id='live-rows';left.appendChild(rows);
  var right=node('div','fm-live-right');body.appendChild(right);var info=node('section','fm-live-info');info.id='live-info';right.appendChild(info);var preview=node('div','fm-live-video');preview.id='live-video-space';preview.appendChild(node('span','',t('Bir kanal seçip OK tuşuna basın.','Select a channel and press OK.')));right.appendChild(preview);
  var actions=node('div','fm-live-actions');right.appendChild(actions);actions.appendChild(button(t('Tam ekran','Full screen'),'live-fullscreen',function(){if(!self.preview){if(self.selected)self.play(self.selected);}else self.expand();}));actions.appendChild(button('★','live-favorite',function(){self.toggle(self.selected);}));actions.appendChild(button(t('Yayını yenile','Refresh stream'),'live-replay',function(){if(self.playing)self.play(self.playing,true);else if(self.selected)self.play(self.selected);}));actions.appendChild(button(t('Gizle','Hide'),'live-hide',function(){self.hide();}));
  this.host.appendChild(node('p','fm-live-help',t('↑↓ Kanal seç · ←→ Alan değiştir · OK Önizle / tam ekran · Sarı tuş Favori · Geri Dön','↑↓ Select channel · ←→ Change area · OK Preview / full screen · Yellow Favorite · Back')));
  this.drawRows();if(key&&key.indexOf('live-')===0)focus(key);this.refresh(false);
 };
 UI.prototype.groups=function(){var seen={};this.all.forEach(function(c){if(c.liveCategory)seen[c.liveCategory]=true;});return Object.keys(seen).sort();};
 UI.prototype.beginQuery=function(){var input=this.host&&this.host.querySelector('[data-focus="live-query-input"]'),trigger=this.host&&this.host.querySelector('[data-focus="live-query"]');if(!input||!trigger)return;this.queryEditing=true;trigger.style.display='none';input.style.display='';input.focus();};
 UI.prototype.endQuery=function(returnFocus){if(!this.queryEditing)return;this.queryEditing=false;var input=this.host&&this.host.querySelector('[data-focus="live-query-input"]'),trigger=this.host&&this.host.querySelector('[data-focus="live-query"]');if(!input||!trigger)return;var active=document.activeElement;input.blur();input.style.display='none';trigger.style.display='';if(returnFocus||active===input||active===document.body)focus('live-query');};
 UI.prototype.drawRows=function(){
  if(!this.host||!el('live-rows'))return;var self=this,rows=this.data(),oldKey=document.activeElement&&document.activeElement.getAttribute('data-focus');this.start=Math.max(0,Math.min(this.start,Math.max(0,rows.length-9)));var host=el('live-rows');
  var signature=JSON.stringify([this.start,rows.length,this.tab,this.language,rows.slice(this.start,this.start+9).map(function(c){return [c.contentId,c.title,c.poster,c.liveSource,c.liveCategory,self.favorite(c)];})]);
  if(signature===this.rowSignature){this.info();return;}this.rowSignature=signature;host.textContent='';
  var groupButton=this.host.querySelector('[data-focus="live-group"]'),sourceButton=this.host.querySelector('[data-focus="live-source"]'),sortButton=this.host.querySelector('[data-focus="live-sort"]');
  if(groupButton)groupButton.textContent=this.group||t('Tüm kategoriler','All categories');
  if(sourceButton){var current=this.all.filter(function(c){return (c.iptvList?'iptv:'+c.iptvList:c.providerId)===self.source;})[0];sourceButton.textContent=current?current.liveSource:t('Tüm kaynaklar','All sources');}
  if(sortButton)sortButton.textContent=this.service.state.settings.sort==='name'?'A–Z':t('Site sırası','Source order');
  rows.slice(this.start,this.start+9).forEach(function(c,local){var index=self.start+local,b=button('', 'live-channel-'+index,function(){self.select(index);self.play(c);},'fm-live-row');b.setAttribute('data-live-index',index);var logo=node('img');logo.alt='';logo.loading='lazy';logo.src=c.poster||'header-logo.png';logo.onerror=function(){if(logo.getAttribute('src')!=='header-logo.png')logo.src='header-logo.png';};b.appendChild(node('span','live-number',String(index+1)));b.appendChild(logo);var label=node('span','live-row-name');label.appendChild(node('strong','',c.title));label.appendChild(node('small','',c.liveSource+(c.liveCategory?' · '+c.liveCategory:'')));b.appendChild(label);b.appendChild(node('span','live-star',self.favorite(c)?'★':'☆'));b.onfocus=function(){self.select(index);};host.appendChild(b);});
  if(!rows.length)host.appendChild(node('p','',t('Gösterilecek kanal yok. IPTV ayarlarından liste ekleyebilirsiniz.','No channels to display. Add a list in IPTV settings.')));
  el('live-count').textContent=rows.length?t('Kanallar','Channels')+' · '+(this.start+1)+'–'+Math.min(this.start+9,rows.length)+' / '+rows.length:t('Kanal yok','No channels');
  Array.prototype.forEach.call(this.host.querySelectorAll('.live-tab'),function(b){b.classList.toggle('selected',b.getAttribute('data-focus')==='live-tab-'+self.tab);});
  this.info();if(oldKey&&oldKey.indexOf('live-channel-')===0)focus('live-channel-'+this.index);
 };
 UI.prototype.select=function(index){this.index=index;this.selected=this.rows[index]||null;this.info();};
 UI.prototype.info=function(){
  var n=el('live-info'),c=this.selected;if(!n)return;
  var infoKey=JSON.stringify([c&&c.contentId,c&&c.title,c&&c.description,this.playing&&this.playing.contentId,this.app.controller.phase,this.language,Math.floor(Date.now()/60000)]);
  if(n.getAttribute('data-info-key')===infoKey&&this.infoState===this.service.state)return;this.infoState=this.service.state;n.setAttribute('data-info-key',infoKey);n.textContent='';if(!c){n.appendChild(node('h2','',t('Canlı yayınlar','Live broadcasts')));return;}
  n.appendChild(node('h2','',c.title));n.appendChild(node('p','',c.liveSource+(c.liveCategory?' · '+c.liveCategory:'')));
  if(c.unsupported)n.appendChild(node('p','',t('Bu kayıt özel çözümleyici veya istek başlıkları gerektiriyor.','This entry requires a resolver or custom request headers.')));
  if(c.providerId==='iptv'){var item=this.service.channel(c),g=item&&this.service.guide(item.list,item.channel),offset=Number(this.service.state.settings.guideOffset||0)*60000;
    function clock(time){var d=new Date(time+offset);return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}
    if(g&&g.current){n.appendChild(node('strong','',g.current.title));n.appendChild(node('p','',clock(g.current.start)+' – '+clock(g.current.stop)));n.appendChild(node('p','live-description',g.current.description));}else n.appendChild(node('p','',t('Program bilgisi yok; yayın izlenebilir.','No programme information; the stream is available.')));
    if(g&&g.next)n.appendChild(node('small','',t('Sıradaki: ','Next: ')+g.next.title+' · '+clock(g.next.start)));
  }else if(c.description)n.appendChild(node('p','live-description',c.description));
  if(this.playing)n.appendChild(node('small','',t('Oynayan: ','Playing: ')+this.playing.title));
  if(this.preview&&this.app.controller.phase==='error')n.appendChild(node('p','',t('Yayın açılamadı. Bağlantı veya mevcut WGT desteği sınırlı olabilir; başka kanal deneyebilirsiniz.','The stream could not be played. Connectivity or WGT support may be limited; try another channel.')));
 };
 UI.prototype.play=function(card,refresh){
  if(this.playing&&this.playing.contentId===card.contentId&&this.preview&&!refresh){this.expand();return;}
  var content=root.PlayerCore.copy(card);content.isLive=true;content.catalogSection='live';content.sources=[];
  try{if(card.providerId==='iptv')this.service.source(card);}catch(e){this.message(e.message);return;}
  this.playing=card;this.preview=true;this.fullscreen=false;
  this.app.open(content);this.a.suspended=false;this.layout();
 };
 UI.prototype.layout=function(){
  document.body.classList.toggle('fm-live-preview',this.preview&&!this.fullscreen);
  if(this.preview&&!this.fullscreen){el('shell').style.display='block';if(el('player-ui'))el('player-ui').style.display='block';}
  var av=root.webapis&&root.webapis.avplay,space=el('live-video-space');if(space&&this.preview){var r=space.getBoundingClientRect(),sx=1920/root.innerWidth,sy=1080/root.innerHeight;
    ['browser-video','av-player'].forEach(function(id){var n=el(id);if(!n)return;if(this.fullscreen){['left','top','width','height','z-index','pointer-events','position'].forEach(function(k){n.style.removeProperty(k);});}else{n.style.setProperty('left',r.left+'px','important');n.style.setProperty('top',r.top+'px','important');n.style.setProperty('width',r.width+'px','important');n.style.setProperty('height',r.height+'px','important');n.style.setProperty('position','fixed','important');n.style.setProperty('z-index','10','important');}},this);
    if(av){try{if(this.fullscreen)av.setDisplayRect(0,0,1920,1080);else av.setDisplayRect(Math.round(r.left*sx),Math.round(r.top*sy),Math.round(r.width*sx),Math.round(r.height*sy));}catch(ignore){}}
  }
 };
 UI.prototype.expand=function(){this.fullscreen=true;this.layout();el('shell').style.display='none';this.app.view.show();};
 UI.prototype.collapse=function(){this.fullscreen=false;this.layout();this.app.view.menu=null;this.app.view.menuParents=[];el('menu-shade').style.display='none';focus('live-channel-'+this.index);};
 UI.prototype.hide=function(){var c=this.selected;if(!c)return;if(c.providerId!=='iptv'){this.message(t('Site kanalını gizlemek için ilgili siteyi pasifleştirebilirsiniz.','Site channels can be disabled through site management.'));return;}var self=this;this.choices(t('Kanal listeden gizlensin mi?','Hide this channel?'),[['no',t('Vazgeç','Cancel')],['yes',t('Gizle','Hide')]],'no',function(v){if(v==='yes'){self.service.preference('hidden',c.iptvList+':'+c.iptvChannel,true);self.selected=null;self.drawRows();}});};
 UI.prototype.refresh=function(force){
  if(this.refreshing)return;var self=this;this.refreshing=true;
  if(force)this.message(t('IPTV listeleri yenileniyor…','Refreshing IPTV lists…'));
  var lists=this.service.state.lists.filter(function(l){return l.enabled&&l.address;});var p=force?lists.reduce(function(p,l){return p.then(function(){return self.service.refresh(l.id,true).catch(function(){self.notice=t('Bazı listeler yenilenemedi; eski kanallar korundu.','Some lists could not be refreshed; previous channels were kept.');});});},Promise.resolve()):this.service.due();
  p.then(function(){return self.service.state.lists.filter(function(l){var g=self.service.state.guides[l.id],attempt=self.service.guideAttemptAt[l.id]||0;return l.enabled&&l.guide&&(force||Date.now()-attempt>=root.FilmIPTV.ttl&&(!g||Date.now()-g.updatedAt>=root.FilmIPTV.ttl));}).reduce(function(p,l){return p.then(function(){return self.service.refreshGuide(l.id,force).catch(function(e){if(!e.cancelled)self.notice=e.message;});});},Promise.resolve());}).then(function(){self.refreshing=false;if(self.visible()){self.message(self.notice||t('Listeler hazır.','Lists ready.'));self.drawRows();}},function(){self.refreshing=false;self.message(t('İşlem tamamlanamadı; mevcut kanallar korundu.','Could not complete; previous channels were kept.'));});
  if(force&&this.a.screen&&!this.a.screen.loading)this.a.refreshCatalog();
 };
 UI.prototype.overlay=function(title,returnKey){
  if(this.dialog)this.service.cancel();
  if(this.dialog&&this.dialog.parentNode)this.dialog.parentNode.removeChild(this.dialog);
  this.returnKey=returnKey||'live-manage';var shade=node('div','fm-iptv-overlay'),box=node('section','fm-iptv-dialog');shade.appendChild(box);box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.appendChild(node('h2','',title));document.body.appendChild(shade);this.dialog=shade;return box;
 };
 UI.prototype.closeDialog=function(){this.service.cancel();if(this.dialog&&this.dialog.parentNode)this.dialog.parentNode.removeChild(this.dialog);this.dialog=null;focus(this.returnKey);};
 UI.prototype.choices=function(title,values,current,save){var self=this,box=this.overlay(title,document.activeElement&&document.activeElement.getAttribute('data-focus'));values.forEach(function(pair,i){if(typeof pair==='string')pair=[pair,pair||t('Tümü','All')];box.appendChild(button((pair[0]===current?'✓ ':'')+pair[1],'iptv-choice-'+i,function(){try{save(pair[0]);self.closeDialog();}catch(e){self.message(e.message);}},'iptv-choice'));});box.appendChild(button(t('Geri','Back'),'iptv-back',function(){self.closeDialog();}));focus('iptv-choice-0');};
 UI.prototype.settings=function(){
  var self=this,box=this.overlay(t('IPTV ayarları','IPTV settings'),this.a.panel?'settings-iptv-open':'live-manage');box.appendChild(node('p','',t('Kendi M3U listenizi ekleyin. Bazı yayınlar mevcut WGT veya sunucu koşulları nedeniyle açılmayabilir.','Add your M3U list. Some streams may not play due to WGT or server limitations.')));
  box.appendChild(button(t('+ Liste adresi ekle','+ Add list URL'),'iptv-add',function(){self.form();}));
  var file=document.createElement('input');file.type='file';file.accept='.m3u,.m3u8,audio/x-mpegurl';file.style.display='none';file.onchange=function(){var f=file.files&&file.files[0];if(!f)return;if(f.size>2097152){self.formError(root.FilmIPTV.error('size').message);return;}var reader=new FileReader();reader.onload=function(){if(self.dialog&&self.dialog.contains(box))self.importLocal(f.name,reader.result);};reader.onerror=function(){self.formError(t('Dosya okunamadı.','File could not be read.'));};reader.readAsText(f,'UTF-8');};box.appendChild(file);
  if(!root.tizen&&root.FileReader)box.appendChild(button(t('Dosyadan ekle','Import file'),'iptv-file',function(){file.click();}));
  if(root.tizen&&root.tizen.filesystem)box.appendChild(button(t('Cihazdaki M3U dosyaları','M3U files on device'),'iptv-device-files',function(){self.files();}));
  this.service.state.lists.forEach(function(l,i){box.appendChild(button((l.enabled?'● ':'○ ')+l.name+' · '+l.channels.length,'iptv-list-'+i,function(){self.manage(l.id);},'iptv-list'));});
  box.appendChild(button(t('Rehber saat düzeltmesi: ','Guide time adjustment: ')+Number(this.service.state.settings.guideOffset||0)+' dk','iptv-offset',function(){self.choices(t('Rehber saat düzeltmesi','Guide time adjustment'),[-180,-120,-60,-30,0,30,60,120,180].map(function(v){return [v,String(v)+' dk'];}),self.service.state.settings.guideOffset||0,function(v){self.service.preference('settings','guideOffset',v);self.info();});}));
  box.appendChild(node('p','',t('Otomatik yenileme: 3 saat. Açılışta yayın kendiliğinden başlamaz.','Auto refresh: 3 hours. Playback does not start automatically.')));
  box.appendChild(button(t('Gizlenen kanalları geri getir','Restore hidden channels'),'iptv-unhide',function(){var next=self.service.copy();next.hidden={};self.service.commit(next);self.drawRows();self.formError(t('Gizlenen kanallar geri getirildi.','Hidden channels restored.'));}));
  box.appendChild(node('p','iptv-error',this.service.notice));box.appendChild(button(t('Geri','Back'),'iptv-back',function(){self.closeDialog();}));focus('iptv-add');
 };
 UI.prototype.formError=function(message){var target=this.dialog&&this.dialog.querySelector('.iptv-error');if(target)target.textContent=message;};
 UI.prototype.form=function(id,kind){
  var self=this,list=id&&this.service.find(id),box=this.overlay(kind==='guide'?t('Program rehberi','Programme guide'):t('IPTV listesi','IPTV list'),'iptv-add');
  function input(label,value,key){var l=node('label','',label),n=node('input');n.type='text';n.value=value||'';n.maxLength=key==='name'?100:4096;n.setAttribute('data-focus','iptv-input-'+key);l.appendChild(n);box.appendChild(l);return n;}
  var name=kind==='guide'?null:input(t('Görünen ad','Display name'),list&&list.name,'name'),address=input(kind==='guide'?t('XMLTV adresi','XMLTV URL'):t('M3U/M3U8 adresi','M3U/M3U8 URL'),list&&(kind==='guide'?list.guide:list.address),'address');address.autocomplete='off';address.spellcheck=false;
  box.appendChild(node('p','iptv-error',''));var save=button(t('Kaydet','Save'),'iptv-save',function(){
    if(save.disabled)return;try{
      if(kind==='guide'){self.service.edit(id,{guide:address.value});self.manage(id);return;}
      if(list&&address.value===list.address){self.service.edit(id,{name:name.value});self.manage(id);self.drawRows();return;}
      save.disabled=true;self.formError(t('Liste okunuyor…','Reading list…'));var dialog=self.dialog;
      self.service.refresh(id,true,{address:address.value,name:name.value}).then(function(){if(self.dialog!==dialog)return;if(self.playing&&self.playing.iptvList===id)self.app.controller.stop('user');self.settings();self.drawRows();},function(e){if(self.dialog!==dialog)return;save.disabled=false;self.formError(e.message);focus('iptv-save');});
    }catch(e){save.disabled=false;self.formError(e.message);}});box.appendChild(save);box.appendChild(button(t('Geri','Back'),'iptv-back',function(){self.settings();}));focus('iptv-input-'+(name?'name':'address'));
 };
 UI.prototype.manage=function(id){var self=this,l=this.service.find(id);if(!l){this.settings();return;}var box=this.overlay(l.name,'iptv-add');box.appendChild(node('p','',l.channels.length+' '+t('kanal','channels')));
  [[t('Adı / adresi değiştir','Change name / address'),function(){self.form(id);}],[l.enabled?t('Pasifleştir','Disable'):t('Etkinleştir','Enable'),function(){self.service.edit(id,{enabled:!l.enabled});if(l.enabled&&self.playing&&self.playing.iptvList===id)self.app.controller.stop('user');self.drawRows();self.manage(id);}],[t('Listeyi yenile','Refresh list'),function(){self.formError(t('Yenileniyor…','Refreshing…'));self.service.refresh(id,true).then(function(){self.drawRows();self.manage(id);},function(e){self.formError(e.message);});}],[t('XMLTV adresi','XMLTV URL'),function(){self.form(id,'guide');}],[t('Rehberi yenile','Refresh guide'),function(){self.formError(t('Rehber okunuyor…','Reading guide…'));self.service.refreshGuide(id,true).then(function(){self.info();self.formError(t('Rehber güncellendi.','Guide updated.'));},function(e){self.formError(e.message);});}],[t('Listeyi kaldır','Remove list'),function(){self.choices(t('Liste ve bu listeye ait favoriler kaldırılacak.','The list and its favorites will be removed.'),[['no',t('Vazgeç','Cancel')],['yes',t('Kaldır','Remove')]],'no',function(v){if(v==='yes'){self.service.remove(id);if(self.playing&&self.playing.iptvList===id)self.app.controller.stop('user');self.selected=null;self.drawRows();setTimeout(function(){self.settings();},0);}});}]].forEach(function(row,i){box.appendChild(button(row[0],'iptv-manage-'+i,row[1]));});box.appendChild(node('p','iptv-error',''));box.appendChild(button(t('Geri','Back'),'iptv-back',function(){self.settings();}));focus('iptv-manage-0');};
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
  if(this.dialog){
    if(document.activeElement&&document.activeElement.tagName==='INPUT'){
      if([13,65376,27,10009,65385].indexOf(code)>=0){document.activeElement.blur();focus('iptv-save');if(!this.dialog.querySelector('[data-focus="iptv-save"]'))focus('iptv-back');return handled();}return true;
    }
    if(code===27||code===10009){var back=this.dialog.querySelector('[data-focus="iptv-back"]');if(back)back.click();else this.closeDialog();return handled();}
    var buttons=Array.prototype.filter.call(this.dialog.querySelectorAll('button,input'),function(b){return !b.disabled&&b.type!=='file'&&b.getClientRects().length;}),i=buttons.indexOf(document.activeElement);
    if([37,38,39,40].indexOf(code)>=0){var target=buttons[Math.max(0,Math.min(buttons.length-1,i+(code===38||code===37?-1:1)))];if(target)target.focus();return handled();}
    if(code===13){if(e.repeat||this.held[13])return handled();this.held[13]=true;if(document.activeElement&&document.activeElement.click)document.activeElement.click();return handled();}return false;
  }
  if(!this.visible())return false;
  if(this.fullscreen){if(code===27||code===10009){this.collapse();return handled();}return false;}
  if(this.a.panel)return false;
  if(this.queryEditing){
    if([13,65376,27,10009,65385].indexOf(code)>=0){if(code===13)this.held[13]=true;this.endQuery(true);return handled();}
    return true;
  }
  if(key==='live-query'){
    if(code===13){if(e.repeat||this.held[13])return handled();this.held[13]=true;this.beginQuery();return handled();}
    if([37,38,39,40,27,10009].indexOf(code)>=0){focus(code===40?(this.rows.length?'live-channel-'+this.index:'live-tab-channels'):code===39?'live-group':code===37?'nav-live':'live-tab-'+this.tab);return handled();}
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
    if(key.indexOf('live-channel-')===0){
      if(code===38||code===40){var index=Math.max(0,Math.min(this.rows.length-1,this.index+(code===38?-1:1)));if(index===0&&this.index===0&&code===38){focus('live-query');return handled();}this.index=index;if(index<this.start)this.start=index;if(index>=this.start+9)this.start=index-8;this.drawRows();focus('live-channel-'+index);}
      else focus(code===39?'live-fullscreen':'nav-live');
    }else if(['live-fullscreen','live-favorite','live-replay','live-hide'].indexOf(key)>=0){var a=['live-fullscreen','live-favorite','live-replay','live-hide'],pos=a.indexOf(key);if(code===37&&pos===0||code===38)focus('live-channel-'+this.index);else focus(a[Math.max(0,Math.min(3,pos+(code===37?-1:1)))]);}
    else {var toolbar=Array.prototype.filter.call(this.host.querySelectorAll('.fm-live-top button,.fm-live-filters button,.fm-live-filters input'),function(n){return !n.disabled&&n.getClientRects().length;}),idx=toolbar.indexOf(document.activeElement);if(code===40)focus(this.rows.length?'live-channel-'+this.index:'live-manage');else if(code===38)focus('nav-live');else{var next=toolbar[Math.max(0,Math.min(toolbar.length-1,idx+(code===37?-1:1)))];if(next)next.focus();}}
    return handled();
  }
  if(key==='nav-live'&&code===40){focus('live-tab-channels');return handled();}
  return false;
 };
 root.FilmLiveUI={attach:function(app,storage){var service=new root.FilmIPTV.Service(storage);app.iptv=service;active=new UI(app,service);app.liveUI=active;document.addEventListener('keyup',function(e){delete active.held[e.keyCode];});return active;},key:function(e){return active&&active.key(e);},settings:function(app){app.liveUI.settings();}};
})(window);
