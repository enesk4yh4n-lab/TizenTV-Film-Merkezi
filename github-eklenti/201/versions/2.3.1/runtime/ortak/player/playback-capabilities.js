/* Confirmed features are local to a device/build/engine, never inferred from a panel name. */
(function(root){
 'use strict';var C=root.PlayerCore,KEY='filmmerkezi.playback.capabilities.v1',FEATURES=['uhd','hevc','hdr','ac3','eac3','dts'],RATES=[0.5,0.75,1,1.25,1.5,2],PROFILES=['hevc-main','hevc-main10','ac3-2','ac3-6','eac3-2','eac3-6','dts-2','dts-6'];
 var tizen = /\bTizen (\d+(?:\.\d+)*)(?=[; )]|$)/i.exec(
  root.navigator && root.navigator.userAgent || ''
 );
 var device = root.FilmDeviceProfile = {
  version: tizen ? tizen[1] : '',
  major: tizen ? parseInt(tizen[1], 10) : 0,
  hasAVPlay: function () {
   var av = root.webapis && root.webapis.avplay;
   return !!(av && av.open && av.prepareAsync && av.play && av.pause && av.stop && av.close && av.seekTo);
  },
  hasHlsMse: function () {
   return !!(root.Hls && root.Hls.isSupported && root.Hls.isSupported());
  },
  preferNativeHls: function (source) {
   return device.version === '7.0' && !!source && source.type === 'hls' &&
    source.hlsWebAudio !== true && !source.browserSplitAudio && !source.loaderId;
  },
  audioContext: root.AudioContext || root.webkitAudioContext,
  hasWasmWorker: function () {
   return !!(root.Worker && root.WebAssembly && root.TextDecoder);
  },
  hasOwnedTransport: function () {
   return !!(root.FilmNativeTLS && root.FilmNativeTLS.supported());
  },
  hasStreamingFetch: function () {
   return !!(root.fetch && root.AbortController && root.TextDecoder && root.ReadableStream);
  }
 };
 function fingerprint(){var version='unavailable';try{if(root.webapis&&root.webapis.avplay)version=root.webapis.avplay.getVersion();}catch(ignore){}return (root.AppInfo&&root.AppInfo.version||'0.12.1')+'|profiles-2|rate-scopes-1|hls-1.7.3|av-'+version+'|'+String(root.navigator&&root.navigator.userAgent||'test').slice(0,220);}
 function Caps(storage,notify){this.storage=storage;this.notify=notify||function(){};this.fingerprint=fingerprint();this.data={version:1,fingerprint:this.fingerprint,engines:{html5:{features:{},profiles:[],rateProfiles:{},rates:[1]},avplay:{features:{},profiles:[],rateProfiles:{},rates:[1]}}};try{var raw=storage&&storage.getItem(KEY),d=raw&&raw.length<32768&&JSON.parse(raw);if(d&&d.version===1&&d.fingerprint===this.fingerprint&&d.engines){var self=this;['html5','avplay'].forEach(function(id){var row=d.engines[id]||{};Object.keys(row.rateProfiles||{}).slice(0,64).forEach(function(key){if(!/^[0-9a-f]{1,8}$/.test(key))return;self.data.engines[id].rateProfiles[key]=(row.rateProfiles[key]||[]).filter(function(r){return RATES.indexOf(r)>=0&&(id!=='avplay'||r===1||r===2);});});self.data.engines[id].profiles=(Array.isArray(row.profiles)?row.profiles:[]).filter(function(p){return PROFILES.indexOf(p)>=0;});FEATURES.forEach(function(f){if(row.features&&row.features[f]===true)self.data.engines[id].features[f]=true;});self.data.engines[id].rates=(Array.isArray(row.rates)?row.rates:[1]).filter(function(r){return RATES.indexOf(r)>=0&&(id!=='avplay'||r===1||r===2);});if(self.data.engines[id].rates.indexOf(1)<0)self.data.engines[id].rates.push(1);});}}catch(ignore){} }
 Caps.prototype.available=function(id){return id==='html5'||device.hasAVPlay();};
 Caps.prototype.describe=function(id){var row=this.data.engines[id]||{features:{},profiles:[],rateProfiles:{},rates:[1]},native=id==='avplay',profiles=row.profiles||[],audio={};['ac3','eac3','dts'].forEach(function(f){audio[f]=[2,6].filter(function(n){return profiles.indexOf(f+'-'+n)>=0;});});return {id:id,available:this.available(id),maxHeight:native&&row.features.uhd?2160:1080,hevc:native&&!!row.features.hevc&&profiles.some(function(p){return p.indexOf('hevc-')===0;}),hevcProfiles:profiles.filter(function(p){return p.indexOf('hevc-')===0;}).map(function(p){return p.slice(5);}),audioProfiles:audio,hdr:native&&!!row.features.hdr,hdrRanges:native&&row.features.hdr?['PQ']:[],ac3:native&&!!row.features.ac3,eac3:native&&!!row.features.eac3,dts:native&&!!row.features.dts,rates:row.rates.slice(),trialRates:native?[1,2]:RATES.slice(),audioOffset:false,quality:!native,subtitleStyle:!native,subtitleOffset:!native,seek:true};};
 Caps.prototype.flush=function(){try{if(this.storage)this.storage.setItem(KEY,JSON.stringify(this.data));}catch(ignore){this.notify('Cihaz onayları bu oturumda korunuyor; kalıcı kayıt kullanılamadı.');}};
 function rateKey(profile){var h=2166136261,s=String(profile||'');for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=(h+(h<<1)+(h<<4)+(h<<7)+(h<<8)+(h<<24))>>>0;}return h.toString(16);}
 Caps.prototype.ratesFor=function(id,profile){if(!profile)return [1];var rows=this.data.engines[id]&&this.data.engines[id].rateProfiles||{},rates=(rows[rateKey(profile)]||[]).slice();if(rates.indexOf(1)<0)rates.unshift(1);return rates;};
 Caps.prototype.confirmRate=function(id,rate,proof){if(!this.available(id)||this.describe(id).trialRates.indexOf(rate)<0||!proof||typeof proof.profile!=='string'||!proof.profile||proof.profile.length>600||!C.finite(proof.progress)||!C.finite(proof.rate)||proof.humanConfirmed!==true||!proof.audible||proof.progress<2||Math.abs(proof.rate-rate)>0.01)return false;var row=this.data.engines[id],key=rateKey(proof.profile),keys=Object.keys(row.rateProfiles);if(!row.rateProfiles[key]&&keys.length>=64)delete row.rateProfiles[keys[0]];var rates=row.rateProfiles[key]||(row.rateProfiles[key]=[1]);if(rates.indexOf(rate)<0)rates.push(rate);this.flush();return true;};
 Caps.prototype.resetRates=function(id){var row=this.data.engines[id];if(!row)return;row.rates=[1];row.rateProfiles={};this.flush();};
 Caps.prototype.reset=function(){this.data.engines={html5:{features:{},profiles:[],rateProfiles:{},rates:[1]},avplay:{features:{},profiles:[],rateProfiles:{},rates:[1]}};this.flush();};
 root.PlayerCapabilities=Caps;
})(window);
