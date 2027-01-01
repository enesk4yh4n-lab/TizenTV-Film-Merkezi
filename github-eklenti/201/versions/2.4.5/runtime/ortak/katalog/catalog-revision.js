/* Shared catalog selections and optional site collections; ES5 / Chromium 47. */
(function (root) {
  'use strict';
  function copy(v) { return root.PlayerCore.copy(v); }
  function text(v) { return String(v || '').replace(/İ/g,'i').replace(/I/g,'ı').toLowerCase().replace(/ı/g,'i').replace(/ş/g,'s').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ö/g,'o').replace(/ç/g,'c').replace(/[^a-z0-9]+/g,' ').replace(/^\s+|\s+$/g,''); }
  var aliases = {action:'action',aksiyon:'action',comedy:'comedy',komedi:'comedy','science fiction':'science-fiction','bilim kurgu':'science-fiction',romance:'romance',romantic:'romance',romantik:'romance'};
  function genres(card) { return [].concat(card.genres || [], card.identityCategories || [], card.catalogCategories || [], card.filterGenres || []).map(function (v) { return aliases[text(typeof v === 'object' ? v.name || v.label : v)] || v; }); }
  function dubbed(card) { return root.CatalogUtils ? root.CatalogUtils.languageBadges(card.language).dubbed : /^(?:dual|(?:turkce )?dublaj(?:li)?(?: (?:turkce )?altyazi(?:li)?)?)$/.test(text(card.language)); }
  function country(card) {
    if(card.productionOrigin === 'local' || card.productionOrigin === 'foreign')return card.productionOrigin;
    var values=[].concat(card.productionCountries || [], card.countries || [], card.country || []).map(function(v){return text(typeof v==='object'?v.iso_3166_1||v.name:v);}).filter(Boolean);
    if(values.some(function(v){return /^(tr|turkiye|turkey|turkiye cumhuriyeti)$/.test(v);}))return 'local';
    if(values.length)return 'foreign';
    var labels=[].concat(card.catalogCategories||[],card.identityCategories||[],card.genres||[]).map(function(v){return text(typeof v==='object'?v.name||v.label:v);});
    if(labels.some(function(v){return /^(yerli|yerli film|yerli dizi|turk filmi|turk dizisi)$/.test(v);}))return 'local';
    if(labels.some(function(v){return /^(yabanci|yabanci film|yabanci dizi)$/.test(v);}))return 'foreign';
    return '';
  }
  function matches(card,selection) {
    selection=selection||{};var wanted=selection.genres||[],local=!!selection.local,foreign=!!selection.foreign;
    var knownHub=root.ChainApp&&root.ChainApp.catalog&&root.ChainApp.catalog.hub,knownGroup=knownHub&&knownHub.group(card.canonicalId||card.contentId);
    var variants=[card].concat(card.variants||[],knownGroup&&knownGroup.variants||[]),found=variants.reduce(function(a,v){return a.concat(genres(v));},[]);
    if(selection.dubbed&&!variants.some(dubbed))return false;
    if(wanted.length&&!wanted.some(function(g){return found.indexOf(g)>=0;}))return false;
    if(local!==foreign){var origins=variants.map(country),known=origins.indexOf('local')>=0?'local':origins.indexOf('foreign')>=0?'foreign':'';if(known!==(local?'local':'foreign'))return false;}
    return true;
  }
  function selectionKey(s) { return JSON.stringify(s.catalogSelection || {}); }
  function options(provider) {
    if(provider.revisionOptions)return provider.revisionOptions;
    provider.revisionOptions=Promise.resolve().then(function(){return provider.options?provider.options():{};}).then(function(value){return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}).catch(function(e){provider.revisionOptions=null;throw e;});
    return provider.revisionOptions;
  }
  function quick(o,id,type) {
    var found=(o.quickFilters||[]).filter(function(f){return f.id===id&&(!f.types||!type||f.types.indexOf(type)>=0);})[0];
    if(found||['new','most-viewed'].indexOf(id)<0)return found;
    var order=(o.order||[]).filter(function(v){return id==='new'?/yeni eklenen|recently added/i.test(v.label||''):/en cok izlenen|most watched|most viewed/.test(text(v.label));})[0];
    return order?{id:id,query:{order:order.value}}:null;
  }
  function merge(a,b) { var q=copy(a);if(b&&b.filters&&!b.url)delete q.url;Object.keys(b||{}).forEach(function(k){if(k==='filters'){q.filters=q.filters||{};Object.keys(b.filters).forEach(function(f){q.filters[f]=b.filters[f];});}else q[k]=copy(b[k]);});return q; }
  function wrap(provider,site) {
    if(provider.catalogRevisionWrapped)return provider;provider.catalogRevisionWrapped=true;
    if(site.virtual)return provider;
    var list=provider.list,detail=provider.detail,home=provider.home,cancel=provider.cancel,generation=0;
    provider.cancel=function(){generation++;provider.revisionOptions=null;if(cancel)return cancel.apply(this,arguments);};
    provider.list=function(query,next,force){
      var self=this,q=copy(query||{}),selected=q.catalogSelection||{},sort=q.catalogSort,token=generation;
      if(q.section==='live'||(!q.catalogSelection&&!sort))return list.call(self,q,next,force);
      delete q.catalogSelection;delete q.catalogSort;
      return options(self).then(function(o){
        if(token!==generation){var cancelled=new Error('Cancelled');cancelled.cancelled=true;throw cancelled;}
        var ordering=sort&&quick(o,sort,q.type),base=ordering?merge(q,ordering.query):q;
        if(sort==='most-viewed'&&!ordering)return {cards:[],next:null,unsupportedOrder:true,searchNotice:'Bu site en çok izlenenler sıralaması sunmuyor.'};
        var plans=[],wanted=selected.genres||[],origin=null;
        if(!!selected.local!==!!selected.foreign&&!wanted.length)origin=(o.catalogOriginFilters||[]).filter(function(f){return f.id===(selected.local?'local':'foreign')&&(!q.type||!f.types||f.types.indexOf(q.type)>=0);})[0];
        if(origin&&sort==='most-viewed'&&ordering&&ordering.query.url&&!ordering.query.order)origin=null;
        if(origin)base=merge(base,origin.query);
        var language=selected.dubbed&&q.section!=='animation'?quick(o,'language:dubbed',q.type):null;
        if(language&&sort==='most-viewed'&&ordering&&ordering.query.url&&!ordering.query.order)language=null;
        if(language)base=merge(base,language.query);
        if(!wanted.length||sort==='most-viewed'&&ordering&&ordering.query.url&&!ordering.query.order)plans.push({query:base,dubbed:!!language});
        else wanted.forEach(function(g){var f=quick(o,'genre:'+g,q.type);if(f)plans.push({query:merge(base,f.query),genre:g});});
        if(!plans.length)plans.push({query:base,dubbed:!!language});
        var prior=next&&next.catalogRevision?next.cursors:[],ranks=next&&next.ranks||[],counts=[],cursors=[],cards=[],seen={},task=Promise.resolve();
        plans.forEach(function(plan,i){task=task.then(function(){
          if(token!==generation){var e=new Error('Cancelled');e.cancelled=true;throw e;}
          if(next&&next.catalogRevision&&prior[i]===null){cursors[i]=null;return;}
          return list.call(self,plan.query,prior[i]||null,force).then(function(r){
            cursors[i]=r.next||null;counts[i]=(ranks[i]||0)+(r.cards||[]).length;(r.cards||[]).forEach(function(original,index){var c=copy(original);if(plan.dubbed&&!dubbed(c))c.language='Türkçe Dublaj';if(plan.genre)c.filterGenres=(c.filterGenres||[]).concat(plan.genre);c.catalogRanks=c.catalogRanks||{};c.catalogRanks[sort||'new']=(ranks[i]||0)+index;if(!seen[c.contentId]){seen[c.contentId]=c;cards.push(c);}else if(plan.genre)seen[c.contentId].filterGenres=(seen[c.contentId].filterGenres||[]).concat(plan.genre);});
          });
        });});
        return task.then(function(){return {cards:cards.filter(function(c){return matches(c,selected);}),next:cursors.some(Boolean)?{catalogRevision:true,cursors:cursors,ranks:counts}:null};});
      });
    };
    provider.detail=function(card,force){return detail.apply(this,arguments);};
    function homeSections(value,force,context){var self=provider,task=Promise.resolve();value=value||{};
      ['animation','collections'].forEach(function(section){if(!root.CatalogSections||!root.CatalogSections.supported(site,section))return;
        task=task.then(function(){return self.list({type:null,section:section,catalogSort:section==='animation'?context.sort:undefined,catalogSelection:section==='animation'?context.selection||{}:undefined},null,force).then(function(r){value[section]=(value[section]||[]).concat(r.cards||[]);},function(e){if(e.cancelled)throw e;value.homeSectionErrors=value.homeSectionErrors||[];value.homeSectionErrors.push(section);});});});
      return task.then(function(){return value;});
    }
    provider.home=function(force,notify,context){var self=this;if(!context||!context.sort)return home.apply(this,arguments);return options(self).then(function(o){
      var types=(site.contentTypes||['movie','series']).filter(function(t){return t==='movie'||t==='series';}),offered=types.filter(function(t){return !!quick(o,context.sort,t);});
      if(context.selection&&context.selection.dubbed&&context.sort!=='most-viewed')offered=types;
      if(!offered.length&&context.sort!=='most-viewed')return home.call(self,force,notify).then(function(value){return homeSections(value,force,context);});
      var value={movies:[],series:[],collections:[],links:{},hero:null},task=Promise.resolve();
      offered.forEach(function(type){task=task.then(function(){return self.list({type:type,catalogSort:context.sort,catalogSelection:context.selection||{}},null,force).then(function(r){value[type==='movie'?'movies':'series']=r.cards||[];});});});
      return task.then(function(){value.hero=value.movies[0]||value.series[0]||null;if(!offered.length)value.searchNotice='Bu site en çok izlenenler sıralaması sunmuyor.';return homeSections(value,force,context);});
    });};
    return provider;
  }
  function collections(cards) {
    var groups={},out=[];
    cards.forEach(function(card){if(card.type!=='collection'){out.push(card);return;}var key=text(card.title),g=groups[key];
      if(!g){g=copy(card);g.collectionVariants=[];groups[key]=g;out.push(g);}
      (card.collectionVariants||card.variants||[card]).forEach(function(v){if(v.type==='collection'&&!g.collectionVariants.some(function(x){return x.contentId===v.contentId;}))g.collectionVariants.push(copy(v));});
      g.providerNames=g.collectionVariants.map(function(v){return v.providerId;}).filter(function(id,i,a){return a.indexOf(id)===i;});g.providerCount=g.providerNames.length;
    });return out;
  }
  function collectionDetail(provider,card,force) {
    var variants=card.collectionVariants||[],token=provider.begin(),details=[],errors=[],task=Promise.resolve();
    variants.forEach(function(v){task=task.then(function(){if(token!==provider.generation){var e=new Error('Cancelled');e.cancelled=true;throw e;}var site=root.SiteRegistry.get(v.providerId);if(!site)return;return provider.invoke(site,'detail',[v,force]).then(function(d){details.push(d);},function(e){if(e.cancelled)throw e;errors.push(v.providerId);});});});
    return task.then(function(){if(!details.length)throw new Error('Koleksiyon kaynakları okunamadı.');var result=copy(details[0]),rows=[],seen={},position=0,more=true;
      while(more&&rows.length<200){more=false;details.forEach(function(d){var e=(d.collectionItems||[])[position];if(!e)return;more=true;var group=provider.hub&&e.providerId&&e.contentId&&provider.hub.observe(e,e.providerId,true),k=group?group.id:e.imdbId||[e.type||'movie',text(e.title),e.year||''].join('|');if(seen[k])return;seen[k]=true;rows.push(copy(e));});position++;}
      rows.forEach(function(e,i){e.ordinal=i+1;});result.collectionItems=rows;result.collectionVariants=copy(variants);result.collectionSourceErrors=errors;result.collectionSources=variants.map(function(v){return v.providerId;});result.seasons=[];result.episodes=[];return result;
    });
  }
  function ordered(cards,mode){var indexed=cards.map(function(c,i){var rank=Infinity;[c].concat(c.variants||[]).forEach(function(v){if(v.catalogRanks&&typeof v.catalogRanks[mode]==='number')rank=Math.min(rank,v.catalogRanks[mode]);});return {card:c,index:i,rank:rank};});return indexed.sort(function(a,b){return a.rank-b.rank||a.index-b.index;}).map(function(r){return r.card;});}
  root.CatalogRevision={text:text,matches:matches,country:country,genres:genres,selectionKey:selectionKey,wrap:wrap,collections:collections,collectionDetail:collectionDetail,ordered:ordered};
})(window);
