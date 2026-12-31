/* Prefer current compatible versions; verify historical alternatives only on conflict. ES5. */
(function (root) {
  'use strict';
  function attach(manager) {
    if (!manager.selectInstallation || manager.fastPreparation || !root.FilmPackageSelection) return;
    manager.fastPreparation = true;
    var select = root.FilmPackageSelection.select, cache = {}, bytes = 0, order = [], S = root.FilmPluginSchema;
    function binding(repo) { return repo.fingerprint + '/' + repo.url + '/' + (repo.catalog && repo.catalog.hash || ''); }
    function remember(rows) {
      rows.forEach(function (row) {
        if (!row.item || !row.raw || !row.signature) return;
        var base = binding(row.repo) + '/', paths = [row.item.manifest, row.item.manifest.replace(/manifest\.json$/, 'manifest.sig')];
        [row.raw, row.signature].forEach(function (text, i) {
          var key = base + paths[i];
          if (cache[key] !== undefined) return;
          cache[key] = text; order.push(key); bytes += text.length * 2;
          while (order.length > 256 || bytes > 2097152) { var old = order.shift(); bytes -= cache[old].length * 2; delete cache[old]; }
        });
      });
      return rows;
    }
    manager.selectInstallation = function (repoId, pluginId, check, options) {
      options = options || {};
      var self = this, verified = [], reader = {verified:function (candidate) { verified.push(candidate); }}, core = options.coreVersion || self.core.status().current;
      reader.fetch = function (url, guard, limit) {
        guard();
        var found;
        Object.keys(self.state.repositories).some(function (id) {
          var repo = self.state.repositories[id], base = S.repositoryRoot(repo.url);
          if (url.indexOf(base) !== 0) return false;
          var key = binding(repo) + '/' + url.slice(base.length);
          if (cache[key] === undefined) return false;
          found = cache[key]; return true;
        });
        if (found !== undefined && root.FilmUpdateVerify.bytes(found).length <= limit) return Promise.resolve(found).then(function (text) { guard(); if (guard.progress) guard.progress(); return text; });
        return self.fetch(url, guard, limit);
      };
      function run(latestOnly) {
        reader.catalog = function (catalogId) {
          return self.catalog(catalogId).then(function (index) {
            check(); if (!latestOnly) return index;
            var projected = {}, ids = {}, chosen = [];
            Object.keys(index).forEach(function (key) { projected[key] = index[key]; });
            index.plugins.concat(index.alternatives || []).forEach(function (item) { ids[item.id] = true; });
            Object.keys(ids).forEach(function (id) {
              var item = S.choices(index, id).filter(function (entry) {
                return !S.compatibility(entry, self.core.config, core) && (!options.approved || options.approved.some(function (pin) {
                  return pin.key === catalogId + '/' + id && pin.publisher === self.state.repositories[catalogId].fingerprint && pin.hash === entry.manifestSha256 && pin.version === entry.version;
                }));
              })[0];
              // Leave an incompatible latest entry visible so the original planner produces its normal requirement message.
              chosen.push(item || S.choices(index, id)[0]);
            });
            projected.plugins = chosen; projected.alternatives = []; return projected;
          });
        };
        return select(self, repoId, pluginId, check, options, reader);
      }
      return run(true).catch(function (error) {
        check();
        if (error.cancelled || ['compatibility','dependency-conflict','dependency-cycle'].indexOf(error.code) < 0) throw error;
        return run(false);
      }).then(function (rows) { check(); remember(verified); return rows; });
    };
  }
  root.FilmPackagePreparation = { attach: attach };
})(window);
