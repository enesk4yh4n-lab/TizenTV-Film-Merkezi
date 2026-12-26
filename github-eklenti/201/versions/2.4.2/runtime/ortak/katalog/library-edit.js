/* List management changes visibility, never silently deletes playback or favorites. */
(function(root){
 'use strict';var KEY='filmmerkezi.library-edit.v1';
 function copy(v){return JSON.parse(JSON.stringify(v));}
 function text(s){return root.FilmI18n?root.FilmI18n.text(s):s;}
 function button(label,key,fn){var b=document.createElement('button');b.type='button';b.className='quiet-button';b.textContent=text(label);b.setAttribute('data-focus',key);b.onclick=fn;return b;}
 function Manager(app){this.app=app;this.mode='';this.undo=null;this.hidden={continue:{},history:{}};try{var d=JSON.parse(app.storage.getItem(KEY)||'null');if(d&&d.continue&&d.history)this.hidden=d;}catch(e){} }
 Manager.prototype.save=function(){this.app.storage.setItem(KEY,JSON.stringify(this.hidden));};
 Manager.prototype.bindLibrary=function(){var self=this,l=this.app.library;if(l&&l.continueWatching&&!l.continueWatching.libraryEdit){var original=l.continueWatching;l.continueWatching=function(entries){return self.filter('continue',original.call(this,entries));};l.continueWatching.libraryEdit=true;}};
 Manager.prototype.ids=function(card){return [card.canonicalId||card.contentId,card.contentId].concat((card.variants||[]).map(function(v){return v.contentId;})).filter(function(v,i,a){return v&&a.indexOf(v)===i;});};
 Manager.prototype.latest=function(card){var a=this.app,ids=this.ids(card),latest=0;a.watchEntries().forEach(function(e){var c=a.library.get(e.contentId),series=c&&c.episode&&c.episode.seriesId;if(ids.indexOf(e.contentId)>=0||series&&ids.indexOf(series)>=0)latest=Math.max(latest,e.updated||0);});return latest;};
 Manager.prototype.filter=function(kind,rows){var self=this,hidden=this.hidden[kind];if(!hidden)return rows;return rows.filter(function(c){var times=self.ids(c).map(function(id){return hidden[id]||0;}),at=Math.max.apply(Math,times);return !at||self.latest(c)>at;});};
 Manager.prototype.redraw=function(kind){var a=this.app,s=a.screen;if(s.kind==='history'&&a.hub)s.items=a.hub.history();if(s.kind==='following')s.items=a.series.following();a.render(true);a.focus(this.mode&&a.findFocus('library-edit-'+kind)?'library-edit-'+kind:a.findFocus('library-undo-'+kind)?'library-undo-'+kind:'library-edit-'+kind);};
 Manager.prototype.toggle=function(kind){this.mode=this.mode===kind?'':kind;this.redraw(kind);};
 Manager.prototype.remove=function(kind,card){var self=this,a=this.app,ids=this.ids(card),previous={},raw=a.hub?a.hub.series:a.series,prior=kind==='following'&&a.series.get(card.contentId);
  try{
   if(kind==='following'){if(!a.series.follow(card,false))return;this.undo={kind:kind,run:function(){if(prior)raw.change(prior.card,function(s){['follow','known','pending','checkedAt'].forEach(function(k){s[k]=copy(prior[k]);});});}};}
   else{ids.forEach(function(id){previous[id]=self.hidden[kind][id];self.hidden[kind][id]=Math.max(Date.now(),self.latest(card));});this.save();this.undo={kind:kind,run:function(){ids.forEach(function(id){if(previous[id]===undefined)delete self.hidden[kind][id];else self.hidden[kind][id]=previous[id];});self.save();}};}
  }catch(e){if(kind!=='following')ids.forEach(function(id){if(previous[id]===undefined)delete self.hidden[kind][id];else self.hidden[kind][id]=previous[id];});a.app.view.toast(text('Değişiklik kaydedilemedi.'));return;}
  this.redraw(kind);
 };
 Manager.prototype.undoLast=function(){var u=this.undo;if(!u)return;try{u.run();this.undo=null;this.redraw(u.kind);}catch(e){this.app.app.view.toast(text('Değişiklik kaydedilemedi.'));}};
 Manager.prototype.controls=function(parent,kind){var self=this;if(parent.querySelector('[data-focus="library-edit-'+kind+'"]'))return;
  parent.appendChild(button(this.mode===kind?'Bitti':'Düzenle','library-edit-'+kind,function(){self.toggle(kind);}));
  if(this.undo&&this.undo.kind===kind)parent.appendChild(button('Geri al','library-undo-'+kind,function(){self.undoLast();}));
 };
 Manager.prototype.kind=function(card,rail){var s=this.app.screen;if(rail!==undefined)return s.rails&&s.rails[rail]&&s.rails[rail].kind;return s.kind;};
 root.CatalogRuntime.register('library-edit',function(Base){
  var P=Object.create(Base.prototype);
  function App(app,storage){Base.call(this,app,storage);var m=this.libraryEditor=new Manager(this);m.bindLibrary();
   if(this.hub){var history=this.hub.history;this.hub.history=function(){return m.filter('history',history.apply(this,arguments));};}
  }
  App.prototype=P;P.constructor=App;
  P.rail=function(title,cards,index){var row=Base.prototype.rail.apply(this,arguments),m=this.libraryEditor,kind=this.screen.rails[index].kind;if(m&&(kind==='continue'||kind==='following'))m.controls(row.querySelector('.rail-heading'),kind);return row;};
  P.card=function(card,index,rail){var b=Base.prototype.card.apply(this,arguments),m=this.libraryEditor,kind=m&&m.kind(card,rail);if(m&&['continue','following','history'].indexOf(kind)>=0){b.setAttribute('data-library-kind',kind);if(m.mode===kind){b.classList.add('library-removing');var label=document.createElement('span');label.className='library-remove-label';label.textContent=text(kind==='following'?'Takipten çıkar':'Buradan kaldır');b.appendChild(label);}}return b;};
  P.render=function(){var m=this.libraryEditor;if(m)m.bindLibrary();Base.prototype.render.apply(this,arguments);var s=this.screen,parent=document.getElementById('catalog-content');if(!m||!s||!parent)return;
   if(s.kind==='history'||s.kind==='following')m.controls(parent.querySelector('.catalog-list-heading')||parent,s.kind);
   if(s.kind==='history'){var heading=parent.querySelector('.catalog-list-heading'),count=heading&&heading.querySelector('[data-toolbar-count]');if(heading){heading.classList.add('library-history-heading');if(count)heading.appendChild(count);}}
   if(s.kind==='home'&&m.undo&&!parent.querySelector('[data-focus="library-undo-'+m.undo.kind+'"]')){var bar=document.createElement('div');bar.className='library-edit-notice';bar.textContent=text('Kayıt listeden kaldırıldı. ');bar.appendChild(button('Geri al','library-undo-'+m.undo.kind,function(){m.undoLast();}));parent.insertBefore(bar,parent.firstChild);}
  };
  P.renderDetail=function(parent,s){Base.prototype.renderDetail.apply(this,arguments);var a=this,d=s.detail;if(!d||d.type!=='movie'||d.isLive)return;var actions=parent.querySelector('.detail-actions');if(!actions)return;actions.appendChild(button('İzlendi olarak işaretle','detail-mark-watched',function(){a.app.store.markWatched(d.contentId,true);a.app.view.toast(text('İzlendi olarak işaretlendi.'));a.render(true);a.focus('detail-mark-watched');}));};
  P.key=function(e){var m=this.libraryEditor,code=e.keyCode,key=document.activeElement&&document.activeElement.getAttribute('data-focus'),n=document.activeElement;
   if(m&&!this.panel&&!this.app.controller.content){
    if((code===10009||code===27)&&m.mode){e.preventDefault();var kind=m.mode;m.mode='';m.redraw(kind);return;}
    if(code===40&&key&&key.indexOf('library-')===0){var kind=key.split('-').slice(2).join('-'),first=document.querySelector('[data-library-kind="'+kind+'"]');if(first){e.preventDefault();first.focus();return;}}
    if(code===38&&n&&n.hasAttribute('data-library-kind')){var kind=n.getAttribute('data-library-kind'),rail=n.getAttribute('data-rail'),first=rail!==null||Number(n.getAttribute('data-card-index'))<6;if(first&&this.findFocus('library-edit-'+kind)){e.preventDefault();this.focus('library-edit-'+kind);return;}}
    if((code===37||code===39)&&key&&key.indexOf('library-')===0){var parent=n.parentNode,buttons=Array.prototype.slice.call(parent.querySelectorAll('button[data-focus]')),i=buttons.indexOf(n),next=buttons[i+(code===39?1:-1)];if(next){e.preventDefault();next.focus();return;}}
   }
   return Base.prototype.key.call(this,e);
  };
  return App;
 });
 root.FilmLibraryEdit={Manager:Manager,key:KEY};
})(window);
