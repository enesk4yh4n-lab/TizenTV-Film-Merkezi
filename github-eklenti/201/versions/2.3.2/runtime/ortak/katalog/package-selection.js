/* Core-owned metadata validation and planning; fixed WGT messages are not an API. */
(function (root) {
  'use strict';
  function select(manager, repoId, pluginId, check, options, reader) {
    options = options || {};
    var S = root.FilmPluginSchema, V = root.FilmUpdateVerify, D = root.FilmDependencies,
      requests = options.requests || [{repoId:repoId,id:pluginId}],
      core = options.coreVersion || manager.core.status().current, config = manager.core.config,
      installed = [], candidates = [], catalogs = {}, reads = {}, requirements = [], roots = [], count = 0;
    function error(code,message) { var e = new Error(message); e.code = code; return e; }
    function serial(values,fn) { var chain = Promise.resolve(); values.forEach(function (value) { chain = chain.then(function () { return fn(value); }); }); return chain; }
    function catalog(repo) { return catalogs[repo.id] || (catalogs[repo.id] = reader.catalog(repo.id)); }
    function allowed(key,publisher,version,hash) { return !options.approved || options.approved.some(function (pin) { return pin.key===key && pin.publisher===publisher && pin.version===version && pin.hash===hash; }); }
    function read(repo,item) {
      var key = repo.id+'/'+item.id, record = manager.state.plugins[key], current = record && (record.pending || record.active), requirement = S.compatibility(item,config,core);
      if (requirement || current && S.compare(item.version,current.version)<0 || !allowed(key,repo.fingerprint,item.version,item.manifestSha256)) return Promise.resolve(requirement);
      if (current && current.version===item.version && current.hash!==item.manifestSha256) throw error('immutable-version','Aynı eklenti sürümü farklı dosyalarla yayımlanmış.');
      if (current && current.version===item.version && !record.needsDownload && !options.approved) return Promise.resolve(null);
      var lookup = repo.id+'/'+item.manifest;
      if (reads[lookup]) return reads[lookup];
      if (++count > S.maxPackages+128) throw error('metadata-limit','Eklenti sürüm doğrulama sınırına ulaşıldı.');
      check(); var raw,signature,base = S.repositoryRoot(repo.url);
      reads[lookup] = reader.fetch(base+item.manifest,check,16384).then(function (text) { raw=text; return V.sha(raw); }).then(function (hash) {
        if (hash!==item.manifestSha256) throw error('manifest-hash','Manifest özeti eşleşmiyor.');
        return reader.fetch(base+item.manifest.replace(/manifest\.json$/,'manifest.sig'),check,1024);
      }).then(function (value) { signature=value; return new V.Trust(repo.publicKey).verify(raw,signature); }).then(function () {
        check(); var m=S.manifest(raw);
        if (m.id!==item.id || m.version!==item.version || m.type!==item.type || item.minAppVersion && item.minAppVersion!==m.minAppVersion ||
          item.minCoreVersion && item.minCoreVersion!==m.minCoreVersion || !V.sameRequirements(item.requires,m.requires)) throw error('manifest-identity','Eklenti manifesti depo kaydıyla eşleşmiyor.');
        var blocked=S.compatibility(m,config,core); if (blocked) return blocked;
        var candidate={key:key,publisher:repo.fingerprint,manifest:m,raw:raw,signature:signature,repo:repo,item:item};
        candidates.push(candidate); if (reader.verified) reader.verified(candidate);
        m.dependencies.forEach(function (d) { requirements.push(d); }); return null;
      }); return reads[lookup];
    }
    function dependencies(position) {
      if (position>=requirements.length) return Promise.resolve();
      var d=requirements[position];
      return serial(Object.keys(manager.state.repositories).sort(),function (id) {
        var repo=manager.state.repositories[id]; if (!repo.enabled || repo.fingerprint!==d.publisher) return;
        return catalog(repo).then(function (index) { return serial(S.choices(index,d.id).filter(function (item) { return item.type==='resolver' && D.satisfies(item.version,d); }),function (item) { return read(repo,item); }); });
      }).then(function () { return dependencies(position+1); });
    }
    return serial(Object.keys(manager.state.plugins).sort(),function (key) {
      check(); var p=manager.state.plugins[key],repo=manager.state.repositories[p.repoId],record=p.pending || p.active;
      if (!p.enabled || !repo || !repo.enabled || !record) return;
      return manager.readRecord(repo,record).then(function (raw) {
        var m=S.manifest(raw),c={key:key,publisher:repo.fingerprint,manifest:m,repo:repo,raw:raw,signature:record.signature,installed:true};
        installed.push(c); if (!S.compatibility(m,config,core) && allowed(key,repo.fingerprint,m.version,record.hash)) candidates.push(c);
      }).catch(function (e) { if (!p.needsDownload || !e.missingBlob) throw e; });
    }).then(function () { return serial(requests,function (request) {
      var repo=manager.state.repositories[request.repoId],key=request.repoId+'/'+request.id,firstBlocked;
      if (!repo || !repo.enabled) throw error('repository-disabled','Depo etkin değil.');
      roots.push({key:key,publisher:repo.fingerprint,id:request.id});
      return catalog(repo).then(function (index) { return serial(S.choices(index,request.id),function (item) { return read(repo,item).then(function (blocked) { firstBlocked=firstBlocked || blocked; }); }); }).then(function () {
        if (candidates.some(function (c) { return c.key===key && !c.installed; })) return;
        var e=error(firstBlocked?'compatibility':'no-update',firstBlocked?firstBlocked.message:'Daha yeni uyumlu eklenti sürümü yok.');
        if (firstBlocked) e.requirement=firstBlocked; throw e;
      });
    }); }).then(function () { return dependencies(0); }).then(function () { return D.select(roots,candidates,installed,check); });
  }
  root.FilmPackageSelection={select:select};
})(window);
