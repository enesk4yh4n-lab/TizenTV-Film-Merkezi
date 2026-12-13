/* Opt-in startup update and compatibility contract. Loading this file does nothing. */
(function (root) {
  'use strict';
  var KEY = 'filmmerkezi.first-run-core-handoff.v1';
  var GITHUB = 'https://github.com/enesk4yh4n-lab/TizenTV-Film-Merkezi';
  function notes(manifest) {
    var value = manifest && manifest.releaseNotes, valid = value && value.version === manifest.version;
    ['tr', 'en'].forEach(function (lang) { var lines = value && value[lang]; if (!Array.isArray(lines) || !lines.length || lines.length > 5 || !lines.every(function (line) { return typeof line === 'string' && line.length > 0 && line.length <= 180 && !/[\x00-\x1f]/.test(line); })) valid = false; });
    return { version: manifest && manifest.version || '', github: GITHUB, tr: valid ? value.tr.slice() : ['Bu sürümün ayrıntılarını GitHub sayfamızda bulabilirsiniz.'], en: valid ? value.en.slice() : ['You can find details about this version on our GitHub page.'] };
  }
  function readNotes(core, hash) {
    var record = core && core.state && core.state.pending;
    if (!record) return Promise.resolve(notes(null));
    return core.record(record).then(function (manifest) { return root.FilmUpdateVerify.sha(record.text).then(function (actual) { if (hash && hash !== actual) throw Error('Core notes digest changed'); return notes(manifest); }); });
  }
  function renderNotes(box, value, english) {
    var section = document.createElement('section'), title = document.createElement('h3'), list = document.createElement('ul');
    value = value || notes(null); section.className = 'fm-core-release-notes'; title.textContent = (english ? "What's new" : 'Neler değişti?') + (value.version ? ' · ' + value.version : '');
    section.appendChild(title); section.appendChild(list); list.style.cssText = 'padding-left:24px;margin:12px 0;line-height:1.5';
    (english ? value.en : value.tr).forEach(function (text) { var item = document.createElement('li'); item.textContent = text; list.appendChild(item); });
    box.appendChild(section); return section;
  }
  root.FilmCoreReleaseNotes = { parse: notes, read: readNotes, render: renderNotes, github: GITHUB };
  function Service(options) {
    options = options || {};
    this.core = options.core; this.storage = options.storage;
    this.notify = options.notify || function () {};
    this.task = null; this.waiter = null;
    this.restartWaiter = null; this.manualRestart = false;
    this.state = { phase: 'idle', actions: [] };
  }
  Service.prototype.emit = function (phase, error, detail) {
    this.state = { phase: phase, error: error && error.message || '', detail: detail || '', actions: phase === 'choice' ? ['retry', 'continue'] : phase === 'restart' ? ['restart', 'github'] : phase === 'requirement' ? ['continue', 'github'] : [] };
    try { this.notify(this.state); } catch (ignore) {}
  };
  Service.prototype.start = function (options) {
    if (this.task) return this.task;
    var self = this;
    /* Completed setups opt in only to the bounded compatibility check, never auto-install. */
    if (!options || options.enabled !== true || options.firstInstall !== true && options.requirementOnly !== true) return Promise.resolve({ action: 'continue', reason: 'inactive' });
    /* Older WGT adapters cannot render a restart choice. New adapters opt in. */
    this.manualRestart = options.manualRestart === true;
    this.showRequirement = options.showRequirement === true;
    this.requirementOnly = options.requirementOnly === true;
    this.task = this.requirementOnly ? this.attempt() : this.resume().then(function (result) { return result || self.attempt(); });
    return this.task;
  };
  Service.prototype.resume = function () {
    var self = this, raw, marker;
    try {
      if (!this.storage) throw Error('Startup transition storage unavailable');
      raw = this.storage.getItem(KEY);
      if (!raw) return Promise.resolve(null);
      if (raw.length > 512) throw Error('Startup transition record invalid');
      marker = JSON.parse(raw);
      if (!marker || marker.schemaVersion !== 1 || typeof marker.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(marker.version) || !/^[a-f0-9]{64}$/.test(marker.hash)) throw Error('Startup transition record invalid');
    } catch (e) { return this.choice(e); }
    var record = this.core && this.core.state && this.core.state.active;
    return Promise.resolve().then(function () { return record && typeof record.text === 'string' ? root.FilmUpdateVerify.sha(record.text) : ''; }).then(function (hash) {
      self.storage.removeItem(KEY);
      /* An unsuccessful boot/rollback must not restart the same automatic update. */
      var restored = hash !== marker.hash;
      self.emit('ready', null, restored ? 'previous-core' : 'updated-core');
      return { action: 'continue', reason: restored ? 'previous-core' : 'updated-core' };
    }, function (e) { return self.choice(e); }).catch(function (e) { return self.choice(e); });
  };
  Service.prototype.attempt = function () {
    var self = this, core = this.core, pointer, markerWritten = false;
    function idle() { if (!core || core.busy || core.checking || core.blocked || core.app && core.app.controller.content) throw Error('Startup core update unavailable or busy'); }
    return Promise.resolve().then(function () {
      idle(); self.emit('checking');
      if(!self.requirementOnly)return core.check();
      return new Promise(function(resolve){
        var settled=false,timer=root.setTimeout(function(){if(settled)return;settled=true;core.prebootCheckedAt=0;try{if(core.cancel)core.cancel();}catch(ignore){}resolve(null);},4000);
        function finish(value){if(settled)return;settled=true;root.clearTimeout(timer);core.prebootCheckedAt=value?Date.now():0;resolve(value);}
        Promise.resolve().then(function(){return core.check();}).then(finish,function(){finish(null);});
      });
    }).then(function (status) {
      if(!status){self.emit('ready');return {action:'continue',reason:'compatibility-check-unavailable'};}
      var requirementKey=status.requirement&&('app|'+(status.requirement.version||status.requirement.message||'')),muted=false;
      if(requirementKey){try{var raw=root.localStorage&&root.localStorage.getItem('filmmerkezi.wgt-notice.v1'),pref=raw&&raw.length<=2048&&JSON.parse(raw);muted=!!(pref&&pref.version===1&&pref.key===requirementKey);}catch(ignore){}}
      if ((!status.available||self.requirementOnly) && self.showRequirement && status.requirement && status.requirement.kind === 'app'&&!muted) {
        return new Promise(function (resolve) { self.waiter = resolve; self.emit('requirement', null, status.requirement); });
      }
      if(self.requirementOnly){self.emit('ready');return {action:'continue',reason:'compatibility-checked'};}
      if (!status.available) { self.emit('ready'); return { action: 'continue', reason: 'current' }; }
      pointer = core.found;
      if (!pointer || !/^[a-f0-9]{64}$/.test(pointer.manifestSha256)) throw Error('Startup update pointer invalid');
      self.emit('downloading', null, status.available);
      return core.download({ onprogress: function (value) { self.emit('downloading', null, value); } }).then(function () {
        pointer = core.found || pointer;
        /* download() verifies the manifest, signatures and every file before pending. */
        var pending = core.state && core.state.pending;
        if (!pending || typeof pending.text !== 'string') throw Error('Verified pending core missing');
        self.emit('verifying');
        return root.FilmUpdateVerify.sha(pending.text).then(function (hash) {
          if (hash !== pointer.manifestSha256) throw Error('Pending core hash mismatch');
          return (self.manualRestart ? readNotes(core, hash).then(function (value) { return new Promise(function (resolve) { self.restartWaiter = resolve; self.emit('restart', null, value); }); }) : Promise.resolve()).then(function () {
          if (core.state.pending !== pending) throw Error('Pending core changed before restart');
          return root.FilmUpdateVerify.sha(pending.text).then(function (currentHash) {
          if (currentHash !== hash) throw Error('Pending core changed before restart');
          var marker = JSON.stringify({ schemaVersion: 1, version: status.available, hash: hash });
          self.storage.setItem(KEY, marker);
          markerWritten = true;
          if (self.storage.getItem(KEY) !== marker) throw Error('Startup transition record not saved');
          self.emit('applying'); return core.apply();
          });
          });
        });
      }).then(function () {
        self.emit('reload'); return { action: 'reload', reason: 'updated', version: status.available };
      });
    }).catch(function (error) {
      if(self.requirementOnly){core.prebootCheckedAt=0;self.emit('ready');return {action:'continue',reason:'compatibility-check-unavailable'};}
      if (markerWritten) { try { self.storage.removeItem(KEY); } catch (ignore) {} }
      /* A stale signed feed must not prevent loading a locally verified installed core.
         The updater still rejects that feed and never changes its stored revision. */
      if (error && error.message === 'Eski güncelleme bildirimi reddedildi.' && core && core.record && core.state && core.state.active) {
        return core.record(core.state.active).then(function (installed) {
          if (!core.selected || installed.version !== core.selected.version) throw error;
          self.emit('ready', null, 'verified-installed-core');
          return { action: 'continue', reason: 'verified-installed-core' };
        }).catch(function () { return self.choice(error); });
      }
      return self.choice(error);
    });
  };
  Service.prototype.choice = function (error) {
    var self = this;
    return new Promise(function (resolve) { self.waiter = resolve; self.emit('choice', error); });
  };
  Service.prototype.restart = function () { if (!this.restartWaiter) return false; var done = this.restartWaiter; this.restartWaiter = null; done(); return true; };
  Service.prototype.retry = function () {
    if (!this.waiter) return false;
    var done = this.waiter; this.waiter = null;
    var self = this;
    done(this.resume().then(function (result) { return result || self.attempt(); })); return true;
  };
  Service.prototype.continueCurrent = function () {
    if (!this.waiter) return false;
    var done = this.waiter; this.waiter = null;
    this.emit('ready'); done({ action: 'continue', reason: 'user-choice' }); return true;
  };
  Service.key = KEY;
  root.FilmFirstRunUpdate = Service;
})(window);
