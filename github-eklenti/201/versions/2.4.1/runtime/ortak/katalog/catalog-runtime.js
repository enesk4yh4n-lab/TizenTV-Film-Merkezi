/* One explicit composition point; feature factories never alter a shared prototype. */
(function (root) {
  'use strict';
  var features = {},
    installed = false;
  var order = ['unified', 'ordering', 'collections', 'library-edit'];
  var catalogTTL = 3 * 60 * 60 * 1000;
  function stable(value) {
    if (Array.isArray(value)) return value.map(stable);
    if (!value || typeof value !== 'object') return value;
    var out = {}; Object.keys(value).sort().forEach(function (key) { if (typeof value[key] !== 'function') out[key] = stable(value[key]); }); return out;
  }
  function scope(site) {
    var prefs = root.FilmLegal && root.FilmLegal.preferences;
    function setting(name) { return prefs && typeof prefs[name] === 'function' ? prefs[name]() : ''; }
    function version(s) {
      var loaded = root.FilmPlugins && root.FilmPlugins.loaded || {}, p = loaded[s.pluginKey];
      if (!p) Object.keys(loaded).some(function (key) { var item = loaded[key]; if (item.manifest && item.manifest.site && item.manifest.site.id === s.id) { p = item; return true; } return false; });
      return [s.id, s.base, s.pluginKey || '', p && p.manifest && p.manifest.version || ''].join(':');
    }
    var sites = site.virtual && root.SiteRegistry ? root.SiteRegistry.sites.filter(function (s) { return !s.virtual; }).map(version).sort() : [version(site)];
    return JSON.stringify([sites, setting('merging'), setting('matchingMode'), setting('language'), root.ContentSafety ? root.ContentSafety.enabled() : true]);
  }
  function cacheKey(site, method, args) { var query=args&&args[0],filter=query&&(query.catalogSelection||query.selection),selected=filter&&((filter.genres||[]).length||filter.local||filter.foreign||filter.dubbed);return (selected?'catalog-filter-response-v2|':'catalog-response-v3|') + scope(site) + '|' + method + '|' + JSON.stringify(stable(args)); }
  function peek(site, cache, method, args) {
    if (!cache || typeof cache.get !== 'function') return null;
    try {
      if (site.virtual && (method === 'home' || method === 'list')) return preview(site, cache, method, args || []);
      var hit = cache.get(cacheKey(site, method, args || []), catalogTTL); return hit && Date.now() - hit.at >= 0 && Date.now() - hit.at < 86400000 ? hit : null; } catch (ignore) { return null; }
  }
  function preview(site, cache, method, args) {
    var query = args[0] || {}, cards = [], seen = Object.create(null), at = Infinity, stale = false, total = 0;
    var hub = root.ChainApp && root.ChainApp.hub;
    root.SiteRegistry.sites.forEach(function (source) {
      if (source.virtual || method === 'list' && !supportsList(source, query)) return;
      var hit = peek(source, cache, method, args);
      if (!hit) { stale = true; return; }
      at = Math.min(at, hit.at); stale = stale || hit.stale; total++;
      var rows = method === 'home' ? (hit.value.movies || []).concat(hit.value.series || [],hit.value.animation||[],hit.value.collections||[]) : hit.value.cards || [];
      rows.forEach(function (card) {
        var current = hub && hub.card(card.contentId) || card;
        if (!current || seen[current.contentId]) return;
        seen[current.contentId] = true; cards.push(current);
      });
    });
    if (!total) return null;
    if (root.ContentSafety) cards = root.ContentSafety.filter(cards);
    var value = method === 'home' ? {
      movies: cards.filter(function (card) { return card.type === 'movie'; }),
      series: cards.filter(function (card) { return card.type === 'series'; }),
      animation: cards.filter(function(card){return root.CatalogSections.matches(card,'animation',hub);}),
      collections:root.CatalogRevision?root.CatalogRevision.collections(cards.filter(function(card){return card.type==='collection';})):[],hero: cards[0] || null
    } : { cards: cards, next: null };
    value.catalogCached = !stale;
    return { value: value, at: at, stale: stale };
  }
  function pageKeys(site) {
    var keys = [], sites = site.virtual ? root.SiteRegistry.sites.filter(function (s) { return !s.virtual; }) : [site];
    sites.forEach(function (source) {
      keys.push(cacheKey(source, 'home', []));
      if (source.supportsQuickFilters) keys.push(cacheKey(source, 'options', []));
      ['movies', 'series', 'animation', 'collections'].forEach(function (section) {
        var query = listQuery(section);
        if (supportsList(source, query)) keys.push(cacheKey(source, 'list', [query, null]));
      });
    });
    return keys;
  }
  function firstPage(method, query) {
    return method === 'home' || method === 'options' || method === 'list' && !query[1] &&
      ['movies', 'series', 'animation', 'collections'].some(function (section) {
        return JSON.stringify(stable(query[0])) === JSON.stringify(stable(listQuery(section)));
      });
  }
  function listQuery(section) {
    return section === 'movies' || section === 'series'
      ? { type: section === 'movies' ? 'movie' : 'series', section: '', catalogSort: 'new', catalogSelection:{} }
      : section === 'animation'||section==='collections' ? { type: null, section: section, catalogSort: 'new', catalogSelection:{} } : { type: null, section: section };
  }
  function supportsList(site, query) {
    return (!query.type || !site.contentTypes || site.contentTypes.indexOf(query.type) >= 0) &&
      (!query.section || root.CatalogSections.supported(site, query.section));
  }
  function Warmup(app) {
    this.app = app;
    this.sectionNames = ['movies', 'series', 'animation', 'collections'];
    this.attempts = {};
  }
  Warmup.prototype.stop = function () {
    clearTimeout(this.timer);
    this.timer = null;
    var request = this.request;
    this.request = null;
    this.run = null;
    if (request) request.abort();
  };
  Warmup.prototype.start = function () {
    var app = this.app, self = this, screen = app.screen;
    if (this.run || !screen || screen.kind !== 'home' || !screen.data || screen.error ||
        screen.loading || screen.refreshing || failedResponse(screen.data) || app.suspended || document.hidden || app.panel || app.editing ||
        !app.provider.isIdle) return;
    var cache = app.cache, provider = app.provider, epoch = cache.epoch, token = app.generation;
    var cacheScope = scope(app.site);
    if (this.cache !== cache || this.cacheScope !== cacheScope || this.epoch !== epoch) {
      cache.retainPages(pageKeys(app.site));
      this.attempts = {};
      this.cache = cache;
      this.cacheScope = cacheScope;
      this.epoch = epoch;
      this.spaceBlockedUntil = 0;
    }
    if (this.spaceBlockedUntil > Date.now()) return;
    var sites = app.site.virtual ? root.SiteRegistry.sites.filter(function (site) { return !site.virtual; }) : [app.site];
    var jobs = [], visited = Object.create(null), localQueue = new root.CatalogWire.Queue();
    this.sectionNames.forEach(function (section) {
      var query = listQuery(section);
      sites.forEach(function (site) {
        if (!supportsList(site, query)) return;
        var key = cacheKey(site, 'list', [query, null]);
        if (visited[key] || cache.isFresh(key, catalogTTL) || self.attempts[key] > Date.now()) return;
        visited[key] = true;
        jobs.push({ site: site, query: query, key: key });
      });
    });
    if (!jobs.length) return;
    var run = this.run = {}, deadline = Date.now() + 90000;
    function current() {
      return self.run === run && app.generation === token && app.screen === screen &&
        app.cache === cache && cache.epoch === epoch && !app.suspended && !document.hidden && !app.panel && !app.editing;
    }
    function later(fn, ms) { self.timer = setTimeout(fn, ms); }
    function next() {
      self.timer = null;
      if (!current()) { self.stop(); return; }
      if (!jobs.length || Date.now() >= deadline) { self.run = null; return; }
      if (!provider.isIdle() || app.warmupQuietUntil > Date.now() ||
          root.FilmUpdate && root.FilmUpdate.busy || root.FilmPlugins && root.FilmPlugins.busy) {
        later(next, 400);
        return;
      }
      var job = jobs.shift();
      if (cache.isFresh(job.key, catalogTTL) || root.CatalogSiteAvailability && root.CatalogSiteAvailability.status(job.site.id).paused) {
        later(next, 0);
        return;
      }
      // The private parser cache avoids duplicate writes made by the site's fetch helper.
      var reader = { get: function (key, ttl) { return cache.get(key, ttl); }, put: function () {} };
      var client;
      try {
        client = new job.site.Provider(reader);
        if(root.CatalogRevision)client=root.CatalogRevision.wrap(client,job.site);
        if (typeof client.list !== 'function') throw new Error('Missing list method');
        client.deadline = Date.now() + 6000;
        var queue = app.site.virtual ? provider.queue : localQueue;
        root.CatalogWire.capture(client, queue, {}, true);
      } catch (error) {
        self.attempts[job.key] = Date.now() + 15 * 60 * 1000;
        later(next, 250);
        return;
      }
      var request = {}, timeout;
      self.request = request;
      function finish(value) {
        if (self.request !== request) return;
        self.request = null;
        request.abort();
        if (!current()) { self.stop(); return; }
        if (cacheable(value) && Array.isArray(value.cards)) {
          try {
            if (!cache.putPrepared(job.key, clean(value))) {
              self.spaceBlockedUntil = Date.now() + 15 * 60 * 1000;
              jobs.length = 0;
            }
          } catch (ignore) { self.attempts[job.key] = Date.now() + 15 * 60 * 1000; }
        } else self.attempts[job.key] = Date.now() + 15 * 60 * 1000;
        later(next, 250);
      }
      request.abort = function () {
        clearTimeout(timeout);
        try {
          if (typeof client.cancel === 'function') client.cancel();
          else {
            if (client.network && client.network.cancel) client.network.cancel();
            if (client.client && client.client !== client.network && client.client.cancel) client.client.cancel();
          }
        } catch (ignore) {}
      };
      // A cached home can leave the shared queue paused after foreground cancellation.
      queue.paused = false;
      timeout = setTimeout(function () { finish(); }, 6000);
      Promise.resolve().then(function () {
        if (self.request === request) return client.list(job.query, null, false);
      }).then(finish, function () { finish(); });
    }
    later(next, 1500);
  };
  function clean(value) {
    return JSON.parse(JSON.stringify(value, function (name, v) { return name === 'sources' || name === 'subtitles' ? [] : v; }));
  }
  function cacheable(value) {
    if (!value || value.staleAt || value.refreshError) return false;
    var p = value.unifiedProgress;
    return !p || !p.running && !p.cancelled && (p.sites || []).every(function (s) { return s.status === 'ready' || s.status === 'done'; });
  }
  function failedResponse(value) {
    var p = value && value.unifiedProgress;
    return p && !(value.cards || []).length && !(value.movies || []).length && !(value.series || []).length &&
      (p.sites || []).some(function (s) { return ['error', 'blocked', 'paused', 'cancelled'].indexOf(s.status) >= 0; });
  }
  function cachedProvider(provider, site, cache) {
    if (!cache || provider.catalogResponseCache) return provider;
    var generation = 0, pending = {}, starting = false, cancel = provider.cancel;
    provider.catalogResponseCache = true;
    provider.cancel = function () { if (!starting) { generation++; pending = {}; } if (cancel) return cancel.apply(provider, arguments); };
    ['home', 'list', 'search', 'options'].forEach(function (method) {
      var original = provider[method];
      // Aggregate pagination holds a live ResultSet. Cache its raw site responses instead.
      if (typeof original !== 'function' || site.virtual) return;
      provider[method] = function () {
        var args = Array.prototype.slice.call(arguments), forceAt = method === 'list' ? 2 : method === 'search' ? 1 : method === 'home' ? 0 : -1;
        var force = method === 'search' || forceAt >= 0 && args[forceAt] === true, query = method === 'home' ? (args[2] ? [args[2]] : []) : method === 'options' ? [] : [args[0] || null, method === 'list' ? args[1] || null : args[2] || null];
        // A submitted search is live, including providers with their own cache.
        // Coalesce the same in-flight page; never start duplicate requests for OK.
        if (method === 'search') args[forceAt] = true;
        var token = generation, key = cacheKey(site, method, query), hit = method === 'search' ? null : peek(site, cache, method, query);
        function check() { if (token !== generation) { var e = new Error('İptal edildi.'); e.cancelled = true; throw e; } }
        if (!force && hit && !hit.stale) return Promise.resolve().then(function () { check(); hit.value.fetchedAt = hit.at; hit.value.catalogCached = true; return hit.value; });
        if ((method === 'search' || !force) && pending[key]) return pending[key];
        var job = Promise.resolve().then(function () { check(); starting = true; try { return original.apply(provider, args); } finally { starting = false; } }).then(function (value) {
          check();
          // Runtime media URLs and player sessions never enter this catalog cache.
          if (method !== 'search' && pending[key] === job && cacheable(value)) {
            try {
              var plain = clean(value); plain.fetchedAt = Date.now();
              if (firstPage(method, query)) cache.putPage(key, plain);
              else cache.put(key, plain);
              value.fetchedAt = plain.fetchedAt;
            } catch (ignore) {}
          }
          return value;
        });
        pending[key] = job;
        function done() { if (pending[key] === job) delete pending[key]; }
        job.then(done, done); return job;
      };
    });
    return provider;
  }
  root.CatalogRuntime = {
    catalogTTL: catalogTTL, scope: scope, peek: peek, cachedProvider: cachedProvider, failedResponse: failedResponse,
    listQuery: listQuery, supportsList: supportsList, Warmup: Warmup, pageKeys: pageKeys,
    services: function (app) {
      return new root.CatalogExperience(app);
    },
    register: function (name, factory) {
      if (installed || features[name])
        throw new Error('Katalog bileşeni iki kez kurulamaz: ' + name);
      features[name] = factory;
    },
    install: function () {
      if (installed) return root.CatalogApp;
      var App = root.CatalogApp;
      order.forEach(function (name) {
        if (features[name]) App = features[name](App);
      });
      root.CatalogApp = App;
      installed = true;
      return App;
    },
    provider: function (site, cache) {
      try {
        if (!site || typeof site.Provider !== 'function')
          throw new Error('Site sağlayıcısı bulunamadı.');
        cache.retainPages(pageKeys(site));
        return cachedProvider(root.CatalogRevision ? root.CatalogRevision.wrap(new site.Provider(cache), site) : new site.Provider(cache), site, cache);
      } catch (error) {
        error.providerUnavailable = true;
        var unavailable = { cancel: function () {} };
        ['home', 'list', 'search', 'detail', 'options', 'seriesLanguage'].forEach(
          function (method) {
            unavailable[method] = function () {
              return Promise.reject(error);
            };
          }
        );
        return unavailable;
      }
    },
  };
})(window);
