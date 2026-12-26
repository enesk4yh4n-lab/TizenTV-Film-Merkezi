/* Publisher-qualified multi-root planning; no global prototype changes. */
(function (root) {
  'use strict';
  var S = root.FilmPluginSchema;
  function identity(publisher, id) { return publisher + '/' + id; }
  function range(v, d) { return S.compare(v, d.minVersion) >= 0 && S.compare(v, d.maxVersion) < 0; }
  function error(code, message) { var e = new Error(message); e.code = code; return e; }
  function select(roots, candidates, installed, check) {
    var steps = 0, byId = {}, existing = {}, reason = '', reasonCode = 'dependency-conflict';
    installed.forEach(function (c) { existing[identity(c.publisher,c.manifest.id)] = c; });
    candidates.forEach(function (c) {
      var id = identity(c.publisher,c.manifest.id), old = existing[id];
      if (old && (old.key !== c.key || S.compare(c.manifest.version,old.manifest.version) < 0)) return;
      (byId[id] || (byId[id] = [])).push(c);
    });
    Object.keys(byId).forEach(function (id) {
      byId[id].sort(function (a,b) { return Number(!!b.installed)-Number(!!a.installed) || S.compare(b.manifest.version,a.manifest.version) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0); });
    });
    function solve(todo, selected, ordered, visiting) {
      if (check) check();
      if (++steps > 8192) throw error('dependency-limit','Bağımlılık çözümleme sınırına ulaşıldı.');
      if (!todo.length) {
        var safe = installed.every(function (c) { return selected[identity(c.publisher,c.manifest.id)] || c.manifest.dependencies.every(function (d) { var next = selected[identity(d.publisher,d.id)]; return !next || range(next.manifest.version,d); }); });
        if (!safe) { reason = 'Kurulu bir eklenti başka bir çözümleyici sürümü gerektiriyor.'; reasonCode = 'dependency-conflict'; }
        return safe ? ordered : null;
      }
      var step = todo[0], tail = todo.slice(1), id = step.id, current = selected[id], result;
      if (step.finish) { delete visiting[id]; result = solve(tail,selected,ordered.concat(current),visiting); visiting[id] = true; return result; }
      if (visiting[id]) { reason = 'Bağımlılık döngüsü: '+id; reasonCode = 'dependency-cycle'; return null; }
      if (current) return step.accept(current) ? solve(tail,selected,ordered,visiting) : null;
      var rows = (byId[id] || []).filter(step.accept);
      if (!rows.length) { reason = 'Uyumlu bağımlılık bulunamadı: '+id.split('/').pop(); reasonCode = 'dependency-conflict'; }
      for (var i=0;i<rows.length;i++) {
        var choice = rows[i], dependencies = choice.manifest.dependencies.map(function (d) { return {id:identity(d.publisher,d.id),accept:function (c) { return c.manifest.type === 'resolver' && range(c.manifest.version,d); }}; });
        selected[id] = choice; visiting[id] = true;
        result = solve(dependencies.concat([{id:id,finish:true}],tail),selected,ordered,visiting);
        delete selected[id]; delete visiting[id]; if (result) return result;
      }
      return null;
    }
    var result = solve(roots.map(function (r) { return {id:identity(r.publisher,r.id),accept:function (c) { return c.key === r.key && !c.installed; }}; }),{},[],{});
    if (!result) throw error(reasonCode,reason || 'Uyumlu bir eklenti takımı bulunamadı.');
    return result;
  }
  function plan(roots, candidates, installed) {
    roots = typeof roots === 'string' ? [roots] : roots;
    var by = {}, forced = {}, steps = 0;
    candidates.forEach(function (c) { var k = identity(c.publisher, c.manifest.id); if (!by[k]) by[k] = []; by[k].push(c); });
    roots.forEach(function (key) { var c = candidates.filter(function (v) { return v.key === key; })[0]; if (!c) throw new Error('Package not found: ' + key); var id = identity(c.publisher,c.manifest.id); if (forced[id] && forced[id].manifest.version !== c.manifest.version) throw new Error('Conflicting root package'); forced[id] = c; });
    Object.keys(by).forEach(function (id) { by[id].sort(function (a,b) { var ae=installed.some(function(p){return p.key===a.key&&p.manifest.version===a.manifest.version;}),be=installed.some(function(p){return p.key===b.key&&p.manifest.version===b.manifest.version;});return Number(be)-Number(ae)||S.compare(b.manifest.version,a.manifest.version)||(a.key<b.key?-1:1); }); });
    function solve(pending, selected) {
      if (++steps > 8192) throw new Error('Dependency planning limit exceeded');
      if (!pending.length) {
        var ok = installed.every(function (p) { return selected[identity(p.publisher,p.manifest.id)] || (p.manifest.dependencies||[]).every(function(d){var c=selected[identity(d.publisher,d.id)];return !c||range(c.manifest.version,d);}); });
        return ok ? selected : null;
      }
      var need=pending[0],rest=pending.slice(1),current=selected[need.id];
      function accepts(c){return (!need.dependency||c.manifest.type==='resolver'&&range(c.manifest.version,need.dependency));}
      if(current)return accepts(current)?solve(rest,selected):null;
      var choices=forced[need.id]?[forced[need.id]]:by[need.id]||[];
      for(var i=0;i<choices.length;i++)if(accepts(choices[i])){
        var c=choices[i],copy={},more=rest.slice();Object.keys(selected).forEach(function(k){copy[k]=selected[k];});copy[need.id]=c;
        (c.manifest.dependencies||[]).forEach(function(d){more.push({id:identity(d.publisher,d.id),dependency:d});});
        var found=solve(more,copy);if(found)return found;
      }
      return null;
    }
    var selected=solve(Object.keys(forced).map(function(k){return {id:k};}),{}),ordered=[],seen={},visiting={};
    if(!selected)throw new Error('Missing or incompatible dependency');
    function visit(id){if(visiting[id])throw new Error('Dependency cycle');if(seen[id])return;visiting[id]=true;var c=selected[id];(c.manifest.dependencies||[]).forEach(function(d){visit(identity(d.publisher,d.id));});delete visiting[id];seen[id]=true;ordered.push(c);}
    Object.keys(selected).forEach(visit);return ordered;
  }
  root.FilmDependencies = {identity:identity,satisfies:range,plan:plan,select:select};
})(window);
