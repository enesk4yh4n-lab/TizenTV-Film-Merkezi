/* Fixed update trust boundary; downloaded modules are always verified before use. */
(function (root) {
  'use strict';
  function bytes(text) {
    var value = unescape(encodeURIComponent(text)), out = new Uint8Array(value.length), i;
    for (i = 0; i < value.length; i++) out[i] = value.charCodeAt(i);
    return out;
  }
  function binary(value) { var s = root.atob(value), a = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function hex(buffer) { return Array.prototype.map.call(new Uint8Array(buffer), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function sha(text) { return root.crypto.subtle.digest({ name: 'SHA-256' }, bytes(text)).then(hex); }
  function Trust(publicKey) { this.key = root.crypto.subtle.importKey('spki', binary(publicKey), { name: 'RSASSA-PKCS1-v1_5', hash: { name: 'SHA-256' } }, false, ['verify']); }
  Trust.prototype.verify = function (text, signature) {
    if (typeof text !== 'string' || typeof signature !== 'string' || !/^[A-Za-z0-9+/=\r\n]+$/.test(signature)) return Promise.reject(new Error('Güncelleme imzası geçersiz.'));
    return this.key.then(function (key) { return root.crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, binary(signature.replace(/\s/g, '')), bytes(text)); }).then(function (valid) { if (!valid) throw new Error('Güncelleme imzası doğrulanamadı.'); return text; });
  };
  function version(v) { return typeof v === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v); }
  function compatible(min, actual) { var a = min.split('.'), b = actual.split('.'), i; for (i = 0; i < 3; i++) { if (+b[i] > +a[i]) return true; if (+b[i] < +a[i]) return false; } return true; }
  function path(value) { return typeof value === 'string' && value.length < 220 && /^[a-zA-Z0-9][a-zA-Z0-9_./-]*$/.test(value) && value.split('/').every(function (s) { return s && s !== '.' && s !== '..'; }) && (value === 'LICENSE' || /\.(?:js|css|html|json|md|txt)$/.test(value)) && !/^(?:config\.xml|update-|bootstrap\/|ortak\/ag\/native\/|tools\/)/.test(value); }
  function requirements(value) {
    return value === undefined || Array.isArray(value) && value.length <= 8 && value.every(function (name, i) { return typeof name === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(name) && value.indexOf(name) === i; });
  }
  function validBudget(value, maximum) {
    return value === undefined || typeof value === 'number' && value >= 1 && value <= maximum && value % 1 === 0;
  }
  function meets(value, capabilities) {
    return (value || []).every(function (name) { return (capabilities || []).indexOf(name) >= 0; });
  }
  function sameRequirements(a, b) { return (a || []).slice().sort().join(',') === (b || []).slice().sort().join(','); }
  function coreEntry(p) {
    return p && version(p.updateVersion) && version(p.minAppVersion) && requirements(p.requires) && p.manifest === 'versions/' + p.updateVersion + '/manifest.json' && /^[a-f0-9]{64}$/.test(p.manifestSha256);
  }
  function feed(text) {
    var p = JSON.parse(text), seen = {};
    if (!coreEntry(p) || p.schemaVersion !== 1 || p.channel !== 'stable' || typeof p.revision !== 'number' || p.revision < 1 || p.revision % 1 || p.revision > 2147483647) throw new Error('Güncelleme bildirimi geçersiz.');
    seen[p.updateVersion] = true;
    if (p.alternatives !== undefined && (!Array.isArray(p.alternatives) || p.alternatives.length > 8 || !p.alternatives.every(function (entry) { if (!coreEntry(entry) || seen[entry.updateVersion]) return false; seen[entry.updateVersion] = true; return true; }))) throw new Error('Çekirdek sürüm listesi geçersiz.');
    return p;
  }
  function pointer(text, app, capabilities) {
    var p = feed(text), choices = [p].concat(p.alternatives || []).sort(function (a, b) { return compatible(a.updateVersion, b.updateVersion) ? 1 : -1; });
    var selected = choices.filter(function (entry) { return compatible(entry.minAppVersion, app) && meets(entry.requires, capabilities); })[0];
    if (selected) return { updateVersion: selected.updateVersion, minAppVersion: selected.minAppVersion, requires: selected.requires, manifest: selected.manifest, manifestSha256: selected.manifestSha256, revision: p.revision, migration: p.migration, latest: choices[0] };
    return { revision: p.revision, latest: choices[0] };
  }
  function manifest(text, app) {
    var m = JSON.parse(text), seen = {}, total = 0;
    if (!m || m.schemaVersion !== 1 || m.loaderVersion !== 1 || !version(m.version) || !version(m.minAppVersion) || !compatible(m.minAppVersion, app) || !Array.isArray(m.files) || !m.files.length || m.files.length > 256 || !Array.isArray(m.scripts) || !Array.isArray(m.styles)) throw new Error('Bileşen manifesti geçersiz.');
    if (!requirements(m.requires)) throw new Error('Bileşen yetenek gereksinimi geçersiz.');
    m.files.forEach(function (f) { if (!f || !path(f.path) || seen[f.path] || !/^[a-f0-9]{64}$/.test(f.sha256) || typeof f.size !== 'number' || f.size < 0 || f.size % 1 || f.size > 2097152) throw new Error('Bileşen dosyası geçersiz.'); seen[f.path] = f; total += f.size; });
    if (total > 8388608 || !seen[m.shell] || !/\.html$/.test(m.shell) || !seen[m.sites]) throw new Error('Bileşen boyutu veya girişleri geçersiz.');
    if (m.networkOriginBudget !== undefined && (typeof m.networkOriginBudget !== 'number' || m.networkOriginBudget < 1 || m.networkOriginBudget > 2048 || m.networkOriginBudget % 1)) throw new Error('Invalid signed network origin budget');
    if (!validBudget(m.pluginPackageBudget, 512) || !validBudget(m.pluginStorageBudget, 67108864)) throw new Error('Invalid signed plugin budget');
    if (m.legacyTextOrigins !== undefined) {
      if (!Array.isArray(m.legacyTextOrigins) || m.legacyTextOrigins.length > 128) throw new Error('Metin taşıma tercihi geçersiz.');
      m.legacyTextOrigins.forEach(function (origin) { var u = new root.URL(origin); if (u.origin !== origin || !policyHost(u.hostname) || origin.indexOf('{n}') >= 0) throw new Error('Metin taşıma kökeni geçersiz.'); networkPolicy('FILM-MERKEZI-ORIGINS-1\n' + origin + '\n'); });
    }
    if (m.pluginMinimums !== undefined) {
      var pluginRules = {};
      if (!Array.isArray(m.pluginMinimums) || m.pluginMinimums.length > 256) throw new Error('Eklenti geçiş kuralları geçersiz.');
      m.pluginMinimums.forEach(function (rule) {
        if (!rule || !/^[a-f0-9]{64}$/.test(rule.publisher) || !/^p[0-9]{3}$/.test(rule.id) || !version(rule.version) || pluginRules[rule.publisher + '/' + rule.id]) throw new Error('Eklenti geçiş kuralı geçersiz.');
        pluginRules[rule.publisher + '/' + rule.id] = true;
      });
    }
    if (m.nativeTransport !== undefined && m.nativeTransport !== 1) throw new Error('Native TLS sürümü uyumsuz.');
    if (m.nativeTransport === 1 && (!m.networkPolicy || !seen[m.networkPolicy.file] || !seen[m.networkPolicy.signature] || !/\.txt$/.test(m.networkPolicy.file) || !/\.txt$/.test(m.networkPolicy.signature))) throw new Error('İmzalı TLS izin dosyaları eksik.');
    var entries = {};
    m.scripts.concat(m.styles).forEach(function (p) { if (!seen[p] || entries[p]) throw new Error('Bileşen yükleme sırası geçersiz.'); entries[p] = true; });
    if (m.scripts.some(function (p) { return !/\.js$/.test(p); }) || m.styles.some(function (p) { return !/\.css$/.test(p); })) throw new Error('Bileşen dosya türü geçersiz.');
    return m;
  }
  function sites(text, m) {
    var value = JSON.parse(text), seen = {}, known = {};
    m.files.forEach(function (f) { known[f.path] = true; });
    if (!value || value.schemaVersion !== 1 || !Array.isArray(value.sites) || value.sites.length > 128) throw new Error('Site listesi geçersiz.');
    return value.sites.map(function (s) { if (!s || !/^[a-z][a-z0-9-]{0,63}$/.test(s.id) || seen[s.id] || !Array.isArray(s.modules) || !s.modules.length || s.modules.length > 20) throw new Error('Site kaydı geçersiz.'); seen[s.id] = true; s.modules.forEach(function (p) { if (!known[p] || !/\.js$/.test(p)) throw new Error('Site modülü eksik.'); }); return s.modules; });
  }
  // Bounded DNS tokens; matching is iterative, not a user-supplied regex.
  function policyParts(host) {
    if(typeof host!=='string'||host.length>1024)return null;
    var parts=[],at=0,tokens=0,lastDot=host.lastIndexOf('.');
    while(at<host.length){
      if(host.charAt(at)!=='{'){var end=host.indexOf('{',at);if(end<0)end=host.length;parts.push({literal:host.slice(at,end)});at=end;continue;}
      var close=host.indexOf('}',at),body=host.slice(at+1,close),range=/^(n|hex|a|label):([1-9][0-9]?)-([1-9][0-9]?)$/.exec(body),p;
      if(close<0||++tokens>8)return null;
      if(body==='n')p={kind:'n',min:1,max:6};
      else if(range){p={kind:range[1],min:+range[2],max:+range[3]};if(p.min>p.max||p.max>63)return null;}
      else if(/^[a-z][a-z0-9-]*(?:\|[a-z][a-z0-9-]*)+$/.test(body)){var choices=body.split('|');if(choices.length>16||choices.some(function(s){return s.length>63;}))return null;p={choices:choices};}
      else return null;
      if(at>lastDot&&!p.choices)return null;
      parts.push(p);at=close+1;
    }
    function sample(max){return parts.map(function(p){return p.literal!==undefined?p.literal:p.choices?p.choices[0]:new Array((max?p.max:p.min)+1).join('a'===p.kind||'label'===p.kind?'a':'0');}).join('');}
    if(!policyDNS(sample(false))||!policyDNS(sample(true)))return null;
    return parts;
  }
  function policyDNS(host){return typeof host==='string'&&host.length<=253&&/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)&&!(/^[0-9.]+$/.test(host)||/(?:^|\.)(?:localhost|local)$/.test(host))&&!host.split('.').some(function(s){return s.length>63;});}
  // Bounded DNS tokens; matching is iterative, not a user-supplied regex.
  function policyParts(host) {
    if(typeof host!=='string'||host.length>1024)return null;
    var parts=[],at=0,tokens=0,lastDot=host.lastIndexOf('.');
    while(at<host.length){
      if(host.charAt(at)!=='{'){var end=host.indexOf('{',at);if(end<0)end=host.length;parts.push({literal:host.slice(at,end)});at=end;continue;}
      var close=host.indexOf('}',at),body=host.slice(at+1,close),range=/^(n|hex|a|label):([1-9][0-9]?)-([1-9][0-9]?)$/.exec(body),p;
      if(close<0||++tokens>8)return null;
      if(body==='n')p={kind:'n',min:1,max:6};
      else if(range){p={kind:range[1],min:+range[2],max:+range[3]};if(p.min>p.max||p.max>63)return null;}
      else if(/^[a-z][a-z0-9-]*(?:\|[a-z][a-z0-9-]*)+$/.test(body)){var choices=body.split('|');if(choices.length>16||choices.some(function(s){return s.length>63;}))return null;p={choices:choices};}
      else return null;
      if(at>lastDot&&!p.choices)return null;
      parts.push(p);at=close+1;
    }
    function sample(max){return parts.map(function(p){return p.literal!==undefined?p.literal:p.choices?p.choices[0]:new Array((max?p.max:p.min)+1).join('a'===p.kind||'label'===p.kind?'a':'0');}).join('');}
    if(!policyDNS(sample(false))||!policyDNS(sample(true)))return null;
    return parts;
  }
  function policyDNS(host){return typeof host==='string'&&host.length<=253&&/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)&&!(/^[0-9.]+$/.test(host)||/(?:^|\.)(?:localhost|local)$/.test(host))&&!host.split('.').some(function(s){return s.length>63;});}
  // Bounded DNS tokens; matching is iterative, not a user-supplied regex.
  function policyParts(host) {
    if(typeof host!=='string'||host.length>1024)return null;
    var parts=[],at=0,tokens=0,lastDot=host.lastIndexOf('.');
    while(at<host.length){
      if(host.charAt(at)!=='{'){var end=host.indexOf('{',at);if(end<0)end=host.length;parts.push({literal:host.slice(at,end)});at=end;continue;}
      var close=host.indexOf('}',at),body=host.slice(at+1,close),range=/^(n|hex|a|label):([1-9][0-9]?)-([1-9][0-9]?)$/.exec(body),p;
      if(close<0||++tokens>8)return null;
      if(body==='n')p={kind:'n',min:1,max:6};
      else if(range){p={kind:range[1],min:+range[2],max:+range[3]};if(p.min>p.max||p.max>63)return null;}
      else if(/^[a-z][a-z0-9-]*(?:\|[a-z][a-z0-9-]*)+$/.test(body)){var choices=body.split('|');if(choices.length>16||choices.some(function(s){return s.length>63;}))return null;p={choices:choices};}
      else return null;
      if(at>lastDot&&!p.choices)return null;
      parts.push(p);at=close+1;
    }
    function sample(max){return parts.map(function(p){return p.literal!==undefined?p.literal:p.choices?p.choices[0]:new Array((max?p.max:p.min)+1).join('a'===p.kind||'label'===p.kind?'a':'0');}).join('');}
    if(!policyDNS(sample(false))||!policyDNS(sample(true)))return null;
    return parts;
  }
  function policyDNS(host){return typeof host==='string'&&host.length<=253&&/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)&&!(/^[0-9.]+$/.test(host)||/(?:^|\.)(?:localhost|local)$/.test(host))&&!host.split('.').some(function(s){return s.length>63;});}
  function policyHost(host){return policyParts(host)?host:'';}
  function policyMatch(host,pattern){
    if(!policyDNS(host)||typeof pattern!=='string')return false;
    var wildcard=pattern.slice(0,2)==='*.',parts=policyParts(wildcard?pattern.slice(2):pattern);
    if(!parts)return false;
    function exact(value){
      var states=[0];parts.forEach(function(p){var next={},i,j,k,s,allowed=p.kind==='n'?'0123456789':p.kind==='hex'?'0123456789abcdef':p.kind==='a'?'abcdefghijklmnopqrstuvwxyz0123456789':'abcdefghijklmnopqrstuvwxyz0123456789-';
        for(i=0;i<states.length;i++){s=states[i];if(p.literal!==undefined){if(value.substr(s,p.literal.length)===p.literal)next[s+p.literal.length]=true;}
          else if(p.choices){for(j=0;j<p.choices.length;j++)if(value.substr(s,p.choices[j].length)===p.choices[j])next[s+p.choices[j].length]=true;}
          else for(k=1;k<=p.max&&s+k<=value.length;k++){if(allowed.indexOf(value.charAt(s+k-1))<0)break;if(k>=p.min)next[s+k]=true;}
        }states=Object.keys(next).map(function(n){return +n;});});return states.indexOf(value.length)>=0;
    }
    if(!wildcard)return exact(host);
    for(var i=host.indexOf('.');i>=0;i=host.indexOf('.',i+1))if(exact(host.slice(i+1)))return true;
    return false;
  }
  function networkPolicy(text) {
    if (typeof text !== 'string' || bytes(text).length > 16384 || text.indexOf('FILM-MERKEZI-ORIGINS-1\n') !== 0 || /\r|\uFEFF/.test(text) || text.slice(-1) !== '\n') throw new Error('TLS izin belgesi geçersiz.');
    var rows = text.split('\n').slice(1, -1), seen = {};
    if (!rows.length || rows.length > 128) throw new Error('TLS izin sayısı geçersiz.');
    rows.forEach(function (origin) { var host = origin.replace(/^https:\/\/(?:\*\.)?/, ''); if (origin.indexOf('https://') !== 0 || !policyHost(host) || seen[origin]) throw new Error('TLS origin izni geçersiz.'); seen[origin] = true; });
    return rows;
  }
  root.FilmUpdateVerify = { Trust: Trust, compatible: compatible, requirements: requirements, meets: meets, sameRequirements: sameRequirements, fingerprint: function (key) { return root.crypto.subtle.digest({ name: 'SHA-256' }, binary(key)).then(hex); }, bytes: bytes, sha: sha, pointer: pointer, manifest: manifest, sites: sites, networkPolicy: networkPolicy, policyMatch: policyMatch };
})(window);
