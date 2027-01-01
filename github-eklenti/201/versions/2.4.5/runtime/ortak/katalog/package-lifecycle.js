/* Publisher package availability is signed repository metadata, never inferred from absence. */
(function (root) {
  'use strict';
  var S = root.FilmPluginSchema;
  function t(a, b) { return root.FilmI18n && root.FilmI18n.language() === 'en' ? b : a; }
  function validate(index) {
    var rows = index.packageStates, seen = {};
    if (rows === undefined) return index;
    if (!Array.isArray(rows) || rows.length > 512) throw new Error('Invalid publisher package states');
    rows.forEach(function (row) {
      if (!row || !S.id(row.id) || seen[row.id] || ['withdrawn', 'active'].indexOf(row.status) < 0 ||
          typeof row.reason !== 'string' || !row.reason.length || row.reason.length > 240 || /[\x00-\x1f]/.test(row.reason)) throw new Error('Invalid publisher package state');
      seen[row.id] = true;
      var present = index.plugins.some(function (p) { return p.id === row.id; });
      if ((row.status === 'active') !== present) throw new Error('Publisher package state conflicts with catalog');
    });
    return index;
  }
  function compatible(manager, index, p) {
    var record = p.pending || p.active;
    return !!record && S.choices(index, p.id).some(function (item) {
      return item.version === record.version && item.manifestSha256 === record.hash && !S.compatibility(item, manager.core.config, manager.core.status().current);
    });
  }
  function enforce(manager, state, catalogs) {
    var blocked = {}, plugins = state.plugins, keys = Object.keys(plugins), metadata = {};
    Object.keys(catalogs).forEach(function (id) {
      var repo = state.repositories[id], index = catalogs[id];
      if (!repo || repo.publicKey !== index.publicKey || repo.publisherId !== index.id || repo.revision !== index.revision) return;
      metadata[id] = index;
    });
    keys.forEach(function (key) {
      var p = plugins[key], index = metadata[p.repoId], prior = p.publisherDisabled;
      var row = index && (index.packageStates || []).filter(function (v) { return v.id === p.id; })[0];
      if (row && row.status === 'withdrawn') blocked[key] = { cause: 'publisher', status: 'withdrawn', reason: row.reason };
      else if (prior && prior.cause === 'publisher') {
        if (!row || row.status !== 'active' || !compatible(manager, index, p)) blocked[key] = {
          cause: 'publisher', status: row && row.status === 'active' ? 'update-required' : 'withdrawn',
          reason: row && row.status === 'active' ? t('Yeniden yayımlandı; etkinleştirmek için uyumlu eklenti güncellemesini yükleyin.', 'Republished; install the compatible plugin update to enable it.') : prior.reason
        };
      }
    });
    // A withdrawn resolver also suspends its dependants, but an unrelated shared resolver stays intact.
    var changed = true;
    while (changed) {
      changed = false;
      keys.forEach(function (key) {
        if (blocked[key]) return;
        var p = plugins[key], missing = (p.dependencies || []).filter(function (d) {
          var affected = keys.some(function (k) { var q = plugins[k], r = state.repositories[q.repoId]; return blocked[k] && r && r.fingerprint === d.publisher && q.id === d.id; });
          var alternative = keys.some(function (k) { var q = plugins[k], r = state.repositories[q.repoId], record = q.pending || q.active; return !blocked[k] && r && r.enabled && r.fingerprint === d.publisher && q.id === d.id && (q.publisherDisabled ? q.publisherDisabled.resumeEnabled : q.enabled) && record && S.compare(record.version, d.minVersion) >= 0 && S.compare(record.version, d.maxVersion) < 0; });
          return affected && !alternative;
        });
        if (missing.length) { blocked[key] = { cause: 'dependency', status: 'dependency', reason: t('Gerekli bileşen yayından kaldırıldığı için pasif: ', 'Disabled because a required component was withdrawn: ') + missing.map(function (d) { return d.id.toUpperCase(); }).join(', ') }; changed = true; }
        else if (p.publisherDisabled && p.publisherDisabled.cause === 'dependency' && (!metadata[p.repoId] || !compatible(manager, metadata[p.repoId], p))) blocked[key] = { cause: 'dependency', status: 'update-required', reason: p.publisherDisabled.reason };
      });
    }
    var sets = [plugins, state.previousSet, state.pendingSet && state.pendingSet.previous, state.bootSet && state.bootSet.previous].filter(Boolean);
    keys.forEach(function (key) {
      var current = plugins[key], previous = current.publisherDisabled, flag = blocked[key], resume = previous ? previous.resumeEnabled === true : current.enabled === true;
      sets.forEach(function (set) {
        var p = set[key]; if (!p) return;
        if (flag) {
          p.publisherDisabled = { cause: flag.cause, status: flag.status, reason: flag.reason,
            resumeEnabled: resume,
            noticePending: previous ? previous.noticePending === true : true };
          p.enabled = false;
        } else if (p.publisherDisabled) {
          if (!metadata[p.repoId] || !compatible(manager, metadata[p.repoId], p)) {
            p.publisherDisabled.status = 'update-required'; p.enabled = false;
          } else {
            p.enabled = previous ? previous.resumeEnabled === true : p.publisherDisabled.resumeEnabled === true;
            delete p.publisherDisabled;
          }
        }
      });
    });
  }
  function refresh(manager) {
    var app = manager.app || root.ChainApp, sites = app && app.siteManagement, catalog = app && app.catalog;
    if (!sites || !manager.lifecycleChanged) return;
    manager.lifecycleChanged = false;
    sites.applyRegistry();
    if (catalog && catalog.begin) catalog.begin();
    if (catalog && catalog.cancelCatalogRefresh) catalog.cancelCatalogRefresh();
    if (catalog && catalog.images) catalog.images.clear();
    if (root.FilmPackageLifecycle) root.FilmPackageLifecycle.notify(app);
  }
  function availablePackages(state) {
    return Object.keys(state.plugins).filter(function (key) {
      var p = state.plugins[key];
      return p.enabled && !p.publisherDisabled;
    }).sort().join('|');
  }
  function attach(manager) {
    if (!manager || manager.lifecycleReady) return;
    manager.lifecycleReady = true;
    var catalogs = {}, commit = manager.commit, catalog = manager.catalog, check = manager.checkRepository, toggle = manager.toggle, download = manager.download;
    manager.commit = function (change) {
      var self = this, availabilityChanged = false;
      return commit.call(self, function (state) {
        var before = availablePackages(state);
        change(state); enforce(self, state, catalogs);
        // Boot flags, download bookkeeping and notice acknowledgements do not
        // change usable providers and must not cancel an active catalog/search.
        availabilityChanged = before !== availablePackages(state);
      }).then(function (value) {
        if (availabilityChanged) manager.lifecycleChanged = true;
        return value;
      });
    };
    manager.catalog = function (id) { return catalog.call(this, id).then(validate); };
    manager.checkRepository = function (id) {
      return check.call(this, id).then(function (index) {
        validate(index); catalogs[id] = index;
        return manager.commit(function () {}).then(function () { refresh(manager); return index; });
      });
    };
    manager.toggle = function (key, enabled) {
      var p = this.state.plugins[key];
      if (!p || !p.publisherDisabled) return toggle.call(this, key, enabled);
      if (enabled) return Promise.reject(new Error(p.publisherDisabled.reason));
      return this.operation('toggle', function () { return manager.commit(function (state) {
        state.plugins[key].publisherDisabled.resumeEnabled = false;
      }); });
    };
    manager.download = function (id, pluginId, options) {
      var p = this.state.plugins[id + '/' + pluginId];
      if (p && p.publisherDisabled && p.publisherDisabled.status !== 'update-required') return Promise.reject(new Error(p.publisherDisabled.reason));
      return download.call(this, id, pluginId, options);
    };
    manager.lifecycleStart = function () {
      var task = Promise.resolve();
      Object.keys(manager.state.repositories).forEach(function (id) { task = task.then(function () {
        return manager.catalog(id).then(function (index) { catalogs[id] = index; }, function (e) { manager.note = e.message; });
      }); });
      return task.then(function () { return manager.commit(function () {}); }).then(function () {
        // Bootstrap prepared modules before core scripts. Exclude suspended groups before any plugin JS runs.
        var groups = manager.core.groups || [], blockedPrefixes = [];
        Object.keys(manager.loaded).forEach(function (key) {
          var p = manager.state.plugins[key];
          if (p && p.publisherDisabled) { blockedPrefixes.push(manager.loaded[key].prefix); delete manager.loaded[key]; }
        });
        for (var i = groups.length - 1; i >= 0; i--) if (groups[i].some(function (path) { return blockedPrefixes.some(function (prefix) { return path.indexOf(prefix) === 0; }); })) groups.splice(i, 1);
        manager.lifecycleChanged = false;
        var pending = Promise.resolve();
        Object.keys(manager.state.plugins).forEach(function (key) {
          var p = manager.state.plugins[key];
          if (p.enabled && !p.publisherDisabled && p.active && !manager.loaded[key]) pending = pending.then(function () { return manager.loadPlugin(key); });
        });
        return pending.then(function () {
          manager.bindDependencies();
          for (var at = groups.length - 1; at >= 0; at--) if (groups[at].some(function (path) { return path.indexOf('plugins/') === 0; })) groups.splice(at, 1);
          manager.groups().forEach(function (group) { groups.push(group); });
        });
      });
    };
  }
  if (S && !S.publisherStatesSupported) {
    var parse = S.repository;
    S.repository = function (raw) { return validate(parse(raw)); };
    S.publisherStatesSupported = true;
  }
  root.FilmPackageLifecycle = {
    validate: validate,
    attach: attach,
    start: function (manager) { attach(manager); return manager && !manager.blocked ? manager.lifecycleStart() : Promise.resolve(); },
    notify: function (app) {
      var m = root.FilmPlugins;
      if (!m || !app || !app.view || !app.view.toast || m.lifecycleNotifying) return;
      var keys = Object.keys(m.state.plugins).filter(function (key) { var p = m.state.plugins[key]; return p.type === 'site' && p.publisherDisabled && p.publisherDisabled.noticePending; });
      if (!keys.length) return;
      m.lifecycleNotifying = true;
      m.commit(function (state) { keys.forEach(function (key) { var p = state.plugins[key]; if (p && p.publisherDisabled) p.publisherDisabled.noticePending = false; }); }).then(function () {
        app.view.toast(t('Yayıncı tarafından pasifleştirilen eklentiler: ', 'Plugins disabled by their publisher: ') + keys.map(function (key) { return m.state.plugins[key].id.toUpperCase(); }).join(', '));
        m.lifecycleNotifying = false;
      }, function () { m.lifecycleNotifying = false; });
    }
  };
})(window);
