(function () {
  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
  ready(function () {
    // Auto-submit collection filters and sort
    document.querySelectorAll('[data-wp-autosubmit]').forEach(function (el) {
      el.addEventListener('change', function () {
        var f = el.form || el.closest('form');
        if (f) f.submit();
      });
    });
    // Cart icon: slide the cart drawer open at every width.
    // The link still goes to the cart page if the drawer is missing or never loads.
    var cartDrawer = document.getElementById('cart-drawer');
    if (cartDrawer) cartDrawer.setAttribute('no-persist', '');
    function openCart() {
      return Promise.race([
        customElements.whenDefined('theme-drawer'),
        new Promise(function (_, fail) { setTimeout(function () { fail(new Error('cart drawer did not load')); }, 4000); })
      ]).then(function () { if (!cartDrawer.isOpen) cartDrawer.open(); });
    }
    function frame() { return new Promise(function (done) { requestAnimationFrame(function () { done(); }); }); }
    function wait(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }
    // Let the new cart contents finish drawing before the drawer moves, so the slide has the page to itself
    async function cartReady(wasEmpty) {
      var limit = performance.now() + 1500;
      while (wasEmpty && cartDrawer.querySelector('[data-cart-drawer-empty]') && performance.now() < limit) await frame();
      await frame();
      try {
        var running = (await import('@theme/utilities')).viewTransition.current;
        if (running) await Promise.race([running, wait(600)]);
      } catch (e) { /* no view transition to wait for */ }
      var photos = Array.prototype.slice.call(cartDrawer.querySelectorAll('.cart-items__media-image')).slice(0, 4);
      await Promise.race([Promise.all(photos.map(function (i) { return i.decode().catch(function () {}); })), wait(500)]);
      await frame();
    }
    document.querySelectorAll('[data-wp-cart]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        if (!cartDrawer || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        openCart().catch(function (err) { console.error('[wp-cart]', err); window.location.href = link.href; });
      });
    });
    // Cart count on the header icon, kept in step with every cart change
    function setCount(n) {
      document.querySelectorAll('[data-wp-cart]').forEach(function (l) { l.setAttribute('aria-label', n > 0 ? 'Cart (' + n + ')' : 'Cart'); });
      document.querySelectorAll('[data-wp-cart-count]').forEach(function (c) { c.textContent = n; c.hidden = n < 1; });
    }
    var events = import('@shopify/events');
    events.then(function (m) {
      document.addEventListener(m.StandardEvents.cartLinesUpdate, function (e) {
        if (e.promise) e.promise.then(function (r) { if (r && r.cart && typeof r.cart.totalQuantity === 'number') setCount(r.cart.totalQuantity); }).catch(function () {});
      });
    }).catch(function (err) { console.error('[wp-cart]', err); });
    // Loading screen while the cart is working
    var loader = document.createElement('div');
    loader.className = 'wp-s wp-loader';
    loader.inert = true;
    loader.innerHTML = '<div class="wp-loader__card"><span class="wp-loader__art" aria-hidden="true"><i class="wp-loader__sun"></i><i class="wp-loader__sea"></i></span><p class="wp-hand wp-loader__text" role="status"></p></div>';
    document.body.appendChild(loader);
    var loaderTimer;
    function loading(text) {
      clearTimeout(loaderTimer);
      loader.classList.toggle('is-on', !!text);
      loader.inert = !text;
      if (text) loader.querySelector('[role=status]').textContent = text;
      // Never trap the shopper: the screen always clears itself
      if (text) loaderTimer = setTimeout(function () { loading(''); }, 20000);
    }
    window.addEventListener('pageshow', function (e) { if (e.persisted) loading(''); });
    // On desktop the drawer is not modal, so a click on the dimmed page (painted by body) closes it
    document.addEventListener('click', function (e) {
      if (e.target === document.body && cartDrawer && cartDrawer.isOpen && window.matchMedia('(min-width: 990px)').matches) cartDrawer.close();
    });
    // Header search: the icon opens a full-width bar with live suggestions.
    // Without JavaScript the icon is a plain link to the search page.
    (function () {
      var panel = document.querySelector('[data-wp-spanel]');
      var icon = document.querySelector('[data-wp-search]');
      if (!panel || !icon) return;
      var input = panel.querySelector('input[name=q]');
      var idle = panel.querySelector('[data-wp-search-idle]');
      var box = panel.querySelector('[data-wp-search-results]');
      var status = panel.querySelector('[data-wp-search-status]');
      var menu = document.querySelector('.wp-mnav');
      var timer, request, last = '';
      function make(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
      function link(cls, url, text) { var n = make('a', cls, text); n.href = url; return n; }
      function price(v) {
        var n = parseFloat(v);
        if (isNaN(n)) return '';
        try { return new Intl.NumberFormat(document.documentElement.lang || 'en', { style: 'currency', currency: panel.dataset.currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n); }
        catch (e) { return String(v); }
      }
      function showIdle() { last = ''; if (request) request.abort(); idle.hidden = false; box.hidden = true; status.textContent = ''; }
      function setOpen(open, refocus) {
        panel.hidden = !open;
        icon.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) { if (menu) menu.removeAttribute('open'); input.focus(); input.select(); search(); }
        else { clearTimeout(timer); if (request) request.abort(); last = ''; if (refocus) icon.focus(); }
      }
      function chips(list, label, text) {
        if (!list || !list.length) return;
        box.appendChild(make('p', 'wp-hand wp-spanel__label', label));
        var row = make('div', 'wp-spanel__chips');
        list.slice(0, 8).forEach(function (x) { row.appendChild(link('wp-chip', x.url, text(x))); });
        box.appendChild(row);
      }
      function draw(term, res) {
        var products = res.products || [], collections = res.collections || [], queries = res.queries || [];
        box.textContent = '';
        if (products.length) {
          box.appendChild(make('p', 'wp-hand wp-spanel__label', 'Catch of the day'));
          var grid = make('div', 'wp-spanel__grid');
          products.slice(0, 6).forEach(function (p) {
            var a = link('wp-spanel__item', p.url);
            var pic = make('span', 'wp-spanel__pic' + ((p.tags || []).indexOf('white-bg') > -1 ? ' wp-white-bg' : ''));
            var src = (p.featured_image && p.featured_image.url) || p.image;
            if (src) {
              var img = make('img');
              var u = new URL(src, window.location.href);
              u.searchParams.set('width', '400');
              img.src = u.href; img.alt = ''; img.loading = 'lazy';
              pic.appendChild(img);
            }
            a.appendChild(pic);
            a.appendChild(make('span', 'wp-spanel__name', p.title));
            a.appendChild(make('span', 'wp-spanel__price', price(p.price)));
            grid.appendChild(a);
          });
          box.appendChild(grid);
          var all = new URL(panel.dataset.searchUrl, window.location.href);
          all.searchParams.set('q', term);
          all.searchParams.set('type', 'product');
          all.searchParams.set('options[prefix]', 'last');
          box.appendChild(link('wp-btn wp-btn--primary wp-spanel__all', all.href, 'See all results'));
        } else {
          box.appendChild(make('p', 'wp-spanel__none', 'Nothing washed ashore for \u201c' + term + '\u201d. Try a shorter word like tee, cap or bag.'));
        }
        chips(collections.slice(0, 4).concat(queries.slice(0, 4)), 'Also try', function (x) { return x.title || x.text; });
        idle.hidden = products.length + collections.length + queries.length > 0;
        box.hidden = false;
        status.textContent = products.length ? products.length + (products.length === 1 ? ' product suggestion' : ' product suggestions') : 'No product suggestions';
      }
      async function search() {
        var term = input.value.trim();
        if (term.length < 2) { showIdle(); return; }
        if (term === last) return;
        last = term;
        if (request) request.abort();
        var mine = request = new AbortController();
        try {
          var q = new URLSearchParams({ q: term, 'resources[type]': 'product,collection,query', 'resources[limit]': '6', 'resources[limit_scope]': 'each', 'resources[options][unavailable_products]': 'last' });
          var res = await fetch(panel.dataset.url + '.json?' + q, { signal: mine.signal, headers: { Accept: 'application/json' } });
          if (!res.ok) throw new Error('suggest ' + res.status);
          var data = await res.json();
          if (mine === request && !panel.hidden) draw(term, data.resources.results);
        } catch (err) {
          // Suggestions are a bonus: on failure the bar still searches on Enter
          if (err.name !== 'AbortError' && mine === request) showIdle();
        }
      }
      icon.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        setOpen(panel.hidden, true);
      });
      panel.querySelector('[data-wp-search-close]').addEventListener('click', function () { setOpen(false, true); });
      input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(search, 220); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) setOpen(false, true); });
      document.addEventListener('click', function (e) { if (!panel.hidden && !panel.contains(e.target) && !icon.contains(e.target)) setOpen(false, false); });
      if (menu) menu.addEventListener('toggle', function () { if (menu.open && !panel.hidden) setOpen(false, false); });
    })();
    // Wishlist: hearts save products in this browser (localStorage), the header heart opens the list.
    // Hearts stay hidden if the header has the wishlist switched off.
    (function () {
      var panel = document.querySelector('[data-wp-wpanel]');
      if (!panel) return;
      var KEY = 'wp-wishlist';
      var list = panel.querySelector('[data-wp-wish-list]');
      var icon = document.querySelector('.wp-icons [data-wp-wish-open]');
      var menu = document.querySelector('.wp-mnav');
      var root = (window.Shopify && Shopify.routes && Shopify.routes.root) || '/';
      var opener = null;
      function read() {
        try { var v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(function (h) { return typeof h === 'string'; }) : []; }
        catch (e) { return []; }
      }
      var saved = read();
      function write() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private mode: the list lasts for this page only */ } }
      function make(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
      function price(cents) {
        try { return new Intl.NumberFormat(document.documentElement.lang || 'en', { style: 'currency', currency: panel.dataset.currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(cents / 100); }
        catch (e) { return String(cents / 100); }
      }
      function sync() {
        document.querySelectorAll('[data-wp-wish]').forEach(function (b) {
          var on = saved.indexOf(b.dataset.wpWish) > -1;
          var name = (b.getAttribute('aria-label') || '').replace(/^(Save|Remove) /, '').replace(/ (to|from) wishlist$/, '');
          b.hidden = false;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.setAttribute('aria-label', (on ? 'Remove ' : 'Save ') + name + (on ? ' from wishlist' : ' to wishlist'));
          b.title = on ? 'Saved to wishlist' : 'Save to wishlist';
        });
        document.querySelectorAll('[data-wp-wish-count]').forEach(function (c) { c.textContent = saved.length; c.hidden = saved.length === 0; });
        document.querySelectorAll('[data-wp-wish-total]').forEach(function (c) { c.textContent = saved.length ? '(' + saved.length + ')' : ''; });
        if (icon) icon.setAttribute('aria-label', 'Wishlist' + (saved.length ? ' (' + saved.length + ')' : ''));
      }
      function toggle(handle) {
        var i = saved.indexOf(handle);
        if (i > -1) saved.splice(i, 1); else saved.unshift(handle);
        write(); sync();
      }
      function empty() {
        list.textContent = '';
        list.appendChild(make('p', 'wp-hand wp-spanel__label', 'Nothing saved yet'));
        list.appendChild(make('p', 'wp-spanel__none', 'Tap the heart on any product to keep it here for later. Walang problema, no rush.'));
      }
      async function draw() {
        if (!saved.length) { empty(); return; }
        list.setAttribute('aria-busy', 'true');
        var handles = saved.slice();
        var found = await Promise.all(handles.map(function (h) {
          return fetch(root + 'products/' + encodeURIComponent(h) + '.js', { headers: { Accept: 'application/json' } })
            .then(function (r) { return r.ok ? r.json() : (r.status === 404 ? 'gone' : null); })
            .catch(function () { return null; });
        }));
        // Products that no longer exist drop off the list
        var gone = handles.filter(function (h, i) { return found[i] === 'gone'; });
        if (gone.length) { saved = saved.filter(function (h) { return gone.indexOf(h) < 0; }); write(); sync(); }
        list.removeAttribute('aria-busy');
        var items = found.filter(function (p) { return p && p !== 'gone'; });
        if (!items.length) { if (!saved.length) empty(); else { list.textContent = ''; list.appendChild(make('p', 'wp-spanel__none', 'Your wishlist could not load right now. Try again in a moment.')); } return; }
        list.textContent = '';
        list.appendChild(make('p', 'wp-hand wp-spanel__label', items.length === 1 ? '1 saved treasure' : items.length + ' saved treasures'));
        var grid = make('div', 'wp-spanel__grid');
        items.forEach(function (p) {
          var row = make('div', 'wp-wish__row');
          var a = make('a', 'wp-spanel__item'); a.href = p.url;
          var pic = make('span', 'wp-spanel__pic' + ((p.tags || []).indexOf('white-bg') > -1 ? ' wp-white-bg' : ''));
          if (p.featured_image) {
            var img = document.createElement('img');
            var src = p.featured_image.indexOf('//') === 0 ? 'https:' + p.featured_image : p.featured_image;
            img.src = src + (src.indexOf('?') > -1 ? '&' : '?') + 'width=400';
            img.alt = ''; img.loading = 'lazy';
            pic.appendChild(img);
          }
          a.appendChild(pic);
          a.appendChild(make('span', 'wp-spanel__name', p.title));
          a.appendChild(make('span', 'wp-spanel__price', p.available ? price(p.price) : 'Sold out'));
          var x = make('button', 'wp-wish__x');
          x.type = 'button';
          x.setAttribute('aria-label', 'Remove ' + p.title + ' from wishlist');
          x.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>';
          x.addEventListener('click', function () {
            toggle(p.handle);
            var next = row.nextElementSibling || row.previousElementSibling;
            row.remove();
            var left = grid.children.length;
            if (!left) { empty(); panel.querySelector('[data-wp-wish-close]').focus(); return; }
            list.querySelector('.wp-spanel__label').textContent = left === 1 ? '1 saved treasure' : left + ' saved treasures';
            next.querySelector('.wp-wish__x').focus();
          });
          row.appendChild(a); row.appendChild(x);
          grid.appendChild(row);
        });
        list.appendChild(grid);
      }
      function setOpen(open, from) {
        panel.hidden = !open;
        document.querySelectorAll('[data-wp-wish-open]').forEach(function (b) { b.setAttribute('aria-expanded', open ? 'true' : 'false'); });
        if (open) {
          opener = from || icon;
          if (menu) menu.removeAttribute('open');
          var search = document.querySelector('[data-wp-spanel]:not([hidden])');
          if (search) { var sc = search.querySelector('[data-wp-search-close]'); if (sc) sc.click(); }
          draw();
          panel.querySelector('[data-wp-wish-close]').focus();
        } else if (from !== false && opener && opener.offsetParent) opener.focus();
      }
      document.addEventListener('click', function (e) {
        var heart = e.target.closest('[data-wp-wish]');
        if (heart) { e.preventDefault(); toggle(heart.dataset.wpWish); return; }
        var open = e.target.closest('[data-wp-wish-open]');
        if (open) { e.preventDefault(); setOpen(panel.hidden, open); return; }
        if (e.target.closest('[data-wp-wish-close]')) { setOpen(false); return; }
        if (!panel.hidden && !panel.contains(e.target) && e.target.isConnected) setOpen(false, false);
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) setOpen(false); });
      if (menu) menu.addEventListener('toggle', function () { if (menu.open && !panel.hidden) setOpen(false, false); });
      // Keep other open tabs in step
      window.addEventListener('storage', function (e) { if (e.key === KEY) { saved = read(); sync(); if (!panel.hidden) draw(); } });
      sync();
    })();
    // Add to cart without leaving the page, then slide the cart drawer open.
    // "Buy it now" and pages without the drawer keep the normal form submit.
    document.querySelectorAll('.wp-card form, #wp-product-form, [data-wp-set-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        var items = cartDrawer && cartDrawer.querySelector('cart-items-component');
        if (!items) return;
        if (e.submitter && e.submitter.name === 'checkout') { loading('Paddling to checkout...'); return; }
        e.preventDefault();
        if (form.dataset.wpBusy) return;
        form.dataset.wpBusy = '1';
        var button = e.submitter || form.querySelector('[type=submit]');
        if (button) { button.classList.add('is-loading'); button.setAttribute('aria-busy', 'true'); }
        loading('Adding to your cart...');
        addToCart(form, items.dataset.sectionId).then(function (leaving) {
          delete form.dataset.wpBusy;
          if (button) { button.classList.remove('is-loading'); button.removeAttribute('aria-busy'); }
          if (!leaving) loading('');
        });
      });
    });
    // The checkout button in the cart shows it is working
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.cart__checkout-button');
      if (!b || b.disabled) return;
      b.classList.add('is-loading');
      setTimeout(function () { b.classList.remove('is-loading'); }, 8000);
    });
    function formMessage(form, text) {
      var el = form.querySelector('.wp-form-msg');
      if (!el) {
        el = document.createElement('p');
        el.className = 'wp-form-msg';
        el.setAttribute('role', 'alert');
        form.appendChild(el);
      }
      el.textContent = text;
      el.hidden = !text;
    }
    async function addToCart(form, sectionId) {
      var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
      var added = false;
      var stop = new AbortController();
      var slow = setTimeout(function () { stop.abort(); }, 15000);
      formMessage(form, '');
      try {
        var body = new FormData(form);
        body.append('sections', sectionId);
        var res = await fetch(root + 'cart/add.js', { method: 'POST', body: body, headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, signal: stop.signal });
        var data = await res.json();
        if (!res.ok || data.status) { formMessage(form, data.description || data.message || 'Sorry, we could not add that. Please try again.'); return; }
        added = true;
        var cart = await (await fetch(root + 'cart.js', { headers: { Accept: 'application/json' }, signal: stop.signal })).json();
        var CartLinesUpdateEvent = (await events).CartLinesUpdateEvent;
        var wasEmpty = !!cartDrawer.querySelector('[data-cart-drawer-empty]');
        var deferred = CartLinesUpdateEvent.createPromise();
        // One item (product forms) or several (set builder: items[n][id])
        var lines = body.get('id') ? [{ merchandiseId: String(body.get('id')), quantity: Number(body.get('quantity')) || 1 }] : [];
        for (var n = 0; body.get('items[' + n + '][id]'); n++) lines.push({ merchandiseId: String(body.get('items[' + n + '][id]')), quantity: Number(body.get('items[' + n + '][quantity]')) || 1 });
        form.dispatchEvent(new CartLinesUpdateEvent({
          action: 'add',
          context: 'product',
          lines: lines,
          promise: deferred.promise
        }));
        deferred.resolve({ cart: CartLinesUpdateEvent.createCartFromAjaxResponse(cart), detail: { items: cart.items, sections: data.sections, source: 'wp-theme', didError: false } });
        setCount(cart.item_count);
        await cartReady(wasEmpty);
        loading('');
        await openCart();
      } catch (err) {
        console.error('[wp-cart]', err);
        // The item may already be in the cart, so show the cart instead of adding it twice
        if (added) { window.location.href = root + 'cart'; return true; }
        formMessage(form, err.name === 'AbortError' ? 'This is taking too long. Please check your cart before trying again.' : 'Sorry, something went wrong. Please try again.');
      } finally {
        clearTimeout(slow);
      }
    }
    // Christmas set builder (snippets/wp-gift-card): one pick per step, both items go to the cart together.
    // The price comes from an automatic "buy X get Y" discount in the admin, not from this code.
    (function () {
      var sets = document.querySelectorAll('[data-wp-set]');
      if (!sets.length) return;
      function make(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
      function money(c) {
        var cur = (window.Shopify && window.Shopify.currency && window.Shopify.currency.active) || 'PHP';
        try { return new Intl.NumberFormat('en-PH', { style: 'currency', currency: cur, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(c / 100); }
        catch (e) { return (c / 100).toFixed(0); }
      }
      function values(prod, k) { var out = []; prod.variants.forEach(function (v) { if (out.indexOf(v.options[k]) < 0) out.push(v.options[k]); }); return out; }
      // In stock, and not the exact item step 1 took when only one is left
      function usable(v, avoid) { return v.available && !(avoid && v.id === avoid && v.two === false); }
      // A value is pickable if some usable variant has it and agrees with the options chosen before it
      function possible(prod, sel, k, val, avoid) {
        return prod.variants.some(function (v) { return usable(v, avoid) && v.options[k] === val && v.options.every(function (o, j) { return j >= k || o === sel[j]; }); });
      }
      function find(prod, sel) { return prod.variants.find(function (v) { return v.options.every(function (o, j) { return o === sel[j]; }); }); }
      function isColor(name) { return /^colou?r$/i.test(name); }

      sets.forEach(function (dlg) {
        var form = dlg.querySelector('form');
        var add = dlg.querySelector('[data-wp-set-add]');
        var setPrice = (parseInt((dlg.dataset.setPrice || '').replace(/[^0-9]/g, ''), 10) || 0) * 100;
        var focusKey = '';
        var slots = Array.prototype.map.call(dlg.querySelectorAll('[data-wp-set-slot]'), function (el) {
          var data = [];
          try { data = JSON.parse(el.querySelector('[data-wp-set-data]').textContent); } catch (e) { console.error('[wp-set]', e); }
          return { el: el, data: data, p: 0, sel: [], match: el.hasAttribute('data-match'), opts: el.querySelector('[data-wp-set-opts]'), id: el.querySelector('[data-wp-set-id]') };
        });
        if (slots.length !== 2 || !slots[0].data.length || !slots[1].data.length) return;
        // Start on the first design that has stock
        slots.forEach(function (s) { var i = s.data.findIndex(function (d) { return d.variants.some(function (v) { return v.available; }); }); s.p = Math.max(0, i); });
        // Two picks from the same list (Tee Duo, Besties): start step 2 on another design, so the two gifts differ
        var titles = function (s) { return s.data.map(function (d) { return d.title; }).join('|'); };
        if (!slots[1].match && slots[1].data.length > 1 && titles(slots[0]) === titles(slots[1])) {
          for (var n = 1; n < slots[1].data.length; n++) {
            var q = (slots[0].p + n) % slots[1].data.length;
            if (slots[1].data[q].variants.some(function (v) { return v.available; })) { slots[1].p = q; break; }
          }
        }

        function settle(s) {
          var prod = s.data[s.p];
          prod.options.forEach(function (name, k) {
            var vals = values(prod, k);
            if (!s.sel[k] || vals.indexOf(s.sel[k]) < 0 || !possible(prod, s.sel, k, s.sel[k], s.avoid)) {
              // Start sizes on M, the safest gift guess, when it is in stock
              if (/^size$/i.test(name) && vals.indexOf('M') >= 0 && possible(prod, s.sel, k, 'M', s.avoid)) { s.sel[k] = 'M'; return; }
              s.sel[k] = vals.find(function (v) { return possible(prod, s.sel, k, v, s.avoid); }) || vals[0];
            }
          });
          s.sel.length = prod.options.length;
        }
        // The same colour, or the same family when the names differ (adult Light Pink, kids Pink)
        function twin(val, vals) {
          if (vals.indexOf(val) >= 0) return val;
          var base = function (v) { return v.replace(/^(light|dark) /i, '').toLowerCase(); };
          return vals.find(function (v) { return base(v) === base(val) && (v.toLowerCase() === base(v) || val.toLowerCase() === base(val)); });
        }
        function inStock(prod, k) { return values(prod, k).filter(function (v) { return prod.variants.some(function (x) { return x.available && x.options[k] === v; }); }); }
        var led = '';
        function startMatched() {
          // Mini & Me: a newly picked design starts on a colour that both tees come in
          var lead = slots[0], prod = lead.data[lead.p], kid = slots[1].data[Math.min(lead.p, slots[1].data.length - 1)];
          if (!slots[1].match || lead.sel.length) return;
          var j = prod.options.findIndex(isColor), k = kid.options.findIndex(isColor);
          if (j < 0 || k < 0) return;
          var shared = inStock(prod, j).filter(function (v) { return twin(v, inStock(kid, k)); });
          if (shared.length) lead.sel[j] = shared[0];
        }
        function follow() {
          // Mini & Me: step 2 uses the same design as step 1, and the same colour when it has it.
          // Only when step 1 changes, so a different kids colour can still be picked.
          var s = slots[1], lead = slots[0];
          if (!s.match) return;
          var c = lead.data[lead.p].options.findIndex(isColor);
          var now = lead.p + '|' + (c >= 0 ? lead.sel[c] : '');
          if (now === led) return;
          led = now;
          var p = Math.min(lead.p, s.data.length - 1);
          if (p !== s.p) { s.p = p; s.sel = []; }
          var prod = s.data[s.p], leadProd = lead.data[lead.p];
          prod.options.forEach(function (name, k) {
            if (!isColor(name)) return;
            var j = leadProd.options.findIndex(isColor);
            var same = j >= 0 && twin(lead.sel[j], inStock(prod, k));
            if (same) s.sel[k] = same;
          });
        }
        function group(s, idx, label, vals, cur, isOk, pick) {
          var wrap = make('div', 'wp-opt wp-set__group');
          var head = make('div', 'wp-opt__label');
          var name = make('span', '', label + ': ');
          name.appendChild(make('strong', '', cur));
          head.appendChild(name);
          wrap.appendChild(head);
          var row = make('div', 'wp-sizes');
          vals.forEach(function (v) {
            var b = make('button', 'wp-size', v);
            b.type = 'button';
            b.dataset.key = idx + '|' + label + '|' + v;
            b.setAttribute('aria-pressed', String(v === cur));
            if (!isOk(v)) { b.disabled = true; b.setAttribute('data-unavailable', ''); b.title = 'Sold out'; }
            b.addEventListener('click', function () { focusKey = b.dataset.key; pick(v); update(); });
            row.appendChild(b);
          });
          wrap.appendChild(row);
          s.opts.appendChild(wrap);
        }
        function draw(s, idx) {
          var prod = s.data[s.p];
          s.opts.textContent = '';
          if (s.match) {
            var note = make('p', 'wp-set__match', 'Print: ');
            note.appendChild(make('strong', '', prod.short));
            note.appendChild(document.createTextNode(' (matches step 1)'));
            s.opts.appendChild(note);
          } else if (s.data.length > 1) {
            group(s, idx, 'Design', s.data.map(function (d) { return d.short; }), prod.short,
              function (v) { return s.data.some(function (d) { return d.short === v && d.variants.some(function (x) { return x.available; }); }); },
              function (v) { s.p = s.data.findIndex(function (d) { return d.short === v; }); s.sel = []; });
          }
          prod.options.forEach(function (name, k) {
            var vals = values(prod, k);
            if (name === 'Title' && vals.length === 1) return;
            group(s, idx, name, vals, s.sel[k], function (v) { return possible(prod, s.sel, k, v, s.avoid); }, function (v) { s.sel[k] = v; });
          });
        }
        function update() {
          startMatched();
          settle(slots[0]);
          var first = find(slots[0].data[slots[0].p], slots[0].sel);
          slots[1].avoid = first ? first.id : 0;
          follow(); settle(slots[1]);
          var ok = true, sum = 0;
          slots.forEach(function (s, idx) {
            draw(s, idx);
            var prod = s.data[s.p], v = find(prod, s.sel);
            var good = !!(v && usable(v, s.avoid));
            ok = ok && good;
            s.id.value = good ? v.id : '';
            if (v) sum += v.price;
            var img = dlg.querySelector('[data-wp-set-img="' + idx + '"]');
            var src = (v && v.image) || prod.image;
            if (src && img.getAttribute('src') !== src) img.src = src;
            img.alt = prod.title + (s.sel.length ? ', ' + s.sel.join(', ') : '');
            var picked = s.sel.filter(function (x, k) { return prod.options[k] !== 'Title'; }).join(' · ');
            dlg.querySelector('[data-wp-set-cap="' + idx + '"]').textContent = prod.short + (picked ? ' · ' + picked : '');
            var line = dlg.querySelector('[data-wp-set-line="' + idx + '"]');
            line.textContent = '';
            line.appendChild(make('span', '', prod.title + (picked ? ' (' + picked + ')' : '')));
            line.appendChild(make('span', 'wp-set__amt', v ? money(v.price) : ''));
          });
          var save = dlg.querySelector('[data-wp-set-save]');
          var total = dlg.querySelector('[data-wp-set-total]');
          if (setPrice && sum > setPrice) {
            save.hidden = false;
            save.textContent = 'You save ' + money(sum - setPrice) + '!';
            total.textContent = '';
            total.appendChild(make('s', '', money(sum)));
            total.appendChild(document.createTextNode(' ' + money(setPrice)));
          } else save.hidden = true;
          add.disabled = !ok;
          add.textContent = ok ? 'Add the set to cart' : 'Sold out, try another pick';
          if (focusKey) {
            var again = dlg.querySelector('[data-key="' + CSS.escape(focusKey) + '"]');
            if (again && !again.disabled) again.focus();
            focusKey = '';
          }
        }
        var drawn = false;
        function open() {
          if (!drawn) { update(); drawn = true; }
          if (!dlg.open) dlg.showModal();
          if (location.hash !== '#' + dlg.id) history.replaceState(null, '', '#' + dlg.id);
        }
        dlg.addEventListener('close', function () {
          if (location.hash === '#' + dlg.id) history.replaceState(null, '', location.pathname + location.search);
        });
        dlg.querySelector('[data-wp-set-close]').addEventListener('click', function () { dlg.close(); });
        // A click on the dimmed backdrop closes it
        dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
        document.querySelectorAll('[data-wp-set-open="' + dlg.id + '"]').forEach(function (b) {
          b.addEventListener('click', function (e) { e.preventDefault(); open(); });
        });
        // The builder is modal, so step aside for the loading screen and the cart drawer.
        // If adding fails, come back with the message.
        form.addEventListener('submit', function (e) {
          if (!e.defaultPrevented || !add || add.disabled) return;
          dlg.close();
          var started = Date.now();
          var watch = setInterval(function () {
            var msg = form.querySelector('.wp-form-msg');
            if (cartDrawer && cartDrawer.isOpen) clearInterval(watch);
            else if (msg && !msg.hidden && msg.textContent) { clearInterval(watch); dlg.showModal(); }
            else if (Date.now() - started > 20000) clearInterval(watch);
          }, 200);
        });
        // Links like /pages/christmas#set-the-island-duo open the set straight away
        if (location.hash === '#' + dlg.id) open();
      });
    })();
    // Quantity steppers
    document.querySelectorAll('[data-wp-qty]').forEach(function (box) {
      var input = box.querySelector('input');
      box.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () {
          var n = parseInt(input.value || '1', 10) + (b.dataset.step === 'up' ? 1 : -1);
          input.value = Math.max(1, n);
        });
      });
    });
    // Product page variant picker + gallery
    var root = document.querySelector('[data-wp-product]');
    if (!root) return;
    var data = JSON.parse(root.querySelector('script[data-wp-variants]').textContent);
    var form = root.querySelector('form');
    var idInput = form.querySelector('input[name=id]');
    var priceEl = root.querySelector('[data-wp-price]');
    var addBtn = root.querySelector('[data-wp-add]');
    var buyBtn = root.querySelector('[data-wp-buy]');
    var groups = Array.prototype.slice.call(root.querySelectorAll('[data-wp-option]'));
    var sel = groups.map(function (g) {
      var on = g.querySelector('[aria-pressed=true]');
      return on ? on.dataset.value : null;
    });
    function money(c) {
      try { return new Intl.NumberFormat(document.documentElement.lang || 'en', { style: 'currency', currency: data.currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(c / 100); }
      catch (e) { return (c / 100).toFixed(2); }
    }
    // Work out which color each photo shows, so picking a color can hide the other photos.
    // In order: "#Color" in the alt text, the photo linked to a variant, then the color in the file name.
    var colorAt = groups.findIndex(function (g) { return g.classList.contains('wp-opt--color'); });
    var thumbList = Array.prototype.slice.call(root.querySelectorAll('[data-wp-thumb]'));
    function pathOf(src) { return new URL(src, window.location.href).pathname; }
    function squash(t) { return t.toLowerCase().replace(/[^a-z]/g, ''); }
    function colorsOf(thumb, names, linked) {
      var img = thumb.querySelector('img');
      var alt = ((img && img.alt) || '').toLowerCase();
      var tagged = names.filter(function (n) { return alt.indexOf('#' + n.toLowerCase()) > -1; });
      if (tagged.length) return tagged;
      var path = pathOf(thumb.dataset.src);
      if (linked[path]) return linked[path];
      var file = squash(path.split('/').pop().replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i, '').replace(/\.[a-z]+$/i, ''));
      var hits = names.map(function (n) { return { name: n, key: squash(n), at: file.indexOf(squash(n)) }; }).filter(function (h) { return h.key && h.at > -1; });
      // "army green" beats "green"; otherwise the first color in the name wins
      hits = hits.filter(function (h) { return !hits.some(function (o) { return o.key !== h.key && o.key.indexOf(h.key) > -1; }); });
      hits.sort(function (a, b) { return a.at - b.at; });
      return hits.length ? [hits[0].name] : [];
    }
    if (colorAt > -1 && thumbList.length > 1) {
      var names = [], linked = {};
      data.variants.forEach(function (v) {
        var n = v.options[colorAt];
        if (names.indexOf(n) < 0) names.push(n);
        if (v.image) { var k = pathOf(v.image); linked[k] = linked[k] || []; if (linked[k].indexOf(n) < 0) linked[k].push(n); }
      });
      if (names.length > 1) thumbList.forEach(function (t) { t.wpColors = colorsOf(t, names, linked); });
    }
    // All photos show until the shopper picks a color, then only that color's photos.
    // A color with no photos shows them all.
    function filterPhotos(color) {
      var own = thumbList.filter(function (t) { return t.wpColors && t.wpColors.indexOf(color) > -1; });
      // One photo only: the main photo already shows it, so its thumbnail would just repeat it
      thumbList.forEach(function (t) { t.hidden = colorPicked && own.length > 0 && (own.length === 1 || own.indexOf(t) < 0); });
      return own;
    }
    function showPhoto(src) {
      var main = root.querySelector('[data-wp-main-img]');
      if (main) { main.src = src; main.removeAttribute('srcset'); }
      markThumb(src);
    }
    var shownColor = null, colorPicked = false;
    // Highlight the thumbnail that matches the main photo and bring it into view
    function markThumb(src) {
      var thumbs = Array.prototype.slice.call(root.querySelectorAll('[data-wp-thumb]'));
      var hit = thumbs.find(function (t) { return new URL(t.dataset.src, window.location.href).pathname === new URL(src, window.location.href).pathname; });
      if (!hit) return;
      thumbs.forEach(function (t) { t.setAttribute('aria-current', t === hit ? 'true' : 'false'); });
      var strip = hit.parentElement;
      strip.scrollTo({ left: hit.offsetLeft - strip.offsetLeft - (strip.clientWidth - hit.offsetWidth) / 2, behavior: 'smooth' });
    }
    function find() {
      return data.variants.find(function (v) { return sel.every(function (s, i) { return v.options[i] === s; }); });
    }
    function update() {
      var v = find();
      groups.forEach(function (g, i) {
        var lab = g.querySelector('[data-wp-selected]');
        if (lab) lab.textContent = sel[i];
        g.querySelectorAll('button').forEach(function (b) {
          b.setAttribute('aria-pressed', b.dataset.value === sel[i] ? 'true' : 'false');
          var probe = sel.slice(); probe[i] = b.dataset.value;
          var m = data.variants.find(function (x) { return probe.every(function (s, k) { return x.options[k] === s; }); });
          if (!m || !m.available) b.setAttribute('data-unavailable', ''); else b.removeAttribute('data-unavailable');
        });
      });
      // Changing only the size keeps the photo the shopper is looking at
      var color = colorAt > -1 ? sel[colorAt] : '';
      var shown = color + (colorPicked ? '|picked' : '');
      if (colorAt < 0 || shown !== shownColor) {
        shownColor = shown;
        var own = colorAt > -1 ? filterPhotos(color) : [];
        if (v && v.image) showPhoto(v.image);
        else if (own.length) showPhoto(own[0].dataset.src);
      }
      if (!v) { addBtn.disabled = true; if (buyBtn) buyBtn.disabled = true; addBtn.textContent = data.unavailableLabel; return; }
      idInput.value = v.id;
      priceEl.innerHTML = money(v.price) + (v.compare_at_price > v.price ? '<s>' + money(v.compare_at_price) + '</s>' : '');
      addBtn.disabled = !v.available; if (buyBtn) buyBtn.disabled = !v.available;
      addBtn.textContent = v.available ? data.addLabel : data.soldOutLabel;
      var u = new URL(window.location.href); u.searchParams.set('variant', v.id); window.history.replaceState({}, '', u);
    }
    groups.forEach(function (g, i) {
      g.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () { sel[i] = b.dataset.value; if (i === colorAt) colorPicked = true; update(); });
      });
    });
    root.querySelectorAll('[data-wp-thumb]').forEach(function (t) {
      t.addEventListener('click', function () {
        var main = root.querySelector('[data-wp-main-img]');
        if (main) { main.src = t.dataset.src; main.removeAttribute('srcset'); }
        root.querySelectorAll('[data-wp-thumb]').forEach(function (o) { o.setAttribute('aria-current', o === t ? 'true' : 'false'); });
      });
    });
    update();
  });
})();

