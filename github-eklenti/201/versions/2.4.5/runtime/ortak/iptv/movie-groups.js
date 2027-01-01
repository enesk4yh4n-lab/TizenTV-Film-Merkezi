/* Conservative M3U movie identities. Original rows and playback IDs are retained. */
(function(root){
 'use strict';
 function identity(name){
  var text=String(name||''),years=text.match(/\b(?:19|20)\d{2}\b/g)||[];
  if(years.length!==1||/\b(?:s\d+e\d+|sezon|season|bolum|bölüm|episode)\b/i.test(text))return null;
  var year=years[0],title=text.replace(year,' ')
   .replace(/\b(?:\d{3,4}p|[248]k|full[ -]*hd|fhd|uhd|hd|sd|türkçe dublaj|turkce dublaj|türkçe altyazılı|turkce altyazili)\b/gi,' ')
   .replace(/[()[\]]/g,' ').replace(/^[\s._:|–—-]+|[\s._:|–—-]+$/g,'').replace(/\s+/g,' ').trim();
  if(!title)return null;
  return {key:title.replace(/\u0130/g,'i').toLowerCase().replace(/\u0307/g,'')+'|'+year,title:title+' ('+year+')'};
 }
 function merge(refs){var out=[],groups=Object.create(null);refs.forEach(function(r){
  if(r.kind!=='m3u'){out.push(r);return;}
  if(r.movieIdentity===undefined)r.movieIdentity=identity(r.name);
  var info=r.movieIdentity;if(!info){out.push(r);return;}
  var group=groups[info.key];if(!group){group={};Object.keys(r).forEach(function(k){group[k]=r[k];});group.movieMembers=[];group.movieTitle=info.title;groups[info.key]=group;out.push(group);}group.movieMembers.push({list:r.list,id:r.id});
 });return out;}
 function attach(card,ref){if(!ref.movieMembers||ref.movieMembers.length<2)return card;card.iptvMovieMembers=ref.movieMembers;card.title=ref.movieTitle;card.liveSource=ref.movieMembers.length+' '+(root.FilmI18n&&root.FilmI18n.language()==='en'?'sources':'kaynak');return card;}
 var S=root.FilmIPTV.Service.prototype,source=S.source;
 S.source=function(card){if(!card.iptvMovieMembers)return source.call(this,card);var self=this,out=[],seen=Object.create(null);card.iptvMovieMembers.forEach(function(m){try{var list=self.find(m.list);if(!list||!list.enabled)return;var child={iptvList:m.list,iptvChannel:m.id};source.call(self,child).forEach(function(s){var key=s.url+'|'+JSON.stringify(s.requestHeaders||{});if(seen[key])return;seen[key]=true;s.id='iptv-movie:'+m.list+':'+m.id;var item=self.channel(child);s.label=list.name+' · '+(item&&item.channel.name||'IPTV');out.push(s);});}catch(ignore){}});if(!out.length)throw root.FilmIPTV.error('missing');return out;};
 root.FilmIPTVMovies={identity:identity,merge:merge,attach:attach};
 var L=root.FilmIPTVLibrary.prototype,page=L.page;
 L.page=function(){var self=this,args=arguments,refs=this.refs,generation=this.generation,i=0;if(this.kind!=='vod'||this.moviePrepared&&this.moviePrepared.refs===refs&&this.moviePrepared.generation===generation&&this.moviePrepared.length===refs.length)return page.apply(this,args);return new Promise(function(ok,no){function step(){if(self.generation!==generation){no(new Error('IPTV scan changed'));return;}var start=Date.now(),n=0;while(i<refs.length&&n++<400&&Date.now()-start<8){var r=refs[i++];if(r.kind==='m3u'&&r.movieIdentity===undefined)r.movieIdentity=identity(r.name);}if(i<refs.length)setTimeout(step,0);else ok();}step();}).then(function(){self.moviePrepared={refs:refs,generation:generation,length:refs.length};return page.apply(self,args);});};
 var P=root.FilmLiveUI.UI.prototype,favorite=P.favorite,toggle=P.toggle,hide=P.hide,play=P.play;
 P.favorite=function(c){var self=this;if(!c||!c.iptvMovieMembers)return favorite.call(this,c);return c.iptvMovieMembers.some(function(m){return !!self.service.state.favorites[m.list+':'+m.id];});};
 function preference(ui,c,kind,value){var next=ui.service.copy();c.iptvMovieMembers.forEach(function(m){var key=m.list+':'+m.id;if(value)next[kind][key]=true;else delete next[kind][key];});ui.service.commit(next);ui.libraryQueryKey=null;ui.drawRows();}
 P.toggle=function(c){if(!c||!c.iptvMovieMembers)return toggle.call(this,c);preference(this,c,'favorites',!this.favorite(c));};
 P.hide=function(){var c=this.selected;if(!c||!c.iptvMovieMembers)return hide.call(this);preference(this,c,'hidden',this.tab!=='hidden');this.selected=null;};
 P.play=function(card,refresh){if(!card||!card.iptvMovieMembers)return play.call(this,card,refresh);if(this.library)this.library.pause();var self=this,box=this.mediaDialog(card.title),sources;try{sources=this.service.source(card);}catch(e){this.message(e.message);this.closeDialog();return;}var dialog=this.dialog;
  function button(label,key,fn){var b=document.createElement('button');b.type='button';b.className='live-category-button';b.textContent=label;b.setAttribute('data-focus',key);b.onclick=fn;box.appendChild(b);return b;}
  function watch(index){if(self.dialog!==dialog)return;self.closeDialog();var content=root.PlayerCore.copy(card),latest=0;card.iptvMovieMembers.forEach(function(m){var id='iptv:'+m.list+':'+m.id,e=self.app.controller.store.get(id);if(e&&e.updated>latest){latest=e.updated;content.contentId=id;}});content.sources=[sources[index]].concat(sources.filter(function(s,i){return i!==index;}));self.preview=false;self.fullscreen=false;self.playing=null;document.body.classList.remove('fm-live-preview');self.restorePlayerRect();self.app.open(content);}
  var first=button(root.FilmI18n&&root.FilmI18n.language()==='en'?'Watch':'İzle','iptv-movie-watch',function(){watch(0);});sources.forEach(function(s,i){button(s.label,'iptv-movie-source-'+i,function(){watch(i);});});button(root.FilmI18n&&root.FilmI18n.language()==='en'?'Back':'Geri','iptv-movie-back',function(){self.closeDialog();});first.focus();
 };
})(window);
