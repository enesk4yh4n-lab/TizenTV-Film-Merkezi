/* Shared catalog controls. Movement changes focus only. */
(function(root){
 'use strict';
 function tr(s){return root.FilmI18n?root.FilmI18n.text(s):s;}
 function t(a,b){return root.FilmI18n&&root.FilmI18n.language()==='en'?b:a;}
 function selection(value){value=value||{};var genres=(value.genres||[]).filter(function(g){return ['action','comedy','science-fiction','romance'].indexOf(g)>=0;}).slice(0,1);return {genres:genres,local:!genres.length&&!value.dubbed&&!!value.local&&!value.foreign,foreign:!genres.length&&!value.dubbed&&!!value.foreign&&!value.local,dubbed:!genres.length&&!!value.dubbed};}
 function selectionKey(value){var s=selection(value);return JSON.stringify([s.dubbed?'dubbed':s.genres[0]||'',s.local===s.foreign?'':s.local?'local':'foreign']);}
 function pendingSelection(s){var key=selectionKey(s.catalogSelection);if(!s.catalogDraft||s.catalogDraftBase!==key){s.catalogDraft=selection(s.catalogSelection);s.catalogDraftBase=key;}return s.catalogDraft;}
 function editSelection(a,s,id){if(['local','foreign','dubbed','action','comedy','science-fiction','romance'].indexOf(id)<0)return;var old=selection(s.catalogSelection),active=id==='local'||id==='foreign'||id==='dubbed'?old[id]:old.genres[0]===id;var draft={genres:[],local:false,foreign:false};if(!active){if(id==='local'||id==='foreign'||id==='dubbed')draft[id]=true;else draft.genres=[id];}s.catalogDraft=draft;s.catalogDraftBase=selectionKey(s.catalogSelection);applySelection(a,s,'catalog-filter-'+id);}
 function applySelection(a,s,focusKey){var draft=selection(pendingSelection(s)),current=s.catalogSelection||{},count=(current.genres||[]).length+(current.local?1:0)+(current.foreign?1:0)+(current.dubbed?1:0),changed=count>1||selectionKey(draft)!==selectionKey(current);if(changed)a.save();s.catalogSelection=draft;s.catalogDraft=selection(draft);s.catalogDraftBase=selectionKey(draft);s.focusKey=focusKey||'catalog-filter-local';a.renderFocusIntent=s.focusKey;
  if(!changed){a.render(true);return;}
  s.startRow=0;s.scroll=0;s.railOffsets={};s.catalogRevision=(s.catalogRevision||0)+1;delete s.orderedGrid;
  if(s.kind==='list'&&s.section!=='collections'){s.query=s.query||root.CatalogRuntime.listQuery(s.section);a.loadList(false);}else if(s.kind==='home')a.loadHome(false);else a.render(true);
 }
 function valid(options,type){return (options&&Array.isArray(options.quickFilters)?options.quickFilters:[]).slice(0,32).filter(function(r){return r&&/^[a-z0-9:-]{1,64}$/.test(r.id)&&typeof r.label==='string'&&r.label.length<=60&&Array.isArray(r.types)&&r.types.indexOf(type)>=0&&r.query&&typeof r.query==='object'&&!Array.isArray(r.query)&&JSON.stringify(r.query).length<=4096;});}
 function reset(a,s){delete s.catalogDraft;delete s.catalogDraftBase;s.catalogSelection={genres:[],local:false,foreign:false};s.localType='all';if(s.kind==='search')s.tab='all';s.quickFilter=null;s.filters={};s.collection='new';s.sort='source';s.startRow=0;s.scroll=0;s.episodeStart=0;s.focusKey='catalog-filter-local';if(s.kind==='list'){s.query=root.CatalogRuntime.listQuery(s.section);a.loadList(false);}else a.render(true);}
 function focusControl(a,n){if(!n)return;var area=document.getElementById('catalog-scroll'),top=area&&area.scrollTop;n.focus();if(area)area.scrollTop=top;if(a.screen)a.screen.focusKey=n.getAttribute('data-focus');}
 function refreshButton(a,parent){
  var s=a.screen;if(!s||['home','list'].indexOf(s.kind)<0||!parent)return;
  var b=document.getElementById('catalog-content').querySelector('[data-focus="catalog-refresh"]');
  if(!b){b=document.createElement('button');b.type='button';b.className='quiet-button';b.setAttribute('data-focus','catalog-refresh');b.onclick=function(){a.refreshCatalog();};parent.appendChild(b);}
  if(b.parentNode!==parent)parent.appendChild(b);
  if(parent.classList.contains('unified-status'))b.style.marginLeft='12px';
  var busy=!!(s.manualRefreshing||s.loading||s.refreshing||s.loadingMore||(s.unifiedProgress||s.data&&s.data.unifiedProgress||{}).running);
  b.textContent=busy?t('Yenileniyor…','Refreshing…'):s.refreshNotice==='done'?t('Güncellendi ✓','Updated ✓'):s.refreshNotice==='error'?t('Tekrar dene','Try again'):s.refreshNotice==='partial'?t('Kısmen yenilendi','Partially updated'):t('↻ Yenile','↻ Refresh');
  b.setAttribute('aria-busy',busy?'true':'false');b.setAttribute('aria-disabled',busy?'true':'false');
 }
 function updateCount(a,parent,heading){
  var s=a.screen;if(!s||['home','search','list','watchlist','history'].indexOf(s.kind)<0||!parent)return;
  var count=parent.querySelector('[data-toolbar-count]'),response=parent.querySelector('[data-focus="unified-status"],[data-focus="site-responses"]');
  heading=heading||parent.querySelector('.catalog-list-heading');
  var target=['watchlist','history'].indexOf(s.kind)<0&&response?response.parentNode:heading;
  if(!target)return;
  if(!count){count=document.createElement('span');count.className='catalog-note';count.setAttribute('data-toolbar-count','true');}
  if(target===heading){if(count.parentNode!==target)target.appendChild(count);}
  else target.insertBefore(count,response);
  var rows=s.kind==='home'?((s.data&&s.data.movies)||[]).concat((s.data&&s.data.series)||[],(s.data&&s.data.animation)||[],(s.data&&s.data.collections)||[]):a.gridItems(s),seen={},total=0;
  rows.forEach(function(c){var id=c.canonicalId||c.contentId;if(seen[id]||root.CatalogRevision&&!root.CatalogRevision.matches(c,s.catalogSelection))return;seen[id]=true;total++;});
  count.textContent=total+t(' içerik',' items');
 }
 function layout(a,parent){
  var s=a.screen;if(!s||['home','list','search','watchlist','history'].indexOf(s.kind)<0||s.section==='live')return;
  parent.classList.add('fm-compact-catalog');
  document.getElementById('catalog-scroll').classList.add('fm-compact-scroll');
  parent.classList.toggle('fm-catalog-has-status',!!parent.querySelector('.unified-status'));
  var bar=parent.querySelector('.fm-catalog-toolbar');if(!bar)return;
  var controls=parent.querySelector('.fm-catalog-controls');
  if(!controls){controls=document.createElement('div');controls.className='fm-catalog-controls';bar.parentNode.insertBefore(controls,bar);controls.appendChild(bar);}
  var stale=parent.querySelector('.catalog-stale');
  controls.classList.toggle('has-stale',!!stale);
  if(stale){
   var label=stale.querySelector('.fm-stale-label');
   if(!label&&stale.firstChild&&stale.firstChild.nodeType===3){label=document.createElement('span');label.className='fm-stale-label';label.textContent=stale.firstChild.nodeValue;label.title=label.textContent;stale.replaceChild(label,stale.firstChild);}
   if(stale.parentNode!==controls)controls.appendChild(stale);
  }
 }
 function draw(a,parent,heading,sort){
  var s=a.screen;if(!s||['home','search','list','watchlist','history'].indexOf(s.kind)<0)return;
  heading.classList.add('fm-list-title');
  var bar=parent.querySelector('.catalog-tabs');if(!bar){bar=document.createElement('div');bar.className='catalog-tabs';heading.parentNode.insertBefore(bar,heading.nextSibling);}bar.classList.add('fm-catalog-toolbar');
  function button(text,key,fn){var b=document.createElement('button');b.type='button';b.className='quiet-button';b.textContent=text;b.setAttribute('data-focus',key);b.onclick=fn;bar.appendChild(b);return b;}
  var filters=parent.querySelector('[data-focus=filters]');if(filters)filters.parentNode.removeChild(filters);
  Array.prototype.slice.call(bar.querySelectorAll('[data-focus^="quick-"],[data-focus^="catalog-filter-"],[data-focus="filters-clear"]')).forEach(function(n){n.parentNode.removeChild(n);});
  var draft=pendingSelection(s);
  [['local',t('Yerli','Local')],['foreign',t('Yabancı','Foreign')],['dubbed',t('Türkçe Dublaj','Turkish dubbed')],['action',t('Aksiyon','Action')],['comedy',t('Komedi','Comedy')],['science-fiction',t('Bilim Kurgu','Science fiction')],['romance',t('Romantik','Romance')]].forEach(function(pair){
   var key='catalog-filter-'+pair[0],chosen=pair[0]==='local'||pair[0]==='foreign'||pair[0]==='dubbed'?draft[pair[0]]:draft.genres.indexOf(pair[0])>=0;
   var b=button(pair[1],key,function(){editSelection(a,s,pair[0]);});b.classList.toggle('selected',!!chosen);b.setAttribute('aria-pressed',chosen?'true':'false');
  });
  bar.appendChild(sort);
  if(s.kind==='home'){
   var rail=parent.querySelector('[data-rail-kind="movies"]')||parent.querySelector('[data-rail-kind="series"]');
   if(rail)parent.insertBefore(bar,rail);
  }
  var status=parent.querySelector('.unified-status');
  if(!status && ['home','list'].indexOf(s.kind)>=0){var response=parent.querySelector('[data-focus="site-responses"]');if(response)status=response.parentNode;}
  if(['home','list'].indexOf(s.kind)>=0)refreshButton(a,status||heading);
  updateCount(a,parent,heading);
  layout(a,parent);
 }
 function panel(){return false;}
 function available(n){return n&&!n.disabled&&n.offsetWidth&&n.offsetHeight&&root.getComputedStyle(n).visibility!=='hidden';}
 function buttons(host){return Array.prototype.filter.call(host.querySelectorAll('button[data-focus]'),available);}
 function ancestor(n,cls){while(n&&n!==document.body){if(n.classList&&n.classList.contains(cls))return n;n=n.parentNode;}return null;}
 function place(a,n){
  if(!available(n))return;var bar=ancestor(n,'fm-catalog-toolbar');
  if(bar){var r=n.getBoundingClientRect(),b=bar.getBoundingClientRect(),scale=b.width/bar.offsetWidth;if(r.left<b.left+4)bar.scrollLeft-=(b.left+4-r.left)/scale;else if(r.right>b.right-4)bar.scrollLeft+=(r.right-b.right+4)/scale;}
  if(document.getElementById('catalog-content').contains(n))a.focus(n);else focusControl(a,n);
  if(a.screen)a.screen.focusKey=n.getAttribute('data-focus');
 }
 function position(n,area){var r=n.getBoundingClientRect(),shift=area.contains(n)?area.scrollTop*area.getBoundingClientRect().width/area.offsetWidth:0;return {left:r.left,right:r.right,top:r.top+shift,bottom:r.bottom+shift,x:(r.left+r.right)/2,y:(r.top+r.bottom)/2+shift};}
 function inStrip(n){var bar=ancestor(n,'fm-catalog-toolbar');if(!bar)return true;var r=n.getBoundingClientRect(),b=bar.getBoundingClientRect();return r.right>b.left+4&&r.left<b.right-4;}
 function pick(a,active,nodes,code){
  var area=document.getElementById('catalog-scroll'),r=position(active,area),horizontal=code===37||code===39,best=null,tier=Infinity,score=Infinity;
  nodes.forEach(function(n){if(n===active||!available(n)||!inStrip(n))return;var b=position(n,area),dx=b.x-r.x,dy=b.y-r.y,primary=horizontal?dx:dy;if(code===37||code===38?primary>=-2:primary<=2)return;
   var overlap=horizontal?Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top):Math.min(r.right,b.right)-Math.max(r.left,b.left),rank=overlap>2?0:1;if(horizontal&&rank)return;
   var gap=horizontal?Math.max(0,r.top-b.bottom,b.top-r.bottom):Math.max(0,r.left-b.right,b.left-r.right),value=Math.abs(primary)+gap*3+Math.abs(horizontal?dy:dx)*0.15;
   if(rank<tier||rank===tier&&value<score){tier=rank;score=value;best=n;}
  });return best;
 }
 function closestX(a,active,nodes){var r=active.getBoundingClientRect(),x=(r.left+r.right)/2,best=null,distance=Infinity;nodes.forEach(function(n){if(!available(n)||!inStrip(n))return;var b=n.getBoundingClientRect(),d=Math.abs((b.left+b.right)/2-x);if(d<distance){distance=d;best=n;}});return best;}
 function controlRow(a,active,nodes,up){var area=document.getElementById('catalog-scroll'),r=position(active,area),row=[],best=up?-Infinity:Infinity;nodes.forEach(function(n){if(!available(n)||!inStrip(n))return;var b=position(n,area);if(up?b.y>=r.top-2:b.y<=r.bottom+2)return;if(Math.abs(b.y-best)<3)row.push(n);else if(up?b.y>best:b.y<best){best=b.y;row=[n];}});return closestX(a,active,row);}
 function grid(a,index){var s=a.screen,row=Math.floor(index/6);s.focusKey='card-'+index;if(row<(s.startRow||0)||row>=(s.startRow||0)+10){a.saveScroll();s.startRow=Math.max(0,row-3);a.renderFocusIntent=s.focusKey;a.render(true);}place(a,a.findFocus(s.focusKey));}
 function move(a,code){
  if(a.panel)return false;var active=document.activeElement,key=active&&active.getAttribute('data-focus'),s=a.screen,content=document.getElementById('catalog-content'),header=document.querySelector('.catalog-header');if(!active||!s||!content)return true;
  if(key==='catalog-support'&&code===40){place(a,a.findFocus('site-change'));return true;}
  if(s.kind==='home'&&code===38&&active.hasAttribute('data-rail')){
   var resumeRail=s.rails&&s.rails[Number(active.getAttribute('data-rail'))];
   if(resumeRail&&resumeRail.kind==='continue'){place(a,a.findFocus('nav-home'));return true;}
  }
  if((key==='catalog-sort'||key==='search-sort')&&code===39&&available(a.findFocus('unified-status'))){place(a,a.findFocus('unified-status'));return true;}
  if(key==='unified-status'&&code===37){place(a,a.findFocus(s.kind==='search'?'search-sort':'catalog-sort'));return true;}
  if(key==='unified-status'&&code===40&&available(a.findFocus('catalog-stale-refresh'))){place(a,a.findFocus('catalog-stale-refresh'));return true;}
  if(s.kind==='detail'){
   var detailTarget=available(a.findFocus('detail-play'))?a.findFocus('detail-play'):a.findFocus('detail-description');
   if(key==='detail-back'&&code===39){place(a,detailTarget);return true;}
   if(/^season-/.test(key||'')&&(code===38||code===39)){
    var seasons=buttons(content.querySelector('.season-tabs')),seasonIndex=seasons.indexOf(active);
    place(a,code===39&&seasons[seasonIndex+1]||detailTarget);return true;
   }
  }
  if(active.hasAttribute('data-nav')&&(code===37||code===39)){
   var tabs=buttons(document.querySelector('.catalog-nav')),tabIndex=tabs.indexOf(active)+(code===39?1:-1);
   place(a,tabs[tabIndex]||(code===39?a.findFocus('site-change'):active));return true;
  }
  if(active.hasAttribute('data-nav')&&code===40){
   var area=document.getElementById('catalog-scroll');
   if((s.startRow||0)>0){s.startRow=0;s.scroll=0;a.renderFocusIntent=key;a.render(true);}
   else if(area.scrollTop){area.scrollTop=0;s.scroll=0;}
  }
  var controls=buttons(content).filter(function(n){return !n.hasAttribute('data-card-index');}),head=buttons(header),target=null,index,at,group=ancestor(active,'episode-entry'),bar=ancestor(active,'fm-catalog-toolbar');
  if(group){var entries=Array.prototype.slice.call(content.querySelectorAll('.episode-entry')),options=/^episode-options-/.test(key||'');at=entries.indexOf(group);
   if(code===37||code===39)target=group.querySelector(code===39?'.episode-options':'.episode-button');
   else if(code===38&&at===0)target=a.findFocus('episodes-before')||content.querySelector('.season-tabs .selected')||content.querySelector('[data-focus^="season-"]');
   else if(code===40&&at===entries.length-1)target=a.findFocus('episodes-after');
   else if(entries[at+(code===38?-1:1)])target=entries[at+(code===38?-1:1)].querySelector(options?'.episode-options':'.episode-button');
   place(a,target);return true;
  }
  if(active.hasAttribute('data-card-index')){
   index=Number(active.getAttribute('data-card-index'));var rail=active.getAttribute('data-rail');
   if(rail!==null){rail=Number(rail);if(code===37||code===39){at=index+(code===39?1:-1);if(at>=0&&at<s.rails[rail].items.length)a.railMove(rail,code===39?1:-1,at);return true;}
    var next=rail+(code===38?-1:1);if(s.rails[next]){var column=index-(s.railOffsets[rail]||0);at=Math.min(s.rails[next].items.length-1,(s.railOffsets[next]||0)+column);
     var between=controlRow(a,active,controls,code===38),nextCard=a.findFocus('rail-'+next+'-'+at);
     if(between&&nextCard&&(code===38?position(between,document.getElementById('catalog-scroll')).y>position(nextCard,document.getElementById('catalog-scroll')).y:position(between,document.getElementById('catalog-scroll')).y<position(nextCard,document.getElementById('catalog-scroll')).y)){place(a,between);return true;}
     a.railMove(next,1,at);return true;}
    target=controlRow(a,active,controls,code===38);place(a,target);return true;
   }
   var total=a.gridItems().length;at=index+(code===37?-1:code===39?1:code===38?-6:6);
   if(code===37||code===39){if(at>=0&&at<total&&Math.floor(at/6)===Math.floor(index/6))grid(a,at);return true;}
   if(at>=0&&at<total){grid(a,at);return true;}if(code===40&&Math.floor(index/6)<Math.floor((total-1)/6)){grid(a,total-1);return true;}
   target=code===40&&a.findFocus('load-more')||controlRow(a,active,controls,code===38);if(!target&&code===38)target=pick(a,active,head,code);place(a,target);return true;
  }
  if(key==='load-more'&&code===38){at=a.gridItems().length-1;if(at>=0)grid(a,at);else place(a,content.querySelector('.fm-catalog-toolbar [aria-pressed="true"]')||a.findFocus('catalog-filter-local')||a.findFocus('catalog-sort'));return true;}
  if(bar&&(code===37||code===39)){var peers=buttons(bar);at=peers.indexOf(active)+(code===39?1:-1);place(a,peers[at]||pick(a,active,controls,code));return true;}
  if(bar&&code===40&&a.gridItems().length){var firstRow=Array.prototype.slice.call(content.querySelectorAll('.catalog-card[data-focus]')).slice(0,6),entry=closestX(a,active,firstRow);if(entry)grid(a,Number(entry.getAttribute('data-card-index'))%6);return true;}
  var cards=Array.prototype.filter.call(content.querySelectorAll('.catalog-card[data-focus]'),function(n){if(!available(n))return false;var r=n.getAttribute('data-rail'),i=Number(n.getAttribute('data-card-index'));return r!==null?i>=(s.railOffsets[r]||0)&&i<(s.railOffsets[r]||0)+6:i<6;});
  var pool=controls.concat(cards);if(header.contains(active)){if(!active.hasAttribute('data-nav')||code!==40)pool=head.concat(pool);if(code===37||code===39)pool=head;}
  else if(s.kind!=='detail'&&s.kind!=='recommendations')pool=head.concat(pool);
  target=pick(a,active,pool,code);if(!target&&code===38&&(s.kind==='detail'||s.kind==='recommendations'))target=pick(a,active,head,code);place(a,target);return true;
 }
 function section(s){return !s?'':s.kind==='list'?(s.section|| (s.type==='series'?'series':'movies')):['home','watchlist','history','search'].indexOf(s.kind)>=0?s.kind:'';}
 function remember(a){
  var s=a.screen,k=section(s),progress=s&&(s.unifiedProgress||s.data&&s.data.unifiedProgress);
  if(!k||s.error||s.loading&&!(s.data||s.items&&s.items.length))return;
  if(!s.catalogAt)s.catalogAt=Date.now();
  if(!s.catalogScope&&root.CatalogRuntime)s.catalogScope=root.CatalogRuntime.scope(a.site);
  if(s.catalogEpoch===undefined)s.catalogEpoch=a.cache&&a.cache.epoch;
  s.catalogPartial=!!(s.loading||s.refreshing||progress&&(progress.running||progress.cancelled));
  a.sectionViews=a.sectionViews||{};a.sectionViews[k]=s;
 }
 function restore(a,kind){
  var s=a.sectionViews&&a.sectionViews[kind];if(!s)return false;
  if(root.CatalogRuntime&&s.catalogScope!==root.CatalogRuntime.scope(a.site)||s.catalogEpoch!==(a.cache&&a.cache.epoch)){delete a.sectionViews[kind];return false;}
  var queryChanged=a.prepareCatalogQuery&&a.prepareCatalogQuery(s);
  if(queryChanged){s.items=[];s.next=null;s.cachedCatalog=false;delete s.unifiedProgress;}
  a.screen=s;if(s.kind==='watchlist')s.items=a.library.favorites();
  if(s.kind==='search'&&typeof s.query==='string')document.getElementById('catalog-search').value=s.query;
  s.loading=!!queryChanged;s.loadingMore=false;s.refreshing=false;
  a.renderFocusIntent=a.findFocus('nav-'+kind)?'nav-'+kind:s.focusKey;
  a.render(true);
  if((s.kind==='home'||s.kind==='list')&&(queryChanged||s.catalogPartial||Date.now()-s.catalogAt>=root.CatalogRuntime.catalogTTL||Date.now()<s.catalogAt)){
   s.keepVisible=true;s.catalogPartial=false;if(s.kind==='home')a.loadHome();else a.loadList(false);
  } else if(s.kind==='home')a.warmup.start();
  return true;
 }
 root.CatalogToolbar={draw:draw,layout:layout,updateCount:updateCount,refreshButton:refreshButton,panel:panel,move:move,reset:reset,validQuickFilters:valid,remember:remember,restore:restore,pendingSelection:pendingSelection,editSelection:editSelection,applySelection:applySelection};
})(window);
