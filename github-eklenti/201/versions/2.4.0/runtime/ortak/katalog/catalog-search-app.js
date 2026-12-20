/* Shared catalog ordering; original provider arrays and episode chronology stay intact. */
(function (root) {
  'use strict';
  function tr(value) {
    return root.FilmI18n ? root.FilmI18n.text(value) : value;
  }
  root.CatalogRuntime.register('ordering', function (Base) {
    var P = Object.create(Base.prototype),
      I = root.ContentIdentity,
      C = root.PlayerCore,
      KEY = 'filmmerkezi.catalog.order.v1';
    var orders = [
      ['source', 'Site sırası'],
      ['new', 'Yeni eklenenler'],
      ['most-viewed', 'En çok izlenenler'],
      ['relevance', 'Alaka'],
      ['release-desc', 'Çıkış tarihi / yılı ↓'],
      ['release-asc', 'Çıkış tarihi / yılı ↑'],
      ['rating', 'IMDb puanı'],
      ['title', 'A–Z']
    ];
    function copySelection(s){var selected=s.catalogSelection||{},value={};if(selected.genres&&selected.genres.length)value.genres=selected.genres.slice().sort();if(selected.local)value.local=true;if(selected.foreign)value.foreign=true;if(selected.dubbed)value.dubbed=true;return value;}
    function score(card, query) {
      return I.score(card, query);
    }
    function compare(a, b) {
      var x = I.name(a.title),
        y = I.name(b.title);
      return x < y
        ? -1
        : x > y
          ? 1
          : (a.year || 9999) - (b.year || 9999) ||
            String(a.contentId || '').localeCompare(String(b.contentId || ''));
    }
    function ordered(items, mode, query) {
      if(root.CatalogRevision&&(mode==='new'||mode==='most-viewed'))return root.CatalogRevision.ordered(items,mode);
      if (
        !mode ||
        mode === 'source' || mode === 'new' || mode === 'most-viewed' ||
        !orders.some(function (v) {
          return v[0] === mode;
        })
      )
        return items.slice();
      return I.withBatch(function () { return items.slice().sort(function (a, b) {
        var n = 0,
          x,
          y;
        if (mode === 'relevance') n = score(b, query) - score(a, query);
        else if (mode === 'title') return compare(a, b);
        else if (mode === 'rating') n = (b.imdb || 0) - (a.imdb || 0);
        else {
          if (!a.year || !b.year) n = (!a.year ? 1 : 0) - (!b.year ? 1 : 0);
          else {
            x = a.releaseDate || a.year + '-00-00';
            y = b.releaseDate || b.year + '-00-00';
            n = x < y ? -1 : x > y ? 1 : 0;
            if (mode === 'release-desc') n = -n;
          }
        }
        return n || compare(a, b);
      }); });
    }
    function context(s) {
      if(s.kind==='list'&&s.section)return s.section;
      return s.kind === 'detail' && s.detail && s.detail.type === 'collection'
        ? 'collection'
        : s.kind === 'list'
          ? s.title === 'Keşfet' || (s.query && s.query.kind === 'discover')
            ? 'discover'
            : s.type === 'series'
              ? 'series'
              : 'movies'
          : s.kind;
    }
    function enabled(s) {
      return (
        s &&
        (['home', 'list', 'search', 'watchlist', 'following', 'history'].indexOf(s.kind) >= 0 ||
          context(s) === 'collection')
      );
    }
    function choices(s) {
      return orders.filter(function (pair) {
        return pair[0] !== 'relevance' || s.kind === 'search';
      });
    }
    function equal(app, a, b) {
      if (!a || !b) return false;
      if (!app.site || !app.site.virtual) return a === b;
      return ((app.hub && app.hub.resolveId(a)) || a) === ((app.hub && app.hub.resolveId(b)) || b);
    }
    P.catalogOrderPrefs = function () {
      if (!this.orderPrefs) {
        this.orderPrefs = { version: 1, values: {} };
        try {
          var d = this.storage && JSON.parse(this.storage.getItem(KEY));
          if (
            d &&
            d.version === 1 &&
            d.values &&
            typeof d.values === 'object' &&
            !Array.isArray(d.values)
          )
            this.orderPrefs = d;
        } catch (ignore) {}
      }
      return this.orderPrefs;
    };
    P.catalogOrderMode = function (s) {
      s = s || this.screen;
      var values = choices(s),
        valid = function (mode) {
          return values.some(function (v) {
            return v[0] === mode;
          });
        };
      if(s.sort==='added')s.sort='new';
      if (valid(s.sort)) return s.sort;
      var saved = this.catalogOrderPrefs().values[(this.siteId || 'all') + ':' + context(s)];
      if(saved==='added')saved='new';
      s.sort = valid(saved) ? saved : ['home','list','search'].indexOf(s.kind)>=0 ? 'new' : 'source';
      return s.sort;
    };
    P.prepareCatalogQuery = function(s){
      if(!s||s.kind!=='list'||s.section==='live')return false;
      var before=JSON.stringify(s.query||{}),mode=this.catalogOrderMode(s);
      s.query=s.query||root.CatalogRuntime.listQuery(s.section);
      if(mode==='source')delete s.query.catalogSort;
      else s.query.catalogSort=mode==='most-viewed'?'most-viewed':'new';
      s.query.catalogSelection=copySelection(s);
      return before!==JSON.stringify(s.query);
    };
    var loadList=P.loadList;
    P.loadList=function(more,force){this.prepareCatalogQuery(this.screen);return loadList.call(this,more,force);};
    P.orderCards = function (items, s) {
      if(root.CatalogRevision)items=items.filter(function(c){return root.CatalogRevision.matches(c,s.catalogSelection);});
      var mode = this.catalogOrderMode(s);
      return ordered(items, mode, s.query);
    };
    P.gridItems = function (screen) {
      var s = screen || this.screen,
        items = s.items || [],
        mode = this.catalogOrderMode(s),
        revision = this.hub ? this.hub.revision : 0,
        query = typeof s.query === 'string' ? s.query : JSON.stringify(s.query || {}),
        safety = root.ContentSafety && root.ContentSafety.revision(),
        cache = s.orderedGrid;
      if (cache && cache.items === items && cache.length === items.length &&
          cache.revision === revision && cache.safety === safety && cache.catalogRevision === s.catalogRevision &&
          cache.selectionKey === (root.CatalogRevision ? root.CatalogRevision.selectionKey(s) : '') && cache.mode === mode && cache.query === query && cache.tab === s.tab && cache.localType === s.localType && cache.type === s.type && cache.section === s.section)
        return cache.value;
      var source = items;
      if(root.CatalogRevision&&s.section==='collections')items=root.CatalogRevision.collections(items);
      if(root.CatalogRevision)items=items.filter(function(c){return root.CatalogRevision.matches(c,s.catalogSelection);});
      if (root.ContentSafety) items = root.ContentSafety.filter(items);
      if(s.kind==='list'&&root.CatalogSections){var library=this.hub;items=items.filter(function(c){return root.CatalogSections.matches(c,s.section||'general',library);});}
      if (s.kind === 'list' && !root.CatalogSections.special(s.section) && s.type)
        items = items.filter(function (c) { return c.type === s.type && c.identityState !== 'pending'; });
      if (s.kind === 'search' && s.tab && s.tab !== 'all')
        items = items.filter(function (c) {
          return c.type === s.tab && c.identityState !== 'pending';
        });
      if (s.localType && s.localType !== 'all') items = items.filter(function(c){return c.type===s.localType;});
      var value = enabled(s) ? this.orderCards(items, s) : items;
      if (s.kind === 'search' && s.selectedMetadataRef)
        value = value.filter(function (card) { return card.searchMatch !== 'possible'; }).concat(
          value.filter(function (card) { return card.searchMatch === 'possible'; }));
      if (s.kind === 'search' && s.selectedSuggestion) {
        var selectedId = s.selectedSuggestion.contentId,
          selectedCard = this.site && this.site.virtual && this.hub && this.hub.card(selectedId);
        if (selectedCard) selectedId = selectedCard.contentId;
        value = value.filter(function (card) { return card.contentId === selectedId; }).concat(
          value.filter(function (card) { return card.contentId !== selectedId; }));
      }
      s.orderedGrid = { items: source, length: source.length, revision: revision, safety:root.ContentSafety && root.ContentSafety.revision(),
        catalogRevision: s.catalogRevision, selectionKey: root.CatalogRevision ? root.CatalogRevision.selectionKey(s) : '', mode: mode, query: query, tab: s.tab, localType:s.localType, type:s.type, section:s.section, value: value };
      return value;
    };
    P.collectionEntries = function (s) {
      var items = s.detail.collectionItems || [],
        self = this,
        entries = items.map(function (item, index) {
          var c = self.hub && self.hub.card((s.collectionMatches || {})[index]),
            value = C.copy(item);
          value.contentId = String(index);
          value.collectionIndex = index;
          value.imdb = (c && c.imdb) || null;
          value.firstSeenAt = (c && c.firstSeenAt) || 0;
          return value;
        });
      return ordered(entries, this.catalogOrderMode(s)).map(function (v) {
        return { item: items[v.collectionIndex], index: v.collectionIndex };
      });
    };
    P.setCatalogOrder = function (mode) {
      var s = this.screen;
      if (
        !choices(s).some(function (v) {
          return v[0] === mode;
        })
      )
        return;
      this.save();
      s.sort = mode;
      s.startRow = 0;
      s.scroll = 0;
      s.collectionStart = 0;
      s.railOffsets = {};
      s.focusKey = s.kind === 'search' ? 'search-sort' : 'catalog-sort';
      var prefs = this.catalogOrderPrefs();
      prefs.values[(this.siteId || 'all') + ':' + context(s)] = mode;
      try {
        if (this.storage) this.storage.setItem(KEY, JSON.stringify(prefs));
      } catch (ignore) {
        this.app.view.toast('Sıralama bu oturumda korunuyor.');
      }
      this.closePanel(false);
      if(s.kind==='list' && ['new','most-viewed','source'].indexOf(mode)>=0){this.prepareCatalogQuery(s);this.loadList(false);}
      else if(s.kind==='home'&&['new','most-viewed'].indexOf(mode)>=0)this.loadHome(false);
      else this.render(true);
      this.focus(s.focusKey);
    };
    var render = P.render,
      renderPanel = P.renderPanel,
      rail = P.rail;
    P.rail = function (title, items, index) {
      var s = this.screen,
        sorted = this.orderCards(items, s),
        wanted = this.orderRenderFocus;
      s.rails[index].items = sorted;
      if (wanted && wanted.railTitle === title) {
        var self = this,
          position = -1;
        sorted.some(function (c, i) {
          if (equal(self, c.contentId, wanted.id)) {
            position = i;
            return true;
          }
          return false;
        });
        if (position >= 0) {
          var first = s.railOffsets[index] || 0;
          if (position < first || position >= first + 12)
            s.railOffsets[index] = Math.max(0, position - 4);
          s.focusKey = 'rail-' + index + '-' + position;
        }
      }
      return rail.call(this, title, sorted, index);
    };
    P.render = function (restore) {
      if (this.suspended) return;
      var intent = this.renderFocusIntent;
      this.renderFocusIntent = null;
      var s = this.screen,
        active = document.activeElement,
        key = active && active.getAttribute('data-focus'),
        card = active && active.catalogCard,
        oldIndex = active && Number(active.getAttribute('data-card-index')),
        railIndex = active && active.getAttribute('data-rail'),
        sameScreen = this.lastRenderedScreen === s,
        outsideShell = active && active !== document.body && !document.getElementById('shell').contains(active);
      this.lastRenderedScreen = s;
      if (this.refreshUnifiedScreen) this.refreshUnifiedScreen();
      this.orderRenderFocus =
        restore && sameScreen && card && !intent
          ? {
              id: card.contentId,
              railTitle:
                railIndex !== null &&
                s &&
                s.rails &&
                s.rails[Number(railIndex)] &&
                s.rails[Number(railIndex)].title
            }
          : null;
      if (s && enabled(s) && this.orderRenderFocus && railIndex === null && s.items) {
        var self = this,
          items = this.gridItems(s),
          position = -1;
        items.some(function (c, i) {
          if (equal(self, c.contentId, card.contentId)) {
            position = i;
            return true;
          }
          return false;
        });
        if (position >= 0) {
          s.focusKey = 'card-' + position;
          if (position < (s.startRow || 0) * 6 || position >= ((s.startRow || 0) + 10) * 6)
            s.startRow = Math.max(0, Math.floor(position / 6) - 3);
          if (isFinite(oldIndex))
            s.scroll = Math.max(
              0,
              (s.scroll || 0) + (Math.floor(position / 6) - Math.floor(oldIndex / 6)) * 430
            );
        }
      }
      render.call(this, restore);
      s = this.screen;
      if (enabled(s)) this.drawOrder();
      if (s && (restore || intent) && !this.panel && !this.editing && !outsideShell) {
        var target = intent || (sameScreen && (this.orderRenderFocus ? s.focusKey : key)) || s.focusKey;
        var tab = document.querySelector('.catalog-nav .active');
        if (!this.focus(target, false) && !this.focus(s.focusKey, false) && !this.focus(tab, false))
          this.focus('search-activate', false);
        var focused = document.activeElement;
        if (focused && focused.getAttribute('data-focus')) s.focusKey = focused.getAttribute('data-focus');
      }
      this.orderRenderFocus = null;
    };
    P.drawOrder = function () {
      if (this.screen && this.screen.section === 'live' && this.app.liveUI) return;
      var s = this.screen, self = this,
        parent = document.getElementById('catalog-content'),
        heading = parent.querySelector('.catalog-list-heading'),
        button = document.createElement('button'),
        mode = this.catalogOrderMode(s),
        focusKey = s.kind === 'search' ? 'search-sort' : 'catalog-sort';
      if (!heading) {
        heading = document.createElement('div');
        heading.className = 'catalog-list-heading catalog-order-heading';
        parent.insertBefore(heading, parent.firstChild);
      }
      button.className = 'quiet-button';
      button.setAttribute('data-focus', focusKey);
      button.textContent = tr(
        'Sırala: ' +
          choices(s).filter(function (v) {
            return v[0] === mode;
          })[0][1]
      );
      button.onclick = function () {
        self.save();
        self.panel = { kind: 'catalog-order', returnKey: focusKey };
        self.renderPanel();
      };
      heading.appendChild(button);
      if(root.CatalogToolbar)root.CatalogToolbar.draw(this,parent,heading,button);
    };
    P.renderPanel = function (key) {
      if(root.CatalogToolbar&&root.CatalogToolbar.panel(this))return;
      if (!this.panel || ['catalog-order', 'search-sort'].indexOf(this.panel.kind) < 0)
        return renderPanel.call(this, key);
      var self = this,
        s = this.screen,
        host = document.getElementById('catalog-modal'),
        box = document.getElementById('catalog-modal-card'),
        mode = this.catalogOrderMode(s);
      host.style.display = 'block';
      box.textContent = '';
      var h = document.createElement('h2');
      h.textContent = tr(s.kind === 'search' ? 'Arama sonuçlarını sırala' : 'İçerikleri sırala');
      box.appendChild(h);
      choices(s).forEach(function (pair) {
        var b = document.createElement('button');
        b.className = mode === pair[0] ? 'tab selected' : 'tab';
        b.textContent = tr(pair[1]);
        b.setAttribute('data-focus', 'sort-' + pair[0]);
        b.className += ' catalog-stacked-option';
        b.onclick = function () {
          self.setCatalogOrder(pair[0]);
        };
        box.appendChild(b);
      });
      var note = document.createElement('p');
      note.className = 'catalog-note';
      note.textContent = tr(
        'Yeni eklenenler ve En çok izlenenler sitelerin sunduğu sıraya dayanır. Yeni sayfalar geldikçe sonuçlar güncellenir.' +
          (context(s) === 'collection'
            ? ' Varsayılan sıra koleksiyonun kendi izleme sırasıdır.'
            : '')
      );
      box.appendChild(note);
      var back = document.createElement('button');
      back.className = 'quiet-button';
      back.textContent = tr('Vazgeç');
      back.setAttribute('data-focus', 'panel-cancel');
      back.onclick = function () {
        self.closePanel(true);
      };
      box.appendChild(back);
      self.focus(key || 'sort-' + mode);
    };
    root.CatalogSearch.score = score;
    root.CatalogSearch.ordered = ordered;
    root.CatalogOrder = {
      ordered: ordered,
      context: context,
      enabled: enabled,
      choices: choices
    };
    function App() {
      Base.apply(this, arguments);
    }
    App.prototype = P;
    P.constructor = App;
    return App;
  });
})(window);
