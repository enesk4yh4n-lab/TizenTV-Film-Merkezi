/* Live channel identity is independent of provider and advertised picture quality. ES5. */
(function(root){
 'use strict';
 var quality='(?:[248]k|[0-9]{3,4}p(?:[0-9]{2})?|full[ -]*hd|fhd|uhd|qhd|hd|sd)',suffix=new RegExp('(?:^|[\\s._-]+)('+quality+')$','i'),bracket=new RegExp('[\\[(]\\s*('+quality+')\\s*[\\])]','gi');
 function clean(value){var s=String(value||'').replace(/\[(?:geo-blocked|not 24\/7)\]/gi,'').replace(bracket,' '),old;
  do{old=s;s=s.replace(suffix,'').replace(/[\s._-]+$/,'');}while(old!==s);
  return s.replace(/\s+/g,' ').trim()||String(value||'').trim();
 }
 function key(value){return clean(value).replace(/\u0130/g,'i').toLowerCase().replace(/\u0307/g,'').replace(/\u0131/g,'i');}
 function members(c){return c&&c.liveVariants||[c];}
 function identity(c){return c&&(c.liveChannelKey||c.contentId);}
 function sourceId(c){return c.providerId+'|'+c.contentId;}
 function copy(c){var v={};Object.keys(c).forEach(function(k){v[k]=c[k];});return v;}
 function eligible(c){return c&&(c.isLive||c.catalogSection==='live')&&c.liveKind!=='event'&&!c.iptvMediaKind;}
 function merge(rows){var out=[],groups={};rows.forEach(function(card){members(card).forEach(function(c){if(!eligible(c)){out.push(c);return;}var name=key(c.title);if(!name){out.push(c);return;}
   var id='channel:'+name,group=groups[id];if(!group){group=copy(c);group.contentId='live-'+id;group.liveChannelKey=id;group.title=clean(c.title);group.liveVariants=[];group.liveLogoCard=null;groups[id]=group;out.push(group);}
   if(group.liveVariants.some(function(v){return sourceId(v)===sourceId(c);}))return;group.liveVariants.push(c);if(!group.poster&&c.poster){group.poster=c.poster;group.liveLogoCard=c;}
  });});
  out.forEach(function(c){if(!c.liveVariants)return;c.liveSource=c.liveVariants.length>1?c.liveVariants.length+' '+(root.FilmI18n&&root.FilmI18n.language()==='en'?'sources':'kaynak'):c.liveVariants[0].liveSource;});return out;
 }
 root.FilmLiveChannels={clean:clean,key:key,identity:identity,members:members,recentIndex:function(c,recent){return Math.min.apply(Math,members(c).map(function(v){var i=recent.indexOf(v.contentId);return i<0?Infinity:i;}));},sourceId:sourceId,merge:merge,copy:copy};
})(window);
