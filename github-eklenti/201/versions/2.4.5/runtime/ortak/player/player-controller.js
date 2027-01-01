/* Session, user intent, persistence and a single bounded recovery budget. */
(function (root) {
  'use strict';
  var C = root.PlayerCore;
  function sourceCopy(source) {
    if (!source) return null;
    var copy = {};
    Object.keys(source).forEach(function (key) {
      copy[key] = source[key];
    });
    return copy;
  }
  function Controller(options) {
    C.emitter(this);
    this.engine = options.engine;
    this.resolver = options.resolver;
    this.store = options.store;
    this.now = options.now || Date.now;
    this.log = options.log || function () {};
    this.compatibility = options.compatibility || null;
    this.capStore = options.capabilities || null;
    this.engineTried = {};
    this.engineSwitched = {};
    this.engineFailures = {};
    this.forcedEngine = null;
    this.session = 0;
    this.loadToken = 0;
    this.resolutionToken = 0;
    this.discovery = null;
    this.sourcesMenuOpen = false;
    this.activeSource = null;
    this.progressSession = null;
    this.content = null;
    this.phase = 'idle';
    this.desiredPlay = false;
    this.currentSource = -1;
    this.sourceRevertUntil = 0;
    this.position = 0;
    this.duration = 0;
    this.snapshot = {};
    this.tracks = { audio: [], subtitles: [], qualities: [] };
    this.settings = this.store.settings();
    this.loop = new root.PlayerLoop();
    this.sleepAt = null;
    this.sleepEnd = false;
    this.sleepMinutes = 0;
    this.countdownAt = null;
    this.pendingSeek = null;
    this.suspended = null;
    this.retryTimer = null;
    this.dialog = null;
    var self = this;
    this.timer = (options.setInterval || setInterval)(function () {
      self.tick();
    }, 250);
    this.clearInterval = options.clearInterval || clearInterval;
  }
  Controller.prototype.changed = function () {
    this.emit('change', this);
  };
  Controller.prototype.currentMedia = function () {
    return this.activeSource || (this.content && this.content.sources[this.currentSource]);
  };
  Controller.prototype.engineId = function () {
    return this.engine.id ? this.engine.id() : 'html5';
  };
  Controller.prototype.engineCaps = function () {
    return this.engine.capabilities ? this.engine.capabilities() : null;
  };
  Controller.prototype.pickEngine = function (source) {
    var id = this.engine.choose ? this.engine.choose(source) : 'html5',
      failed =
        this.compatibility && (this.compatibility.engineFailed || this.compatibility.sourceFailed);
    if (
      this.compatibility &&
      id &&
      failed.call(this.compatibility, this.content, source, id) &&
      this.engine.canUse
    ) {
      var other = id === 'html5' ? 'avplay' : 'html5';
      if (
        this.engine.canUse(other, source) &&
        !failed.call(this.compatibility, this.content, source, other)
      )
        id = other;
    }
    return id;
  };
  Controller.prototype.sourceAllowed = function (source) {
    return (
      !root.UnifiedPlayback ||
      root.UnifiedPlayback.allowed(source, this.currentMedia(), this.settings)
    );
  };
  Controller.prototype.pickSource = function (sources) {
    var self = this,
      pool = sources;
    if (this.content && this.content.sourceContext && root.UnifiedPlayback) {
      pool = sources.filter(function (s) {
        return self.sourceAllowed(s);
      });
      if (!pool.length) pool = sources;
      var current = this.currentMedia(),
        wanted = current && current.sourceLanguage;
      if (wanted !== 'dub' && wanted !== 'sub')
        wanted =
          C.language(
            (this.prefs && this.prefs.audio && this.prefs.audio.lang) || this.settings.audioLanguage
          ) === 'tr'
            ? 'dub'
            : 'sub';
      var preferred = pool.filter(function (s) {
        return s.sourceLanguage === wanted || s.sourceLanguage === 'dual';
      });
      if (preferred.length) pool = preferred;
    }
    var index = this.compatibility
      ? this.compatibility.choose(this.content, pool, function (source) {
          return self.pickEngine(source) || 'html5';
        })
      : 0;
    return Math.max(0, sources.indexOf(pool[index]));
  };
  Controller.prototype.usableSource = function (index) {
    var source = this.content.sources[index],
      compatibility = this.compatibility,
      blocked = compatibility && (compatibility.engineFailed || compatibility.sourceFailed);
    if (index === this.currentSource || this.failedSources[index] || !this.sourceAllowed(source))
      return false;
    var engine = this.pickEngine(source);
    return (
      !!engine &&
      // Older network failures rank sources lower in pickSource, but
      // a newly resolved URL may work. Confirmed media incompatibility still blocks.
      (!blocked || !blocked.call(compatibility, this.content, source, engine))
    );
  };
  Controller.prototype.alternativeSource = function (preferSite) {
    var self = this,
      available = this.content.sources.filter(function (s, i) {
        return self.usableSource(i);
      }),
      current = this.currentMedia();
    if (preferSite && current && current.providerId) {
      var other = available.filter(function (s) {
        return s.providerId && s.providerId !== current.providerId;
      });
      if (other.length) available = other;
    }
    return available.length
      ? this.content.sources.indexOf(available[this.pickSource(available)])
      : -1;
  };
  Controller.prototype.keepTrackIntent = function () {
    if (!this.content || !this.content.sourceContext) return;
    var index = this.engine.tracks().audioIndex,
      selected = this.tracks.audio.filter(function (t) {
        return t.index === index;
      })[0];
    if (selected) {
      this.prefs = C.copy(this.prefs || {});
      this.prefs.audio = C.trackKey(selected);
    }
  };
  Controller.prototype.observeCompatibility = function (type, data) {
    if (type === 'buffering' || type === 'seeking' || type === 'paused') {
      this.compatLast = undefined;
      if (this.rateTrial) this.rateTrial.last = undefined;
      return;
    }
    if (
      type !== 'time' ||
      !this.ready ||
      !this.desiredPlay ||
      data.paused ||
      data.seeking ||
      this.pendingSeek ||
      this.engine.requestedSeek
    )
      return;
    var maxStep = Math.max(2.1, (data.rate || 1) * 1.5),
      delta = data.position - this.compatLast;
    this.compatLast = data.position;
    if (this.rateTrial && Math.abs((data.rate || 1) - this.rateTrial.rate) < 0.01) {
      var moved = data.position - this.rateTrial.last;
      if (C.finite(moved) && moved > 0 && moved < maxStep)
        this.rateTrial.progress += moved / (this.rateTrial.rate || 1);
      this.rateTrial.last = data.position;
    }
    if (
      !this.compatibility ||
      !C.finite(delta) ||
      delta <= 0 ||
      delta >= maxStep ||
      this.compatSaved
    )
      return;
    var height = Number(data.actualQuality) || data.videoHeight || 0,
      frame = data.videoHeight || 0,
      sig = height + '|' + (data.codecs || '');
    if (frame <= 0 || (height > 0 && frame < height * 0.7)) return;
    if (sig !== this.compatProfile) {
      this.compatProfile = sig;
      this.compatProgress = 0;
    }
    this.compatProgress = (this.compatProgress || 0) + delta / (data.rate || 1);
    if (this.compatProgress >= 30) {
      var source = this.currentMedia(),
        level = this.tracks.qualities.filter(function (q) {
          return q.height === height;
        })[0];
      this.compatibility.success(
        this.content,
        source,
        this.engineId(),
        height,
        (level && level.codec) || ''
      );
      this.compatSaved = true;
    }
  };
  Controller.prototype.rateProfile = function () {
    var source = (this.content && this.currentMedia()) || {},
      p = source.mediaProfile || {},
      s = this.snapshot || {},
      tracks = this.tracks.audio || [],
      audio =
        tracks.filter(function (t) {
          return t.index === this.engine.tracks().audioIndex;
        }, this)[0] || {},
      video = String(p.videoCodec || s.codecs || '').split(' / ')[0],
      codec = audio.codec || p.audioCodec || String(s.codecs || '').split(' / ')[1] || '',
      unknown = !video || video === 'n/a' || !codec || codec === 'mpeg';
    return [
      source.type || '',
      video,
      codec,
      audio.channels || p.audioChannels || '',
      s.videoHeight || p.height || 0,
      p.videoProfile || '',
      p.range || 'SDR',
      unknown ? (this.content && this.content.contentId) || '' : ''
    ].join('|');
  };
  Controller.prototype.verifiedRates = function () {
    return this.capStore
      ? this.capStore.ratesFor(this.engineId(), this.rateProfile())
      : this.settings.verifiedRates;
  };
  Controller.prototype.beginRateTrial = function (rate) {
    var caps = this.engineCaps();
    if (caps && caps.trialRates.indexOf(rate) < 0) return false;
    if (!this.ready || !this.engine.setRate(rate)) return false;
    this.rateTrial = {
      engine: this.engineId(),
      profile: this.rateProfile(),
      rate: rate,
      progress: 0,
      last: this.position
    };
    return true;
  };
  Controller.prototype.confirmRateTrial = function () {
    var trial = this.rateTrial;
    if (!trial || trial.engine !== this.engineId() || trial.profile !== this.rateProfile())
      return false;
    if (
      this.capStore &&
      !this.capStore.confirmRate(trial.engine, trial.rate, {
        profile: trial.profile,
        humanConfirmed: true,
        audible: true,
        progress: trial.progress,
        rate: this.snapshot.rate || 1
      })
    )
      return false;
    var rates = this.verifiedRates().slice();
    if (rates.indexOf(trial.rate) < 0) rates.push(trial.rate);
    this.store.setting('verifiedRates', rates);
    this.settings = this.store.settings();
    this.rateTrial = null;
    return true;
  };

  Controller.prototype.notice = function (message) {
    this.emit('notice', message);
    this.log(message);
  };
  Controller.prototype.failureDetail = function (error) {
    var source = this.content && this.currentMedia(),
      stage = error.stage || error.details || error.type || 'unknown';
    return C.safeMessage(
      (source ? source.label + ' / ' : '') +
        this.engineId() +
        ' / ' +
        stage +
        (error.code ? ' · kod ' + error.code : '') +
        ': ' +
        (error.message || 'Oynatma ilerlemedi.')
    );
  };
  Controller.prototype.setPhase = function (phase) {
    if (this.phase !== phase) {
      this.log('Durum: ' + phase);
      this.phase = phase;
    }
    this.changed();
  };
  Controller.prototype.resetBudget = function () {
    this.error = null;
    this.budgetEnd = this.now() + 60000;
    this.openingDecodeGraceUsed = false;
    this.retryCount = 0;
    this.retryAttempts = 0;
    this.sameRetries = 0;
    this.refreshCount = 0;
    this.mediaRetries = 0;
    this.failedSources = {};
    this.engineFailures = {};
    this.healthySince = 0;
  };
  Controller.prototype.deadline = function () {
    if (['resolving', 'loading', 'recovering', 'buffering'].indexOf(this.phase) < 0)
      return null;
    // A seek on an already opened player can outlive its startup budget.
    var seekDeadline = this.phase === 'buffering' && this.ready && this.pendingSeek !== null &&
      this.engine.requestedSeek && this.engine.requestedSeek.networkDeadline;
    if (this.phase === 'buffering' && this.ready) return seekDeadline || null;
    return this.budgetEnd;
  };
  Controller.prototype.ask = function (kind, message, choices) {
    this.dialog = { kind: kind, message: message, choices: choices, session: this.session };
    this.emit('dialog', this.dialog);
    this.changed();
  };
  Controller.prototype.answer = function (index) {
    var d = this.dialog;
    if (!d || d.session !== this.session) return;
    this.dialog = null;
    this.emit('dialog', null);
    var choice = d.choices[index];
    if (choice && choice.action) choice.action();
    this.changed();
  };
  Controller.prototype.open = function (input, restoration) {
    if (root.ContentSafety) {
      root.ContentSafety.learn(input);
      if (!root.ContentSafety.allow(input)) { this.notice(root.ContentSafety.message()); return; }
    }
    var next;
    try {
      next = C.content(this.resolver.prepare ? this.resolver.prepare(input) : input);
    } catch (e) {
      this.notice(e.message);
      return;
    }
    this.stop('replace');
    next.isLive = next.isLive === true || next.catalogSection === 'live';
    this.content = next;
    this.iptvMediaSeen = {};
    this.liveReconnects = 0;
    this.errorReport = null; this.sourceReports = {}; this.refreshReport = null;
    this.sourcesMenuOpen = false;
    this.engineTried = {};
    this.engineSwitched = {};
    this.forcedEngine = null;
    this.rateTrial = null;
    this.qualityFailures = {};
    this.settings = this.store.settings();
    this.prefs =
      this.settings.rememberTracks && this.store.get(next.contentId)
        ? this.store.get(next.contentId).prefs
        : {};
    if (root.ContentSafety && next.episodes) next.episodes = root.ContentSafety.filter(next.episodes);
    this.episodes = new root.PlayerEpisodes(next);
    this.position = 0;
    this.duration = 0;
    this.snapshot = {};
    this.tracks = { audio: [], subtitles: [], qualities: [] };
    this.loop = new root.PlayerLoop();
    this.resetBudget();
    this.lastCheckpoint = this.now();
    this.lastPlaybackAt = 0;
    this.watched = false;
    this.emit('open', next);
    this.progressSession = this.store.beginProgress(next.contentId);
    var saved = this.store.get(next.contentId),
      self = this;
    if (next.isLive) { this.start(0, 0); return; }
    if (restoration && C.finite(restoration.position) && restoration.position >= 0) {
      this.start(restoration.position, restoration.duration || 0, restoration.desiredPlay);
      return;
    }
    if (saved && saved.position >= 5 && !saved.completed) {
      this.phase = 'resume';
      this.ask(
        'resume',
        'Son izleme konumu ' + C.format(saved.position) + '. Nasıl başlamak istersiniz?',
        [
          {
            label: 'Devam et · ' + C.format(Math.max(0, saved.position - 5)),
            action: function () {
              self.start(Math.max(0, saved.position - 5), saved.duration);
            }
          },
          {
            label: 'Baştan başlat',
            action: function () {
              self.start(0, 0);
            }
          },
          {
            label: 'Çıkış',
            action: function () {
              self.stop('discard');
            }
          }
        ]
      );
    } else this.start(0, 0);
  };
  Controller.prototype.start = function (position, oldDuration, desired) {
    this.resetBudget();
    this.position = position || 0;
    this.referenceDuration = oldDuration || 0;
    this.desiredPlay = desired !== false;
    this.resolveAndLoad(false);
  };
  Controller.prototype.cancelDiscovery = function () {
    this.resolutionToken++;
    this.resolver.cancel();
    if (!this.discovery) return;
    this.discovery.active = false;
    this.discovery.waiting = false;
    this.discovery.deferred = false;
    if (this.content && this.content.sourceOptions)
      this.content.sourceOptions.forEach(function (o) {
        if (o.refreshStatus === 'pending') {
          o.refreshStatus = 'cancelled';
          o.detail = 'Önceki bağlantı korunuyor · yenileme durduruldu';
        }
        if (o.status === 'pending' || o.status === 'deferred') {
          o.status = 'cancelled';
          o.detail = 'Arama durduruldu · bağlantıları yenileyerek tekrar arayabilirsiniz';
        }
      });
    this.emit('sources');
  };
  Controller.prototype.hasDeferredSources = function () {
    return !!(
      this.content &&
      ((this.discovery && this.discovery.deferred) ||
        (this.content.sourceOptions || []).some(function (o) {
          return o.status === 'deferred' || o.status === 'cancelled';
        }))
    );
  };
  Controller.prototype.hasReadyBackup = function () {
    var self = this,
      current = this.currentMedia();
    return !!(
      current &&
      this.content.sources.some(function (source, index) {
        var status = source.status || 'ready',
          engine = self.pickEngine(source);
        return (
          source.id !== current.id &&
          source.url !== current.url &&
          (status === 'ready' || status === 'candidate') &&
          self.usableSource(index) &&
          (!self.engine.canUse || (engine && self.engine.canUse(engine, source)))
        );
      })
    );
  };
  Controller.prototype.deferAutomaticDiscovery = function () {
    var discovery = this.discovery,
      options = this.content && this.content.sourceOptions,
      pending;
    if (
      !discovery ||
      !discovery.active ||
      discovery.manual ||
      discovery.expanded ||
      discovery.waiting ||
      this.phase === 'recovering' ||
      (this.settings.sourceScanMode === 'backup' || !this.settings.sourceScanMode
        ? !this.hasReadyBackup()
        : !this.currentMedia())
    )
      return;
    if (
      options &&
      !options.some(function (o) {
        return o.status === 'pending';
      })
    )
      return;
    pending = (options || []).filter(function (o) {
      return o.status === 'pending';
    });
    this.cancelDiscovery();
    discovery.deferred = true;
    pending.forEach(function (o) {
      o.status = 'deferred';
      o.detail = this.settings.sourceScanMode === 'selected' ? 'Beklemede · Bağlantıları yenile ile hazırlanır' : 'Beklemede · Kaynaklar menüsü açıldığında hazırlanır';
    }, this);
    this.log(this.settings.sourceScanMode === 'selected' ? 'İlk kaynak hazır · otomatik ek tarama kapalı.' : 'Kalan kaynaklar menü açılana kadar beklemede.');
    this.emit('sources');
  };
  Controller.prototype.setSourcesMenuVisible = function (visible) {
    var entering = !!visible && !this.sourcesMenuOpen;
    this.sourcesMenuOpen = !!visible;
    if (!entering || !this.content) return;
    if (this.settings.sourceScanMode === 'selected') return;
    if (this.discovery && this.discovery.active) this.discovery.expanded = true;
    else if (this.hasDeferredSources()) this.resolveAndLoad(true, true, null, true);
  };
  Controller.prototype.discoveryCanContinue = function () {
    if (!this.discovery || !this.discovery.started || this.phase === 'recovering') return true;
    if (this.phase === 'error' && this.discovery.expanded) return true;
    if (!this.ready || this.pendingSeek || this.engine.requestedSeek || this.seekHold) return false;
    if (['loading', 'buffering', 'seeking'].indexOf(this.phase) >= 0) return false;
    if (!this.desiredPlay || this.phase === 'ended') return true;
    if (this.engineId() === 'avplay') return true;
    var ranges = this.snapshot.buffered,
      position = this.position;
    if (!Array.isArray(ranges)) return true;
    return ranges.some(function (range) {
      return (
        range.start <= position + 0.1 &&
        range.end - position >= Math.min(8, Math.max(0, this.duration - position))
      );
    }, this);
  };
  Controller.prototype.mergeSources = function (sources) {
    var self = this;
    sources.forEach(function (source) {
      var index = -1;
      self.content.sources.some(function (s, i) {
        if (s.id === source.id) {
          index = i;
          return true;
        }
        return false;
      });
      if (index < 0) self.content.sources.push(sourceCopy(source));
      else if (self.discovery && self.discovery.preserve) {
        self.content.sources[index] = sourceCopy(source);
        if (!self.activeSource || self.activeSource.id !== source.id)
          delete self.failedSources[index];
      }
      if (self.discovery && self.discovery.seen) self.discovery.seen[source.id] = true;
    });
    if (sources.options) {
      if (!self.discovery || !self.discovery.preserve)
        self.content.sourceOptions = C.copy(sources.options);
      else {
        var old = self.content.sourceOptions || [],
          options = C.copy(sources.options);
        old.forEach(function (o) {
          if (
            !options.some(function (v) {
              return v.sourceId === o.sourceId;
            })
          )
            options.push(C.copy(o));
        });
        self.content.sources.forEach(function (s) {
          if (
            !options.some(function (o) {
              return o.sourceId === s.id;
            })
          )
            options.push({ sourceId: s.id, label: s.label, status: s.status || 'ready' });
        });
        if (self.discovery.resumeOnly)
          options = options.filter(function (o) {
            if (o.stage !== 'catalog' || String(o.sourceId).indexOf('multi:') !== 0) return true;
            var group = o.sourceId.slice(0, o.sourceId.lastIndexOf(':') + 1);
            return !options.some(function (v) {
              return v !== o && String(v.sourceId).indexOf(group) === 0 && v.stage !== 'catalog';
            });
          });
        options.forEach(function (o, index) {
          if (self.discovery.seen[o.sourceId]) {
            o.stale = false;
            o.refreshStatus = 'ready';
            o.detail =
              (o.detail || 'Kaynak doğrulandı') +
              (self.discovery.resumeOnly ? ' · Kaynak hazır' : ' · Bağlantı yenilendi');
            return;
          }
          var existing = self.content.sources.some(function (s) {
            return s.id === o.sourceId;
          });
          if (existing) {
            if (self.discovery.resumeOnly) {
              var known = old.filter(function (v) {
                return v.sourceId === o.sourceId;
              })[0];
              if (known) options[index] = C.copy(known);
              else o.status = 'ready';
              return;
            }
            o.refreshDetail = C.safeMessage(o.refreshDetail || o.detail || '');
            o.refreshStatus =
              o.status === 'ready' && o.stale ? o.refreshStatus || 'pending' : o.status;
            o.status = 'ready';
            o.stale = true;
            o.detail =
              'Önceki bağlantı korunuyor · ' +
              (o.refreshStatus === 'pending' || !o.refreshStatus
                ? 'yenileniyor'
                : o.refreshStatus === 'ready'
                  ? 'bu taramada henüz doğrulanmadı'
                  : 'yenileme başarısız') +
              (o.refreshDetail ? ' · ' + o.refreshDetail : '');
          }
        });
        self.content.sourceOptions = options;
      }
    }
  };
  Controller.prototype.finishDiscoveryOptions = function (error) {
    var preserve = this.discovery && this.discovery.preserve;
    if (!this.content || !this.content.sourceOptions) return;
    this.content.sourceOptions.forEach(function (o) {
      if (preserve && o.stale) {
        if (!o.refreshStatus || o.refreshStatus === 'pending' || o.refreshStatus === 'ready')
          o.refreshStatus = error && error.stage === 'timeout' ? 'timeout' : 'error';
        o.detail =
          'Önceki bağlantı korunuyor · bu taramada yenilenemedi' +
          (o.refreshDetail ? ' · ' + o.refreshDetail : '');
      } else if (o.status === 'pending') {
        o.status = error && error.stage === 'timeout' ? 'timeout' : 'error';
        o.detail = 'Kaynak araması tamamlanamadı · yeniden deneyebilirsiniz';
      }
    });
  };
  Controller.prototype.continueDiscoveryFallback = function () {
    var discovery = this.discovery;
    if (!discovery || !discovery.waiting || !this.content) return;
    var index = this.alternativeSource(!!this.content.sourceContext);
    if (index >= 0) {
      discovery.waiting = false;
      discovery.onExhausted = null;
      this.retryCount++;
      this.notice('Hazır olan alternatif kaynak deneniyor.');
      this.load(index, this.position);
    } else if (!discovery.active) {
      discovery.waiting = false;
      var onExhausted = discovery.onExhausted;
      discovery.onExhausted = null;
      if (onExhausted) onExhausted();
      else this.fail(discovery.failure || 'Oynatılabilir alternatif kaynak bulunamadı.');
    }
  };
  Controller.prototype.waitForDiscovery = function (message, onExhausted) {
    var resume = this.discovery && !this.discovery.active && this.hasDeferredSources();
    if (!this.discovery || (!this.discovery.active && !resume)) return false;
    var self = this, index = this.currentSource, previouslyFailed = this.failedSources[index];
    this.failedSources[index] = true;
    var fallback = { waiting: true, failure: message };
    if (onExhausted) fallback.onExhausted = function () {
      if (!previouslyFailed) delete self.failedSources[index];
      onExhausted();
    };
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.cancelCountdown();
    this.engine.stop();
    this.ready = false;
    this.loadToken++;
    this.setPhase('recovering');
    this.notice('Diğer kaynaklar hazırlanıyor.');
    if (resume) this.resolveAndLoad(true, true, null, true, fallback);
    else {
      this.discovery.waiting = fallback.waiting;
      this.discovery.failure = fallback.failure;
      this.discovery.onExhausted = fallback.onExhausted;
      this.continueDiscoveryFallback();
    }
    return true;
  };
  Controller.prototype.resolveAndLoad = function (refresh, preserve, recoveryEngine, resumeOnly, fallback) {
    var self = this,
      session = self.session;
    if (refresh) self.refreshReport = null;
    if (!refresh && self.content.sources.length) {
      self.load(self.pickSource(self.content.sources), self.position);
      return;
    }
    var previous = self.currentMedia(),
      content = self.content;
    self.cancelDiscovery();
    var token = self.resolutionToken;
    self.discovery = {
      active: true,
      started: !!preserve,
      waiting: !!fallback,
      failure: fallback && fallback.failure,
      onExhausted: fallback && fallback.onExhausted,
      preserve: !!preserve,
      manual: !!preserve && !resumeOnly,
      resumeOnly: !!resumeOnly,
      expanded: (self.settings.sourceScanMode !== 'selected' && !!self.sourcesMenuOpen) || (!!preserve && !resumeOnly),
      deferred: false,
      deadline: self.now() + 180000,
      seen: {}
    };
    if (preserve && !resumeOnly) {
      var oldOptions = [];
      oldOptions.options = [];
      self.mergeSources(oldOptions);
      self.emit('sources');
    }
    if (resumeOnly && self.content.sourceOptions) {
      self.content.sourceOptions.forEach(function (o) {
        if (o.status === 'deferred' || o.status === 'cancelled') {
          o.status = 'pending';
          o.detail = 'Kalan kaynaklar hazırlanıyor…';
        }
      });
    }
    if (!preserve) {
      self.engine.stop();
      self.loadToken++;
      self.ready = false;
      self.pendingSeek = null;
      self.setPhase('resolving');
    }
    function valid() {
      return session === self.session && token === self.resolutionToken && content === self.content;
    }
    function update(sources, final) {
      if (!valid()) return;
      if (!self.discovery.started && sources.length) {
        self.content.sources = [];
        self.currentSource = -1;
        self.previousSource = null;
        self.failedSources = {};
        self.qualityFailures = {};
        delete self.content.sourceOptions;
        self.mergeSources(sources);
        self.discovery.started = true;
        var index = self.pickSource(self.content.sources);
        self.content.sources.some(function (s, i) {
          if (previous && (s.id === previous.id || s.label === previous.label)) {
            index = i;
            return true;
          }
          return false;
        });
        var fresh = self.content.sources[index];
        if (
          recoveryEngine &&
          previous &&
          fresh.id === previous.id &&
          (!self.engine.canUse || self.engine.canUse(recoveryEngine, fresh))
        )
          self.forcedEngine = recoveryEngine;
        self.log('İlk kaynak hazır · oynatma başlatılıyor; bir yedek kaynak hazırlanıyor.');
        self.load(index, self.position);
        if (!valid()) return;
      } else self.mergeSources(sources);
      self.emit('sources');
      self.continueDiscoveryFallback();
      if (!final) self.deferAutomaticDiscovery();
      if (!preserve) self.changed();
    }
    self.resolver
      .resolve(content, self.discovery.deadline, update, {
        preferredId: !resumeOnly && previous && previous.id,
        preferredLabel: !resumeOnly && previous && previous.label,
        pick: function (sources) {
          if (resumeOnly) {
            var unknown = sources.filter(function (source) {
              return !content.sources.some(function (known) {
                return known.id === source.id;
              });
            });
            if (unknown.length) return sources.indexOf(unknown[self.pickSource(unknown)]);
          }
          return self.pickSource(sources);
        },
        rankVariant: resumeOnly
          ? function (entry) {
              var key = entry.contextId || entry.contentId,
                known = content.sources.some(function (s) {
                  return s.providerVariantId === key;
                }),
                pending = (content.sourceOptions || []).some(function (o) {
                  return (
                    o.providerId === entry.providerId &&
                    (o.status === 'pending' || o.status === 'deferred' || o.status === 'cancelled')
                  );
                });
              return known && !pending ? 1 : 0;
            }
          : null,
        mediaActive: function () {
          return valid() && self.discovery.started;
        },
        canContinue: function () {
          return valid() && self.discoveryCanContinue();
        }
      })
      .then(function (sources) {
        if (!valid()) return;
        update(sources, true);
        if (!valid()) return;
        self.discovery.active = false;
        self.finishDiscoveryOptions();
        self.emit('sources');
        self.continueDiscoveryFallback();
        if (!self.discovery.started) self.fail('Oynatılabilir kaynak bulunamadı.');
      })
      .catch(function (e) {
        if (!valid() || e.cancelled) return;
        self.discovery.active = false;
        if (e.sourceOptions) {
          var failed = [];
          failed.options = e.sourceOptions;
          self.mergeSources(failed);
        }
        self.finishDiscoveryOptions(e);
        if (root.FilmErrorReporter) { var report = root.FilmErrorReporter.player(self, preserve ? 'refresh' : 'resolve', e, null, e.stage || 'resolve'); if (preserve) self.refreshReport = report; else self.errorReport = report; }
        self.log('Kaynak hatası [' + (e.stage || 'unknown') + ']: ' + C.safeMessage(e.message));
        self.emit('sources');
        if (self.discovery.started) {
          self.continueDiscoveryFallback();
          return;
        }
        var stage = {
          page: 'Video sayfası alınamadı',
          embed: 'Oynatıcı sayfası alınamadı',
          decode: 'Kaynak çözümlenemedi',
          manifest: 'Yayın listesi alınamadı'
        };
        self.fail((stage[e.stage] || 'Kaynaklar alınamadı') + '. ' + C.safeMessage(e.message));
      });
  };
  Controller.prototype.cancelIPTVProbe = function () {
    this.iptvProbeGeneration=(this.iptvProbeGeneration||0)+1;
    if(this.iptvProbe){var job=this.iptvProbe;this.iptvProbe=null;job.cancel();}
  };
  Controller.prototype.load = function (index, position) {
    this.cancelIPTVProbe();
    if (root.ContentSafety && this.content && !root.ContentSafety.allow(this.content)) {
      this.fail(root.ContentSafety.message()); return;
    }
    if (this.dialog && this.dialog.kind === 'engine-switch') {
      this.dialog = null;
      this.emit('dialog', null);
    }
    if (!this.content || !this.content.sources[index]) {
      this.fail('Oynatılabilir kaynak bulunamadı.');
      return;
    }
    if (this.now() >= this.budgetEnd) {
      this.fail(
        '60 saniyelik deneme süresi doldu. Tekrar deneyebilir veya başka kaynak seçebilirsiniz.'
      );
      return;
    }
    clearTimeout(this.retryTimer);this.retryTimer=null;
    var probeService=root.ChainApp&&root.ChainApp.iptv,probeSource=this.content.sources[index],probeList=probeService&&this.content.providerId==='iptv'&&probeService.find(this.content.iptvList);
    if(probeList&&probeList.kind!=='xtream'&&probeSource.iptv&&probeService.mediaSource){probeSource=probeService.mediaSource(probeSource);this.content.sources[index]=probeSource;}
    if(probeList&&probeList.kind!=='xtream'&&probeSource.iptv&&!(probeSource.iptvMediaChecked&&(this.iptvMediaSeen||{})[probeSource.id+'|'+probeSource.url])&&!/\.(?:mp4|m3u8)(?:$|[?])/i.test(probeSource.url||'')&&probeService.detectSource){
      this.engine.stop();this.loadToken++;this.activeSource=null;this.ready=false;this.currentSource=index;this.position=position||0;this.setPhase('loading');
      var owner=this,probeSession=this.session,probeGeneration=this.iptvProbeGeneration,probeContent=this.content;
      var probe=probeService.detectSource(probeSource,this.budgetEnd);this.iptvProbe=probe;
      probe.promise.then(function(resolved){if(probeSession!==owner.session||probeGeneration!==owner.iptvProbeGeneration||probeContent!==owner.content)return;owner.iptvProbe=null;(owner.iptvMediaSeen||(owner.iptvMediaSeen={}))[probeSource.id+'|'+probeSource.url]=true;owner.content.sources[index]=resolved;owner.load(index,position);},function(e){if(probeSession!==owner.session||probeGeneration!==owner.iptvProbeGeneration||probeContent!==owner.content)return;owner.iptvProbe=null;if(!e.cancelled)owner.fail('IPTV medya türü kontrol edilemedi.');});return;
    }
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.engine.stop();
    this.loadToken++;
    var self = this,
      session = self.session,
      token = self.loadToken;
    if (self.content.sourceContext && self.currentSource >= 0 && self.currentSource !== index) {
      self.previousSource = self.currentSource;
      self.sourceRevertUntil = self.now() + 30000;
      self.previousPosition = position || 0;
      self.previousDesired = self.desiredPlay;
    }
    self.currentSource = index;
    self.errorReport = null;
    self.position = position || 0;
    self.ready = false;
    self.audioApplied = false;
    self.subtitleApplied = false;
    self.audioSignature = null;
    self.subtitleSignature = null;
    self.seekHold = false;
    self.pendingSeek = null;
    self.setPhase('loading');
    var source = (self.activeSource = sourceCopy(self.content.sources[index])),
      settings = self.settings,
      prefs = self.prefs || {};
    var engineId = self.forcedEngine || self.pickEngine(source) || 'html5';
    self.forcedEngine = null;
    var tried = self.engineTried[source.id] || (self.engineTried[source.id] = {});
    tried[engineId] = true;
    self.compatProgress = 0;
    self.compatSaved = false;
    self.compatProfile = null;
    self.compatLast = undefined;
    self.log('Motor açılıyor: ' + source.label + '; deneme ' + (self.retryCount + 1));
    self.engine.open(
      source,
      {
        engineId: engineId,
        content: self.content,
        compatibility: self.compatibility,
        failedHeights: Object.keys(self.qualityFailures)
          .filter(function (k) {
            return k.indexOf(index + ':') === 0;
          })
          .map(function (k) {
            return Number(k.split(':')[1]);
          }),
        position: self.position,
        quality: self.content.providerId==='iptv'&&self.content.iptvPreview?0:(prefs.quality === undefined ? settings.quality : prefs.quality),
        qualityCap: self.content.providerId==='iptv'&&self.content.iptvPreview?Math.min(settings.qualityCap||720,720):settings.qualityCap,
        style: settings.subtitleStyle,
        subtitleOffset: prefs.subtitleOffset || 0,
        aspect: settings.aspect,
        smallBuffer: self.mediaRetries > 0,
        bufferProfile: settings.bufferProfile,
        mp4Verified:
          source.type === 'mp4' &&
          (source.mp4Verified === true ||
            !!(source.engineSupport && source.engineSupport.html5 === 'verified')),
        deadline: function () {
          return self.deadline();
        }
      },
      function (type, data) {
        if (session !== self.session || token !== self.loadToken || !self.content) return;
        self.event(type, data);
      }
    );
  };
  Controller.prototype.event = function (type, data) {
    var self = this;
    if (type === 'openingdata') {
      var remaining = self.budgetEnd - self.now();
      // Let the decoder consume data delivered at the end of the opening budget, once.
      if (!self.ready && self.phase === 'loading' && !self.openingDecodeGraceUsed &&
          remaining > 0 && remaining < 3000) {
        self.budgetEnd += 3000 - remaining;
        self.openingDecodeGraceUsed = true;
      }
      return;
    }
    if (type === 'tracks') {
      var audioSignature = data.audio
          .map(function (t) {
            return (
              t.url +
              ':' +
              t.lang +
              ':' +
              C.role(t) +
              ':' +
              (t.codec || '') +
              ':' +
              (t.blockedReason || '')
            );
          })
          .join('|'),
        subtitleSignature = data.subtitles
          .map(function (t) {
            return t.key;
          })
          .join('|');
      if (audioSignature !== this.audioSignature) this.audioApplied = false;
      if (subtitleSignature !== this.subtitleSignature) this.subtitleApplied = false;
      this.audioSignature = audioSignature;
      this.subtitleSignature = subtitleSignature;
      this.tracks = data;
      this.applyTracks();
      this.changed();
      return;
    }
    if (type === 'ready') {
      this.ready = true;
      var newDuration = data.duration || 0;
      if (
        !(this.content && this.content.isLive) &&
        this.referenceDuration > 0 &&
        newDuration > 0 &&
        Math.abs(newDuration - this.referenceDuration) >
          Math.max(5, this.referenceDuration * 0.02) &&
        this.position > 0
      ) {
        this.desiredBeforeMismatch = this.desiredPlay;
        this.engine.pause();
        this.setPhase('mismatch');
        this.ask(
          'duration',
          'Bu kaynağın süresi önceki kayıttan farklı (' +
            C.format(this.referenceDuration) +
            ' → ' +
            C.format(newDuration) +
            '). Konum eşleşmeyebilir.',
          [
            {
              label: 'Kayıtlı konumu dene',
              action: function () {
                self.referenceDuration = newDuration;
                self.finishReady(data);
              }
            },
            {
              label: 'Baştan başlat',
              action: function () {
                self.position = 0;
                self.referenceDuration = newDuration;
                self.finishReady(data);
              }
            },
            {
              label:
                self.previousSource !== null && self.previousSource !== undefined
                  ? 'Önceki kaynağa dön'
                  : 'Geri',
              action: function () {
                if (self.previousSource !== null && self.previousSource !== undefined)
                  self.revertSource();
                else self.stop('exit');
              }
            }
          ]
        );
        return;
      }
      this.finishReady(data);
      return;
    }
    if (type === 'error') {
      this.recover(data);
      return;
    }
    if (type === 'notice' || type === 'subtitleerror') {
      this.notice(data.message);
      return;
    }
    if (type === 'audiochanged') {
      this.tracks = data;
      this.changed();
      return;
    }
    if (type === 'audiofailed') {
      this.savePref(
        'audio',
        data.track ? C.trackKey(data.track) : { lang: this.settings.audioLanguage, role: 'main' }
      );
      this.notice(data.message);
      this.changed();
      return;
    }
    if (type === 'qualitychanged') {
      this.snapshot = data;
      this.changed();
      return;
    }
    if (type === 'ended') {
      this.end();
      return;
    }
    if (['time', 'tick', 'playing', 'paused', 'seeked', 'seeking', 'buffering'].indexOf(type) < 0)
      return;
    if (this.content && this.content.isLive) data.live = true;
    this.snapshot = data;
    // Ignore load-time resets before the requested starting position has been applied.
    if (this.ready && this.phase !== 'mismatch') {
      this.position = C.finite(data.position) ? data.position : this.position;
      this.duration = data.duration || this.duration;
    }
    if (type === 'playing') {
      if (!this.desiredPlay || this.seekHold || (this.dialog && this.dialog.kind === 'duration')) {
        this.engine.pause();
        return;
      }
      if (!this.healthySince) this.healthySince = this.now();
      this.bufferingAt = null;
      this.lastPlaybackAt = this.now();
      this.setPhase('playing');
    } else if (
      type === 'paused' &&
      this.ready &&
      ['mismatch', 'ended', 'recovering', 'error'].indexOf(this.phase) < 0
    ) {
      this.setPhase('paused');
      this.checkpoint();
    } else if (type === 'buffering' && this.ready && this.desiredPlay && !this.seekHold) {
      if (this.phase !== 'buffering') {
        if (this.healthySince && this.now() - this.healthySince >= 30000) this.resetBudget();
        this.bufferingAt = this.now();
      }
      this.setPhase('buffering');
    } else if (type === 'seeking' && this.ready && this.phase !== 'mismatch')
      this.setPhase('seeking');
    else if (type === 'seeked' && this.ready) {
      this.pendingSeek = null;
      this.lastPlaybackAt = this.now();
      this.loop.pending = false;
      this.checkpoint();
      this.engine.subtitles.render(this.position);
      if (!this.desiredPlay || this.seekHold) {
        this.engine.pause();
        this.setPhase('paused');
      } else {
        var playing = this.engine.play();
        if (playing !== false && this.ready) this.setPhase('playing');
      }
    }
    if (this.qualityChange && (type === 'buffering' || type === 'seeking'))
      this.qualityChange.lastPosition = undefined;
    if (
      type === 'time' &&
      this.qualityChange &&
      this.ready &&
      this.desiredPlay &&
      !data.paused &&
      !data.seeking
    ) {
      var change = this.qualityChange;
      if (
        change.source === this.currentSource &&
        (change.target === 0 || data.actualQuality === change.target)
      ) {
        var delta = data.position - change.lastPosition;
        if (C.finite(delta) && delta > 0 && delta < Math.max(2.1, (data.rate || 1) * 1.5))
          change.progress += delta / (data.rate || 1);
        change.lastPosition = data.position;
        if (change.progress >= 10) this.qualityChange = null;
      } else change.lastPosition = undefined;
    }
    if (type === 'time' && this.ready && this.desiredPlay && !data.paused && !data.seeking) {
      if (
        this.lastTime !== undefined &&
        data.position > this.lastTime &&
        data.position - this.lastTime < Math.max(2.1, (data.rate || 1) * 1.5)
      ) {
        this.watched = true;
        this.lastPlaybackAt = this.now();
      }
      this.lastTime = data.position;
    }
    this.observeCompatibility(type, data);
    this.changed();
  };
  Controller.prototype.finishReady = function (data) {
    this.duration = data.duration || 0;
    this.referenceDuration = this.duration;
    if (this.duration && this.position >= this.duration) {
      this.position = 0;
      this.notice('Kayıt bu kaynağın süresini aşıyor; baştan başlanıyor.');
    }
    this.applyTracks();
    if (!this.ready) return;
    if (this.content && this.content.sourceContext) this.emit('source', this.currentMedia());
    this.engine.setRate(
      this.verifiedRates().indexOf(this.settings.speed) >= 0
        ? this.settings.speed
        : 1
    );
    this.engine.setAspect(this.settings.aspect);
    this.lastPlaybackAt = this.now();
    if (this.position > 0 && this.engineId() === 'avplay') {
      var requested = this.position;
      this.pendingSeek = requested;
      this.setPhase('seeking');
      if (!this.engine.seek(requested)) {
        this.pendingSeek = null;
        this.recover({
          type: 'media',
          details: 'seekTimeout',
          position: requested,
          message: 'Native motor kayıtlı konuma ulaşamadı.'
        });
      }
      return;
    }
    if (this.position > 0) this.engine.seek(this.position);
    if (this.desiredPlay && !this.seekHold) this.engine.play();
    else {
      this.engine.pause();
      this.setPhase('paused');
    }
    this.changed();
  };
  Controller.prototype.applyTracks = function () {
    var t = this.tracks,
      prefs = this.prefs || {},
      self = this;
    if (!this.audioApplied && t.audio.length) {
      var available = t.audio.filter(function (track) {
        return !track.blockedReason && !C.audioGate(track, self.engineCaps());
      });
      var index = C.matchTrack(
        available,
        prefs.audio || { lang: this.settings.audioLanguage, role: 'main' }
      );
      if (index < 0 && prefs.audio) {
        index = C.matchTrack(available, { lang: this.settings.audioLanguage, role: 'main' });
        this.notice('Kayıtlı ses kullanılamıyor; mevcut uygun ses kullanılıyor.');
      }
      var current = this.engine.tracks().audioIndex,
        blockedCurrent = t.audio.some(function (track) {
          return (
            track.index === current &&
            (track.blockedReason || C.audioGate(track, self.engineCaps()))
          );
        });
      this.audioApplied = true;
      if (!available.length) {
        var audioError =
          'Kaynağın bildirdiği ses biçimleri bu motorda doğrulanmadı. Başka kaynak seçin.';
        if (this.content.sourceContext)
          this.recover({ type: 'unsupported', details: 'audioCodec', message: audioError });
        else this.fail(audioError);
        return;
      }
      if (index < 0 && blockedCurrent) {
        index = 0;
        this.notice('Seçili ses biçimi doğrulanmadı; uygun başka ses seçildi.');
      }
      if (index >= 0) this.engine.selectAudio(available[index].index);
    }
    if (!this.subtitleApplied && (t.subtitles.length || !prefs.subtitle)) {
      var chosen = null;
      if (prefs.subtitle && prefs.subtitle !== 'off') {
        var sub = C.matchTrack(t.subtitles, prefs.subtitle);
        if (sub >= 0) chosen = t.subtitles[sub];
        else this.notice('Kayıtlı altyazı bu kaynakta bulunamadı; altyazı kapalı.');
      }
      this.engine.selectSubtitle(chosen).catch(function () {});
      this.subtitleApplied = true;
    }
  };
  Controller.prototype.savePref = function (key, value) {
    this.prefs[key] = C.copy(value);
    if (this.settings.rememberTracks)
      this.store.preference(this.content.contentId, key, value);
  };
  Controller.prototype.play = function () {
    if (!this.content) return;
    if (this.dialog && this.dialog.kind === 'exit') {
      this.answer(0);
      return;
    }
    if (this.phase === 'ended') {
      this.replay();
      return;
    }
    this.desiredPlay = true;
    if (
      this.ready &&
      (!this.dialog || ['rate-test', 'clear'].indexOf(this.dialog.kind) >= 0) &&
      !this.seekHold
    )
      this.engine.play();
    this.changed();
  };
  Controller.prototype.pause = function () {
    this.desiredPlay = false;
    if (this.ready) this.engine.pause();
    this.checkpoint();
    this.changed();
  };
  Controller.prototype.toggle = function () {
    if (this.desiredPlay && this.phase !== 'ended') this.pause();
    else this.play();
  };
  Controller.prototype.seek = function (position) {
    if (this.content && this.content.isLive) return false;
    if (!this.ready || !C.finite(position) || !this.duration) return false;
    var target = C.clamp(position, 0, Math.max(0, this.duration - 0.1));
    this.pendingSeek = target;
    this.watched = false;
    this.lastTime = undefined;
    this.lastPlaybackAt = this.now();
    this.cancelCountdown();
    var previousPhase = this.phase;
    this.setPhase('seeking');
    if (!this.engine.seek(target)) {
      this.pendingSeek = null;
      this.setPhase(previousPhase);
      this.notice('Bu yayında sarma kullanılamıyor.');
      return false;
    }
    return true;
  };
  Controller.prototype.holdSeek = function (hold) {
    this.seekHold = hold;
    if (hold && this.ready) this.engine.pause();
    else if (!hold && this.ready && this.desiredPlay) this.engine.play();
    this.changed();
  };
  Controller.prototype.checkpoint = function (ended) {
    if (this.content && this.content.isLive) return;
    if (
      !this.content ||
      !this.ready ||
      this.phase === 'mismatch' ||
      this.engine.requestedSeek
    )
      return;
    this.store.checkpoint(
      this.content.contentId,
      this.position,
      this.duration,
      ended === true || this.phase === 'ended',
      this.watched && !this.pendingSeek && !this.seekHold
    );
    this.lastCheckpoint = this.now();
  };
  Controller.prototype.selectSource = function (index) {
    if (!this.content || !this.content.sources[index]) return;
    if (index === this.currentSource) {
      if (this.phase === 'error') this.retry(false);
      return;
    }
    this.qualityChange = null;
    this.forcedEngine = null;
    var selected = this.content.sources[index];
    delete this.engineTried[selected.id];
    delete this.engineSwitched[selected.id];
    if (this.compatibility) {
      this.compatibility.retry(this.content, selected, 'html5');
      this.compatibility.retry(this.content, selected, 'avplay');
    }
    this.keepTrackIntent();
    this.checkpoint();
    this.previousSource = this.currentSource;
    this.sourceRevertUntil = this.now() + 30000;
    this.previousPosition = this.position;
    this.previousDesired = this.desiredPlay;
    this.referenceDuration = this.duration;
    this.resetBudget();
    this.cancelDiscovery();
    this.load(index, this.position);
  };
  Controller.prototype.revertSource = function () {
    if (this.previousSource === null || this.previousSource === undefined) return;
    this.qualityChange = null;
    var i = this.previousSource;
    this.previousSource = null;
    this.desiredPlay = this.previousDesired;
    this.sourceRevertUntil = 0;
    this.resetBudget();
    this.cancelDiscovery();
    this.load(i, this.previousPosition);
  };
  Controller.prototype.selectAudio = function (track) {
    if (
      !track ||
      track.blockedReason ||
      C.audioGate(track, this.engineCaps()) ||
      !this.engine.selectAudio(track.index)
    )
      return;
    this.savePref('audio', C.trackKey(track));
    if (!this.desiredPlay) this.engine.pause();
    this.changed();
  };
  Controller.prototype.selectSubtitle = function (track) {
    var self = this,
      session = this.session,
      load = this.loadToken,
      choice = (this.subtitleChoice = (this.subtitleChoice || 0) + 1);
    this.engine.selectSubtitle(track).then(
      function () {
        if (
          self.content &&
          self.session === session &&
          self.loadToken === load &&
          self.subtitleChoice === choice
        ) {
          self.savePref('subtitle', track ? C.trackKey(track) : 'off');
          self.changed();
        }
      },
      function (error) {
        if (
          self.content &&
          self.session === session &&
          self.loadToken === load &&
          self.subtitleChoice === choice
        )
          self.notice('Altyazı seçimi uygulanamadı: ' + C.safeMessage(error.message));
      }
    );
    this.changed();
  };
  Controller.prototype.setSubtitleOffset = function (value) {
    this.engine.subtitles.setOffset(value);
    this.savePref('subtitleOffset', this.engine.subtitles.offset);
    this.changed();
  };
  Controller.prototype.setSubtitleStyle = function (style) {
    this.store.setting('subtitleStyle', style);
    this.settings = this.store.settings();
    this.engine.subtitles.setStyle(this.settings.subtitleStyle);
    this.changed();
  };
  Controller.prototype.selectQuality = function (height, index) {
    var old =
      this.qualityChange && this.qualityChange.source === this.currentSource
        ? this.qualityChange.old
        : this.prefs.quality === undefined
          ? this.settings.quality
          : this.prefs.quality;
    this.resetBudget();
    this.qualityChange = {
      old: old,
      target: height,
      source: this.currentSource,
      progress: 0,
      lastPosition: this.position,
      at: this.now()
    };
    this.compatProgress = 0;
    this.compatSaved = false;
    this.compatLast = undefined;
    var selected = this.currentMedia();
    if (this.compatibility)
      this.compatibility.retry(this.content, selected, this.engineId(), height);
    if (this.engine.qualityReloadRequired && this.engine.qualityReloadRequired(height, index)) {
      this.savePref('quality', height);
      this.forcedEngine = this.engineId();
      this.load(this.currentSource, this.position);
      return;
    }
    if (index !== undefined) this.engine.selectLevel(index);
    else if (!this.engine.setQuality(height, this.settings.qualityCap))
      this.notice('İstenen kalite bu kaynakta yok; otomatik seçim kullanılıyor.');
    this.savePref('quality', height);
    if (!this.desiredPlay) this.engine.pause();
    this.changed();
  };
  Controller.prototype.setting = function (key, value) {
    this.store.setting(key, value);
    this.settings = this.store.settings();
    if (
      key === 'qualityCap' &&
      !this.engine.setQuality(this.prefs.quality || 0, this.settings.qualityCap)
    )
      this.notice(
        'Kaynakta seçilen üst sınırın altında bir kalite yok. Mevcut en düşük kalite kullanılıyor.'
      );
    if (key === 'aspect') this.engine.setAspect(this.settings.aspect);
    if (
      key === 'speed' &&
      (this.verifiedRates().indexOf(this.settings.speed) < 0 ||
        !this.engine.setRate(this.settings.speed))
    ) {
      this.store.setting('speed', 1);
      this.settings = this.store.settings();
      this.notice('Bu motor hızı uygulayamadı; 1x kullanılıyor.');
    }
    if (!this.settings.autoNext) this.cancelCountdown();
    this.changed();
  };
  Controller.prototype.bookmark = function () {
    if (!this.content || !this.ready) return;
    this.notice(
      this.store.bookmark(this.content.contentId, this.position)
        ? 'Yer imi eklendi: ' + C.format(this.position)
        : 'En fazla 10 farklı yer imi saklanabilir.'
    );
    this.changed();
  };
  Controller.prototype.markLoop = function () {
    if (!this.loop.mark(this.position, this.duration))
      this.notice('B noktası A’dan en az 1 saniye sonra olmalı.');
    else
      this.notice(
        this.loop.b !== null ? 'A–B tekrarı etkin.' : 'A noktası: ' + C.format(this.loop.a)
      );
    this.cancelCountdown();
    this.changed();
  };
  Controller.prototype.clearLoop = function () {
    this.loop = new root.PlayerLoop();
    this.changed();
  };
  Controller.prototype.sleep = function (minutes) {
    this.sleepMinutes = typeof minutes === 'number' && minutes > 0 ? minutes : 0;
    this.sleepAt = this.sleepMinutes ? this.now() + this.sleepMinutes * 60000 : null;
    this.sleepEnd = minutes === 'end';
    this.cancelCountdown();
    this.changed();
  };
  Controller.prototype.cancelCountdown = function () {
    if (this.countdownAt !== null) {
      this.countdownAt = null;
      this.emit('countdown', null);
    }
  };
  Controller.prototype.next = function (episode) {
    var target = episode || (this.episodes && this.episodes.next()),
      sleepAt = this.sleepAt,
      sleepEnd = this.sleepEnd,
      sleepMinutes = this.sleepMinutes;
    this.cancelCountdown();
    if (target) {
      this.open(this.episodes.decorate(target));
      this.sleepAt = sleepAt;
      this.sleepEnd = sleepEnd;
      this.sleepMinutes = sleepMinutes;
    }
  };
  Controller.prototype.neighbor = function (direction) {
    if (!this.content) return null;
    if (this.content.type === 'episode')
      return direction < 0 ? this.episodes.previous() : this.episodes.next();
    var nav = this.content.navigation,
      list = (nav && nav.kind === 'movies' && nav.items) || [],
      index = -1;
    list.some(function (item, i) {
      if (item.contentId === this.content.contentId) {
        index = i;
        return true;
      }
      return false;
    }, this);
    return index >= 0 ? list[index + direction] || null : null;
  };
  Controller.prototype.navigate = function (direction) {
    var target = this.neighbor(direction);
    if (!target) return;
    if (this.content.type === 'episode') {
      this.next(target);
      return;
    }
    var next = C.copy(target);
    next.navigation = C.copy(this.content.navigation);
    this.open(next);
  };
  Controller.prototype.end = function () {
    if (!this.ready || this.phase === 'ended') return;
    if (this.loop.b !== null) {
      this.loop.pending = false;
      this.seek(this.loop.a);
      return;
    }
    this.position = this.duration || this.position;
    this.checkpoint(true);
    this.desiredPlay = false;
    this.setPhase('ended');
    if (this.sleepEnd) {
      this.stop('sleep');
      return;
    }
    if (this.settings.autoNext && this.episodes.next()) {
      this.countdownAt = this.now() + 15000;
      this.emit('countdown', 15);
    } else this.emit('ended', this.episodes.next());
  };
  Controller.prototype.replay = function () {
    if (!this.content) return;
    this.cancelCountdown();
    clearTimeout(this.retryTimer);
    this.cancelDiscovery();
    this.dialog = null;
    this.emit('dialog', null);
    this.desiredPlay = true;
    this.position = 0;
    this.referenceDuration = 0;
    this.watched = false;
    this.lastTime = undefined;
    this.loop = new root.PlayerLoop();
    this.resetBudget();
    if (this.content.sources.length) this.load(Math.max(0, this.currentSource), 0);
    else this.resolveAndLoad(false);
  };
  Controller.prototype.askEngineSwitch = function (source, failedEngine, alternate, failure, delay) {
    var self = this,
      session = this.session,
      token = this.loadToken,
      index = this.currentSource,
      askedAt = this.now(),
      answered = false;
    this.cancelDiscovery();
    function choose(change) {
      if (
        answered ||
        session !== self.session ||
        token !== self.loadToken ||
        !self.content ||
        self.currentSource !== index ||
        !self.currentMedia() ||
        self.currentMedia().id !== source.id
      )
        return;
      answered = true;
      // Time spent waiting for a person is not an automatic recovery attempt.
      self.budgetEnd += self.now() - askedAt;
      failure.declined = !change;
      if (change) self.engineSwitched[source.id] = true;
      self.forcedEngine = change ? alternate : failedEngine;
      self.notice(
        change
          ? 'Aynı kaynak diğer oynatma motoruyla deneniyor.'
          : 'Mevcut motorda denemeye devam ediliyor.'
      );
      self.retryTimer = setTimeout(function () {
        self.retryTimer = null;
        if (session === self.session && token === self.loadToken && self.phase === 'recovering')
          self.load(index, self.position);
      }, delay);
    }
    this.ask(
      'engine-switch',
      failure.permanent
        ? 'Bu kaynağın görüntü veya ses biçimi seçili motorda desteklenmiyor. Diğer oynatma motoruna geçilsin mi?'
        : 'Bu kaynak seçili motorda beş kez oynatılamadı. Diğer oynatma motoruna geçilsin mi?',
      [
        {
          label: 'Mevcut motorda denemeye devam et',
          action: function () { choose(false); }
        },
        {
          label: 'Motoru değiştir',
          action: function () { choose(true); }
        }
      ]
    );
  };
  Controller.prototype.recover = function (error) {
    if (
      !this.content ||
      (this.dialog && this.dialog.kind === 'engine-switch') ||
      (this.phase === 'recovering' && (this.retryTimer || this.discovery && this.discovery.waiting)) ||
      ['error', 'ended', 'idle', 'suspended', 'mismatch'].indexOf(this.phase) >= 0
    )
      return;
    if (root.FilmErrorReporter) { this.errorReport = root.FilmErrorReporter.player(this, 'playback', error); if (!this.sourceReports) this.sourceReports = {}; var reportSource = this.activeSource || this.content.sources[this.currentSource]; if (reportSource) this.sourceReports[reportSource.id] = this.errorReport; }
    this.keepTrackIntent();
    var requestedTarget = this.engine.requestedSeek && this.engine.requestedSeek.target;
    var restoringSeek =
      C.finite(requestedTarget) || (error.details === 'seekTimeout' && C.finite(error.position));
    if (restoringSeek)
      this.position = C.clamp(
        C.finite(requestedTarget) ? requestedTarget : error.position,
        0,
        Math.max(0, this.duration - 0.1)
      );
    this.checkpoint();
    this.log(
      'Hata: ' +
        (error.type || '') +
        '/' +
        (error.details || '') +
        '; kod ' +
        (error.code === undefined ? 'n/a' : error.code) +
        '; ' +
        C.safeMessage(error.message)
    );
    var qualityRolledBack = this.qualityChange && this.qualityChange.source === this.currentSource;
    var actualHeight =
        (error.details === 'fragmentTooLarge' && Number(error.failedHeight)) ||
        Number(this.snapshot.actualQuality) ||
        0,
      automaticFailure = !!(
        this.compatibility &&
        !qualityRolledBack &&
        /^(bufferAppendNoProgress|playbackStalled|fragmentTooLarge)$/.test(error.details || '') &&
        this.engine.tracks().autoQuality &&
        !this.qualityFailures[this.currentSource + ':' + actualHeight] &&
        this.tracks.qualities.some(function (q) {
          return q.height > 0 && q.height < actualHeight;
        })
      );
    var failedSource = this.currentMedia(),
      failedEngine = this.engineId(),
      httpFailure =
        error.type === 'network' && Number(error.code) >= 400 && Number(error.code) <= 599,
      expiredAddress =
        error.type === 'network' && [401, 403, 404, 410].indexOf(Number(error.code)) >= 0,
      mayChangeEngine =
        error.type !== 'network' ||
        (!httpFailure && /^(playbackStalled|seekTimeout)$/.test(error.details || '')),
      alternate = null;
    if (this.compatibility && failedSource) {
      var target = automaticFailure
          ? actualHeight
          : this.qualityChange && this.qualityChange.target,
        level = this.tracks.qualities.filter(function (q) {
          return q.height === target;
        })[0];
      this.compatibility.failure(
        this.content,
        failedSource,
        failedEngine,
        error,
        qualityRolledBack || automaticFailure ? target : undefined,
        (level && level.codec) || ''
      );
    }
    if (automaticFailure) {
      this.qualityFailures[this.currentSource + ':' + actualHeight] = true;
      this.notice('Otomatik kalite bu profilde ilerlemedi; daha düşük kaliteyle toparlanıyor.');
    }
    if (
      !qualityRolledBack &&
      !automaticFailure &&
      mayChangeEngine &&
      failedSource &&
      this.engine.alternate &&
      !this.engineSwitched[failedSource.id] &&
      error.code !== 403 &&
      error.code !== 404
    )
      alternate = this.engine.alternate(failedSource, this.engineTried[failedSource.id] || {});
    if (qualityRolledBack) {
      this.qualityFailures[this.currentSource + ':' + this.qualityChange.target] = true;
      this.savePref('quality', this.qualityChange.old);
      this.qualityChange = null;
      this.notice('Kalite değişimi tamamlanamadı; önceki kaliteyle toparlanıyor.');
    }
    if (this.healthySince && this.now() - this.healthySince >= 30000) this.resetBudget();
    this.healthySince = 0;
    var self = this,
      session = this.session,
      sameQualitySource = qualityRolledBack || automaticFailure,
      detail = this.failureDetail(error),
      codecFailure = /manifestIncompatibleCodecs|bufferIncompatibleCodecs|bufferAddCodec/i.test(
        error.details || ''
      );

    if (this.now() >= this.budgetEnd) {
      this.fail('Oynatma sürdürülemedi. ' + detail);
      return;
    }
    if (!sameQualitySource) {
      var next = this.alternativeSource(!!this.content.sourceContext);
      if (next >= 0) {
        this.retryCount++;
        this.failedSources[this.currentSource] = true;
        this.cancelCountdown();
        this.notice('Diğer uygun kaynak deneniyor.');
        this.load(next, this.position);
        return;
      }
      if (this.waitForDiscovery(detail, retryCurrent)) return;
    }
    this.cancelCountdown();
    this.engine.stop();
    this.ready = false;
    this.loadToken++;
    this.setPhase('recovering');
    retryCurrent();

    function retryCurrent() {
      if (session !== self.session || self.phase !== 'recovering') return;
      if (self.content.isLive && self.content.providerId === 'iptv') {
        if (self.liveReconnects === undefined) self.liveReconnects = 0;
        if (self.liveReconnects >= 2 || self.now() >= self.budgetEnd) { self.fail('Canlı yayın bağlantısı yeniden kurulamadı. Tekrar deneyin veya başka kanal seçin.'); return; }
        self.liveReconnects++;
        self.notice('Yayın yeniden bağlanıyor · '+self.liveReconnects+'/2');
        clearTimeout(self.retryTimer);
        self.retryTimer=setTimeout(function(){self.retryTimer=null;if(session===self.session&&self.content&&self.content.isLive&&self.phase==='recovering')reloadCurrent();},1000*self.liveReconnects);
        return;
      }
      if (self.now() >= self.budgetEnd || self.retryAttempts >= 5) {
        self.fail('Oynatma sürdürülemedi. ' + detail);
        return;
      }
      var replacement = !sameQualitySource && error.type === 'network' &&
        self.content.sources[self.currentSource],
        freshAddress = replacement && failedSource &&
          replacement.id === failedSource.id && replacement.url !== failedSource.url,
        attempt = self.retryAttempts + 1,
        delay = freshAddress ? 1000 : Math.min(4000, 1000 * Math.pow(2, attempt - 1)),
        action = reloadCurrent;
      if (alternate && !sameQualitySource && !freshAddress) {
        var failureKey = '$' + failedSource.id + ':' + failedEngine,
          failure = self.engineFailures[failureKey];
        if (!failure) failure = self.engineFailures[failureKey] = { count: 0, declined: false };
        failure.count++;
        failure.permanent = error.type === 'unsupported' || codecFailure ||
          (error.type === 'media' && Number(error.code) === 4);
        if ((failure.permanent || failure.count >= 5) && !failure.declined) {
          self.retryCount++;
          self.retryAttempts++;
          self.askEngineSwitch(failedSource, failedEngine, alternate, failure, delay);
          return;
        }
      } else if (!sameQualitySource && !freshAddress) {
        if (error.type === 'unsupported' || error.type === 'play') {
          self.fail(error.type === 'play' ? 'Oynatma başlatılamadı. Tekrar deneyin.' : error.message);
          return;
        }
        if (codecFailure) {
          self.fail('Bu kaynağın görüntü veya ses biçimi TV/motor tarafından desteklenmiyor. Başka kaynak seçin.');
          return;
        }
        if (error.type === 'media' && self.mediaRetries < 1) self.mediaRetries++;
        else if (self.sameRetries < 1 && !expiredAddress && error.code !== 403 && error.code !== 404)
          self.sameRetries++;
        else if (self.content.pageUrl && self.refreshCount < 1) {
          self.refreshCount++;
          action = function () { self.resolveAndLoad(true, false, failedEngine); };
        } else {
          self.fail('Uygun kaynak kalmadı. ' + detail);
          return;
        }
      }
      self.retryCount++;
      self.retryAttempts++;
      self.notice('Bağlantı toparlanıyor · deneme ' + attempt + '/5');
      clearTimeout(self.retryTimer);
      self.retryTimer = setTimeout(function () {
        self.retryTimer = null;
        if (session === self.session && self.phase === 'recovering') action();
      }, delay);
    }

    function reloadCurrent() {
      var source = self.content.sources[self.currentSource];
      if (!self.engine.canUse || self.engine.canUse(failedEngine, source))
        self.forcedEngine = failedEngine;
      self.load(self.currentSource, self.position);
    }
  };
  Controller.prototype.fail = function (message) {
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.cancelDiscovery();
    this.engine.stop();
    this.loadToken++;
    this.ready = false;
    this.cancelCountdown();
    this.qualityChange = null;
    this.error = C.safeMessage(message);
    if (root.FilmErrorReporter && !this.errorReport) this.errorReport = root.FilmErrorReporter.player(this, this.activeSource ? 'playback' : 'resolve', { message: this.error });
    var failedSession = this.session;
    this.setPhase('error');
    if (this.content && this.session === failedSession && this.phase === 'error')
      this.emit('error', this.error);
  };
  Controller.prototype.retry = function (refresh) {
    if (!this.content) return;
    if (
      refresh &&
      this.ready &&
      this.activeSource &&
      ['error', 'ended', 'mismatch'].indexOf(this.phase) < 0
    ) {
      if (this.discovery && this.discovery.active && this.discovery.manual) return;
      this.resolveAndLoad(true, true);
      return;
    }
    this.keepTrackIntent();
    this.referenceDuration = this.duration || this.referenceDuration;
    this.resetBudget();
    this.forcedEngine = null;
    if (this.currentMedia()) {
      var source = this.currentMedia();
      delete this.engineTried[source.id];
      delete this.engineSwitched[source.id];
      if (this.compatibility) {
        this.compatibility.retry(this.content, source, 'html5');
        this.compatibility.retry(this.content, source, 'avplay');
      }
    }
    if (refresh) this.resolveAndLoad(true);
    else if (this.content.sources.length) this.load(Math.max(0, this.currentSource), this.position);
    else this.resolveAndLoad(true);
  };
  Controller.prototype.cancelExit = function () {
    if (!this.dialog || this.dialog.kind !== 'exit') return;
    var intent = this.exitIntent;
    this.answer(-1);
    if (intent) this.play();
    else this.pause();
  };
  Controller.prototype.requestExit = function () {
    if (!this.content || (this.dialog && this.dialog.kind === 'exit')) return;
    if (this.content.isLive || this.content.catalogSection === 'live') {
      this.stop('discard');
      return;
    }
    if (this.dialog && this.dialog.kind === 'resume') {
      this.stop('discard');
      return;
    }
    if (this.dialog && this.dialog.kind === 'engine-switch') this.answer(0);
    var self = this,
      ended = this.phase === 'ended';
    this.exitIntent = this.desiredPlay;
    this.cancelCountdown();
    this.desiredPlay = false;
    if (this.ready && !ended) this.engine.pause();
    this.checkpoint();
    this.ask('exit', 'Ne yapmak istersiniz? Geri: önceki duruma dön.', [
      {
        label: 'Devam et',
        action: function () {
          if (ended) self.replay();
          else if (!self.ready && self.phase === 'error') {
            self.desiredPlay = true;
            self.retry(!self.content.sources.length);
          } else self.play();
        }
      },
      {
        label: 'Baştan başlat',
        action: function () {
          self.replay();
        }
      },
      {
        label: 'Kaydet ve çık',
        action: function () {
          self.stop('exit');
        }
      },
      {
        label: 'Kaydetmeden çık',
        action: function () {
          self.stop('discard');
        }
      }
    ]);
  };
  Controller.prototype.requestStop = function () {
    this.requestExit();
  };
  Controller.prototype.stop = function (reason) {
    this.cancelIPTVProbe();
    var progressSession = this.progressSession;
    if (reason !== 'discard') this.checkpoint();
    this.progressSession = null;
    this.session++;
    this.loadToken++;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.cancelDiscovery();
    this.discovery = null;
    this.sourcesMenuOpen = false;
    this.engine.stop();
    this.cancelCountdown();
    this.pendingSeek = null;
    this.seekHold = false;
    this.dialog = null;
    this.rateTrial = null;
    this.forcedEngine = null;
    this.desiredPlay = false;
    this.engineFailures = {};
    this.ready = false;
    this.sleepAt = null;
    this.sleepEnd = false;
    this.sleepMinutes = 0;
    this.previousSource = null;
    this.qualityChange = null;
    this.loop = new root.PlayerLoop();
    this.phase = 'idle';
    this.emit('dialog', null);
    var old = this.content;
    this.content = null;
    this.activeSource = null;
    if (reason === 'discard') this.store.discardProgress(progressSession);
    this.emit('close', { content: old, reason: reason || 'stop' });
    this.changed();
  };
  Controller.prototype.hide = function () {
    if (!this.content) return;
    this.suspended = C.copy(this.content);
    this.stop('hidden');
    this.phase = 'suspended';
    this.changed();
  };
  Controller.prototype.show = function () {
    if (!this.suspended) return;
    var content = this.suspended;
    this.suspended = null;
    this.emit('suspended', content);
  };
  Controller.prototype.tick = function () {
    if (!this.content) return;
    var time = this.now();
    if (this.sourceRevertUntil && time >= this.sourceRevertUntil) {
      this.sourceRevertUntil = 0;
      this.changed();
    }
    if (this.discovery && this.discovery.active && time >= this.discovery.deadline) {
      var expired = new Error('Kaynak taramasının 180 saniyelik süresi doldu.');
      expired.stage = 'timeout';
      this.finishDiscoveryOptions(expired);
      this.cancelDiscovery();
      this.log(expired.message);
    }
    if (this.sleepAt && time >= this.sleepAt) {
      this.stop('sleep');
      this.notice('Uyku süresi doldu. Oynatma durduruldu.');
      return;
    }
    if (this.countdownAt !== null) {
      var remaining = Math.ceil((this.countdownAt - time) / 1000);
      if (remaining <= 0) {
        this.next();
        return;
      }
      this.emit('countdown', remaining);
    }
    if (
      this.ready &&
      this.now() - this.lastCheckpoint >= 5000 &&
      !this.pendingSeek &&
      !this.seekHold
    )
      this.checkpoint();
    if (
      this.ready &&
      this.desiredPlay &&
      this.phase === 'playing' &&
      !this.pendingSeek &&
      !this.seekHold
    ) {
      var target = this.loop.target(this.position);
      if (target !== null) this.seek(target);
    }
    if (
      ['resolving', 'loading', 'recovering'].indexOf(this.phase) >= 0 &&
      !(this.dialog && this.dialog.kind === 'engine-switch') &&
      time >= this.budgetEnd
    ) {
      this.fail(
        '60 saniyelik deneme süresi doldu. Tekrar deneyebilir veya başka kaynak seçebilirsiniz.'
      );
      return;
    }
    var seekNetworkDeadline = this.pendingSeek !== null && this.engine.requestedSeek &&
      this.engine.requestedSeek.networkDeadline;
    if (
      this.ready &&
      this.desiredPlay &&
      !this.seekHold &&
      !this.dialog &&
      ['playing', 'buffering', 'seeking'].indexOf(this.phase) >= 0 &&
      this.lastPlaybackAt &&
      time - this.lastPlaybackAt > 20000 &&
      !(seekNetworkDeadline > time) &&
      !((this.engine.activeEngine || this.engine).networkDeadline > time)
    )
      this.recover({
        type: 'network',
        details: 'playbackStalled',
        message: 'Oynatma 20 saniyedir ilerlemiyor.'
      });
  };
  Controller.prototype.dispose = function () {
    this.stop('dispose');
    this.clearInterval(this.timer);
    this.timer = null;
  };
  root.PlayerController = Controller;
})(window);
