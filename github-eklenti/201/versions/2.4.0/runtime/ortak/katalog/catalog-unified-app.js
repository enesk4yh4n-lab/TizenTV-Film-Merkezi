/* Integrates the optional central library with the existing site catalogs and player contract. */
(function (root) {
  'use strict';
  function tr(value) {
    return root.FilmI18n ? root.FilmI18n.text(value) : value;
  }
  root.CatalogRuntime.register('unified', function (Base) {
    var C = root.PlayerCore,
      P = Object.create(Base.prototype);
    function n(tag, cls, value) {
      var e = document.createElement(tag);
      e.className = cls || '';
      if (value !== undefined) e.textContent = tr(value);
      return e;
    }
    function b(label, key, action, cls) {
      var e = n('button', cls || 'quiet-button', label);
      e.type = 'button';
      e.setAttribute('data-focus', key);
      e.onclick = action;
      return e;
    }
    function Series(hub) {
      this.hub = hub;
      this.data = hub.series.data;
    }
    Series.prototype.canonical = function (detail) {
      var hub = this.hub,
        c = C.copy(detail);
      c.contentId = hub.resolveId(detail.canonicalId || detail.contentId) || detail.contentId;
      c.episodes = (detail.episodes || []).map(function (e) {
        return hub.card(e.contentId) || e;
      });
      return c;
    };
    Series.prototype.get = function (id) {
      return this.hub.series.get(this.hub.resolveId(id) || id);
    };
    Series.prototype.entries = function (entries) {
      return this.hub.entries(entries);
    };
    Series.prototype.record = function (card, entry) {
      if (card) this.hub.series.record(this.hub.card(card.contentId) || card, entry);
    };
    Series.prototype.captureProgress = function (card) {
      return card ? this.hub.series.captureProgress(this.hub.card(card.contentId) || card) : null;
    };
    Series.prototype.following = function () {
      var hub = this.hub;
      return hub.series.following().map(function (c) {
        var row = hub.card(c.contentId) || c;
        row.newCount = c.newCount;
        row.checkedAt = c.checkedAt;
        return row;
      });
    };
    ['observe', 'follow', 'reset', 'acknowledge'].forEach(function (method) {
      Series.prototype[method] = function (detail, arg) {
        return this.hub.series[method](this.canonical(detail), arg);
      };
    });
    Series.prototype.mark = function (detail, episode, completed) {
      return this.hub.series.mark(
        this.canonical(detail),
        this.hub.card(episode.contentId) || episode,
        completed
      );
    };
    Series.prototype.clearMarks = function (ids) {
      var hub = this.hub;
      hub.series.clearMarks(
        ids
          ? ids.map(function (id) {
              return hub.resolveId(id) || id;
            })
          : null
      );
    };
    function App(app, storage) {
      var self = this;
      app.hub =
        app.hub ||
        new root.UnifiedHub(storage, app.store, function (m) {
          app.view.toast(m);
        }, root.FilmLegal && root.FilmLegal.preferences ? root.FilmLegal.preferences.merging() : true);
      this.hub = app.hub;
      Base.call(this, app, storage);
      this.hub.decorate(this.library);
      this.decorateProvider();
      app.controller.on('open', function (content) {
        self.freezeUnified();
        self.hub.observe(content);
        self.hub.choose(content.contentId, content.contentId);
        self.hub.flush();
      });
      app.controller.on('source', function (source) {
        var content = app.controller.content;
        if (!source || !content || !source.providerContentId) return;
        self.hub.choose(content.canonicalId || content.contentId, source.providerContentId);
        var d = self.screen && self.screen.detail;
        if (
          d &&
          d.variants &&
          d.variants.some(function (v) {
            return v.contentId === source.providerVariantId;
          })
        )
          d.selectedVariant = source.providerVariantId;
        self.hub.flush();
      });
      app.controller.on('close', function () {
        self.hub.flush();
      });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          self.freezeUnified();
          self.hub.flush();
        }
      });
      root.addEventListener('beforeunload', function () {
        self.hub.flush(true);
      });
    }
    App.prototype = P;
    App.prototype.constructor = App;
    var begin = P.begin,
      navigate = P.navigate,
      openDetail = P.openDetail,
      render = P.render,
      renderDetail = P.renderDetail,
      renderHome = P.renderHome,
      card = P.card,
      art = P.art,
      play = P.play,
      movieNavigation = P.movieNavigation,
      returnMovie = P.returnMovie,
      hydrateContinue = P.hydrateContinue,
      loadList = P.loadList,
      renderGrid = P.renderGrid;
    P.freezeUnified = function () {
      var s = this.screen,
        p = s && (s.unifiedProgress || (s.data && s.data.unifiedProgress));
      if (p && p.running) {
        p.running = false;
        p.cancelled = true;
        p.sites.forEach(function (site) {
          if (site.status === 'pending' || site.status === 'loading') site.status = 'cancelled';
        });
        s.loading = false;
      }
    };
    P.begin = function () {
      clearTimeout(this.unifiedDrawTimer);
      this.unifiedDrawTimer = null;
      this.freezeUnified();
      var token = begin.call(this),
        self = this;
      this.provider.deadline = Date.now() + (this.provider.budgetMs || 30000);
      if (this.site && this.site.virtual)
        this.provider.onupdate = function (value) {
          if (token === self.generation && !self.suspended) self.unifiedUpdate(value);
        };
      return token;
    };
    P.navigate = function (kind) {
      if (this.hub) this.series = new Series(this.hub);
      if (this.hub && this.site.virtual) {
        this.library = new root.UnifiedLibrary(this.hub);
        this.provider.hub = this.hub;
      } else if (this.hub) {
        this.hub.decorate(this.library);
        this.decorateProvider();
        if (
          (kind === 'watchlist' || kind === 'following' || kind === 'history') &&
          root.SiteSelection
        ) {
          root.SiteSelection.choose('all', true, kind);
          return;
        }
      }
      if (kind === 'history' && this.hub) {
        this.hideKeyboard(false);
        this.closePanel(false);
        this.save();
        if (root.CatalogToolbar) root.CatalogToolbar.remember(this);
        this.begin();
        this.history = [];
        if (root.CatalogToolbar && root.CatalogToolbar.restore(this, 'history')) return;
        this.screen = {
          kind: 'history',
          title: 'İzleme geçmişi',
          items: this.hub.history(),
          startRow: 0,
          scroll: 0,
          focusKey: 'nav-history'
        };
        this.render();
        this.focus('nav-history', false);
        return;
      }
      return navigate.call(this, kind);
    };
    P.decorateProvider = function () {
      var p = this.provider,
        hub = this.hub,
        site = this.site;
      if (!hub || site.virtual || p.unifiedObserved) return;
      if (hub.metadata && root.CatalogMetadataSingle) {
        this.provider = new root.CatalogMetadataSingle(p, site, hub.metadata, hub); return;
      }
      p.unifiedObserved = true;
      var detail = p.detail;
      p.detail = function (card, force) {
        return detail.call(p, card, force).then(function (value) {
          hub.observeDetail(value, site.id);
          return value;
        });
      };
    };
    P.watchEntries = function () {
      var entries = this.hub ? this.hub.entries(this.app.store.list()) : this.app.store.list(),
        self = this;
      if (!this.site.virtual)
        entries = entries.filter(function (e) {
          return root.SiteSelection.belongs(e.contentId, self.siteId);
        });
      return entries;
    };
    P.hydrateContinue = function (screen, token) {
      if (screen.cachedCatalog) return;
      if (!this.site.virtual) return hydrateContinue.call(this, screen, token);
      var self = this,
        missing = this.library
          .continueWatching(this.watchEntries())
          .filter(function (c) {
            return !c.poster && c.pageUrl;
          })
          .slice(0, 2);
      function next() {
        if (
          token !== self.generation ||
          self.screen !== screen ||
          self.suspended ||
          !missing.length ||
          Date.now() >= self.provider.deadline
        )
          return;
        self.provider.detail(missing.shift()).then(function () {
          if (token !== self.generation || self.screen !== screen || self.suspended) return;
          self.save();
          self.render(true);
          next();
        }, next);
      }
      next();
    };
    P.loadList = function (more, force) {
      if (this.screen && this.screen.kind === 'search') return this.search(force, more);
      if (!this.site.virtual) return loadList.call(this, more, force);
      var self = this,
        s = this.screen,
        previous = more ? s.next : null;
      if ((more && !previous) || s.kind !== 'list') return;
      this.save();
      var token = this.begin(),
        oldIds = (more ? s.items : []).map(function (c) {
          return c.contentId;
        });
      var preview = !more && !force && root.CatalogRuntime.peek(this.site, this.cache, 'list', [s.query, null]);
      if (preview) {
        s.items = root.ContentSafety ? root.ContentSafety.filter(preview.value.cards) : preview.value.cards;
        s.catalogAt = preview.at;
        s.keepVisible = !!s.items.length;
        s.staleAt = preview.stale ? preview.at : null;
      }
      var keep = !more && ((!force && s.keepVisible) || s.manualRefreshing) && s.items && s.items.length;
      s.keepVisible = false;
      s.cachedCatalog = !!(preview && !preview.stale);
      s.refreshing = !!keep;
      s.loadingMore = !!more;
      s.loading = !keep;
      s.error = null;
      s.sectionUnsupported=!!(s.query.section&&!root.SiteRegistry.sites.some(function(site){return !site.virtual&&root.CatalogSections.supported(site,s.query.section);}));
      if (!more && !keep) {
        s.items = [];
        s.next = null;
        s.startRow = 0;
        s.scroll = 0;
      }
      this.render(true);
      this.provider.list(s.query, previous, force).then(
        function (result) {
          if (token !== self.generation || self.screen !== s) return;
          if (keep && root.CatalogRuntime.failedResponse(result)) { self.failure(new Error('Katalog yenilenemedi.'), s, token); return; }
          s.items = result.cards;
          if (keep && (s.startRow * 6 >= s.items.length || Number((/^card-(\d+)$/.exec(s.focusKey) || [])[1]) >= s.items.length)) {
            s.startRow = 0; s.scroll = 0; s.focusKey = s.items.length ? 'card-0' : 'nav-' + (s.section || 'movies');
          }
          s.next = result.next;
          s.loading = false;
          s.loadingMore = false;
          s.refreshing = false;
          s.staleAt = result.staleAt || null;
          s.refreshError = result.refreshError || null;
          s.cachedCatalog = result.catalogCached === true;
          s.catalogAt = result.fetchedAt || Date.now();
          s.catalogScope = root.CatalogRuntime.scope(self.site);
          s.catalogEpoch = self.cache.epoch;
          s.unifiedProgress = result.unifiedProgress;
          self.finishCatalogRefresh(s, result);
          var first = -1;
          s.items.some(function (c, i) {
            if (oldIds.indexOf(c.contentId) < 0) {
              first = i;
              return true;
            }
            return false;
          });
          if (more && first >= 0 && self.hasFocus('load-more')) {
            s.startRow = Math.max(0, Math.floor(first / 6) - 2);
            self.renderFocusIntent = 'card-' + first;
          }
          self.render(true);
        },
        function (e) {
          self.failure(e, s, token);
        }
      );
    };
    P.renderGrid = function (parent, s) {
      renderGrid.call(this, parent, s);
      if (this.site.virtual && s.unifiedProgress && s.unifiedProgress.running) {
        var end = parent.querySelector('.list-end');
        if (end) end.parentNode.removeChild(end);
      }
    };
    P.unifiedUpdate = function (value) {
      var s = this.screen;
      if (
        !s ||
        s.kind === 'detail' ||
        s.kind === 'watchlist' ||
        s.kind === 'following' ||
        s.kind === 'lab'
      )
        return;
      var self = this,
        first = s.kind === 'home' ? !s.data : !(s.items && s.items.length),
        scroll = document.getElementById('catalog-scroll').scrollTop,
        token = this.generation;
      if (s.refreshing && value.unifiedProgress && (value.unifiedProgress.running || root.CatalogRuntime.failedResponse(value))) { s.unifiedProgress = value.unifiedProgress; return; }
      if (s.kind === 'home') {
        if (!value.movies) return;
        s.data = value;
      } else {
        if (!value.cards) return;
        s.items = s.kind === 'search' ? this.searchResultCards(value.cards, s) : value.cards;
        s.searchNotice = value.searchNotice;
        if (!s.loadingMore || !value.unifiedProgress.running)
          s.next = value.unifiedProgress.running ? null : value.next;
      }
      s.unifiedProgress = value.unifiedProgress;
      s.catalogRevision = value.catalogRevision;
      if (!s.catalogAt) { s.catalogAt = Date.now(); s.catalogScope = root.CatalogRuntime.scope(this.site); }
      s.loading = !!(
        value.unifiedProgress &&
        value.unifiedProgress.running &&
        !(s.kind === 'home' ? value.movies.length + value.series.length : s.items.length)
      );
      s.scroll = scroll;
      function draw() {
        self.unifiedDrawTimer = null;
        if (self.screen !== s || self.generation !== token || self.suspended) return;
        if (
          (s.kind === 'search' || s.kind === 'list' || s.kind === 'home') &&
          s.catalogRevision &&
          s.catalogRevision === s.renderedCatalogRevision &&
          s.loading === s.renderedLoading &&
          s.searchNotice === s.renderedSearchNotice &&
          s.unifiedProgress &&
          (s.kind === 'home' || s.unifiedProgress.running) &&
          !s.error
        )
          self.renderUnifiedStatus();
        else self.render(true);
      }
      if (first && value.unifiedProgress.running) {
        clearTimeout(this.unifiedDrawTimer);
        draw();
      } else if (!this.unifiedDrawTimer) this.unifiedDrawTimer = setTimeout(draw, 120);
    };
    P.refreshUnifiedScreen = function () {
      var s = this.screen;
      if (!this.site || !this.site.virtual || !s) return;
      if (!this.hub.merging) return;
      if (s.items) s.items = this.hub.refreshCards(s.items);
      if (s.kind === 'home' && s.data) {
        s.data.movies = this.hub.refreshCards(s.data.movies);
        s.data.series = this.hub.refreshCards(s.data.series);
        if (s.data.hero) s.data.hero = this.hub.card(s.data.hero.contentId) || s.data.hero;
      }
    };
    P.render = function (restore) {
      if (this.suspended) return;
      clearTimeout(this.unifiedDrawTimer);
      this.unifiedDrawTimer = null;
      if (this.screen && this.screen.kind === 'history') this.screen.items = this.hub.history();
      render.call(this, restore);
      if (!this.site || !this.screen || this.suspended) return;
      var parent = document.getElementById('catalog-content'),
        s = this.screen,
        progress = s.unifiedProgress || (s.data && s.data.unifiedProgress);
      if (s.kind === 'history') {
        var tab = document.querySelector('[data-nav="history"]');
        if (tab) tab.className = 'nav-tab active';
        var empty = parent.querySelector('.catalog-empty');
        if (empty) empty.textContent = tr('İzleme geçmişiniz henüz boş.');
      }
      s.renderedCatalogRevision = s.catalogRevision;
      s.renderedLoading = s.loading;
      s.renderedSearchNotice = s.searchNotice;
      this.renderUnifiedStatus();
    };
    P.renderUnifiedStatus = function () {
      if (this.screen && this.screen.section === 'live' && this.app.liveUI) return;
      var s = this.screen,
        parent = document.getElementById('catalog-content'),
        progress = s && (s.unifiedProgress || (s.data && s.data.unifiedProgress));
      if (!this.site || !s || ['home','list','search'].indexOf(s.kind) < 0) return;
      if(!progress || progress.synthetic){
        var busy=!!(s.loading||s.refreshing||s.loadingMore),rows=s.kind==='home'?((s.data&&s.data.movies)||[]).concat((s.data&&s.data.series)||[],(s.data&&s.data.animation)||[],(s.data&&s.data.collections)||[]):s.items||[],
          sources=this.site.virtual?root.SiteRegistry.sites.filter(function(site){return !site.virtual&&(s.kind!=='list'||root.CatalogRuntime.supportsList(site,s.query||{}));}):[this.site];
        progress={synthetic:true,done:busy?0:sources.length,total:sources.length,running:busy,cached:!busy,sites:sources.map(function(site){
          var count=rows.filter(function(card){return [card].concat(card.variants||[],card.collectionVariants||[]).some(function(v){return v.providerId===site.id;});}).length;
          return {id:site.id,name:site.name,status:busy?'loading':s.error?'error':'stale',count:count,cached:!busy,message:s.error||''};
        })};
        s.unifiedProgress=progress;
      }
      if (!progress || !parent || this.suspended) return;
      var status = parent.querySelector('.unified-status');
      if (!status) {
        status = n('section', 'unified-status');
        status.setAttribute('aria-live', 'polite');
        status.appendChild(n('span', ''));
        var self = this;
        status.appendChild(
          b('Site yanıtları', 'unified-status', function () {
            self.panel = {
              kind: 'unified-status',
              progress:
                self.screen.unifiedProgress ||
                (self.screen.data && self.screen.data.unifiedProgress),
              returnKey: 'unified-status'
            };
            self.renderPanel('site-response-0');
          })
        );
        parent.insertBefore(status, parent.firstChild);
      }
      status.firstChild.textContent = tr(
        progress.cached
          ? 'Önbellekteki sonuçlar'
          : progress.enriching
          ? 'Eksik bilgiler doğrulanıyor…'
          : progress.running
            ? 'Sitelerden sonuçlar geliyor · ' + progress.done + '/' + progress.total
            : progress.cancelled
              ? 'Arama durduruldu · ' + progress.done + '/' + progress.total + ' site'
              : 'Site yanıtları tamamlandı · ' + progress.total + ' site'
      );
      if (root.CatalogToolbar) root.CatalogToolbar.refreshButton(this, status);
      if (root.CatalogToolbar) root.CatalogToolbar.updateCount(this,parent);
      if (root.CatalogToolbar) root.CatalogToolbar.layout(this,parent);
      if (this.panel && this.panel.kind === 'unified-status') {
        this.panel.progress = progress;
        this.renderSiteResponses(null, true);
      }
    };
    P.renderHome = function (parent, s) {
      renderHome.call(this, parent, s);
      if (this.site.virtual && s.data && s.data.unifiedProgress && s.data.unifiedProgress.running)
        Array.prototype.forEach.call(parent.querySelectorAll('p.catalog-note'), function (e) {
          if (/alınamadı/.test(e.uiSourceText || e.textContent)) e.parentNode.removeChild(e);
        });
    };
    P.card = function (value, index, rail) {
      var e = card.call(this, value, index, rail);
      if (value.providerCount) {
        var badge = n('span', 'catalog-provider-badge', value.providerCount + ' site');
        e.appendChild(badge);
        e.setAttribute(
          'aria-label',
          tr(e.getAttribute('aria-label') + ' · ' + value.providerNames.join(', '))
        );
      }
      if (value.historyAt) {
        var meta = e.querySelector('.catalog-card-meta');
        meta.textContent = tr(
          meta.textContent +
            ' · ' +
            (value.historyCompleted ? 'İzlendi · ' : '') +
            (value.resumeLabel ? value.resumeLabel + ' · ' : '') +
            new Date(value.historyAt).toLocaleDateString('tr-TR')
        );
      }
      return e;
    };
    P.art = function (value, cls) {
      var e = art.call(this, value, cls),
        img = e.querySelector('img[data-art]');
      if (img && value.pageUrl) img.setAttribute('data-art-referer', value.pageUrl);
      return e;
    };
    P.movieNavigation = function (value, rail) {
      var nav = movieNavigation.call(this, value, rail),
        hub = this.hub;
      if (!this.site.virtual || !nav) return nav;
      var screen = this.screen,
        loaded =
          screen.kind === 'home' && screen.rails && screen.rails[rail]
            ? screen.rails[rail].items
            : this.gridItems(screen) || [],
        byId = Object.create(null);
      loaded.forEach(function (card) {
        byId[card.contentId] = card;
      });
      nav.items = nav.items
        .map(function (item) {
          var saved = byId[item.contentId],
            raw =
              hub.preferred(item.contentId) ||
              (saved &&
                saved.variants &&
                C.copy(
                  saved.variants.filter(function (v) {
                    return !!root.SiteRegistry.get(v.providerId);
                  })[0]
                ));
          if (!raw) return null;
          raw.canonicalId = hub.resolveId(item.contentId) || item.contentId;
          raw.type = 'movie';
          raw.sources = [];
          return raw;
        })
        .filter(Boolean);
      return nav;
    };
    P.openDetail = function (value, force, navigation) {
      if (this.site.virtual) {
        if (!this.hub.group(value.canonicalId || value.contentId)) {
          if (value.variants) this.hub.observeMany(value.variants);
          else this.hub.observe(value);
        }
        var canonical =
          this.hub.card(value.canonicalId || value.contentId) ||
          (value.variants && value.variants[0] && this.hub.card(value.variants[0].contentId));
        if (canonical) {
          if (value.resumeId) canonical.resumeId = value.resumeId;
          if (value.requestedVariant) canonical.requestedVariant = value.requestedVariant;
          else if (!/^unified:/.test(value.contentId)) canonical.requestedVariant = value.contentId;
          value = canonical;
        }
      }
      return openDetail.call(this, value, force, navigation);
    };
    P.renderDetail = function (parent, s) {
      renderDetail.call(this, parent, s);
      var d = s.detail,
        self = this;
      if (!d || !d.variants) return;
      if (d.episodeSourcesIncomplete)
        parent.appendChild(n('p', 'catalog-note', 'Bazı sitelerin bölüm listesi alınamadı. Bulunan bölümler gösteriliyor.'));
      s.card = this.hub.card(d.contentId) || s.card;
      var actions = parent.querySelector('.detail-actions'),
        row = n('section', 'detail-providers');
      row.appendChild(n('h2', '', 'İzlenecek site'));
      d.variants.forEach(function (v, i) {
        var site = root.SiteRegistry.get(v.providerId),
          label =
            (site ? site.name : v.providerId + ' · Kullanılamıyor') +
            (v.sourceSeason ? ' · ' + v.sourceSeason + '. Sezon' : '') +
            (v.rawTitle ? ' · ' + v.rawTitle : '') +
            (v.language ? ' · ' + v.language : '') +
            (d.selectedVariant === v.contentId ? ' · Seçili' : ''),
          button = b(
            label,
            'detail-provider-' + i,
            function () {
              self.changeUnifiedProvider(v.contentId);
            },
            d.selectedVariant === v.contentId ? 'tab selected' : 'tab'
          );
        button.disabled = !site;
        row.appendChild(button);
      });
      if (d.detailFallback) row.appendChild(n('p', 'catalog-note',
        tr('Önceki site açılamadı; başka bir eşleşen site seçildi.') + ' ' + d.detailFallback.providerName));
      if (this.hub.merging && actions) actions.insertBefore(
        b(
          s.findingSites ? 'Sitelerde aranıyor…' : 'Diğer sitelerde de bul',
          'detail-find-sites',
          function () {
            if (!s.findingSites) self.findUnifiedSites();
          }
        ), actions.querySelector('[data-focus=detail-play]').nextSibling
      );
      if (s.discoveryProgress)
        row.appendChild(
          n(
            'p',
            'catalog-note',
            s.findingSites
              ? 'Aranan siteler: ' + s.discoveryProgress.done + '/' + s.discoveryProgress.total
              : 'Eşleşen siteler güncellendi.'
          )
        );
      if (actions) actions.parentNode.insertBefore(row, actions);
      else parent.appendChild(row);
      if (d.playbackUnavailableReason && root.UnifiedPlayback) {
        var sample = (d.type === 'series' && d.episodes && d.episodes[0]) || d.playback,
          prepared = sample && root.UnifiedPlayback.prepare(sample, this.hub);
        if (prepared && prepared.sourceContext) {
          var pooledButton = this.findFocus('detail-play');
          if (pooledButton) {
            pooledButton.disabled = false;
            pooledButton.textContent = tr('Diğer sitelerden izle');
          }
        }
      }
      if (s.loading) {
        var playButton = this.findFocus('detail-play');
        if (playButton) playButton.disabled = true;
      }
      if (!s.loading && d.seasonSourcePlayable && !d.episodes.length) {
        var seasonPlay = this.findFocus('detail-play');
        if (seasonPlay) { seasonPlay.disabled = false; seasonPlay.textContent = tr('▶  İzle') + ' · ' + d.sourceSeason + '. Sezon'; }
      }
    };
    P.changeUnifiedProvider = function (rawId) {
      var s = this.screen;
      if (!s || !s.detail) return;
      var self = this,
        token = this.begin(),
        card = C.copy(s.card);
      card.requestedVariant = rawId;
      s.loading = true;
      s.error = null;
      s.findingSites = false;
      this.renderFocusIntent = 'detail-back';
      this.render(true);
      this.provider.detail(card, false, rawId).then(
        function (d) {
          if (token !== self.generation || self.screen !== s) return;
          s.detail = d;
          s.card = self.hub.card(d.contentId);
          s.loading = false;
          s.season = d.seasons.indexOf(s.season) >= 0 ? s.season : d.seasons[0];
          var stillAtEntry = self.hasFocus('detail-back');
          self.render(true);
          if (stillAtEntry) self.focus('detail-play');
        },
        function (e) {
          self.failure(e, s, token);
        }
      );
    };
    P.findUnifiedSites = function () {
      var s = this.screen,
        self = this,
        token = this.begin();
      if (!s || !s.detail) return;
      s.findingSites = true;
      function update(value) {
        if (token !== self.generation || self.screen !== s || self.suspended) return;
        var unified = self.hub.card(s.detail.contentId);
        if (unified) {
          s.detail.contentId = unified.contentId;
          s.detail.canonicalId = unified.contentId;
          s.detail.variants = unified.variants;
          s.card = unified;
        }
        s.discoveryProgress = value.unifiedProgress;
        s.findingSites = !!value.unifiedProgress.running;
        self.save();
        self.render(true);
      }
      this.provider.search(s.detail.title, true, update).then(update, function (e) {
        if (token !== self.generation) return;
        s.findingSites = false;
        s.error = e.message;
        s.errorReport = root.FilmErrorReporter && root.FilmErrorReporter.catalog(self, s, e);
        self.render(true);
      });
    };
    P.play = function (episode) {
      var s = this.screen,
        d = s && s.detail;
      if (!d || !d.playback) return play.call(this, episode);
      if (s.loading) return;
      var content;
      if (d.type === 'series' && !(d.seasonSourcePlayable && !d.episodes.length)) {
        var target =
          episode ||
          this.selectedEpisode(d) ||
          this.library.resumeEpisode(d, this.watchEntries()) ||
          d.episodes[0];
        if (!target) return;
        content = C.copy(target);
        content.episodes = C.copy(d.episodes);
        this.library.season(d.contentId, target.episode.season);
      } else {
        content = C.copy(d.playback);
        content.type = 'movie';
        content.sources = [];
        if (s.navigation) content.navigation = C.copy(s.navigation);
      }
      if (d.playbackUnavailableReason) {
        var prepared = root.UnifiedPlayback && root.UnifiedPlayback.prepare(content, this.hub);
        if (!prepared || !prepared.sourceContext) return;
        content.playbackUnavailableReason = d.playbackUnavailableReason;
      }
      content.canonicalId = this.hub.resolveId(content.contentId);
      this.hub.choose(d.contentId, d.selectedVariant);
      this.app.open(content);
    };
    P.returnMovie = function (content) {
      if (!this.site.virtual && !this.collectionCatalogProvider)
        return returnMovie.call(this, content);
      var s = this.screen,
        nav = content.navigation;
      if (content.type !== 'movie' || !nav || !s || s.kind !== 'detail') return false;
      var target = this.hub.card(content.contentId);
      var currentId = this.hub.merging ? this.hub.resolveId(s.card.contentId) :
        (s.detail && s.detail.playback ? s.detail.playback.contentId : s.card.contentId);
      if (!target || currentId === target.contentId) return false;
      var parent = this.history.pop();
      if (parent) {
        this.screen = parent;
        var items =
          parent.kind === 'home' && parent.rails && parent.rails[nav.originRail]
            ? parent.rails[nav.originRail].items
            : this.gridItems(parent) || [];
        var index = items
          .map(function (x) {
            return x.contentId;
          })
          .indexOf(target.contentId);
        if (index >= 0) {
          if (parent.kind === 'home') {
            parent.focusKey = 'rail-' + nav.originRail + '-' + index;
            parent.railOffsets[nav.originRail] = Math.max(0, index - 2);
          } else {
            parent.focusKey = 'card-' + index;
            parent.startRow = Math.max(0, Math.floor(index / 6) - 2);
            parent.scroll = Math.floor(index / 6) * 430;
          }
        }
      }
      var wantedFocus = parent && parent.focusKey,
        wantedScroll = parent && parent.scroll;
      target.requestedVariant = content.contentId;
      this.openDetail(target, false, nav);
      if (parent) {
        parent.focusKey = wantedFocus;
        parent.scroll = wantedScroll;
      }
      return true;
    };
    var renderPanel = P.renderPanel;
    P.renderPanel = function (focusKey, updating) {
      var p = this.panel;
      if (!p || p.kind !== 'unified-status') return renderPanel.call(this, focusKey);
      return this.renderSiteResponses(focusKey, updating);
    };
    P.renderSiteResponses = function (focusKey, updating) {
      var p = this.panel;
      var self = this,
        host = document.getElementById('catalog-modal'),
        box = document.getElementById('catalog-modal-card');
      var active = document.activeElement, oldList = box.querySelector('.unified-response-list'),
        oldScroll = oldList ? oldList.scrollTop : 0,
        oldKey = box.contains(active) && active.getAttribute('data-focus'),
        signature = JSON.stringify(p.progress.sites);
      if (updating && p.responseSignature === signature && oldList) return;
      p.responseSignature = signature;
      host.setAttribute('data-panel-kind', 'unified-status');
      host.style.display = 'block';
      box.textContent = '';
      box.appendChild(n('h2', '', 'Site yanıtları'));
      var list = n('div', 'unified-response-list');
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', tr('Site yanıtları'));
      box.appendChild(list);
      if (!p.progress.sites.length) list.appendChild(n('p', '', 'Bu katalog için etkin site yok.'));
      p.progress.sites.forEach(function (s, index) {
        var pauseMessage = s.status === 'paused' && root.CatalogSiteAvailability ? root.CatalogSiteAvailability.message(s.id) : null;
        var label = {
          pending: 'Sırada',
          cancelled: 'Arama durduruldu',
          loading: 'Aranıyor',
          ready: s.count + ' sonuç',
          limited: 'Sınırlı arama · ' + s.count + ' sonuç',
          stale: 'Önbellekteki sonuçlar',
          blocked: 'Erişim engeli',
          paused: root.FilmI18n && root.FilmI18n.language() === 'en' ? 'Temporarily paused' : 'Geçici olarak bekletiliyor',
          error: 'Yanıt alınamadı',
          done: 'Bu listede yeni sayfa yok'
        }[s.status];
        var row = n('div', 'unified-site-response');
        row.appendChild(b(s.name + ' · ' + (label || s.status) +
          (pauseMessage || s.message ? ' · ' + (pauseMessage || s.message) : ''),
          'site-response-' + index, function () {}, 'unified-response-summary'));
        list.appendChild(row);
      });
      p.progress.sites.forEach(function (site, index) {
        if (site.status === 'paused' && root.CatalogSiteAvailability) {
          var pausedRow = box.querySelectorAll('.unified-site-response')[index];
          pausedRow.appendChild(b(root.FilmI18n && root.FilmI18n.language() === 'en' ? 'Retry now' : 'Şimdi tekrar dene',
            'site-retry-' + index, function () {
              if (!root.CatalogSiteAvailability.retry(site.id)) return;
              self.closePanel(false); self.retry();
            }));
        }
        if (!root.FilmErrorReporter || ['blocked','error','timeout','paused'].indexOf(site.status) < 0) return;
        var report = root.FilmErrorReporter.capture({scope:'site',siteId:site.id || site.siteId,stage:site.failureStage || 'catalog-request',occurredAt:site.failureAt,error:{message:site.message || site.status,code:site.failureCode || site.code || site.status}});
        if (report) { var row = box.querySelectorAll('.unified-site-response')[index]; row.appendChild(root.FilmErrorReporter.button(report, 'site-report-' + index)); }
      });
      box.appendChild(
        b('Kapat', 'panel-cancel', function () {
          self.closePanel(true);
        })
      );
      list.scrollTop = oldScroll;
      if (!this.focus(focusKey || oldKey || 'site-response-0')) this.focus('panel-cancel');
      this.scrollSiteResponse();
    };
    P.scrollSiteResponse = function () {
      var list = document.querySelector('#catalog-modal-card .unified-response-list'), active = document.activeElement;
      if (!list || !list.contains(active)) return;
      var r = active.getBoundingClientRect(), bounds = list.getBoundingClientRect(),
        scale = bounds.height / list.offsetHeight || 1;
      if (r.top < bounds.top + 6) list.scrollTop -= (bounds.top + 6 - r.top) / scale;
      else if (r.bottom > bounds.bottom - 6) list.scrollTop += (r.bottom - bounds.bottom + 6) / scale;
    };
    var move = P.move;
    P.move = function (code) {
      if (!this.panel || this.panel.kind !== 'unified-status') return move.call(this, code);
      var buttons = this.visibleButtons(document.getElementById('catalog-modal-card')),
        index = buttons.indexOf(document.activeElement), next = index;
      if (code === 38 || code === 37) next = Math.max(0, index - 1);
      if (code === 40 || code === 39) next = Math.min(buttons.length - 1, index + 1);
      if (buttons[next]) this.focus(buttons[next]);
      this.scrollSiteResponse();
    };
    return App;
  });
})(window);
