/* One active engine, with fallback owned by the controller's shared budget. */
(function(root){
 'use strict';var C=root.PlayerCore;
 function Router(video,node,subtitles,log,caps){this.video=video;this.subtitles=subtitles;this.log=log||function(){};this.capStore=caps;this.html5=new root.PlayerEngine(video,subtitles,log);this.nativeEngine=new root.AvPlayEngine(node,subtitles,log,caps);this.activeId='html5';this.activeEngine=this.html5;this.generation=0;this.hls=null;this.requestedSeek=null;}
 Router.prototype.id=function(){return this.activeId;};
 Router.prototype.capabilities=function(){if(this.activeId==='avplay')return this.nativeEngine.capabilities();return this.capStore.describe('html5');};
 Router.prototype.canUse=function(id,source){if(id==='avplay'){var r=source.playbackRequirements||{};return this.capStore.available(id)&&!r.customLoader&&!(r.requiredHeaders||[]).some(function(h){return !/^(cookie|user-agent)$/i.test(h);})&&(/^https?:\/\//i.test(source.url||''));}return source.type!=='mkv'&&(source.type!=='mp4'||source.mp4Verified===true||source.engineSupport&&source.engineSupport.html5==='verified');};
 Router.prototype.choose=function(source){var device=root.FilmDeviceProfile;if(device&&device.preferNativeHls&&device.preferNativeHls(source)&&this.canUse('avplay',source))return 'avplay';if((source.preferredEngine==='avplay'||root.AvPlaySplitAudio&&root.AvPlaySplitAudio.supported(source))&&this.canUse('avplay',source))return 'avplay';if((source.type==='mp4'||source.type==='mkv')&&this.canUse('avplay',source))return 'avplay';if(source.mediaProfile&&C.mediaGate({height:source.mediaProfile.height,videoCodec:source.mediaProfile.videoCodec,attrs:{'VIDEO-RANGE':source.mediaProfile.range||'SDR'}},this.capStore.describe('html5'))&&this.canUse('avplay',source))return 'avplay';return this.canUse('html5',source)?'html5':this.canUse('avplay',source)?'avplay':null;};
 Router.prototype.alternate=function(source,tried){var current=this.activeId,next=current==='html5'?'avplay':'html5';return !tried[next]&&this.canUse(next,source)?next:null;};
 Router.prototype.open=function(source,options,callback){
  this.stop();this.source=source;this.options=options;
  var id=options.engineId||this.choose(source),self=this,token=this.generation,callbackError=null,callbackFailed=false;
  if(!id||!this.canUse(id,source)){callback('error',{type:'unsupported',message:'Bu kaynağı açabilecek doğrulanmış bir oynatma motoru yok.',engineId:id||'none'});return;}
  this.activeId=id;this.activeEngine=id==='avplay'?this.nativeEngine:this.html5;
  var engine=this.activeEngine;options.capabilities=this.capStore.describe(id);
  try{
   engine.open(source,options,function(type,data){
    if(self.generation!==token)return;
    self.hls=engine.hls||null;self.requestedSeek=engine.requestedSeek||null;self.policy=engine.policy;self.ready=engine.ready;data=data||{};
    if(type==='ready'||type==='playing'||type==='time'||type==='tick'||type==='qualitychanged'){
     data.engineId=id;if(!data.videoWidth&&id==='html5'){data.videoWidth=self.video.videoWidth||0;data.videoHeight=self.video.videoHeight||0;}
    }
    try{callback(type,data);}catch(error){callbackFailed=true;callbackError=error;throw error;}
   });
  }catch(error){
   if(callbackFailed&&error===callbackError)throw error;
   if(self.generation!==token)return;
   // Retire failed setup and its callbacks before the controller tries another source.
   try{self.stop();}catch(cleanupError){self.log('Oynatma motoru temizlenemedi: '+String(cleanupError.message||cleanupError));}
   self.hls=null;self.requestedSeek=null;self.ready=false;error=error||{};
   callback('error',{type:error.stage==='policy'?'network':error.type||'prepare',details:'engineOpenError',stage:error.stage||'prepare',code:error.code||0,message:error.message||String(error),engineId:id});
   return;
  }
  // A synchronous error callback may already have opened the next source.
  if(self.generation!==token)return;
  self.hls=engine.hls||null;self.policy=engine.policy;
 };
 Router.prototype.stop=function(){this.generation++;if(this.activeEngine)this.activeEngine.stop();this.hls=null;this.requestedSeek=null;this.ready=false;this.source=null;this.options=null;this.policy=null;};
 ['play','pause','selectAudio','selectSubtitle','setRate','setAspect','setQuality','selectLevel','recoverMedia'].forEach(function(name){Router.prototype[name]=function(){var engine=this.activeEngine;if(!engine||!engine[name])return name==='selectSubtitle'?Promise.resolve():false;return engine[name].apply(engine,arguments);};});
 Router.prototype.seek=function(seconds){var result=this.activeEngine.seek(seconds);this.requestedSeek=this.activeEngine.requestedSeek||null;return result;};
 Router.prototype.snapshot=function(){return this.activeEngine.snapshot();};
 Router.prototype.tracks=function(){return this.activeEngine.tracks();};
 Router.prototype.qualityReloadRequired=function(height,index){return this.activeId==='avplay'||!!(this.activeEngine.qualityReloadRequired&&this.activeEngine.qualityReloadRequired(height,index));};
 root.PlaybackEngineRouter=Router;
})(window);
