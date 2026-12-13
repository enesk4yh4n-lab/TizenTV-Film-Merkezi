/* TV catalog, focus and IME lifecycle. Rendering uses text nodes, never site markup. */
(function (root) {
  'use strict';
  function tr(value) {
    return root.FilmI18n ? root.FilmI18n.text(value) : value;
  }
  var P = root.CatalogUtils,
    copy = root.PlayerCore.copy,
    COLS = 6,
    ROW_HEIGHT = 430;
  function el(id) {
    return document.getElementById(id);
  }
  function node(tag, cls, text, raw) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) {
      n.uiSourceText = text;
      n.textContent =
        raw ||
        /^(catalog-card-title|poster-fallback|detail-description|original-title|episode-name|episode-button)$/.test(
          cls || ''
        )
          ? text
          : tr(text);
    }
    return n;
  }
  function button(text, key, action, cls) {
    var n = node('button', cls || '', text);
    n.type = 'button';
    n.setAttribute('data-focus', key);
    if (action) n.addEventListener('click', action);
    return n;
  }
  // Keep decoded posters and focused cards attached when provider results arrive.
  // Buttons with screen-specific closures are replaced; card actions read live data.
  function drawKey(n, index) {
    if (n.nodeType !== 1) return 'text:' + index;
    if (n.catalogCard) return 'card:' + n.catalogCard.contentId;
    if (n.hasAttribute('data-rail-kind')) return 'rail:' + n.getAttribute('data-rail-kind');
    if (n.hasAttribute('data-focus')) return 'focus:' + n.getAttribute('data-focus');
    return n.tagName + ':' + n.className + ':' + index;
  }
  function drawAttributes(current, next) {
    Array.prototype.slice.call(current.attributes).forEach(function (a) {
      if (!next.hasAttribute(a.name)) current.removeAttribute(a.name);
    });
    Array.prototype.forEach.call(next.attributes, function (a) {
      if (current.getAttribute(a.name) !== a.value) current.setAttribute(a.name, a.value);
    });
    current.uiSourceText = next.uiSourceText;
  }
  function drawNode(current, next) {
    if (current.nodeType !== next.nodeType || current.nodeName !== next.nodeName) return next;
    if (next.nodeType !== 1) {
      if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
      return current;
    }
    if (next.getAttribute('data-preserve-status') === 'true') return current;
    if (/^(catalog-art|hero-art)$/.test(next.className)) {
      var a = current.querySelector('img[data-art]'), b = next.querySelector('img[data-art]');
      if ((!a && !b) || a && b && a.getAttribute('data-art') === b.getAttribute('data-art') &&
          a.getAttribute('data-art-referer') === b.getAttribute('data-art-referer')) return current;
      return next;
    }
    if (next.tagName === 'BUTTON' && !next.catalogCard) return next;
    if (next.catalogCard) current.catalogCard = next.catalogCard;
    drawAttributes(current, next);
    drawChildren(current, next);
    return current;
  }
  function drawChildren(parent, next) {
    var old = Array.prototype.slice.call(parent.childNodes), keys = Object.create(null), used = [];
    old.forEach(function (n, i) { var key = drawKey(n, i); (keys[key] || (keys[key] = [])).push(n); });
    var cursor = parent.firstChild;
    Array.prototype.slice.call(next.childNodes).forEach(function (fresh, i) {
      var candidates = keys[drawKey(fresh, i)], previous = candidates && candidates.shift(),
        n = previous ? drawNode(previous, fresh) : fresh;
      if (n !== cursor) parent.insertBefore(n, cursor);
      used.push(n);
      cursor = n.nextSibling;
    });
    old.forEach(function (n) { if (used.indexOf(n) < 0 && n.parentNode === parent) parent.removeChild(n); });
  }
  function App(app, storage) {
    var self = this;
    this.storage = storage;
    this.site = root.SiteRegistry.sites[0] || root.UnifiedSite;
    this.siteId = this.site.id;
    this.app = app;
    this.library = new root.CatalogStore(storage, function (message) {
      app.view.toast(message);
    });
    this.cache = new root.CatalogCache(storage);
    this.series = new root.SeriesState(storage, function (message) {
      app.view.toast(message);
    });
    this.library.playback = app.store;
    this.provider = root.CatalogRuntime.provider(this.site, this.cache);
    this.images = new root.CatalogImages();
    this.screen = null;
    this.history = [];
    this.generation = 0;
    this.editing = false;
    this.panel = null;
    this.suspended = false;
    this.searchType = 'all';
    this.experience = root.CatalogRuntime.services(this);
    this.warmup = new root.CatalogRuntime.Warmup(this);
    app.store.on('progressbegin', function (session) {
      var undo = self.series.captureProgress(self.library.get(session.contentId));
      if (undo) session.undo.push(undo);
    });
    app.store.on('checkpoint', function (event) {
      self.series.record(self.library.get(event.contentId), event.entry);
    });
    app.store.on('clear', function (ids) {
      self.series.clearMarks(ids);
    });
    el('search-activate').addEventListener('click', function () {
      self.edit();
    });
    el('catalog-search').addEventListener('input', function () {
      if (this.value.length > 100) this.value = this.value.slice(0, 100);
    });
    el('catalog-search').addEventListener('blur', function () {
      if (self.editing) {
        self.editing = false;
        el('search-activate').style.display = '';
        el('catalog-search').tabIndex = -1;
        if (self.experience && self.experience.suggestions) self.experience.suggestions.keyboardClosed(false);
      }
    });
    el('search-submit').addEventListener('click', function () {
      self.search();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (n) {
      n.addEventListener('click', function () {
        self.navigate(n.getAttribute('data-nav'));
      });
    });
    el('catalog-tools').addEventListener('click', function () {
      self.openTools();
    });
    document.addEventListener('keydown', function (e) {
      self.warmupQuietUntil = Date.now() + 350;
      if(e.keyCode===13&&!self.editing&&!self.app.controller.content){if(self.okHeld){e.preventDefault();return;}self.okHeld=true;}
      self.key(e);
    });
    document.addEventListener('keyup',function(e){if(e.keyCode===13)self.okHeld=false;});
    root.addEventListener('blur',function(){self.okHeld=false;});
    el('catalog-scroll').addEventListener('scroll', function () {
      if (self.scrollTimer) return;
      self.scrollTimer = setTimeout(function () {
        self.scrollTimer = null;
        self.onScroll();
      }, 60);
    });
    app.controller.on('open', function (content) {
      if (!self.suspended) self.save();
      if (self.screen && self.screen.checking) {
        self.screen.checking = false;
        self.screen.checkNote = 'Kontrol durduruldu.';
      }
      self.suspended = true;
      self.cancelCatalogRefresh();
      self.warmup.stop();
      self.experience.cancel();
      self.generation++;
      self.provider.cancel();
      self.images.stop();
      self.images.prune(16);
      if (content.providerId !== 'iptv') self.library.rememberPlayback(content);
    });
    app.controller.on('close', function (result) {
      if (!result.content || result.reason === 'replace') return;
      self.suspended = false;
      if (
        result.reason !== 'hidden' &&
        result.reason !== 'unload' &&
        self.returnMovie(result.content)
      )
        return;
      self.render(true);
      self.warmup.start();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        self.cancelCatalogRefresh();
        if (self.screen && self.screen.checking) {
          self.screen.checking = false;
          self.screen.checkNote = 'Kontrol durduruldu.';
        }
        self.generation++;
        self.experience.cancel();
        self.provider.cancel();
        self.images.stop();
        self.hideKeyboard(false);
        self.warmup.stop();
      } else self.warmup.start();
    });
    if (!root.SiteSelection) {
      this.navigate(this.experience.settings ? this.experience.settings.landing() : 'home');
      el('search-activate').focus();
    }
  }
  App.prototype.visibleButtons = function (container) {
    return Array.prototype.filter.call(
      (container || el('shell')).querySelectorAll('button'),
      function (n) {
        return !n.disabled && n.offsetWidth && n.offsetHeight;
      }
    );
  };
  App.prototype.findFocus = function (key) {
    var nodes = el('shell').querySelectorAll('[data-focus]');
    for (var i = 0; i < nodes.length; i++)
      if (nodes[i].getAttribute('data-focus') === key) return nodes[i];
    return null;
  };
  App.prototype.focus = function (key, scroll) {
    var n = typeof key === 'string' ? this.findFocus(key) : key;
    if (!n || n.disabled || !n.offsetWidth || !n.offsetHeight) return false;
    var area = el('catalog-scroll'),
      top = area.scrollTop;
    if (document.activeElement !== n) n.focus();
    if (document.activeElement !== n) return false;
    if (scroll === false) area.scrollTop = top;
    if (area.contains(n)) {
      var r = n.getBoundingClientRect(),
        a = area.getBoundingClientRect(),
        scale = a.width / area.offsetWidth;
      if (scroll !== false || r.bottom <= a.top || r.top >= a.bottom) {
        if (r.top < a.top + 12) area.scrollTop -= (a.top + 12 - r.top) / scale;
        else if (r.bottom > a.bottom - 12) area.scrollTop += (r.bottom - a.bottom + 12) / scale;
      }
    }
    this.images.visible(area);
    this.scheduleLanguages(true);
    return true;
  };
  App.prototype.hasFocus = function (key) {
    return !this.panel && document.activeElement && document.activeElement.getAttribute('data-focus') === key;
  };
  App.prototype.save = function () {
    if (!this.screen) return;
    this.screen.focusKey =
      (document.activeElement && document.activeElement.getAttribute('data-focus')) ||
      this.screen.focusKey;
    this.screen.scroll = el('catalog-scroll').scrollTop;
  };
  App.prototype.begin = function () {
    if (!this.startingCatalogRefresh) this.cancelCatalogRefresh();
    this.warmup.stop();
    if (this.experience) this.experience.cancel();
    if (this.screen && this.screen.checking) {
      this.screen.checking = false;
      this.screen.checkNote = 'Kontrol durduruldu. Yeniden kontrol edebilirsiniz.';
    }
    this.generation++;
    this.languageJobs = {};
    this.provider.cancel();
    this.provider.deadline = Date.now() + 30000;
    this.images.stop();
    return this.generation;
  };
  App.prototype.watchEntries = function () {
    var self = this;
    return this.series.entries(
      this.app.store.list().filter(function (entry) {
        return !root.SiteSelection || root.SiteSelection.belongs(entry.contentId, self.siteId);
      })
    );
  };
  App.prototype.selectSite = function (site, landing) {
    if (this.app.liveUI) this.app.liveUI.leave();
    this.begin();
    this.closePanel(false);
    this.sectionViews = {};
    this.site = site;
    this.siteId = site.id;
    var self = this,
      storage = root.SiteSelection.storage(this.storage, site.id);
    this.library = new root.CatalogStore(storage, function (m) {
      self.app.view.toast(m);
    });
    this.library.playback = this.app.store;
    this.cache = new root.CatalogCache(storage);
    this.series = new root.SeriesState(storage, function (m) {
      self.app.view.toast(m);
    });
    this.provider = root.CatalogRuntime.provider(site, this.cache);
    this.images.referer = site.base + '/';
    this.history = [];
    this.screen = null;
    this.suspended = false;
    this.languageJobs = {};
    this.searchType = 'all';
    el('catalog-search').value = '';
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-nav="movies"],[data-nav="series"]'),
      function (n) {
        var type = n.getAttribute('data-nav') === 'movies' ? 'movie' : 'series';
        n.style.display = site.contentTypes && site.contentTypes.indexOf(type) < 0 ? 'none' : '';
      }
    );
    this.navigate(landing || (this.experience.settings ? this.experience.settings.landing() : 'home'));
    if (!landing) this.focus('search-activate');
  };
  App.prototype.navigate = function (kind) {
    if (kind !== 'live' && this.app.liveUI) this.app.liveUI.leave();
    if(kind==='discover')kind='home';
    var section=root.CatalogSections&&root.CatalogSections.special(kind)?kind:'';
    var types = this.site.contentTypes || ['movie', 'series'],
      type = kind === 'series' ? 'series' : kind === 'movies' ? 'movie' : types[0];
    if (types.indexOf(type) < 0) {
      type = types[0];
      kind = type === 'series' ? 'series' : 'movies';
    }
    this.hideKeyboard(false);
    this.closePanel(false);
    this.save();
    if(root.CatalogToolbar)root.CatalogToolbar.remember(this);
    this.begin();
    this.history = [];
    if(root.CatalogToolbar&&root.CatalogToolbar.restore(this,kind))return;
    if (kind === 'movies' || kind === 'series' || section) {
      this.screen = {
        kind: 'list',
        type: type,
        title: section==='live'?'CANLI':section==='animation'?'ÇizgiFilm/Anime':section==='drama-short'?'Drama/Short':kind==='series'?'Diziler':'Filmler',
        section: section || kind,
        filters: {},
        query: root.CatalogRuntime.listQuery(section || kind),
        items: [],
        startRow: 0,
        scroll: 0,
        focusKey: 'nav-' + kind
      };
      this.loadList(false);
      this.focus('nav-' + kind, false);
    } else if (kind === 'watchlist') {
      this.screen = {
        kind: 'watchlist',
        title: 'Listem',
        items: this.library.favorites(),
        startRow: 0,
        scroll: 0,
        focusKey: 'nav-watchlist'
      };
      this.render();
      this.focus('nav-watchlist', false);
    } else if (kind === 'following') {
      this.screen = {
        kind: 'following',
        title: 'Takip ettiğim diziler',
        items: this.series.following(),
        startRow: 0,
        scroll: 0,
        focusKey: 'following-refresh'
      };
      this.render();
      this.focus('following-refresh');
    } else {
      this.screen = {
        kind: 'home',
        title: 'Ana Sayfa',
        loading: true,
        scroll: 0,
        focusKey: 'nav-home',
        railOffsets: {}
      };
      this.render();
      this.focus('nav-home', false);
      this.loadHome();
    }
  };
  App.prototype.loadHome = function (force) {
    var self = this,
      s = this.screen,
      token = this.begin();
    var preview = !force && root.CatalogRuntime.peek(this.site, this.cache, 'home', []);
    if (preview && Array.isArray(preview.value.movies) && Array.isArray(preview.value.series)) { s.data = preview.value; s.catalogAt = preview.at; }
    s.cachedCatalog = !!(preview && !preview.stale);
    s.refreshing = (!force || s.manualRefreshing) && !!s.data;
    s.loading = !s.refreshing;
    s.keepVisible = false;
    s.error = null;
    this.render(true);
    this.provider.home(force).then(
      function (data) {
        if (token !== self.generation || self.screen !== s) return;
        if (s.refreshing && root.CatalogRuntime.failedResponse(data)) { self.failure(new Error('Katalog yenilenemedi.'), s, token); return; }
        if (root.ContentSafety) {
          data = copy(data);
          data.movies = root.ContentSafety.filter(data.movies);
          data.series = root.ContentSafety.filter(data.series);
          data.collections = root.ContentSafety.filter(data.collections);
          if (!root.ContentSafety.allow(data.hero)) data.hero = null;
        }
        s.data = data;
        s.cachedCatalog = data.catalogCached === true;
        s.loading = false;
        s.refreshing = false;
        s.staleAt = null;
        s.catalogAt = data.fetchedAt || Date.now();
        s.catalogScope = root.CatalogRuntime.scope(self.site);
        s.catalogEpoch = self.cache.epoch;
        self.rememberCards(data.movies.concat(data.series));
        var manual = s.manualRefreshing;
        self.finishCatalogRefresh(s, data);
        self.render(true);
        self.hydrateContinue(s, token);
        if (!manual) self.warmup.start();
      },
      function (error) {
        self.failure(error, s, token);
      }
    );
  };
  App.prototype.hydrateContinue = function (screen, token) {
    if (screen.cachedCatalog) return;
    var self = this,
      missing = this.library
        .continueWatching(this.watchEntries())
        .filter(function (card) {
          return (!root.ContentSafety || root.ContentSafety.allow(card)) && !card.poster && card.pageUrl;
        })
        .slice(0, 2);
    missing.forEach(function (card) {
      self.provider.detail(card).then(
        function (detail) {
          if (token !== self.generation || self.screen !== screen || self.suspended) return;
          if (root.ContentSafety) { root.ContentSafety.learn(detail); if (!root.ContentSafety.allow(detail)) { self.render(true); return; } }
          self.library.remember(detail);
          self.save();
          self.render(true);
        },
        function () {
          /* A missing poster never hides the continuation card. */
        }
      );
    });
  };
  App.prototype.rememberCards = function (cards) {
    this.library.rememberMany(cards);
  };
  App.prototype.loadList = function (more, force) {
    if (this.screen && this.screen.kind === 'search') return this.search(force, more);
    var self = this,
      s = this.screen,
      token = this.begin(),
      previous = more ? s.next : null;
    if ((more && !previous) || s.kind !== 'list') return;
    this.save();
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
    if (!more && !keep) {
      s.items = [];
      s.next = null;
      s.startRow = 0;
      s.scroll = 0;
    }
    var supported=!s.query.section||this.site.virtual||root.CatalogSections.supported(this.site,s.query.section);
    s.sectionUnsupported = !supported || !!(s.query.section && this.site.virtual && !root.SiteRegistry.sites.some(function(site){return !site.virtual && root.CatalogSections.supported(site,s.query.section);}));
    this.render(true);
    (supported?this.provider.list(s.query, previous, force):Promise.resolve({cards:[],next:null})).then(
      function (result) {
        if (token !== self.generation || self.screen !== s) return;
        if (keep && root.CatalogRuntime.failedResponse(result)) { self.failure(new Error('Katalog yenilenemedi.'), s, token); return; }
        if (keep) s.items = [];
        var seen = {},
          added = [];
        s.items.forEach(function (c) {
          seen[c.contentId] = true;
        });
        var known=s.query.section?root.CatalogSections.known(self.hub,s.query.section,self.site.virtual?root.SiteRegistry.sites.filter(function(site){return !site.virtual;}).map(function(site){return site.id;}):[self.site.id],self.site.virtual&&self.hub&&self.hub.merging):[];
        var candidates = result.cards.concat(known);
        if (root.ContentSafety) candidates = root.ContentSafety.filter(candidates);
        candidates.forEach(function (c) {
          if (!seen[c.contentId]) {
            seen[c.contentId] = true;
            added.push(c);
          }
        });
        var oldLength = s.items.length;
        s.items = s.items.concat(added);
        if (keep && (s.startRow * COLS >= s.items.length || Number((/^card-(\d+)$/.exec(s.focusKey) || [])[1]) >= s.items.length)) {
          s.startRow = 0; s.scroll = 0; s.focusKey = s.items.length ? 'card-0' : 'nav-' + (s.section || 'movies');
        }
        s.next = root.ContentSafety && root.ContentSafety.enabled() ? result.next : added.length ? result.next : null;
        s.loadingMore = false;
        s.loading = false;
        s.refreshing = false;
        s.cachedCatalog = result.catalogCached === true;
        s.catalogAt = result.fetchedAt || Date.now();
        s.catalogScope = root.CatalogRuntime.scope(self.site);
        s.catalogEpoch = self.cache.epoch;
        s.staleAt = result.staleAt;
        s.refreshError = result.refreshError;
        self.rememberCards(added);
        self.finishCatalogRefresh(s, result);
        if (more && added.length && self.hasFocus('load-more')) {
          s.startRow = Math.max(0, Math.floor(oldLength / COLS) - 2);
          self.renderFocusIntent = 'card-' + oldLength;
        }
        self.render(true);
      },
      function (error) {
        self.failure(error, s, token);
      }
    );
  };
  App.prototype.failure = function (error, screen, token) {
    if (token !== this.generation || this.screen !== screen || /ptal/.test(error.message)) return;
    this.finishCatalogRefresh(screen, null, error);
    screen.loading = false;
    screen.loadingMore = false;
    screen.error = error.message;
    screen.pauseSiteId = error.sitePaused || error.cooldownUntil ? error.siteId : null;
    if (screen.pauseSiteId && !error.sitePaused)
      screen.error += ' · ' + root.CatalogSiteAvailability.message(screen.pauseSiteId);
    screen.errorReport = root.FilmErrorReporter && root.FilmErrorReporter.catalog(this, screen, error);
    screen.errorKind = error.providerUnavailable ? 'provider-error' : '';
    if (screen.refreshing && (screen.data || screen.items && screen.items.length)) {
      screen.refreshing = false; screen.error = null; screen.staleAt = screen.catalogAt || Date.now(); screen.refreshError = error.message;
      this.render(true); return;
    }
    if (screen.kind === 'search' && screen.selectedSuggestion && this.searchResultCards) {
      screen.items = this.searchResultCards(screen.items || [], screen);
      if (screen.items.length) {
        screen.error = null; screen.searchWarning = true;
        screen.searchNotice = (root.FilmI18n && root.FilmI18n.language() === 'en' ?
          'Additional search failed; the selected record is retained. ' : 'Ek arama tamamlanamadı; seçtiğiniz kayıt korunuyor. ') + error.message;
      }
    }
    this.render(true);
  };
  App.prototype.cancelCatalogRefresh = function () {
    clearTimeout(this.refreshNoticeTimer);
    if (this.refreshScreen) {
      if (this.refreshScreen.manualRefreshing) this.refreshScreen.refreshing = false;
      this.refreshScreen.manualRefreshing = false;
      this.refreshScreen.refreshNotice = null;
    }
    this.refreshScreen = null;
  };
  App.prototype.refreshCatalog = function () {
    var s = this.screen, p = s && (s.unifiedProgress || s.data && s.data.unifiedProgress);
    if (!s || ['home', 'list'].indexOf(s.kind) < 0 || this.suspended || this.panel || this.editing ||
        s.manualRefreshing || s.loading || s.loadingMore || s.refreshing || p && p.running) return;
    this.cancelCatalogRefresh();
    this.save();
    this.refreshScreen = s;
    s.manualRefreshing = true;
    this.startingCatalogRefresh = true;
    try {
      // A provider may keep an internal list cache without a force argument.
      // Recreate its catalog client; saved pages and user records remain intact.
      this.warmup.stop();
      this.provider.cancel();
      this.provider = root.CatalogRuntime.provider(this.site, this.cache);
      if (this.decorateProvider) this.decorateProvider();
      if (s.kind === 'home') this.loadHome(true);
      else this.loadList(false, true);
    } catch (error) {
      this.failure(error, s, this.generation);
    } finally { this.startingCatalogRefresh = false; }
  };
  App.prototype.finishCatalogRefresh = function (s, result, error) {
    if (!s.manualRefreshing || this.refreshScreen !== s) return;
    var self = this, progress = result && result.unifiedProgress;
    s.manualRefreshing = false;
    s.refreshNotice = error || result && result.staleAt ? 'error' : progress && (progress.sites || []).some(function (site) {
      return ['error', 'blocked', 'paused', 'cancelled', 'stale', 'limited'].indexOf(site.status) >= 0;
    }) ? 'partial' : 'done';
    clearTimeout(this.refreshNoticeTimer);
    if (s.refreshNotice === 'done') this.refreshNoticeTimer = setTimeout(function () {
      if (self.screen !== s || self.refreshScreen !== s || s.manualRefreshing) return;
      s.refreshNotice = null;
      if (root.CatalogToolbar) root.CatalogToolbar.refreshButton(self, el('catalog-content'));
    }, 2500);
  };
  App.prototype.edit = function () {
    if (this.app.controller.content || this.panel) return;
    this.editing = true;
    this.warmup.stop();
    if (this.experience && this.experience.suggestions) this.experience.suggestions.cancel();
    this.editBefore = el('catalog-search').value;
    el('search-activate').style.display = 'none';
    el('catalog-search').readOnly = false;
    el('catalog-search').tabIndex = 0;
    el('catalog-search').focus();
  };
  App.prototype.hideKeyboard = function (cancel) {
    if (!this.editing) return false;
    this.editing = false;
    if (cancel) el('catalog-search').value = this.editBefore || '';
    el('catalog-search').blur();
    el('catalog-search').readOnly = true;
    el('catalog-search').tabIndex = -1;
    el('search-activate').style.display = '';
    el('search-activate').focus();
    if (this.experience && this.experience.suggestions) this.experience.suggestions.keyboardClosed(cancel);
    this.warmup.start();
    return true;
  };
  App.prototype.searchResultCards = function (cards, screen) {
    var selected = screen.selectedSuggestion,
      site = selected && root.SiteRegistry.get(selected.providerId),
      rows = cards || [], seen = {}, self = this;
    if (site && root.SiteRegistry.sites.indexOf(site) >= 0 &&
        (this.site.virtual || this.site.id === site.id)) rows = [selected].concat(rows);
    return rows.map(function (card) {
      return self.site.virtual && self.hub ? self.hub.card(card.contentId) || card : card;
    }).filter(function (card) {
      if (seen[card.contentId]) return false;
      seen[card.contentId] = true;
      return true;
    });
  };
  App.prototype.search = function (force, more) {
    var query =
      more && this.screen && this.screen.kind === 'search'
        ? this.screen.query
        : P.clean(el('catalog-search').value);
    this.hideKeyboard(false);
    if (!query) {
      this.pendingSuggestionCard = null; this.pendingMetadataRef = null;
      this.app.view.toast('Aramak için film veya dizi adını yazın.');
      return;
    }
    if (query.length > 100) {
      this.pendingSuggestionCard = null; this.pendingMetadataRef = null;
      this.app.view.toast('En fazla 100 karakter yazabilirsiniz.');
      return;
    }
    if (
      this.screen &&
      this.screen.kind === 'search' &&
      this.screen.query === query &&
      (!this.pendingMetadataRef ||
        (this.pendingMetadataRef && this.screen.selectedMetadataRef && this.pendingMetadataRef.id === this.screen.selectedMetadataRef.id && this.pendingMetadataRef.type === this.screen.selectedMetadataRef.type)) &&
      (!this.pendingSuggestionCard || this.screen.selectedSuggestion && this.pendingSuggestionCard.contentId === this.screen.selectedSuggestion.contentId) &&
      this.screen.loading
    ) { this.pendingMetadataRef = null; this.pendingSuggestionCard = null; return; }
    if (more && (!this.screen.next || this.screen.kind !== 'search')) return;
    if (!more) this.experience.preferences.remember(query);
    this.save();
    var keepSearch = !more && !this.pendingMetadataRef && !this.pendingSuggestionCard &&
        this.screen && this.screen.kind === 'search' && this.screen.query === query &&
        !this.screen.selectedMetadataRef && !this.screen.selectedSuggestion,
      s = more
        ? this.screen
        : {
            kind: 'search',
            title: 'Arama: ' + query,
            query: query,
            items: keepSearch ? this.screen.items.slice() : [],
            startRow: 0,
            scroll: 0,
            tab: 'all',
            focusKey: 'search-submit'
          },
      previous = more ? s.next : null,
      old = more ? s.items.slice() : [];
    if (!more) this.history = [];
    this.screen = s;
    s.loading = true;
    s.loadingMore = !!more;
    s.error = null;
    s.searchWarning = false;
    var self = this,
      token = this.begin();
    s.selectedMetadataRef = more ? s.selectedMetadataRef : this.pendingMetadataRef || null;
    s.selectedSuggestion = more ? s.selectedSuggestion : this.pendingSuggestionCard || null;
    this.pendingMetadataRef = null;
    this.pendingSuggestionCard = null;
    if (s.selectedSuggestion && this.hub) this.hub.observe(s.selectedSuggestion, s.selectedSuggestion.providerId);
    s.items = this.searchResultCards(s.items || [], s);
    this.render(true);
    this.provider.selectedMetadataRef = s.selectedMetadataRef;
    this.provider.search(query, force, previous).then(
      function (result) {
        if (token !== self.generation || self.screen !== s) return;
        var seen = {},
          items = [];
        var candidates = old.concat(result.cards);
        if (root.ContentSafety) candidates = root.ContentSafety.filter(candidates);
        candidates.forEach(function (c) {
          var current = self.site.virtual ? self.hub.card(c.contentId) || c : c;
          if (!seen[current.contentId]) {
            seen[current.contentId] = true;
            items.push(current);
          }
        });
        s.items = self.searchResultCards(items, s);
        s.next = result.next;
        s.loading = false;
        s.loadingMore = false;
        s.staleAt = result.staleAt;
        s.searchNotice = result.searchNotice;
        s.unifiedProgress = result.unifiedProgress || s.unifiedProgress;
        self.rememberCards(s.items);
        if (more && self.hasFocus('load-more')) {
          self.renderFocusIntent = 'load-more';
          if (!s.next) {
            var visible = self.gridItems(),
              index = Math.max(0, visible.length - 1);
            s.startRow = Math.max(0, Math.floor(index / 6) - 2);
            self.renderFocusIntent = 'card-' + index;
          }
        }
        self.render(true);
      },
      function (error) {
        self.failure(error, s, token);
      }
    );
  };
  App.prototype.movieNavigation = function (card, rail) {
    if (card.type !== 'movie') return null;
    var s = this.screen,
      items =
        s.kind === 'home'
          ? s.rails && s.rails[rail]
            ? s.rails[rail].items
            : [card]
          : this.gridItems(s) || [card];
    items = items
      .filter(function (item) {
        return item.type === 'movie';
      })
      .map(function (item) {
        return {
          contentId: item.contentId,
          pageUrl: item.pageUrl,
          title: item.title,
          poster: item.poster || '',
          type: 'movie',
          sources: []
        };
      });
    return { kind: 'movies', items: items, originRail: rail === undefined ? null : rail };
  };
  App.prototype.returnMovie = function (content) {
    var s = this.screen,
      nav = content.navigation;
    if (
      content.type !== 'movie' ||
      !nav ||
      !s ||
      s.kind !== 'detail' ||
      s.card.contentId === content.contentId
    )
      return false;
    var parent = this.history.pop(),
      selected = nav.items.filter(function (item) {
        return item.contentId === content.contentId;
      })[0];
    if (!selected) {
      if (parent) this.history.push(parent);
      return false;
    }
    if (parent) {
      this.screen = parent;
      var items =
          parent.kind === 'home' && parent.rails && parent.rails[nav.originRail]
            ? parent.rails[nav.originRail].items
            : this.gridItems(parent) || [],
        index = -1;
      items.some(function (item, i) {
        if (item.contentId === content.contentId) {
          index = i;
          return true;
        }
        return false;
      });
      if (index >= 0) {
        if (parent.kind === 'home') {
          parent.focusKey = 'rail-' + nav.originRail + '-' + index;
          parent.railOffsets[nav.originRail] = Math.max(0, index - 2);
        } else {
          parent.focusKey = 'card-' + index;
          parent.startRow = Math.max(0, Math.floor(index / COLS) - 2);
          parent.scroll = Math.floor(index / COLS) * ROW_HEIGHT;
        }
      }
    }
    var wantedFocus = parent && parent.focusKey,
      wantedScroll = parent && parent.scroll;
    this.openDetail(selected, false, nav);
    if (parent) {
      parent.focusKey = wantedFocus;
      parent.scroll = wantedScroll;
    }
    return true;
  };
  App.prototype.openDetail = function (card, force, navigation) {
    if (this.suspended) return;
    if (root.ContentSafety) {
      root.ContentSafety.learn(card);
      if (!root.ContentSafety.allow(card)) { this.app.view.toast(root.ContentSafety.message()); return; }
    }
    this.save();
    this.history.push(this.screen);
    var s = {
        kind: 'detail',
        title: card.title,
        card: card,
        navigation: navigation || this.movieNavigation(card),
        detail: null,
        loading: true,
        scroll: 0,
        focusKey: 'detail-back',
        episodeStart: 0
      },
      self = this,
      token = this.begin();
    this.screen = s;
    this.render();
    this.focus('detail-back');
    var tracked = this.series.get(card.contentId);
    this.provider.detail(card, force || (tracked && tracked.follow)).then(
      function (detail) {
        if (token !== self.generation || self.screen !== s) return;
        s.loading = false;
        if (root.ContentSafety) {
          root.ContentSafety.learn(detail);
          if (!root.ContentSafety.allow(detail)) {
            s.title = root.ContentSafety.message();
            s.error = s.title;
            self.render(true);
            self.focus('detail-back');
            return;
          }
          detail = copy(detail);
          detail.episodes = root.ContentSafety.filter(detail.episodes);
        }
        s.detail = detail;
        var selected = self.selectedEpisode(detail),
          season = selected ? selected.episode.season : self.library.season(detail.contentId);
        s.season = detail.seasons.indexOf(season) >= 0 ? season : detail.seasons[0];
        var target =
          selected ||
          (detail.type === 'series' && self.library.resumeEpisode(detail, self.watchEntries()));
        if (target && target.episode.season === s.season) {
          var visibleEpisodes = detail.episodes.filter(function (e) {
            return e.episode.season === s.season;
          });
          visibleEpisodes.some(function (e, index) {
            if (e.contentId !== target.contentId) return false;
            s.episodeStart = Math.floor(index / 24) * 24;
            return true;
          });
        }
        s.staleAt = detail.staleAt;
        self.library.remember(detail);
        if (detail.type === 'series') {
          self.library.linkEpisodes(detail);
          detail.episodes.forEach(function (e) {
            var entry = self.app.store.get(e.contentId);
            if (entry) self.series.record(e, entry);
          });
          self.series.observe(detail);
        }
        var stillAtEntry = self.hasFocus('detail-back');
        self.render(true);
        if (stillAtEntry && !self.editing && !self.panel)
          self.focus(detail.playbackUnavailableReason ? 'detail-favorite' : 'detail-play');
      },
      function (error) {
        self.failure(error, s, token);
      }
    );
  };
  App.prototype.selectedEpisode = function (detail) {
    return (
      (detail.selectedEpisodeId &&
        (detail.episodes || []).filter(function (e) {
          return e.contentId === detail.selectedEpisodeId;
        })[0]) ||
      (detail.selectedEpisodePageUrl &&
        (detail.episodes || []).filter(function (e) {
          return e.pageUrl === detail.selectedEpisodePageUrl;
        })[0]) ||
      null
    );
  };
  App.prototype.play = function (episode) {
    var s = this.screen,
      detail = s.detail;
    if (!detail) return;
    if (detail.playbackUnavailableReason) {
      this.app.view.toast(detail.playbackUnavailableReason);
      return;
    }
    var content;
    if (detail.type === 'series') {
      var target =
        episode ||
        this.selectedEpisode(detail) ||
        this.library.resumeEpisode(detail, this.watchEntries()) ||
        detail.episodes[0];
      if (!target) return;
      content = copy(target);
      content.episodes = copy(detail.episodes);
      this.library.season(detail.contentId, target.episode.season);
    } else {
      content = copy(detail);
      content.type = 'movie';
      content.sources = [];
      if (s.navigation) content.navigation = copy(s.navigation);
    }
    this.app.open(content);
  };
  App.prototype.back = function () {
    if (this.hideKeyboard(true)) return;
    if (this.panel) {
      this.closePanel(true);
      return;
    }
    if (this.history.length) {
      this.begin();
      this.screen = this.history.pop();
      this.render(true);
      this.focus(this.screen.focusKey || 'search-activate', false);
      return;
    }
    if (this.screen && this.screen.kind !== 'home') {
      this.navigate('home');
      return;
    }
    if (root.SiteSelection && !this.site.virtual) {
      root.SiteSelection.show();
      return;
    }
    if (this.experience.settings && !this.experience.preferences.appearance().exitConfirmation) {
      try { root.tizen.application.getCurrentApplication().exit(); }
      catch (ignore) { this.app.view.toast('Çıkış işlemi TV uygulamasında kullanılabilir.'); }
      return;
    }
    this.panel = {
      kind: 'exit',
      returnKey: document.activeElement && document.activeElement.getAttribute('data-focus')
    };
    this.renderPanel();
  };
  App.prototype.checkFollowing = function () {
    var self = this,
      s = this.screen;
    if (!s || s.kind !== 'following' || s.checking) return;
    var token = this.begin(),
      list = this.series.following(),
      done = 0,
      failed = 0;
    s.checking = true;
    function active() {
      return token === self.generation && self.screen === s && !self.suspended;
    }
    function finish() {
      if (!active()) return;
      s.checking = false;
      s.checkNote =
        done +
        '/' +
        list.length +
        ' dizi kontrol edildi' +
        (failed ? ' · ' + failed + ' erişim hatası' : '') +
        (done + failed < list.length ? ' · Süre doldu, kalanlar için yeniden kontrol edin.' : '.');
      self.save();
      self.render(true);
    }
    function next() {
      if (!active()) return;
      if (done + failed >= list.length || Date.now() >= self.provider.deadline) {
        finish();
        return;
      }
      s.checkNote = 'Kontrol ediliyor · ' + (done + failed) + '/' + list.length;
      self.save();
      self.render(true);
      self.provider.detail(list[done + failed], true).then(
        function (detail) {
          if (!active()) return;
          if (
            detail.staleAt ||
            detail.type !== 'series' ||
            !detail.episodes ||
            !detail.episodes.length ||
            !self.series.observe(detail)
          )
            failed++;
          else {
            self.library.linkEpisodes(detail);
            done++;
          }
          next();
        },
        function () {
          if (!active()) return;
          failed++;
          next();
        }
      );
    }
    next();
  };
  App.prototype.episodeOptions = function (episode, key) {
    this.save();
    this.panel = { kind: 'episode-state', episode: episode, returnKey: key };
    this.renderPanel();
  };
  App.prototype.setEpisodeWatched = function (episode, watched) {
    var detail = this.screen.detail;
    if (!detail || !this.series.mark(detail, episode, watched)) return;
    var key = this.panel && this.panel.returnKey,
      content = copy(episode);
    content.episodes = copy(detail.episodes);
    this.library.rememberPlayback(content);
    this.app.store.markWatched(episode.contentId, watched);
    this.closePanel(false);
    this.render(true);
    this.focus(key || 'detail-play');
  };
  App.prototype.resetSeries = function () {
    var detail = this.screen.detail;
    if (!detail || !this.series.reset(detail)) return;
    var ids = detail.episodes.map(function (e) {
        return e.contentId;
      }),
      prefix = detail.contentId + ':s';
    this.app.store.list().forEach(function (e) {
      if (e.contentId.indexOf(prefix) === 0 && ids.indexOf(e.contentId) < 0) ids.push(e.contentId);
    });
    this.app.store.resetProgress(ids);
    this.closePanel(true);
    this.render(true);
    this.app.view.toast('Bu dizinin izleme kayıtları sıfırlandı.');
  };
  App.prototype.retry = function () {
    var s = this.screen;
    var pausedSite = s.pauseSiteId || (!this.site.virtual && this.site.id);
    if (pausedSite && root.CatalogSiteAvailability && root.CatalogSiteAvailability.status(pausedSite).paused &&
        !root.CatalogSiteAvailability.retry(pausedSite)) return;
    if (s.kind === 'home') this.loadHome(true);
    else if (s.kind === 'list') this.loadList(false, true);
    else if (s.kind === 'search') this.search(true);
    else if (s.kind === 'detail') {
      var card = s.card,
        parent = this.history.pop();
      if (parent) this.screen = parent;
      this.openDetail(card, true, s.navigation);
    } else this.render(true);
  };
  App.prototype.art = function (card, cls) {
    var frame = node('span', cls || 'catalog-art'),
      placeholder = node('span', 'poster-fallback'),
      logo = node('img'),
      img = node('img');
    placeholder.setAttribute('aria-hidden', 'true');
    logo.src = 'header-logo.png';
    logo.alt = '';
    placeholder.appendChild(logo);
    img.alt = '';
    var poster = (cls === 'detail-art' || cls === 'hero-art') && card.posterLarge || card.poster;
    if (poster) img.setAttribute('data-art', poster);
    frame.appendChild(placeholder);
    frame.appendChild(img);
    return frame;
  };
  App.prototype.cardBadges = function (b, card) {
    var known = card.type === 'series' && this.library.get(card.contentId);
    if (known && known.languageReference) card = known;
    var languages = P.languageBadges(card.language),
      art = b.querySelector('.catalog-art'),
      old = art.querySelector('.catalog-language-badges'),
      badges = node('span', 'catalog-language-badges'),
      labels = [];
    if (old) art.removeChild(old);
    var reference = card.languageReference,
      note = reference
        ? ' · Doğrulanan bölüm: ' +
          reference.title +
          '. Diğer bölümlerde seçenekler değişebilir.' +
          (reference.stale ? ' Önbellekteki bilgi.' : '')
        : '';
    badges.setAttribute('aria-hidden', 'true');
    function badge(kind, label, source) {
      var mark = node('span', 'catalog-language-badge');
      mark.setAttribute('data-language', kind);
      mark.title = tr(label) + tr(note);
      var img = node('img');
      img.src = source;
      img.alt = '';
      mark.appendChild(img);
      badges.appendChild(mark);
      labels.push(label);
    }
    if (languages.dubbed) badge('dubbed', 'Türkçe dublaj', 'badge-tr.svg');
    if (languages.subtitled) badge('subtitled', 'Türkçe altyazı', 'badge-cc.svg');
    if (labels.length) art.appendChild(badges);
    b.setAttribute(
      'aria-label',
      card.title +
        (card.type === 'series'
          ? ', ' + tr('Dizi').toLowerCase()
          : card.type === 'collection'
            ? ', ' + tr('Koleksiyon').toLowerCase()
            : ', ' + tr('Film').toLowerCase()) +
        (labels.length ? ', ' + labels.map(tr).join(', ') + tr(note) : '')
    );
  };
  App.prototype.openLive = function (card) {
    if (this.app.liveUI) { this.app.liveUI.play(card); return; }
    var variants = card.variants || [card], target = variants.filter(function (item) { return item.catalogSection === 'live' && root.SiteRegistry.get(item.providerId); })[0];
    if (!target) { this.app.view.toast(tr('Canlı yayın sağlayan bir eklenti ekleyin veya etkinleştirin.')); return; }
    var content = copy(target); content.isLive = true; content.catalogSection = 'live'; content.sources = [];
    this.save(); this.app.open(content);
  };
  App.prototype.card = function (card, index, rail) {
    var self = this,
      b = button(
        '',
        rail === undefined ? 'card-' + index : 'rail-' + rail + '-' + index,
        function () {
          var current = b.catalogCard, currentRail = b.hasAttribute('data-rail') ? Number(b.getAttribute('data-rail')) : undefined;
          if (current.isLive || current.catalogSection === 'live') self.openLive(current);
          else self.openDetail(current, false, self.movieNavigation(current, currentRail));
        },
        'catalog-card'
      );
    b.catalogCard = card;
    b.setAttribute('data-card-index', index);
    if (rail !== undefined) b.setAttribute('data-rail', rail);
    b.appendChild(this.art(card));
    this.cardBadges(b, card);
    b.appendChild(node('strong', 'catalog-card-title', card.title));
    var meta = [];
    if (card.resumeLabel) meta.push(card.resumeLabel);
    else {
      if (card.year) meta.push(card.year);
      meta.push(
        card.catalogSection === 'live' ? 'CANLI' : card.identityState === 'pending' ? 'Tür doğrulanıyor' : card.type === 'series' ? 'Dizi' : card.type === 'collection' ? 'Koleksiyon' : 'Film'
      );
      if (card.imdb) meta.push('IMDb ' + card.imdb);
    }
    b.appendChild(node('small', 'catalog-card-meta', meta.join(' · ')));
    var seriesState = card.type === 'series' && this.series.get(card.contentId);
    if (seriesState && seriesState.pending.length)
      b.appendChild(node('span', 'new-episode-badge', seriesState.pending.length + ' yeni bölüm'));
    if (card.progress) {
      var bar = node('span', 'catalog-progress'),
        fill = node('span');
      fill.style.width = Math.min(100, card.progress * 100) + '%';
      bar.appendChild(fill);
      b.appendChild(bar);
    }
    return b;
  };
  App.prototype.scheduleLanguages = function (interaction) {
    if (
      interaction &&
      this.provider.isIdle && this.provider.isIdle() &&
      this.provider.deadline <= Date.now()
    )
      this.provider.deadline = Date.now() + 30000;
    if (this.languageTimer) return;
    var self = this;
    this.languageTimer = setTimeout(function () {
      self.languageTimer = null;
      self.hydrateLanguages();
    }, 80);
  };
  App.prototype.hydrateLanguages = function () {
    if (this.suspended || document.hidden || this.panel || !this.screen || this.screen.loading || this.screen.cachedCatalog)
      return;
    var self = this,
      token = this.generation,
      screen = this.screen,
      area = el('catalog-scroll').getBoundingClientRect(),
      jobs = this.languageJobs || (this.languageJobs = {}),
      count = 0;
    Object.keys(jobs).forEach(function (id) {
      if (jobs[id].token === token && jobs[id].running) count++;
    });
    // Share the provider's two-request queue and the current interaction's 30-second budget.
    if (this.provider.deadline <= Date.now()) return;
    Array.prototype.forEach.call(
      el('catalog-content').querySelectorAll('.catalog-card'),
      function (b) {
        var card = b.catalogCard;
        if (!card || card.type !== 'series' || count >= 2) return;
        var r = b.getBoundingClientRect();
        if (
          r.bottom <= area.top ||
          r.top >= area.bottom ||
          r.right <= area.left ||
          r.left >= area.right
        )
          return;
        var known = self.library.get(card.contentId),
          reference = known && known.languageReference,
          flags = P.languageBadges(card.language),
          job = jobs[card.contentId];
        if (
          (reference && Date.now() - reference.checkedAt < 600000) ||
          (!reference && (flags.dubbed || flags.subtitled)) ||
          (job && job.token === token)
        )
          return;
        if (!self.site.virtual && self.warmup.request) self.warmup.stop();
        job = { token: token, running: true };
        jobs[card.contentId] = job;
        count++;
        self.provider
          .seriesLanguage(card)
          .then(
            function (value) {
              if (token !== self.generation || screen !== self.screen || self.suspended) return;
              if (value.language && value.languageReference) {
                var updated = copy(self.library.get(card.contentId) || card);
                updated.language = value.language;
                updated.languageReference = value.languageReference;
                self.library.remember(updated);
                Array.prototype.forEach.call(
                  el('catalog-content').querySelectorAll('.catalog-card'),
                  function (current) {
                    if (current.catalogCard && current.catalogCard.contentId === card.contentId)
                      self.cardBadges(current, updated);
                  }
                );
              }
            },
            function () {
              /* No guessed badge when a series or episode cannot be checked. */
            }
          )
          .then(function () {
            job.running = false;
            if (token === self.generation && screen === self.screen && !self.suspended) {
              self.scheduleLanguages();
              self.warmup.start();
            }
          });
      }
    );
  };
  App.prototype.rail = function (title, cards, index) {
    var self = this,
      section = node('section', 'catalog-rail'),
      heading = node('div', 'rail-heading');
    heading.appendChild(node('h2', '', title));
    var s = this.screen,
      offsets = s.railOffsets || (s.railOffsets = {}),
      first = offsets[index] || 0;
    section.appendChild(heading);
    var track = node('div', 'rail-track');
    track.setAttribute('data-track', index);
    var pad = node('span', 'rail-pad');
    pad.style.width = first * 280 + 'px';
    track.appendChild(pad);
    cards.slice(first, first + 12).forEach(function (card, i) {
      track.appendChild(self.card(card, first + i, index));
    });
    pad = node('span', 'rail-pad');
    pad.style.width = Math.max(0, cards.length - first - 12) * 280 + 'px';
    track.appendChild(pad);
    section.appendChild(track);
    this.railTracks.push({ node: track, first: first, index: index });
    return section;
  };
  App.prototype.railMove = function (index, delta, exact) {
    var s = this.screen,
      items = s.rails[index].items,
      offset = s.railOffsets[index] || 0,
      target =
        exact !== undefined ? exact : Math.max(0, Math.min(items.length - 1, offset + delta));
    var first = exact === undefined ? offset + delta :
      target < offset ? target : target >= offset + 6 ? target - 5 : offset;
    first = Math.max(0, Math.min(Math.max(0, items.length - 6), first));
    s.railOffsets[index] = first;
    s.focusKey = 'rail-' + index + '-' + target;
    this.saveScroll();
    var record = this.railTracks.filter(function (value) { return value.index === index; })[0];
    if (!record || !document.contains(record.node)) {
      this.renderFocusIntent = s.focusKey;
      this.render(true);
    } else if (record.first !== first) {
      var track = record.node, head = track.firstChild, tail = track.lastChild,
        existing = {}, self = this, end = Math.min(items.length, first + 12);
      Array.prototype.slice.call(track.children).forEach(function (child) {
        var position = child.getAttribute('data-card-index');
        if (position === null) return;
        position = Number(position);
        if (position < first || position >= end || !child.catalogCard ||
            child.catalogCard.contentId !== items[position].contentId) track.removeChild(child);
        else existing[position] = child;
      });
      var cursor = head.nextSibling;
      for (var position = first; position < end; position++) {
        var cardNode = existing[position] || self.card(items[position], position, index);
        if (cardNode !== cursor) track.insertBefore(cardNode, cursor);
        cursor = cardNode.nextSibling;
      }
      head.style.width = first * 280 + 'px';
      tail.style.width = Math.max(0, items.length - first - 12) * 280 + 'px';
      record.first = first;
    }
    if (record && document.contains(record.node)) record.node.scrollLeft = first * 280;
    this.focus(s.focusKey);
  };
  App.prototype.saveScroll = function () {
    if (this.screen) this.screen.scroll = el('catalog-scroll').scrollTop;
  };
  App.prototype.renderHome = function (parent, s) {
    var self = this,
      data = s.data;
    if (root.FilmPlugins && !Object.keys(root.FilmPlugins.state.repositories).length) {
      parent.appendChild(node('h1', 'catalog-empty', tr('Henüz depo eklenmedi')));
      parent.appendChild(button(tr('Depo ekle'), 'home-add-repository', function () {
        root.FilmUpdateCoordinator.current.offer();root.FilmRepositoryDiscovery.open(self,self.panel,function(key){if(self.panel&&self.panel.settingsCategory==='updates')root.FilmUpdateCenter.render(self,key);});
      }, 'quiet-button'));
      return;
    }
    if(root.FilmPlugins&&!root.SiteRegistry.sites.length&&!Object.keys(root.FilmPlugins.state.plugins||{}).some(function(key){var entry=root.FilmPlugins.state.plugins[key];return entry.type==='site'&&!!(entry.active||entry.pending);})){var english=root.FilmI18n&&root.FilmI18n.language()==='en';parent.appendChild(node('h1','catalog-empty',english?'No plugins installed yet':'Henüz eklenti yüklenmedi'));parent.appendChild(button(english?'Install plugins':'Eklentileri yükle','home-install-plugins',function(){root.FilmUpdateCoordinator.current.install({});},'quiet-button'));return;}
    if (!data) return;
    if (!s.heroCard || root.ContentSafety && !root.ContentSafety.allow(s.heroCard))
      s.heroCard =
        [data.hero].concat(data.movies || [], data.series || []).filter(function (c) {
          return c && (!root.ContentSafety || root.ContentSafety.allow(c)) && (c.type === 'movie' || c.type === 'series');
        })[0] || null;
    var heroCard = s.heroCard;
    var recommend = this.experience.canRecommend() && this.experience.recommendButton();
    if (heroCard) {
      var hero = node('section', 'catalog-hero');
      hero.appendChild(this.art(heroCard, 'hero-art'));
      var content = node('div', 'hero-content');
      content.appendChild(node('span', 'eyebrow', 'BUGÜNÜN VİTRİNİ'));
      content.appendChild(node('h1', '', heroCard.title, true));
      content.appendChild(
        node(
          'p',
          '',
          [heroCard.year, heroCard.language, heroCard.imdb ? 'IMDb ' + heroCard.imdb : '']
            .filter(Boolean)
            .join(' · ')
        )
      );
      content.appendChild(
        button(
          '▶  İncele',
          'hero-detail',
          function () {
            self.openDetail(heroCard);
          },
          'gold-button'
        )
      );
      if (recommend) content.appendChild(recommend);
      hero.appendChild(content);
      parent.appendChild(hero);
    } else if (recommend) parent.appendChild(recommend);
    s.rails = [];
    var resume = this.library.continueWatching(this.watchEntries());
    if (resume.length) s.rails.push({ kind: 'continue', title: 'İzlemeye devam et', items: resume });
    var followed = this.series.following();
    if (followed.length) s.rails.push({ kind: 'following', title: 'Takip ettiğim diziler', items: followed });
    if (!this.site.contentTypes || this.site.contentTypes.indexOf('movie') >= 0)
      s.rails.push({ kind: 'movies', title: this.site.ui.movieRail, items: (data.movies || []).filter(function(c){return root.CatalogSections.matches(c,'movies',self.hub);}) });
    if (!this.site.contentTypes || this.site.contentTypes.indexOf('series') >= 0)
      s.rails.push({ kind: 'series', title: this.site.ui.seriesRail, items: (data.series || []).filter(function(c){return root.CatalogSections.matches(c,'series',self.hub);}) });
    if (data.collections && data.collections.length)
      s.rails.push({ kind: 'collections', title: 'Koleksiyonlar', items: data.collections });
    if (this.experience.settings) s.rails = this.experience.settings.filterRails(s.rails);
    s.rails = s.rails.filter(function (row) {
      if (root.ContentSafety) row.items = root.ContentSafety.filter(row.items);
      return row.items.length;
    });
    s.rails.forEach(function (row, i) {
      var rail = self.rail(row.title, row.items, i);
      rail.setAttribute('data-rail-kind', row.kind);
      parent.appendChild(rail);
    });
    parent.appendChild(
      button(
        'Kataloğu yenile',
        'home-refresh',
        function () {
          self.loadHome(true);
        },
        'quiet-button'
      )
    );
  };
  App.prototype.gridItems = function () {
    var s = this.screen;
    var items = root.ContentSafety ? root.ContentSafety.filter(s.items) : s.items;
    return s.kind === 'search' && s.tab !== 'all'
      ? items.filter(function (c) {
          return c.type === s.tab;
        })
      : items;
  };
  App.prototype.renderGrid = function (parent, s) {
    var self = this,
      items = this.gridItems(),
      rows = Math.ceil(items.length / COLS),
      start = Math.min(s.startRow || 0, Math.max(0, rows - 1)),
      end = Math.min(rows, start + 10);
    var grid = node('div', 'catalog-grid');
    grid.setAttribute('data-grid', '1');
    var spacer = node('div', 'grid-spacer');
    spacer.style.height = start * ROW_HEIGHT + 'px';
    grid.appendChild(spacer);
    for (var row = start; row < end; row++) {
      var line = node('div', 'catalog-grid-row');
      items.slice(row * COLS, (row + 1) * COLS).forEach(function (card, column) {
        line.appendChild(self.card(card, row * COLS + column));
      });
      grid.appendChild(line);
    }
    spacer = node('div', 'grid-spacer');
    spacer.style.height = (rows - end) * ROW_HEIGHT + 'px';
    grid.appendChild(spacer);
    parent.appendChild(grid);
    if (!items.length && !s.loading && !s.error)
      parent.appendChild(
        node(
          'div',
          'catalog-empty',
          s.sectionUnsupported
            ? tr(s.section === 'live' ? 'Canlı yayın sağlayan bir eklenti ekleyin veya etkinleştirin.' : 'Etkin siteler bu kategori için ayrı bir liste sunmuyor.')
            : s.kind === 'following'
            ? 'Takip ettiğiniz dizi yok. Dizi detayından Yeni bölümleri takip et’i seçin.'
            : s.kind === 'watchlist'
              ? 'Listeniz henüz boş. Film veya dizi detayından Listeme ekle’yi seçin.'
              : 'Sonuç bulunamadı. Aramayı veya filtreleri değiştirebilirsiniz.'
        )
      );
    if (s.next)
      parent.appendChild(
        button(
          s.loading || s.loadingMore ? 'Yükleniyor…' : 'Daha fazla',
          'load-more',
          function () {
            if (!s.loading && !s.loadingMore) self.loadList(true);
          },
          'load-more-button'
        )
      );
    else if (items.length && !s.loading)
      parent.appendChild(
        node('p', 'list-end', 'Listenin sonundasınız · ' + items.length + ' içerik')
      );
  };
  App.prototype.renderDetail = function (parent, s) {
    var self = this,
      d = s.detail;
    parent.appendChild(
      button(
        '‹ Geri',
        'detail-back',
        function () {
          self.back();
        },
        'quiet-button'
      )
    );
    if (!d) return;
    var layout = node('section', 'catalog-detail'),
      art = this.art(d, 'detail-art'),
      body = node('div', 'detail-copy');
    layout.appendChild(art);
    body.appendChild(node('span', 'eyebrow', d.type === 'series' ? 'DİZİ' : 'FİLM'));
    body.appendChild(node('h1', '', d.title, true));
    if (d.originalTitle && d.originalTitle !== d.title)
      body.appendChild(node('p', 'original-title', d.originalTitle));
    var meta = [d.year, d.duration, d.imdb ? 'IMDb ' + d.imdb : '', d.language].filter(Boolean);
    if (meta.length) body.appendChild(node('p', 'detail-meta', meta.join(' · ')));
    if (d.genres.length) body.appendChild(node('p', 'detail-genres', d.genres.join(' / ')));
    if (d.description) body.appendChild(node('p', 'detail-description', d.description));
    if (d.cast.length)
      body.appendChild(node('p', 'detail-cast', tr('Oyuncular: ') + d.cast.join(', '), true));
    var entries = this.watchEntries(),
      states = Object.create(null);
    entries.forEach(function (entry) {
      states[entry.contentId] = entry;
    });
    var actions = node('div', 'detail-actions'),
      saved = this.app.store.get(d.contentId),
      selected = this.selectedEpisode(d),
      resume = d.type === 'series' ? this.library.resumeEpisode(d, entries) : null;
    var play = button(
      d.type === 'series'
        ? selected
          ? '▶  İzle · ' + selected.episode.season + '×' + selected.episode.number
          : resume
            ? '▶  Devam et · ' + resume.episode.season + '×' + resume.episode.number
            : '↻  Baştan izle'
        : saved && saved.position >= 5 && !saved.completed
          ? '▶  Devam et'
          : '▶  İzle',
      'detail-play',
      function () {
        self.play();
      },
      'gold-button'
    );
    if (d.type === 'series' && !d.episodes.length) {
      play.disabled = true;
      play.textContent = tr('Bölüm bağlantısı bulunamadı');
    }
    actions.appendChild(play);
    if (d.playbackUnavailableReason) {
      play.disabled = true;
      play.textContent = tr('Oynatma henüz hazır değil');
      body.appendChild(node('p', 'catalog-note', d.playbackUnavailableReason));
    }
    actions.appendChild(
      button(
        this.library.has(d.contentId) ? '✓  Listemden çıkar' : '+  Listeme ekle',
        'detail-favorite',
        function () {
          if (self.library.toggle(d)) {
            self.save();
            self.render(true);
          }
        },
        'quiet-button'
      )
    );
    if (d.type === 'series') {
      var state = this.series.get(d.contentId),
        following = state && state.follow;
      actions.appendChild(
        button(
          following ? '✓  Bölüm takibi açık' : '+  Yeni bölümleri takip et',
          'series-follow',
          function () {
            if (self.series.follow(d, !following)) {
              self.save();
              self.render(true);
              self.focus('series-follow');
            }
          },
          'quiet-button'
        )
      );
      actions.appendChild(
        button(
          'Bölümleri yenile',
          'series-refresh',
          function () {
            self.retry();
          },
          'quiet-button'
        )
      );
      actions.appendChild(
        button(
          'Diziyi sıfırla',
          'series-reset',
          function () {
            self.save();
            self.panel = { kind: 'reset-series', returnKey: 'series-reset' };
            self.renderPanel('panel-cancel');
          },
          'quiet-button'
        )
      );
      if (following && state.pending.length)
        actions.appendChild(
          button(
            'Yeni işaretlerini temizle (' + state.pending.length + ')',
            'series-acknowledge',
            function () {
              self.series.acknowledge(d);
              self.save();
              self.render(true);
              self.focus('series-follow');
            },
            'quiet-button'
          )
        );
      var count = d.episodes.filter(function (e) {
        return states[e.contentId] && states[e.contentId].completed;
      }).length;
      body.appendChild(
        node(
          'p',
          'series-summary',
          count +
            '/' +
            d.episodes.length +
            ' bölüm izlendi' +
            (following ? ' · ' + state.pending.length + ' yeni bölüm' : '')
        )
      );
      if (following)
        body.appendChild(
          node(
            'p',
            'catalog-note',
            state.checkedAt
              ? 'Son bölüm kontrolü: ' + new Date(state.checkedAt).toLocaleString('tr-TR')
              : 'Canlı bölüm kontrolü bekliyor. Bölümleri yenile ile kontrol edin.'
          )
        );
    }
    body.appendChild(actions);
    layout.appendChild(body);
    parent.appendChild(layout);
    if (d.type !== 'series' || !d.episodes.length) return;
    var seasons = node('div', 'season-tabs');
    seasons.appendChild(node('h2', '', 'Bölümler'));
    d.seasons.forEach(function (season) {
      seasons.appendChild(
        button(
          season + '. Sezon',
          'season-' + season,
          function () {
            self.saveScroll();
            s.season = season;
            s.episodeStart = 0;
            self.library.season(d.contentId, season);
            self.render(true);
            self.focus('season-' + season);
          },
          season === s.season ? 'tab selected' : 'tab'
        )
      );
    });
    parent.appendChild(seasons);
    var episodes = d.episodes.filter(function (e) {
        return e.episode.season === s.season;
      }),
      epStart = s.episodeStart || 0,
      list = node('div', 'episode-list');
    if (epStart)
      list.appendChild(
        button(
          '↑ Önceki bölümler',
          'episodes-before',
          function () {
            s.episodeStart = Math.max(0, epStart - 24);
            self.render(true);
            self.focus('episode-' + s.episodeStart);
          },
          'quiet-button'
        )
      );
    var tracking = this.series.get(d.contentId);
    episodes.slice(epStart, epStart + 24).forEach(function (episode, i) {
      var savedEntry = states[episode.contentId],
        label = episode.episode.season + (root.FilmI18n && root.FilmI18n.language() === 'en' ? '. Season · ' : '. Sezon · ') + episode.episode.number + (root.FilmI18n && root.FilmI18n.language() === 'en' ? '. Episode' : '. Bölüm');
      if (episode.providerCount > 0) label += '  · ' + tr('Siteler') + ': ' + episode.providerCount;
      if (savedEntry && savedEntry.completed) label += '  ' + tr('✓ İzlendi');
      else if (savedEntry && savedEntry.position >= 5)
        label +=
          '  · ' +
          tr('Yarım kaldı') +
          ' · ' +
          root.PlayerCore.format(savedEntry.position) +
          ' / ' +
          root.PlayerCore.format(savedEntry.duration);
      if (tracking && tracking.pending.indexOf(episode.canonicalId || episode.contentId) >= 0)
        label += '  · ' + tr('YENİ');
      var group = node('div', 'episode-entry'),
        b = button(
          label,
          'episode-' + (epStart + i),
          function () {
            self.play(episode);
          },
          'episode-button'
        );
      b.setAttribute('data-episode-index', epStart + i);
      group.appendChild(b);
      group.appendChild(
        button(
          '⋯ Bölüm seçenekleri',
          'episode-options-' + (epStart + i),
          function () {
            self.episodeOptions(episode, 'episode-options-' + (epStart + i));
          },
          'episode-options'
        )
      );
      list.appendChild(group);
    });
    if (epStart + 24 < episodes.length)
      list.appendChild(
        button(
          '↓ Sonraki bölümler',
          'episodes-after',
          function () {
            s.episodeStart = epStart + 24;
            self.render(true);
            self.focus('episode-' + s.episodeStart);
          },
          'quiet-button'
        )
      );
    parent.appendChild(list);
  };
  App.prototype.render = function (restore) {
    var s = this.screen;
    if (!s || this.suspended) return;
    if (this.app.liveUI && s.section === 'live') {
      Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (n) { n.className = n.getAttribute('data-nav') === 'live' ? 'nav-tab active' : 'nav-tab'; });
      this.app.liveUI.render(el('catalog-content'), s);
      return;
    }
    el('catalog-content').classList.remove('fm-live-content');
    if (s.kind === 'watchlist') s.items = this.library.favorites();
    if (s.kind === 'following') s.items = this.series.following();
    var scroll = restore ? s.scroll || 0 : 0,
      destination = el('catalog-content'),
      incremental = this.catalogDrawScreen === s && ['home', 'list', 'search'].indexOf(s.kind) >= 0,
      parent = incremental ? node('div') : destination,
      oldImages = destination.querySelectorAll('img'),
      focused = incremental && destination.contains(document.activeElement) ? document.activeElement : null,
      focusKey = focused && focused.getAttribute('data-focus');
    if (!incremental) parent.textContent = '';
    else {
      var status = destination.querySelector('.unified-status');
      if (status && this.site.virtual) {
        var keepStatus = status.cloneNode(true);
        keepStatus.setAttribute('data-preserve-status', 'true');
        parent.appendChild(keepStatus);
      }
    }
    this.railTracks = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (n) {
      var kind = n.getAttribute('data-nav'),
        current =
          s.kind === 'home'
            ? 'home'
            : s.kind === 'watchlist'
              ? 'watchlist'
              : s.section
                ? s.section
                : s.kind === 'list'
                  ? s.type === 'series'
                    ? 'series'
                    : 'movies'
                  : '';
      n.className = kind === current ? 'nav-tab active' : 'nav-tab';
    });
    if (s.kind === 'home') this.renderHome(parent, s);
    else if (s.kind === 'detail') this.renderDetail(parent, s);
    else if (s.kind === 'recommendations') this.experience.renderRecommendations(parent, s);
    else if (s.kind !== 'lab') {
      var heading = node('div', 'catalog-list-heading');
      heading.appendChild(node('h1', '', s.title));
      if (s.kind === 'list')
        heading.appendChild(
          button('☷  Filtreler', 'filters', this.openFilters.bind(this), 'quiet-button')
        );
      if (
        s.kind === 'list' &&
        s.type === 'movie' &&
        !s.query.section &&
        s.query.kind !== 'discover' &&
        this.experience.canRecommend()
      )
        heading.appendChild(this.experience.recommendButton());
      parent.appendChild(heading);
      if (s.kind === 'following') {
        var refresh = button(
          s.checking ? 'Kontrol ediliyor…' : 'Şimdi kontrol et',
          'following-refresh',
          this.checkFollowing.bind(this),
          'quiet-button'
        );
        refresh.setAttribute('aria-busy', s.checking ? 'true' : 'false');
        heading.appendChild(refresh);
        parent.appendChild(
          node(
            'p',
            'catalog-note',
            s.checkNote || 'Kontrol TV’de yapılır. Uygulama kapalıyken bildirim gönderilmez.'
          )
        );
      }
      if (s.kind === 'search') {
        var tabs = node('div', 'catalog-tabs'),
          self = this;
        [
          ['all', 'Tümü'],
          ['movie', 'Filmler'],
          ['series', 'Diziler'],
          ['collection', 'Koleksiyonlar']
        ].forEach(function (pair) {
          var count = s.items.filter(function (x) {
            return pair[0] === 'all' || (x.type === pair[0] && x.identityState !== 'pending');
          }).length;
          tabs.appendChild(
            button(
              pair[1] +
                ' (' +
                (s.loading || (s.unifiedProgress && s.unifiedProgress.running) ? 'şimdilik ' : '') +
                count +
                ')',
              'search-tab-' + pair[0],
              function () {
                self.save();
                s.tab = pair[0];
                s.startRow = 0;
                s.scroll = 0;
                s.focusKey = 'search-tab-' + pair[0];
                self.render(true);
              },
              s.tab === pair[0] ? 'tab selected' : 'tab'
            )
          );
        });
        parent.appendChild(tabs);
      }
      if (s.kind === 'search' && s.searchNotice)
        parent.appendChild(node('p', 'catalog-note', s.searchNotice));
      if (s.kind === 'search' && s.searchWarning && s.errorReport && root.FilmErrorReporter)
        parent.appendChild(root.FilmErrorReporter.button(s.errorReport, 'catalog-report-error'));
      if (s.kind === 'list') this.renderCollections(parent, s);
      this.renderGrid(parent, s);
    }
    if (s.kind === 'detail') {
      this.experience.enhanceDetail(parent, s);
      var sites = parent.querySelector('.detail-providers');
      if (sites) this.experience.providers(sites, s);
    }
    if (s.loading && s.kind !== 'recommendations')
      parent.appendChild(
        node(
          'div',
          'catalog-loading',
          s.kind === 'detail' ? 'İçerik bilgileri alınıyor…' : 'Katalog yükleniyor…'
        )
      );
    if (s.error) {
      var box = node('section', 'catalog-error'),
        blocked = /403|429|erisim engeli|erişim engeli|Dogrulama/.test(s.error);
      box.setAttribute('data-state', s.errorKind || (blocked ? 'blocked' : 'network-error'));
      box.appendChild(
        node(
          'h2',
          '',
          s.pauseSiteId
            ? (root.FilmI18n && root.FilmI18n.language() === 'en' ? 'Site temporarily paused' : 'Site geçici olarak bekletiliyor')
            : s.errorKind === 'provider-error'
            ? 'Site bileşeni kullanılamıyor'
            : blocked
              ? 'Siteye erişim engellendi'
              : 'Bağlantı kurulamadı'
        )
      );
      box.appendChild(
        node(
          'p',
          '',
          s.pauseSiteId
            ? root.CatalogSiteAvailability.message(s.pauseSiteId)
            : s.errorKind === 'provider-error'
            ? 'Başka bir siteyi seçebilir veya yeniden deneyebilirsiniz.'
            : blocked
              ? 'Site isteği reddetti. Biraz sonra Yenile ile tekrar deneyin.'
              : 'İnternet bağlantısını kontrol edip yeniden deneyin.'
        )
      );
      if (root.FilmErrorReporter) { if (!s.errorReport) s.errorReport = root.FilmErrorReporter.catalog(this, s, { message: s.error }); if (s.errorReport) box.appendChild(root.FilmErrorReporter.button(s.errorReport, 'catalog-report-error')); }
      box.appendChild(button(s.pauseSiteId ? (root.FilmI18n && root.FilmI18n.language() === 'en' ? 'Retry now' : 'Şimdi tekrar dene') : 'Yenile', 'catalog-retry', this.retry.bind(this), 'gold-button'));
      box.appendChild(button('Geri', 'catalog-error-back', this.back.bind(this), 'quiet-button'));
      parent.appendChild(box);
    }
    var staleAt = s.staleAt || (s.data && s.data.staleAt);
    if (staleAt) {
      var stale = node(
        'div',
        'catalog-stale',
        'Son yenileme başarısız · Eski kayıt: ' + new Date(staleAt).toLocaleString('tr-TR') + ' '
      );
      stale.appendChild(
        button('Yenile', 'catalog-stale-refresh', this.retry.bind(this), 'quiet-button')
      );
      parent.insertBefore(stale, parent.firstChild);
    }
    if (incremental) drawChildren(destination, parent);
    this.catalogDrawScreen = s;
    this.railTracks.forEach(function (record) {
      record.node = destination.querySelector('[data-track="' + record.index + '"]') || record.node;
    });
    if (focused && document.activeElement !== focused && focusKey) {
      var replacement = document.contains(focused) ? focused : this.findFocus(focusKey);
      if (replacement) replacement.focus();
    }
    this.images.releaseDetached(oldImages);
    el('catalog-scroll').scrollTop = scroll;
    this.railTracks.forEach(function (track) {
      track.node.scrollLeft = (s.railOffsets[track.index] || 0) * 280;
    });
    this.images.visible(el('catalog-scroll'));
    this.scheduleLanguages();
  };
  App.prototype.renderCollections = function (parent, s) {
    if(root.CatalogSections.special(s.section))return;
    var self = this,
      tabs = node('div', 'catalog-tabs'),
      selected = s.collection || 'new';
    [
      ['new', 'Yeni eklenenler'],
      ['recommended', this.site.ui.recommended],
      ['rated', this.site.ui.rated || 'Yüksek puanlılar'],
      ['liked', this.site.ui.liked]
    ].forEach(function (pair) {
      var keys =
        typeof self.site.collectionKeys === 'function'
          ? self.site.collectionKeys(s.type)
          : self.site.collectionKeys;
      if (keys && keys.indexOf(pair[0]) < 0) return;
      tabs.appendChild(
        button(
          pair[1],
          'collection-' + pair[0],
          function () {
            s.collection = pair[0];
            s.filters = {};
            s.query = { type: s.type };
            s.focusKey = 'collection-' + pair[0];
            s.query = self.site.collectionQuery(s.type, pair[0], self.provider.links);
            self.loadList(false);
          },
          selected === pair[0] && !s.query.filters ? 'tab selected' : 'tab'
        )
      );
    });
    parent.appendChild(tabs);
    var f = s.query.filters || {},
      labels = [],
      options = this.provider.filterOptions || {};
    function optionLabel(key, value) {
      var item = (options[key] || []).filter(function (o) {
        return o.value === value;
      })[0];
      return item ? item.label : value;
    }
    if (f.genre) labels.push(optionLabel('genres', f.genre));
    if (f.year) labels.push(optionLabel('years', f.year));
    if (f.language) labels.push(optionLabel('lang', f.language));
    if (f.imdb) labels.push('IMDb ' + optionLabel('imdb', f.imdb));
    if (labels.length)
      parent.appendChild(
        node('p', 'filter-summary', this.site.ui.filterSummary + ' · ' + labels.join(' / '))
      );
  };
  App.prototype.onScroll = function () {
    if (this.suspended) return;
    var s = this.screen;
    if (!s) return;
    s.scroll = el('catalog-scroll').scrollTop;
    if (
      s.kind === 'list' ||
      s.kind === 'search' ||
      s.kind === 'watchlist' ||
      s.kind === 'following' ||
      s.kind === 'history'
    ) {
      var row = Math.max(0, Math.floor((s.scroll - 160) / ROW_HEIGHT));
      if (row < (s.startRow || 0) || row >= (s.startRow || 0) + 7) {
        s.startRow = Math.max(0, row - 2);
        this.render(true);
      }
    }
    this.images.visible(el('catalog-scroll'));
    this.scheduleLanguages(true);
  };
  App.prototype.openFilters = function () {
    if(root.CatalogSections.special(this.screen.section)){this.save();this.panel={kind:'catalog-local-filter',returnKey:'filters'};this.renderPanel();return;}
    var self = this,
      s = this.screen;
    this.save();
    var token = this.begin(), pendingPanel = { kind: 'loading', returnKey: 'filters' };
    this.panel = pendingPanel;
    this.renderPanel();
    this.provider.options().then(
      function (options) {
        if (token !== self.generation || self.screen !== s || self.panel !== pendingPanel) return;
        options = copy(options);
        options.imdb = (options.imdb || []).filter(function (option) {
          return /^\d+-10$/.test(option.value);
        });
        self.panel = {
          kind: 'filters',
          options: options,
          values: {
            type: s.type === 'series' ? '2' : '1',
            genres: (s.query.filters || {}).genre || '',
            years: (s.query.filters || {}).year || '',
            lang: (s.query.filters || {}).language || '',
            imdb: (s.query.filters || {}).imdb || '',
            order: s.query.order || ''
          },
          returnKey: 'filters'
        };
        self.renderPanel();
      },
      function (e) {
        if (token !== self.generation || self.panel !== pendingPanel) return;
        self.panel = { kind: 'filter-error', message: e.message, returnKey: 'filters' };
        self.renderPanel();
      }
    );
  };
  App.prototype.closePanel = function (restore) {
    if (restore && this.panel && this.panel.kind === 'donation' && this.panel.supportParent) {
      var supportPanel = this.panel; this.panel = supportPanel.supportParent; this.renderPanel(supportPanel.supportReturnKey); return;
    }
    if(root.FilmUpdateCenter)root.FilmUpdateCenter.dispose(this.panel);
    if (restore && root.CatalogManagementPanel && root.CatalogManagementPanel.back(this)) return;
    if (this.panel && /^(active-sites|site-management|update-center)$/.test(this.panel.kind) && this.app.siteManagement) this.app.siteManagement.cancel();
    if (!this.panel) return;
    if((this.panel.kind==='update-center'||this.panel.kind==='tools'&&this.panel.settingsCategory==='updates')&&root.FilmRepositoryDiscovery)root.FilmRepositoryDiscovery.cancel(this.panel);
    var settings = this.experience.settings;
    if (settings && settings.beforeClose(restore)) return;
    if(this.panel.kind==='plugins'&&root.FilmPlugins.search)root.FilmPlugins.search.cancel();
    var key = this.panel.returnKey, repositoriesChanged = this.panel.kind === 'plugins';
    this.panel = null;
    el('catalog-modal').style.display = 'none';
    if(root.FilmUpdateCenter)root.FilmUpdateCenter.clear(el('catalog-modal-card'));else el('catalog-modal-card').textContent = '';
    if (repositoriesChanged && this.screen && this.screen.kind === 'home') this.render(true);
    if (restore) this.focus(key || 'search-activate');
    if (settings) settings.afterClose();
    this.warmup.start();
  };
  App.prototype.cycleFilter = function (key, delta) {
    var p = this.panel,
      options = (
        key === 'type' ? [] : [{ value: '', label: key === 'order' ? 'Varsayılan' : 'Tümü' }]
      ).concat(p.options[key] || []),
      current = -1;
    options.some(function (x, i) {
      if (x.value === p.values[key]) {
        current = i;
        return true;
      }
      return false;
    });
    p.values[key] = options[(current + delta + options.length) % options.length].value;
    this.renderPanel('filter-' + key);
  };
  App.prototype.renderPanel = function (focusKey) {
    if (this.panel) this.warmup.stop();
    if(root.FilmUpdateCenter&&root.FilmUpdateCenter.route(this))return;
    if(this.panel&&this.panel.wizard&&root.FilmSetupWizard){root.FilmSetupWizard.attach(this.app);return;}
    document.getElementById('catalog-modal-card').classList.remove('fm-setup-discovery');
    document.getElementById('catalog-modal-card').classList.remove('fm-donation-dialog');
    if(!this.panel||this.panel.kind!=='update-center')document.getElementById('catalog-modal').classList.remove('fm-update-center');
    if (this.experience.renderPanel(focusKey)) return;
    var self = this,
      p = this.panel,
      host = el('catalog-modal'),
      box = el('catalog-modal-card');
    if (!p) return;
    host.setAttribute('data-panel-kind', p.kind);
    host.style.display = 'block';
    if(root.FilmUpdateCenter)root.FilmUpdateCenter.clear(box);else box.textContent = '';
    box.classList.remove('fm-donation-dialog');
    if(p.kind==='donation'&&root.FilmSupport){root.FilmSupport.draw(this,box);return;}
    if(p.kind==='exit'&&root.FilmSupport)box.appendChild(root.FilmSupport.block(true));
    box.appendChild(
      node(
        'h2',
        '',
        p.kind === 'plugins'
          ? tr(p.onboarding ? 'Depolar' : 'Eklentiler ve depolar')
          : p.kind === 'updates'
            ? tr('Güncellemeler')
          : p.kind === 'exit'
          ? 'Uygulamadan çıkılsın mı?'
          : p.kind === 'about'
            ? 'Hakkında'
            : p.kind === 'support'
              ? 'Oynatma desteği'
              : p.kind === 'episode-state'
                ? 'Bölüm seçenekleri'
                : p.kind === 'reset-series'
                  ? 'Dizinin izleme kayıtları sıfırlansın mı?'
                  : 'Katalog filtreleri'
      )
    );
    if (p.kind === 'plugins') {
      root.FilmPluginPanel.draw(self, box, p);
    } else if (p.kind === 'updates') {
      root.FilmUpdatePanel.draw(self, box, p);
    } else if (p.kind === 'filters') {
      box.appendChild(node('p', 'catalog-note', this.site.ui.filterHint));
      var fields = [
        ['type', 'İçerik'],
        ['genres', 'Tür'],
        ['years', 'Yıl'],
        ['lang', 'Dil'],
        ['imdb', 'IMDb alt sınırı'],
        ['order', 'Sıralama']
      ];
      fields.forEach(function (field) {
        if (
          self.site
            .filterFields(self.screen.type, { filters: { genre: p.values.genres } })
            .indexOf(field[0]) < 0
        )
          return;
        var selected = (p.options[field[0]] || []).filter(function (o) {
          return o.value === p.values[field[0]];
        })[0];
        var b = button(
          tr(field[1]) +
            '   ‹  ' +
            tr(selected ? selected.label : field[0] === 'order' ? 'Varsayılan' : 'Tümü') +
            '  ›',
          'filter-' + field[0],
          function () {
            self.cycleFilter(field[0], 1);
          },
          'filter-field'
        );
        b.setAttribute('data-filter-field', field[0]);
        box.appendChild(b);
      });
      box.appendChild(
        button(
          'Uygula',
          'filter-apply',
          function () {
            var values = p.values,
              s = self.screen;
            s.type = values.type === '2' ? 'series' : 'movie';
            if(!root.CatalogSections.special(s.section))s.title = s.type === 'series' ? 'Diziler' : 'Filmler';
            s.query = {
              kind: 'discover',
              section: root.CatalogSections.special(s.section)?s.section:'',
              type: root.CatalogSections.special(s.section)?null:s.type,
              order: values.order || self.site.ui.defaultOrder,
              filters: {
                genre: values.genres,
                year: values.years,
                language: values.lang,
                imdb: values.imdb
              }
            };
            s.filters = copy(s.query.filters);
            s.focusKey = 'filters';
            self.closePanel(false);
            self.loadList(false);
          },
          'gold-button'
        )
      );
      box.appendChild(
        button(
          'Sıfırla',
          'filter-reset',
          function () {
            Object.keys(p.values).forEach(function (key) {
              if (key !== 'type') p.values[key] = '';
            });
            self.renderPanel('filter-reset');
          },
          'quiet-button'
        )
      );
    } else if (p.kind === 'exit')
      box.appendChild(
        button(
          'Çık',
          'exit-confirm',
          function () {
            try {
              root.tizen.application.getCurrentApplication().exit();
            } catch (ignore) {
              self.closePanel(true);
              self.app.view.toast('Çıkış işlemi TV uygulamasında kullanılabilir.');
            }
          },
          'quiet-button'
        )
      );
    else if (p.kind === 'loading')
      box.appendChild(node('p', '', 'Sitenin filtre seçenekleri alınıyor…'));
    else if (p.kind === 'filter-error') {
      box.appendChild(
        node(
          'p',
          '',
          /403|429|erisim engeli/.test(p.message)
            ? 'Site filtrelere erişimi engelledi.'
            : 'Filtre seçenekleri alınamadı.'
        )
      );
      box.appendChild(
        button(
          'Yenile',
          'filter-retry',
          function () {
            self.openFilters();
          },
          'gold-button'
        )
      );
    } else if (p.kind === 'episode-state') {
      var savedEpisode = this.watchEntries().filter(function (e) {
          return e.contentId === p.episode.contentId;
        })[0],
        watched = savedEpisode && savedEpisode.completed;
      box.appendChild(node('p', '', p.episode.title, true));
      if (p.episode.episodeIdentity) {
        var englishEpisode = root.FilmI18n && root.FilmI18n.language() === 'en',
          originalLabels = (p.episode.variants || [p.episode]).slice(0, 16).map(function (v) {
            var source = root.SiteRegistry.get(v.providerId), raw = v.rawEpisode || v.episode;
            return (source ? source.name : v.providerId) + ': ' + (raw ? raw.season + '×' + raw.number : v.title);
          });
        box.appendChild(node('p', 'catalog-note',
          (p.episode.episodeIdentity.binding === 'estimated' ? (englishEpisode ? 'Estimated numbering. ' : 'Tahmini numaralandırma. ') : '') + originalLabels.join(' · '), true));
      }
      box.appendChild(
        button(
          '▶ Bölümü oynat',
          'episode-action-play',
          function () {
            self.closePanel(false);
            self.play(p.episode);
          },
          'filter-field'
        )
      );
      box.appendChild(
        button(
          watched ? 'İzlenmedi olarak işaretle' : 'İzlendi olarak işaretle',
          'episode-action-mark',
          function () {
            self.setEpisodeWatched(p.episode, !watched);
          },
          'filter-field'
        )
      );
      box.appendChild(
        node(
          'p',
          'catalog-note',
          'İzlenmedi seçimi bu bölümün devam konumunu sıfırlar. Ses/altyazı tercihleri ve yer imleri korunur.'
        )
      );
    } else if (p.kind === 'reset-series') {
      box.appendChild(node('p', '', this.screen.detail.title, true));
      box.appendChild(
        node(
          'p',
          'catalog-note',
          'Yalnız bu dizinin izleme konumları, izlendi işaretleri ve yer imleri silinir. Listem, bölüm takibi, sezon ve ses/altyazı tercihleri korunur.'
        )
      );
      box.appendChild(
        button(
          'Diziyi sıfırla',
          'series-reset-confirm',
          function () {
            self.resetSeries();
          },
          'quiet-button'
        )
      );
    } else if (p.kind === 'about') {
      if(root.FilmSupport)box.appendChild(button(root.FilmI18n&&root.FilmI18n.language()==='en'?'Support Film Merkezi':'Film Merkezi’ne destek ol','about-donation',function(){root.FilmSupport.open(self,'about-donation');},'filter-field'));
      box.appendChild(node('p', 'about-name', 'Film Merkezi · ' + root.AppInfo.version));
      if (root.FilmMetadataCredits) {
        var tmdbLogo = document.createElement('img');
        tmdbLogo.src = root.FilmMetadataCredits.logo; tmdbLogo.alt = 'TMDB';
        tmdbLogo.width = 150; tmdbLogo.height = 22;
        box.appendChild(tmdbLogo);
        box.appendChild(node('p', 'catalog-note', root.FilmMetadataCredits.notice));
      }
      box.appendChild(
        button(
          'Kullanım bilgilendirmesi',
          'about-usage',
          function () {
            root.FilmLegal.review();
          },
          'filter-field'
        )
      );
      box.appendChild(
        button(
          'Teşekkürler ve lisanslar',
          'about-licenses',
          function () {
            root.FilmLegal.showCredits();
          },
          'filter-field'
        )
      );
      box.appendChild(
        node(
          'p',
          'catalog-note',
          'Katkıda bulunan geliştiricilere teşekkürler. Kısa lisans bilgileri ve tam bildirimler Teşekkürler ve lisanslar bölümündedir.'
        )
      );
    } else if (p.kind === 'support') {
      root.AppInfo.support(this.app.controller).forEach(function (row, index) {
        var b = button(
          row.title,
          'support-' + index,
          function () {
            self.app.view.toast(row.detail);
          },
          'filter-field'
        );
        b.appendChild(node('small', 'support-description', row.detail));
        box.appendChild(b);
      });
    } else if (p.kind === 'clear-history') {
      box.appendChild(
        node(
          'p',
          '',
          'İzleme konumları ve yer imleri silinsin mi? Listem ve oynatıcı tercihleri korunur.'
        )
      );
      box.appendChild(
        button(
          'Geçmişi sil',
          'history-confirm',
          function () {
            self.app.store.clearMany(
              self.watchEntries().map(function (entry) {
                return entry.contentId;
              })
            );
            self.closePanel(true);
            self.render(true);
            self.app.view.toast('İzleme geçmişi temizlendi.');
          },
          'quiet-button'
        )
      );
    }
    box.appendChild(
      button(
        p.kind === 'exit'
          ? 'Kal'
          : p.kind === 'plugins'
            ? 'Geri'
          : ['about', 'support'].indexOf(p.kind) >= 0
            ? 'Kapat'
            : 'Vazgeç',
        'panel-cancel',
        function () {
          if (p.kind === 'plugins' && root.FilmPluginPanel.key(self, { keyCode: 10009, preventDefault: function () {} })) return;
          self.closePanel(true);
        },
        'quiet-button'
      )
    );
    this.focus(focusKey || (p.kind === 'exit' ? 'panel-cancel' : this.visibleButtons(box)[0]));
  };
  App.prototype.openTools = function () {
    if (this.app.liveUI && this.app.liveUI.preview) this.app.controller.stop('user');
    this.hideKeyboard(false);
    this.save();
    this.panel = { kind: 'tools', returnKey: 'catalog-tools' };
    this.renderPanel();
  };
  App.prototype.move = function (code) {
    if(root.CatalogToolbar&&root.CatalogToolbar.move(this,code))return;
    if (!this.panel) return;
    var active = document.activeElement;
    var buttons = this.visibleButtons(this.panel ? el('catalog-modal-card') : null),
      a = active.getBoundingClientRect(),
      centerX = (a.left + a.right) / 2,
      centerY = (a.top + a.bottom) / 2,
      best = null,
      distance = Infinity;
    buttons.forEach(function (b) {
      if (b === active) return;
      var r = b.getBoundingClientRect(),
        x = (r.left + r.right) / 2 - centerX,
        y = (r.top + r.bottom) / 2 - centerY;
      if (
        (code === 37 && x >= -2) ||
        (code === 39 && x <= 2) ||
        (code === 38 && y >= -2) ||
        (code === 40 && y <= 2)
      )
        return;
      var horizontal = code === 37 || code === 39,
        primary = horizontal ? Math.abs(x) : Math.abs(y),
        secondary = horizontal ? Math.abs(y) : Math.abs(x),
        score = primary + secondary * 3;
      if (score < distance) {
        distance = score;
        best = b;
      }
    });
    if (best) this.focus(best);
  };
  App.prototype.key = function (event) {
    if (root.FilmLiveUI && root.FilmLiveUI.key(event)) return;
    if (event.defaultPrevented || this.app.controller.content) return;
    if (this.hub && this.hub.identityRebuilding) { event.preventDefault(); return; }
    if (root.FilmRepositoryDiscovery && root.FilmRepositoryDiscovery.key(this, event)) return;
    if (root.FilmPluginPanel && root.FilmPluginPanel.key(this, event)) return;
    var code = event.keyCode;
    if (this.editing || document.activeElement === el('catalog-search')) {
      if (code === 65385 || code === 27 || code === 10009) {
        event.preventDefault();
        this.hideKeyboard(true);
      } else if (code === 13 || code === 65376) {
        event.preventDefault();
        this.hideKeyboard(false);
      }
      /* Direction keys and 229 stay with Samsung IME / physical text editing. */
      return;
    }
    if (this.experience.suggestions && this.experience.suggestions.key(event, this.editing)) return;
    if (code === 65385 || code === 65376) {
      event.preventDefault();
      return;
    }
    if (this.experience.settings && this.experience.settings.key(event)) return;
    if (root.CatalogManagementPanel && root.CatalogManagementPanel.key(this, event)) return;
    if (code === 27 || code === 10009) {
      event.preventDefault();
      this.back();
      return;
    }
    if ([37, 38, 39, 40].indexOf(code) >= 0) {
      event.preventDefault();
      var recField =
        document.activeElement && document.activeElement.getAttribute('data-recommend-field');
      if (
        this.panel &&
        this.panel.kind === 'recommendation-prefs' &&
        recField &&
        (code === 37 || code === 39)
      ) {
        this.experience.cycle(recField, code === 37 ? -1 : 1);
        return;
      }
      var field =
        document.activeElement && document.activeElement.getAttribute('data-filter-field');
      if (this.panel && this.panel.kind === 'filters' && field && (code === 37 || code === 39))
        this.cycleFilter(field, code === 37 ? -1 : 1);
      else this.move(code);
      return;
    }
    if (code === 13 && document.activeElement && document.activeElement.tagName === 'BUTTON') {
      event.preventDefault();
      document.activeElement.click();
    }
  };
  root.CatalogApp = App;
})(window);
