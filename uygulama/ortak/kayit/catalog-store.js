(function (root) {
  'use strict';
  var copy = root.PlayerCore.copy,
    LIBRARY = 'chainprobe.catalog.library.v1',
    RECORDS = 'chainprobe.catalog.records.v1',
    CACHE = 'chainprobe.catalog.cache.v1';
  function read(storage, key, fallback) {
    if (root.SafeStorage) return root.SafeStorage.read(storage, key, fallback);
    try {
      var value = storage && JSON.parse(storage.getItem(key));
      return value && value.version === 1 ? value : fallback;
    } catch (ignore) {
      return fallback;
    }
  }
  function own(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }
  function minimal(card) {
    card = card && typeof card === 'object' ? card : {};
    var value = {};
    [
      'contentId',
      'providerId',
      'type',
      'pageUrl',
      'title',
      'rawTitle',
      'rawType',
      'rawYear',
      'originalTitle',
      'titleAliases',
      'releaseDate',
      'poster',
      'posterLarge',
      'year',
      'imdb',
      'imdbId',
      'yearHint',
      'identityEvidence',
      'identityCategories',
      'metadataRef',
      'catalogSection',
      'language',
      'languageReference',
      'episode',
      'seriesTitle',
      'seriesPageUrl',
      'nextId'
    ].forEach(function (k) {
      if (card[k] !== undefined) value[k] = copy(card[k]);
    });
    value.title = String(value.title || 'İsimsiz içerik').slice(0, 500);
    return value;
  }
  function Store(storage, notify) {
    this.storage = storage;
    this.notify = notify || function () {};
    this.failed = false;
    this.library = read(storage, LIBRARY, {
      version: 1,
      favorites: [],
      seasons: {}
    });
    if (!Array.isArray(this.library.favorites)) this.library.favorites = [];
    this.library.favorites = this.library.favorites
      .filter(function (x) {
        return x && typeof x.contentId === 'string' && typeof x.pageUrl === 'string';
      })
      .slice(0, 200);
    this.library.seasons =
      this.library.seasons &&
      typeof this.library.seasons === 'object' &&
      !Array.isArray(this.library.seasons)
        ? this.library.seasons
        : {};
    this.records = read(storage, RECORDS, { version: 1, items: {} });
    this.recordSizes = Object.create(null);
    this.records.items =
      this.records.items &&
      typeof this.records.items === 'object' &&
      !Array.isArray(this.records.items)
        ? this.records.items
        : {};
    var items = this.records.items;
    Object.keys(items).forEach(function (key) {
      var item = items[key];
      if (
        !item ||
        !item.card ||
        typeof item.card.contentId !== 'string' ||
        typeof item.card.pageUrl !== 'string'
      )
        delete items[key];
    });
    var self = this;
    if (storage && storage.registerCache)
      storage.registerCache(RECORDS, {
        candidates: function () {
          var protectedIds = Object.create(null);
          self.library.favorites.forEach(function (c) {
            protectedIds[c.contentId] = true;
          });
          if (self.playback)
            self.playback.list().forEach(function (e) {
              protectedIds[e.contentId] = true;
              var row = self.records.items[e.contentId],
                card = row && row.card;
              if (card) {
                if (card.nextId) protectedIds[card.nextId] = true;
                if (card.episode) protectedIds[card.episode.seriesId] = true;
              }
            });
          return Object.keys(self.records.items)
            .filter(function (id) {
              return !protectedIds[id];
            })
            .map(function (id) {
              var row = self.records.items[id], saved = self.recordSizes[id];
              if (!saved || saved.row !== row)
                saved = self.recordSizes[id] = { row: row,
                  bytes: (JSON.stringify(row).length + JSON.stringify(id).length + 3) * 2 };
              return {
                id: id,
                at: self.records.items[id].at || 0,
                bytes: saved.bytes
              };
            });
        },
        evict: function (id) {
          delete self.records.items[id];
          delete self.recordSizes[id];
        },
        serialize: function () {
          return JSON.stringify(self.records);
        }
      });
  }
  Store.prototype.write = function (key, value) {
    try {
      if (this.storage) this.storage.setItem(key, JSON.stringify(value));
      this.failed = false;
    } catch (ignore) {
      if (!this.failed)
        this.notify('Depolama kullanılamıyor; değişiklikler bu oturumda korunuyor.');
      this.failed = true;
    }
  };
  Store.prototype.get = function (id) {
    return own(this.records.items, id) ? copy(this.records.items[id].card) : null;
  };
  Store.prototype.remember = function (card, defer) {
    if (!card || !card.contentId || !card.pageUrl) return;
    var previous = this.get(card.contentId),
      value = minimal(card);
    if (value.nextId === undefined && previous && previous.nextId) value.nextId = previous.nextId;
    if (
      value.type === 'series' &&
      previous &&
      previous.languageReference &&
      !value.languageReference
    ) {
      value.language = previous.language;
      value.languageReference = previous.languageReference;
    }
    this.records.items[card.contentId] = { at: Date.now(), card: value };
    var items = this.records.items,
      keys = Object.keys(items).sort(function (a, b) {
        return items[b].at - items[a].at;
      });
    var protectedIds = {};
    if (this.playback)
      this.playback.list().forEach(function (entry) {
        protectedIds[entry.contentId] = true;
        var item = items[entry.contentId];
        if (item) {
          if (item.card.nextId) protectedIds[item.card.nextId] = true;
          if (item.card.episode) protectedIds[item.card.episode.seriesId] = true;
        }
      });
    keys
      .filter(function (key) {
        return !protectedIds[key];
      })
      .slice(Math.max(0, 600 - Object.keys(protectedIds).length))
      .forEach(function (key) {
        delete items[key];
        delete this.recordSizes[key];
      }, this);
    if (!defer) this.write(RECORDS, this.records);
  };
  Store.prototype.rememberMany = function (cards) {
    var self = this;
    cards.forEach(function (card) {
      self.remember(card, true);
    });
    this.write(RECORDS, this.records);
  };
  Store.prototype.rememberPlayback = function (content) {
    if (content.type === 'episode' && content.episode) {
      var list = content.episodes || [],
        index = -1;
      list.some(function (e, i) {
        if (e.contentId === content.contentId) {
          index = i;
          return true;
        }
        return false;
      });
      var next = index >= 0 && list[index + 1];
      content = copy(content);
      content.nextId = next ? next.contentId : '';
      if (next) this.remember(next);
      this.remember({
        contentId: content.episode.seriesId,
        type: 'series',
        pageUrl: content.seriesPageUrl,
        title: content.seriesTitle,
        poster: content.poster,
        posterLarge: content.posterLarge || ''
      });
    }
    this.remember(content);
  };
  Store.prototype.linkEpisodes = function (detail) {
    var self = this,
      existing = Object.keys(this.records.items);
    detail.episodes.forEach(function (episode, i) {
      if (existing.indexOf(episode.contentId) < 0) return;
      var value = copy(episode),
        next = detail.episodes[i + 1];
      value.nextId = next ? next.contentId : '';
      if (next) self.remember(next, true);
      self.remember(value, true);
    });
    this.write(RECORDS, this.records);
  };
  Store.prototype.favorites = function () {
    return copy(this.library.favorites);
  };
  Store.prototype.has = function (id) {
    return this.library.favorites.some(function (x) {
      return x.contentId === id;
    });
  };
  Store.prototype.toggle = function (card) {
    var list = this.library.favorites,
      index = -1;
    list.some(function (x, i) {
      if (x.contentId === card.contentId) {
        index = i;
        return true;
      }
      return false;
    });
    if (index >= 0) list.splice(index, 1);
    else {
      if (list.length >= 200) {
        this.notify('Listem dolu (200 içerik). Yeni eklemek için bir içeriği çıkarın.');
        return false;
      }
      list.unshift(minimal(card));
    }
    this.write(LIBRARY, this.library);
    if (this.storage && this.storage.protectionChanged) this.storage.protectionChanged();
    return true;
  };
  Store.prototype.season = function (id, value) {
    if (value !== undefined) {
      this.library.seasons[id] = value;
      this.write(LIBRARY, this.library);
    }
    return own(this.library.seasons, id) ? Number(this.library.seasons[id]) : null;
  };
  Store.prototype.continueWatching = function (entries) {
    var self = this,
      used = {},
      result = [],
      byId = {};
    entries.forEach(function (e) {
      byId[e.contentId] = e;
    });
    entries.forEach(function (entry) {
      var card = self.get(entry.contentId);
      if (!card || (entry.position < 5 && !entry.completed && entry.watchState !== 'unwatched'))
        return;
      var series = card.type === 'episode' && card.episode,
        key = series ? card.episode.seriesId : card.contentId;
      if (used[key]) return;
      used[key] = true;
      if (series) {
        var target = card,
          state = entry,
          visited = {};
        while (state && state.completed && target) {
          if (visited[target.contentId]) {
            target = null;
            break;
          }
          visited[target.contentId] = true;
          target = self.get(target.nextId);
          state = target && byId[target.contentId];
        }
        if (!target) return;
        var seriesCard = self.get(key);
        if (!seriesCard) return;
        seriesCard.resumeId = target.contentId;
        seriesCard.resumeLabel =
          target.episode.season + '. Sezon ' + target.episode.number + '. Bölüm';
        seriesCard.progress = state && state.duration ? state.position / state.duration : 0;
        result.push(seriesCard);
      } else if (!entry.completed) {
        card.progress = entry.duration ? entry.position / entry.duration : 0;
        result.push(card);
      }
    });
    return result;
  };
  Store.prototype.resumeEpisode = function (detail, entries) {
    var index = {},
      latest = null;
    detail.episodes.forEach(function (e, i) {
      index[e.contentId] = i;
    });
    entries.some(function (e) {
      if (
        own(index, e.contentId) &&
        (e.position >= 5 || e.completed || e.watchState === 'unwatched')
      ) {
        latest = e;
        return true;
      }
      return false;
    });
    if (!latest) return detail.episodes[0] || null;
    var i = index[latest.contentId],
      byId = {};
    entries.forEach(function (e) {
      byId[e.contentId] = e;
    });
    while (
      i < detail.episodes.length &&
      own(byId, detail.episodes[i].contentId) &&
      byId[detail.episodes[i].contentId].completed
    )
      i++;
    return detail.episodes[i] || null;
  };
  // Dictionary encoding keeps every JSON field while sharing repeated card keys and text.
  function packPage(value) {
    var strings = [], ids = Object.create(null);
    function collect(item) {
      if (typeof item === 'string') { ids[item] = true; return; }
      if (!item || typeof item !== 'object') return;
      if (Array.isArray(item)) item.forEach(collect);
      else Object.keys(item).forEach(function (key) { ids[key] = true; collect(item[key]); });
    }
    collect(value);
    strings = Object.keys(ids).sort();
    strings.forEach(function (text, index) { ids[text] = index; });
    function stringId(text) { return ids[text]; }
    function encode(item) {
      if (typeof item === 'string') return stringId(item);
      if (typeof item === 'number') return [2, item];
      if (item === null || typeof item === 'boolean') return item;
      var result;
      if (Array.isArray(item)) return [0].concat(item.map(encode));
      result = [1];
      Object.keys(item).forEach(function (key) { result.push(stringId(key), encode(item[key])); });
      return result;
    }
    var tree = encode(value);
    var previous = '';
    strings = strings.map(function (text) {
      var common = 0;
      while (common < text.length && common < previous.length && text.charAt(common) === previous.charAt(common)) common++;
      var encoded = common > 6 ? [common, text.slice(common)] : text;
      previous = text;
      return encoded;
    });
    return { strings: strings, tree: tree };
  }
  function unpackPage(packed) {
    if (!packed || !Array.isArray(packed.strings)) throw new Error('Invalid catalog page');
    var previous = '', strings = packed.strings.map(function (item) {
      var text = item;
      if (Array.isArray(item) && item.length === 2 && typeof item[0] === 'number' && item[0] % 1 === 0 &&
          item[0] >= 0 && item[0] <= previous.length && typeof item[1] === 'string')
        text = previous.slice(0, item[0]) + item[1];
      if (typeof text !== 'string' || text.length > 1000000) throw new Error('Invalid catalog text');
      previous = text;
      return text;
    }), count = 0;
    function text(index) {
      if (typeof index !== 'number' || index % 1 || index < 0 || index >= strings.length) throw new Error('Invalid catalog text');
      return strings[index];
    }
    function decode(item, depth) {
      if (++count > 200000 || depth > 64) throw new Error('Catalog page too complex');
      if (typeof item === 'number') return text(item);
      if (item === null || typeof item === 'boolean') return item;
      if (!Array.isArray(item)) throw new Error('Invalid catalog value');
      if (item[0] === 0) return item.slice(1).map(function (v) { return decode(v, depth + 1); });
      if (item[0] === 2 && item.length === 2 && typeof item[1] === 'number') return item[1];
      if (item[0] !== 1 || item.length % 2 !== 1) throw new Error('Invalid catalog object');
      var object = {}, i, key;
      for (i = 1; i < item.length; i += 2) {
        key = text(item[i]);
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw new Error('Invalid catalog key');
        object[key] = decode(item[i + 1], depth + 1);
      }
      return object;
    }
    return decode(packed.tree, 0);
  }
  function Cache(storage, clock) {
    this.storage = storage;
    this.now = clock || Date.now;
    this.limit = 1024 * 1024;
    this.failed = false;
    this.epoch = 0;
    this.data = read(storage, CACHE, { version: 1, items: {} });
    this.sizes = Object.create(null);
    this.data.items =
      this.data.items && typeof this.data.items === 'object' && !Array.isArray(this.data.items)
        ? this.data.items
        : {};
    var self = this,
      items = this.data.items;
    Object.keys(items).forEach(function (key) {
      var item = items[key];
      if (!item || (!item.value && !item.packed) || typeof item.at !== 'number') delete items[key];
    });
    this.trim();
    if (storage && storage.registerCache)
      storage.registerCache(CACHE, {
        candidates: function () {
          return Object.keys(self.data.items).map(function (id) {
            var item = self.data.items[id];
            return {
              id: id,
              at: item.used || item.at,
              priority: item.packed ? 1 : 0,
              bytes: self.entryBytes(id) + 2
            };
          });
        },
        evict: function (id) {
          delete self.data.items[id];
          delete self.sizes[id];
        },
        serialize: function () {
          return self.serialize();
        }
      });
  }
  Cache.prototype.entryBytes = function (key) {
    var item = this.data.items[key], saved = this.sizes[key];
    if (!saved || saved.item !== item || saved.used !== item.used) {
      saved = { item: item, used: item.used,
        text: JSON.stringify(item) };
      saved.bytes = (JSON.stringify(key).length + 1 + saved.text.length) * 2;
      this.sizes[key] = saved;
    }
    return saved.bytes;
  };
  Cache.prototype.trim = function () {
    var self = this,
      keys = Object.keys(this.data.items).sort(function (a, b) {
        return Number(!!self.data.items[a].packed) - Number(!!self.data.items[b].packed) ||
          self.data.items[a].used - self.data.items[b].used;
      });
    var bytes = JSON.stringify({ version: 1, items: {} }).length * 2;
    keys.forEach(function (key, index) { bytes += self.entryBytes(key) + (index ? 2 : 0); });
    while (bytes > this.limit && keys.length) {
      var key = keys.shift();
      bytes -= self.entryBytes(key) + (keys.length ? 2 : 0);
      delete this.data.items[key];
      delete this.sizes[key];
    }
  };
  Cache.prototype.serialize = function () {
    var self = this;
    return '{"version":1,"items":{' + Object.keys(this.data.items).map(function (key) {
      self.entryBytes(key);
      return JSON.stringify(key) + ':' + self.sizes[key].text;
    }).join(',') + '}}';
  };
  Cache.prototype.persist = function () {
    try {
      if (this.storage) this.storage.setItem(CACHE, this.serialize());
      this.failed = false;
    } catch (ignore) { this.failed = true; }
  };
  Cache.prototype.get = function (key, ttl) {
    var item = this.entry(key);
    if (!item || !item.at) return null;
    try {
      if (!item.packed) item.used = this.now();
      return { value: item.packed ? unpackPage(item.packed) : copy(item.value), at: item.at,
        stale: this.now() - item.at >= (typeof ttl === 'number' ? ttl : 600000) };
    } catch (ignore) { return null; }
  };
  Cache.prototype.entry = function (key) {
    return own(this.data.items, key) && this.data.items[key];
  };
  Cache.prototype.isFresh = function (key, ttl) {
    var entry = this.entry(key), age = entry && this.now() - entry.at;
    return !!entry && age >= 0 && age < ttl;
  };
  Cache.prototype.retainPages = function (keys) {
    var self = this, keep = Object.create(null), changed = false;
    keys.forEach(function (key) { keep[key] = true; });
    Object.keys(this.data.items).forEach(function (key) {
      if (self.data.items[key].packed && !keep[key]) {
        delete self.data.items[key]; delete self.sizes[key]; changed = true;
      }
    });
    if (changed) this.persist();
  };
  Cache.prototype.putPage = function (key, value) {
    var now = this.now(), packed = packPage(value);
    var entry = { at: now, used: now, packed: packed };
    if ((JSON.stringify(key).length + JSON.stringify(entry).length + 32) * 2 > this.limit) return false;
    this.data.items[key] = entry;
    this.trim();
    this.persist();
    return !this.failed && this.data.items[key] === entry;
  };
  Cache.prototype.putPrepared = function (key, value) {
    return this.putPage(key, value);
  };
  Cache.prototype.put = function (key, value) {
    this.data.items[key] = {
      at: this.now(),
      used: this.now(),
      value: copy(value)
    };
    this.trim();
    this.persist();
  };
  Cache.prototype.clear = function () {
    this.epoch++;
    this.data.items = {};
    this.sizes = Object.create(null);
    try {
      if (this.storage) this.storage.removeItem(CACHE);
    } catch (ignore) {}
  };
  root.CatalogStore = Store;
  root.CatalogCache = Cache;
})(window);