// Home page scroll reveals. Only items that start below the fold are hidden, so nothing blinks on load.
// Skipped without IntersectionObserver or with reduced motion; the CSS lives in wp-theme.css ("Home animations").
(function () {
  var main = document.getElementById('MainContent');
  if (!main || !main.querySelector('.wp-wide')) return;
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var selectors = ['.wp-strip__item', '.wp-sec__head', '.wp-grid > *', '.wp-cats__grid > *', '.wp-comm__grid > *', '.wp-trio__photo', '.wp-trio__copy', '.wp-story__copy', '.wp-story__art', '.wp-island__copy', '.wp-news__copy'];
  var fold = window.innerHeight;
  var pending = [];
  function reveal(el) {
    if (el.classList.contains('is-in')) return;
    io.unobserve(el);
    el.classList.add('is-in');
    // Hand the element back to its own transitions (hover lifts) once it has arrived
    var done = function () { el.classList.remove('wp-rv'); };
    el.addEventListener('transitionend', function (e) { if (e.target === el && e.propertyName === 'opacity') done(); });
    setTimeout(done, 1800);
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { if (entry.isIntersecting) reveal(entry.target); });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  // A fast fling can jump past an item without it ever intersecting; reveal anything already scrolled past.
  // Capture catches scrolling on .page-wrapper too, which is the scroll container from 990px up.
  var queued = false;
  document.addEventListener('scroll', function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      pending = pending.filter(function (el) {
        if (el.classList.contains('is-in')) return false;
        if (el.getBoundingClientRect().top < window.innerHeight) { reveal(el); return false; }
        return true;
      });
    });
  }, { capture: true, passive: true });
  selectors.forEach(function (sel) {
    var seen = new Map();
    main.querySelectorAll(sel).forEach(function (el) {
      if (el.classList.contains('wp-rv') || el.getBoundingClientRect().top < fold) return;
      var n = seen.get(el.parentNode) || 0;
      seen.set(el.parentNode, n + 1);
      el.style.setProperty('--wp-rv-delay', Math.min(n, 5) * 0.08 + 's');
      el.classList.add('wp-rv');
      io.observe(el);
      pending.push(el);
    });
  });
})();
