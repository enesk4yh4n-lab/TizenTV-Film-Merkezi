/* Samsung native engine. Public contract uses seconds; only this adapter uses milliseconds. */
(function(root){
 'use strict';var C=root.PlayerCore;
 function Engine(node,subtitles,log,caps){this.node=node;this.subtitles=subtitles;this.log=log||function(){};this.capStore=caps;this.generation=0;this.active=false;this.callback=function(){};this.position=0;this.duration=0;this.paused=true;this.rate=1;this.audioIndex=-1;this.nativeTracks=[];this.qualities=[];this.selectedSubtitle=null;this.manualHeight=0;this.engineId='avplay';}
 Engine.prototype.available=function(){return !!(this.capStore&&this.capStore.available('avplay'));};
 Engine.prototype.capabilities=function(){var caps=this.capStore.describe('avplay');caps.quality=!!this.qualities.length&&this.qualitySupported!==false;caps.subtitleStyle=!this.selectedSubtitle||this.selectedSubtitle.kind!=='native'||!!this.silentText;caps.subtitleOffset=!this.selectedSubtitle||this.selectedSubtitle.kind!=='native';return caps;};
 Engine.prototype.emit=function(type,data){if(this.active)this.callback(type,data||this.snapshot());};
 Engine.prototype.stop=function(){this.active=false;if(this.splitAudio){this.splitAudio.close();this.splitAudio=null;}this.ready=false;this.generation++;clearTimeout(this.prepareTimer);clearTimeout(this.seekTimer);clearTimeout(this.audioTimer);this.prepareTimer=this.seekTimer=this.audioTimer=null;this.requestedSeek=null;if(this.pendingSubtitle){this.pendingSubtitle.reject(Error('İptal edildi'));this.pendingSubtitle=null;}this.seekingOperation=false;this.queuedSeek=null;this.pendingRate=null;this.pendingAspect=null;var av=root.webapis&&root.webapis.avplay;if(av){try{av.stop();}catch(ignore){}try{av.close();}catch(ignore2){}}this.subtitles.clear();if(this.node)this.node.style.display='none';if(root.document)root.document.documentElement.className=root.document.documentElement.className.replace(/\bav-playing\b/g,'').replace(/^\s+|\s+$/g,'');this.callback=function(){};this.source=null;this.options={};this.nativeTracks=[];this.qualities=[];this.blockedQualities=[];this.selectedSubtitle=null;this.videoProfile=null;};
 Engine.prototype.open=function(source,options,callback){
  var playUrl=source.packageKey&&source.avplayUrl||source.url;
  this.stop();if(source.packageKey){root.PackageNetwork.assert(source.packageKey,source.url);root.PackageNetwork.assert(source.packageKey,source.referer);if(playUrl!==source.url)root.PackageNetwork.assert(source.packageKey,playUrl);}var self=this,token=this.generation,av=root.webapis&&root.webapis.avplay;this.av=av;this.source=source;this.options=options||{};this.callback=callback;this.active=true;this.ready=false;this.position=0;this.duration=0;this.paused=true;this.rate=1;this.nativeTracks=[];this.videoProfile=null;this.audioIndex=-1;this.pendingAudioIndex=null;this.hasPlayed=false;this.selectedSubtitle=null;this.silentText=false;this.qualitySupported=true;this.manualHeight=options.quality||0;this.blockedQualities=[];var engineCaps=this.capabilities();this.qualities=(source.renditions||[]).filter(function(q){var reason=C.mediaGate({height:q.height,videoCodec:q.videoCodec||q.codec,audioCodec:q.audioCodec,attrs:{'VIDEO-RANGE':q.range||'SDR'}},engineCaps);if(reason){var blocked=C.copy(q);blocked.reason=reason;self.blockedQualities.push(blocked);}return !reason;}).map(function(q,i){var r=C.copy(q);r.index=i;return r;});this.lastTrackRead=0;
  this.subtitles.setStyle(options.style||C.defaults.subtitleStyle);this.subtitles.setOffset(options.subtitleOffset||0);
  function alive(){return self.active&&token===self.generation;}
  function fail(stage,message,code){if(!alive())return;self.ready=false;if(self.splitAudio){self.splitAudio.close();self.splitAudio=null;}clearTimeout(self.prepareTimer);clearTimeout(self.seekTimer);self.prepareTimer=self.seekTimer=null;self.emit('error',{type:stage==='unsupported'?'unsupported':stage==='prepare'||stage==='media'?'media':'network',stage:stage,details:stage==='prepare'?'nativePrepareFailed':stage,code:code,message:C.safeMessage(message),engineId:'avplay'});}
  if(!this.available()){fail('unsupported','AVPlay bu cihazda kullanılamıyor.');return;}
  var requirements=source.playbackRequirements||{},headers=requirements.requiredHeaders||[];
  if(requirements.customLoader||headers.some(function(h){return !/^(cookie|user-agent)$/i.test(h);})){fail('unsupported','Bu kaynak AVPlay’in sağlayamadığı istek başlıklarını veya özel yükleyiciyi gerektiriyor.');return;}
  var remaining=typeof options.deadline==='function'?options.deadline():options.deadline;
  var timeout=Math.max(1,Math.min(15000,remaining?remaining-Date.now():15000));
  self.prepareTimer=setTimeout(function(){fail('prepare','AVPlay medya hazırlığı zamanında tamamlanmadı.');},timeout);
  function start(url){
   if(!alive())return;
   try{
    av.open(url);self.nativeState='IDLE';
    self.bufferPolicy=C.bufferPolicy(source,options);self.bufferProfileApplied=self.bufferPolicy.profile==='auto';
    if(self.bufferPolicy.nativeStart){
     if(typeof av.setBufferingParam==='function'){
      try{av.setBufferingParam('PLAYER_BUFFER_FOR_PLAY','PLAYER_BUFFER_SIZE_IN_SECOND',self.bufferPolicy.nativeStart);av.setBufferingParam('PLAYER_BUFFER_FOR_RESUME','PLAYER_BUFFER_SIZE_IN_SECOND',self.bufferPolicy.nativeResume);self.bufferProfileApplied=true;}
      catch(bufferError){self.emit('notice',{message:'AVPlay tampon profilinin bazı ayarlarını uygulayamadı; mevcut motor ayarları korunuyor.'});}
     }else self.emit('notice',{message:'AVPlay bu cihazda tampon profili ayarını sunmuyor; mevcut motor ayarları korunuyor.'});
    }
    if(self.node)self.node.style.display='block';if(root.document)root.document.documentElement.className+=' av-playing';
    var viewport=options.content&&options.content.providerId==='iptv'&&options.content.iptvPreview&&options.content.iptvViewport;
    if(viewport)av.setDisplayRect(viewport.x,viewport.y,viewport.width,viewport.height);else av.setDisplayRect(0,0,1920,1080);
    if(source.userAgent){try{av.setStreamingProperty('USER_AGENT',source.userAgent);}catch(headerError){if(headers.some(function(h){return /^user-agent$/i.test(h);}))throw headerError;self.log('AVPlay isteğe bağlı User-Agent ayarını desteklemedi.');}}
    if(source.cookie){try{av.setStreamingProperty('COOKIE',source.cookie);}catch(cookieError){if(headers.some(function(h){return /^cookie$/i.test(h);}))throw cookieError;self.log('AVPlay isteğe bağlı Cookie ayarını desteklemedi.');}}
    if(headers.some(function(h){return /^cookie$/i.test(h);})&&!source.cookie)throw Error('Gerekli Cookie değeri mevcut değil.');
    if(headers.some(function(h){return /^user-agent$/i.test(h);})&&!source.userAgent)throw Error('Gerekli User-Agent değeri mevcut değil.');
    var caps=self.capabilities();
    if((source.mediaProfile&&source.mediaProfile.height>1080)&&caps.maxHeight>1080)av.setStreamingProperty('SET_MODE_4K','TRUE');
    var cap=options.qualityCap||0;if(!self.manualHeight&&options.compatibility&&options.content){var failed=options.compatibility.failedHeights(options.content,source,'avplay',self.qualities);if(failed.length){var ceiling=Math.min.apply(Math,failed),below=self.qualities.filter(function(q){return q.height<ceiling;});if(below.length){var stable=Math.max.apply(Math,below.map(function(q){return q.height;}));cap=cap?Math.min(cap,stable):stable;}}}var selected=self.qualities.filter(function(q){return self.manualHeight&&q.height===self.manualHeight&&(!cap||q.height<=cap);}).sort(function(a,b){return b.bitrate-a.bitrate;})[0];
    if(selected&&selected.bitrate){av.setStreamingProperty('ADAPTIVE_INFO','BITRATES='+selected.bitrate+'~'+selected.bitrate);}
    else if(cap&&self.qualities.length){var allowed=self.qualities.filter(function(q){return q.height<=cap;});if(allowed.length)av.setStreamingProperty('ADAPTIVE_INFO','BITRATES=0~'+Math.max.apply(Math,allowed.map(function(q){return q.bitrate;})));}
    else if(self.manualHeight){self.qualitySupported=false;self.manualHeight=0;self.emit('notice',{message:'AVPlay bu kaynakta elle kalite seçimi bildirmiyor; otomatik kalite kullanılacak.'});}
    av.setListener({
     onbufferingstart:function(){if(alive()){if(self.splitAudio)self.splitAudio.buffering(true);else self.emit('buffering');}},
     onbufferingprogress:function(percent){if(alive())self.bufferPercent=percent;},
     onbufferingcomplete:function(){if(alive()){if(self.splitAudio)self.splitAudio.buffering(false);else if(self.ready&&!self.paused)self.emit('playing');}},
     oncurrentplaytime:function(ms){if(!alive())return;self.position=Number(ms)/1000||0;if(!self.seekingOperation&&(!self.lastTrackRead||Date.now()-self.lastTrackRead>2000))self.readTracks();self.finishSeek();self.subtitles.render(self.position);self.emit('time');},
     onstreamcompleted:function(){if(alive()){if(self.splitAudio)self.splitAudio.pause();self.position=self.duration||self.position;self.emit('ended');}},
     onerror:function(error){fail(self.ready?'media':'prepare',String(error));},
     onerrormsg:function(code,message){fail(self.ready?'media':'prepare',String(message||code));},
     onsubtitlechange:function(duration,text){if(!alive()||!self.selectedSubtitle||self.selectedSubtitle.kind!=='native')return;self.subtitles.cues=[{start:self.position,end:self.position+Math.max(0.1,Number(duration)/1000),text:root.SubtitleParser.plain(text)}];self.subtitles.render(self.position);},
     onevent:function(name){if(alive()&&/resolution|stream_info|video_size/i.test(String(name)))self.readTracks();}
    });
    av.prepareAsync(function(){if(!alive())return;clearTimeout(self.prepareTimer);self.prepareTimer=null;self.ready=true;self.nativeState='READY';try{self.duration=Number(av.getDuration())/1000||0;}catch(ignore){}if(self.splitAudio){try{self.splitAudio.ready(self.duration);}catch(error){fail('prepare',error.message);return;}}try{av.setSilentSubtitle(true);self.silentText=true;}catch(ignoreText){}self.readTracks();var activeAudio=self.nativeTracks.filter(function(t){return t.type==='AUDIO'&&t.index===self.audioIndex;})[0];if(activeAudio&&activeAudio.blockedReason){fail('unsupported',activeAudio.blockedReason);return;}var p=self.videoProfile||source.mediaProfile||{},reason=C.mediaGate({height:p.height||0,videoCodec:p.videoCodec||'',audioCodec:p.audioCodec||'',videoProfile:p.videoProfile,channels:p.audioChannels,attrs:{'VIDEO-RANGE':p.range||'SDR'}},caps);if(reason){fail('unsupported',reason);return;}self.setAspect(options.aspect||'fit');self.emit('ready');},function(error){fail('prepare','AVPlay: '+(error&&error.message||error));});
   }catch(error){fail('prepare','AVPlay: '+error.message);}
  }
  if(root.AvPlaySplitAudio&&root.AvPlaySplitAudio.supported(source)){
   try{
    self.splitAudio=new root.AvPlaySplitAudio.Session(source,av,Date.now()+timeout,function(type,value){
     if(!alive())return;
     if(type==='error'){fail('media',value&&value.message||value);return;}
     if(type==='audiochanged'){self.audioIndex=value;self.emit('audiochanged',self.tracks());return;}
     if(type==='playing')self.nativeState='PLAYING';
     self.emit(type);
    });
    self.splitAudio.prepare().then(start,function(error){fail('prepare',error.message);});
   }catch(error){fail('prepare',error.message);}
  }else if(/^https?:\/\//i.test(playUrl)&&!/^https?:\/\/ytx\.invalid(?:\/|$)/.test(playUrl))start(playUrl);
  else fail('unsupported','AVPlay için geçerli doğrudan medya adresi bulunamadı.');
 };
 Engine.prototype.readTracks=function(){
  if(!this.active||!this.ready||this.seekingOperation)return;this.lastTrackRead=Date.now();var self=this,all=[],current=[];
  try{all=this.av.getTotalTrackInfo()||[];current=this.av.getCurrentStreamInfo()||[];}catch(ignore){return;}
  function info(t){try{return JSON.parse(t.extra_info||'{}');}catch(ignore){return {};}}
  var video=current.filter(function(t){return t.type==='VIDEO';})[0]||all.filter(function(t){return t.type==='VIDEO';})[0];
  if(video){var data=info(video),codec=String(data.fourCC||'').toLowerCase();if(/h265|hevc|hev1|hvc1/.test(codec))codec='hvc1';else if(/h264|avc/.test(codec))codec='avc1';this.videoProfile={height:Number(data.Height||data.height)||0,width:Number(data.Width||data.width)||0,videoCodec:codec,bitrate:Number(data.Bit_rate||data.bit_rate)||0,videoProfile:this.source.mediaProfile&&this.source.mediaProfile.videoProfile||(/hvc|hev/.test(codec)?((this.source.renditions||[]).filter(function(r){return r.height===(Number(data.Height||data.height)||0)&&/^h(?:vc|ev)1\.[12]\./i.test(r.codec||r.videoCodec||'');}).map(function(r){return /^h(?:vc|ev)1\.2\./i.test(r.codec||r.videoCodec)?'main10':'main';})[0]):''),range:this.source.mediaProfile&&this.source.mediaProfile.range||'SDR'};}
  var playingAudio=current.filter(function(t){return t.type==='AUDIO';})[0];if(this.splitAudio)this.audioIndex=this.splitAudio.index();else if(playingAudio)this.audioIndex=playingAudio.index;
  var caps=this.capabilities();
  this.nativeTracks=all.map(function(t){var data=info(t);return {kind:'native',key:'native-'+t.type+'-'+t.index,index:t.index,type:t.type,name:data.language||data.track_lang||((t.type==='AUDIO'?'Ses':'Altyazı')+' '+(t.index+1)),lang:data.language||data.track_lang||'',codec:String(data.fourCC||''),channels:data.channels||'',blockedReason:t.type==='AUDIO'?C.audioGate({codec:data.fourCC,channels:data.channels},caps):!self.silentText?'Bu motorda güvenli metin altyazısı doğrulanmadı':''};});
  this.emit('tracks',this.tracks());
 };
 Engine.prototype.tracks=function(){var caps=this.capabilities();return {qualities:caps.quality?C.copy(this.qualities):[],blockedQualities:C.copy(this.blockedQualities||[]),audio:this.splitAudio?this.splitAudio.tracks():this.nativeTracks.filter(function(t){return t.type==='AUDIO';}),subtitles:this.nativeTracks.filter(function(t){return t.type==='TEXT';}).concat((this.source&&this.source.subtitles||[]).map(function(t,i){var x=C.copy(t);x.kind='external';x.key='external-'+i;x.name=x.name||x.label||x.lang||'Altyazı';return x;})),audioIndex:this.audioIndex,subtitleKey:this.selectedSubtitle?this.selectedSubtitle.key:null,qualityIndex:this.qualities.map(function(q){return q.height;}).indexOf(this.manualHeight),autoQuality:!this.manualHeight,live:false};};
 Engine.prototype.snapshot=function(){var p=this.videoProfile||{};return {position:this.position||0,duration:this.duration||0,live:false,paused:this.paused,seeking:!!this.requestedSeek,buffered:[],seekable:this.duration?[{start:0,end:this.duration}]:[],rate:this.rate||1,actualQuality:p.height||'n/a',videoWidth:p.width||0,videoHeight:p.height||0,bitrate:p.bitrate||0,codecs:p.videoCodec||'n/a',bandwidth:null,frames:null,transport:'avplay',engine:'Samsung AVPlay',engineId:'avplay',stats:{bufferPercent:this.bufferPercent||0}};};
 Engine.prototype.play=function(){if(!this.active||!this.ready)return false;if(this.seekingOperation){this.paused=false;return true;}try{if(this.pendingRate!==null&&this.pendingRate!==undefined){var pendingRate=this.pendingRate;this.pendingRate=null;this.setRate(pendingRate);}if(this.pendingAspect){var pendingAspect=this.pendingAspect;this.pendingAspect=null;this.setAspect(pendingAspect);}if(this.splitAudio){this.hasPlayed=true;this.paused=false;this.splitAudio.play();this.readTracks();return true;}var state=this.av.getState?this.av.getState():this.nativeState;if(state!=='PLAYING')this.av.play();this.hasPlayed=true;this.paused=false;this.nativeState='PLAYING';if(this.pendingAudioIndex!==null){var index=this.pendingAudioIndex;this.pendingAudioIndex=null;this.selectAudio(index);}this.readTracks();this.emit('playing');return true;}catch(error){this.emit('error',{type:'play',message:'AVPlay: '+error.message,engineId:'avplay'});return false;}};
 Engine.prototype.pause=function(){if(!this.active||!this.ready)return;if(this.splitAudio)this.splitAudio.pause();if(this.seekingOperation){this.paused=true;return;}try{if(this.splitAudio?this.av.getState()==='PLAYING':this.nativeState==='PLAYING')this.av.pause();this.paused=true;this.nativeState='PAUSED';try{this.position=Number(this.av.getCurrentTime())/1000;}catch(ignore){}this.emit('paused');}catch(error){this.emit('notice',{message:'AVPlay duraklatılamadı: '+error.message});}};
 Engine.prototype.seek=function(seconds){
  if(!this.ready||!C.finite(seconds)||!this.duration)return false;
  var self=this,token=this.generation,target=C.clamp(seconds,0,Math.max(0,this.duration-0.1));
  if(this.seekingOperation){this.queuedSeek=target;return true;}
  var av=this.av,milliseconds=Math.round(target*1000),start,motion=av.seekTo;
  if(this.source&&this.source.packageKey&&this.source.avplayBackwardSeek==='relative'&&typeof av.jumpBackward==='function'){
   try{
    if(av.getState()==='PLAYING'){
     start=av.getCurrentTime();
     if(C.finite(start)&&start>milliseconds){motion=av.jumpBackward;milliseconds=Math.round(start-milliseconds);}
    }
   }catch(ignoreTime){}
  }
  this.seekingOperation=true;this.requestedSeek={target:target,from:this.position,startedAt:Date.now(),playingAtStart:!this.paused};this.emit('seeking');clearTimeout(this.seekTimer);
  this.seekTimer=setTimeout(function(){if(self.active&&self.generation===token&&self.requestedSeek){self.seekingOperation=false;self.queuedSeek=null;self.requestedSeek=null;self.emit('error',{type:'network',details:'seekTimeout',position:target,message:'AVPlay istenen konuma ulaşamadı.',engineId:'avplay'});}},20000);
  try{
   if(self.splitAudio)self.splitAudio.seek(target);
   motion.call(av,milliseconds,function(){if(!self.active||self.generation!==token)return;self.seekingOperation=false;try{self.position=Number(av.getCurrentTime())/1000;}catch(ignore){}self.finishSeek();},function(error){if(!self.active||self.generation!==token)return;clearTimeout(self.seekTimer);self.seekingOperation=false;self.queuedSeek=null;self.requestedSeek=null;self.emit('error',{type:'media',details:'seekTimeout',position:target,message:String(error&&error.message||error),engineId:'avplay'});});
   return true;
  }catch(ignore){clearTimeout(this.seekTimer);this.seekingOperation=false;this.queuedSeek=null;this.requestedSeek=null;return false;}
 };
 Engine.prototype.finishSeek=function(){
  var request=this.requestedSeek;if(!request||this.seekingOperation)return;
  var difference=this.position-request.target,arrived=Math.abs(difference)<(this.splitAudio?2.5:2);
  // Native playback may already advance while a successful seek callback is pending.
  // Retain the original landing tolerance and add only that bounded playback time.
  if(!arrived&&!this.splitAudio&&request.playingAtStart&&typeof request.startedAt==='number'&&typeof request.from==='number'&&
     (request.target-request.from)*(this.position-request.from)>0){
   var elapsed=Math.max(0,Math.min(20,(Date.now()-request.startedAt)/1000));
   arrived=difference>=-2&&difference<2+elapsed;
  }
  if(arrived){clearTimeout(this.seekTimer);this.seekTimer=null;this.requestedSeek=null;if(this.splitAudio){if(this.paused)this.splitAudio.pause();else this.splitAudio.play();this.splitAudio.seeked();}if(this.pendingAspect){var aspect=this.pendingAspect;this.pendingAspect=null;this.setAspect(aspect);}if(this.pendingRate!==null&&this.pendingRate!==undefined){var rate=this.pendingRate;this.pendingRate=null;this.setRate(rate);}if(this.pendingSubtitle){var sub=this.pendingSubtitle;this.pendingSubtitle=null;this.selectSubtitle(sub.track).then(sub.resolve,sub.reject);}if(this.queuedSeek!==null&&this.queuedSeek!==undefined){var next=this.queuedSeek;this.queuedSeek=null;this.seek(next);return;}this.emit('seeked');}
 };
 Engine.prototype.selectAudio=function(index){var track=this.tracks().audio.filter(function(t){return t.index===index;})[0],self=this,token=this.generation;if(!track||track.blockedReason)return false;if(this.splitAudio){try{return this.splitAudio.select(index,this.position);}catch(ignore){return false;}}if(!this.hasPlayed||this.seekingOperation){this.pendingAudioIndex=index;return true;}try{this.av.setSelectTrack('AUDIO',index);this.readTracks();clearTimeout(this.audioTimer);if(this.audioIndex===index){this.emit('audiochanged',this.tracks());return true;}var old=this.audioIndex;this.audioTimer=setTimeout(function(){if(!self.active||token!==self.generation)return;self.readTracks();if(self.audioIndex===index){self.emit('audiochanged',self.tracks());return;}try{self.av.setSelectTrack('AUDIO',old);}catch(ignore){}self.emit('audiofailed',{track:self.tracks().audio.filter(function(t){return t.index===old;})[0],message:'Native ses değişimi doğrulanamadı; önceki ses korundu.'});},8000);return true;}catch(ignore){return false;}};
 Engine.prototype.selectSubtitle=function(track){var self=this;if(track&&track.blockedReason)return Promise.reject(Error(track.blockedReason));if(this.seekingOperation){if(this.pendingSubtitle)this.pendingSubtitle.resolve();return new Promise(function(resolve,reject){self.pendingSubtitle={track:track,resolve:resolve,reject:reject};});}this.selectedSubtitle=track||null;if(!track){this.subtitles.clear();try{this.av.setSilentSubtitle(true);}catch(ignore){}return Promise.resolve();}if(track.blockedReason)return Promise.reject(Error(track.blockedReason));if(track.kind==='native'){try{this.av.setSilentSubtitle(true);this.av.setSelectTrack('TEXT',track.index);this.subtitles.clear();this.subtitles.active=track;return Promise.resolve();}catch(error){return Promise.reject(error);}}return this.subtitles.select(track,{policy:{preferred:this.source.transport||'native'},referer:this.source.referer,packageKey:this.source.packageKey}).then(function(){self.emit('tracks',self.tracks());});};
 Engine.prototype.setQuality=function(height,cap){var allowed=this.qualities.filter(function(q){return (!height||q.height===height)&&(!cap||q.height<=cap);});if(height&&!allowed.length)return false;if(this.ready&&allowed.length&&this.source&&this.source.userList){try{var bitrate=Math.max.apply(Math,allowed.map(function(q){return q.bitrate||0;}));if(bitrate)this.av.setStreamingProperty('ADAPTIVE_INFO',height?'BITRATES='+bitrate+'~'+bitrate:'BITRATES=0~'+bitrate);}catch(e){return false;}}this.manualHeight=height||0;return true;};
 Engine.prototype.selectLevel=function(index){if(!this.qualities[index])return false;return this.setQuality(this.qualities[index].height);};
 Engine.prototype.setRate=function(rate){if(this.splitAudio)return rate===1;if(rate!==1&&rate!==2||!this.ready||!this.av.setSpeed)return false;if(this.seekingOperation){this.pendingRate=rate;return true;}try{this.av.setSpeed(rate);this.rate=rate;return true;}catch(ignore){return false;}};
 Engine.prototype.setAspect=function(aspect){if(this.seekingOperation){this.pendingAspect=aspect;return true;}try{if(this.av&&this.av.setDisplayMethod)this.av.setDisplayMethod(aspect==='zoom'?'PLAYER_DISPLAY_MODE_FULL_SCREEN':'PLAYER_DISPLAY_MODE_LETTER_BOX');}catch(ignore){return false;}return true;};
 root.AvPlayEngine=Engine;
})(window);
