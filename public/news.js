// Novinky ze Supabase (tabulka news, spravuje se v adminu).
// - úvodní stránka: pruh pod hero s nejnovější novinkou ([data-news-latest])
// - novinky.html: seznam rozklikávacích karet ([data-news-list])
// Čte se přímo přes REST (bez knihovny supabase-js), veřejnost vidí jen zveřejněné novinky (RLS).
(function () {
  var cfg = window.PRESTIGE_CONFIG || {};
  var latest = document.querySelector('[data-news-latest]');
  var list = document.querySelector('[data-news-list]');
  if (!latest && !list) return;

  function fetchNews(limit) {
    if (!cfg.supabaseUrl || !cfg.supabaseKey) return Promise.reject(new Error('config'));
    var url = cfg.supabaseUrl + '/rest/v1/news?select=id,title,subtitle,body,image_url,published_on' +
      '&published=eq.true&order=published_on.desc,created_at.desc' + (limit ? '&limit=' + limit : '');
    return fetch(url, { headers: { apikey: cfg.supabaseKey, Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function slug(n) { return 'novinka-' + String(n.id).slice(0, 8); }
  function dateText(d) {
    var p = String(d).split('-'); // "2026-12-16" → 16. 12. 2026 (bez posunu časové zóny)
    return Number(p[2]) + '. ' + Number(p[1]) + '. ' + p[0];
  }
  // Odstavce oddělené prázdným řádkem, jednotlivé konce řádků zůstanou jako <br>.
  function paragraphs(text) {
    var frag = document.createDocumentFragment();
    String(text || '').split(/\n\s*\n/).forEach(function (block) {
      block = block.trim();
      if (!block) return;
      var p = el('p', 'rit__text');
      block.split('\n').forEach(function (line, i) {
        if (i) p.appendChild(document.createElement('br'));
        p.appendChild(document.createTextNode(line));
      });
      frag.appendChild(p);
    });
    return frag;
  }

  // ---------- Úvodní stránka: nejnovější novinka ----------
  if (latest) {
    fetchNews(1).then(function (rows) {
      var n = rows[0];
      if (!n) return; // žádná novinka: pruh zůstane skrytý
      var link = latest.querySelector('[data-news-link]');
      link.href = 'novinky.html#' + slug(n);
      latest.querySelector('[data-news-title]').textContent = n.title;
      var sub = latest.querySelector('[data-news-sub]');
      sub.textContent = n.subtitle || '';
      sub.hidden = !n.subtitle;
      var time = latest.querySelector('[data-news-date]');
      time.textContent = dateText(n.published_on);
      time.setAttribute('datetime', n.published_on);
      var img = latest.querySelector('[data-news-img]');
      if (n.image_url) { img.src = n.image_url; img.hidden = false; }
      latest.hidden = false;
    }).catch(function () { /* bez spojení pruh prostě není vidět */ });
  }

  // ---------- novinky.html: rozklikávací karty ----------
  if (list) {
    var status = document.querySelector('[data-news-status]');
    function setOpen(row, open) {
      row.classList.toggle('is-open', open);
      row.querySelector('.rit__toggle').setAttribute('aria-expanded', open ? 'true' : 'false');
      row.querySelector('.rit__panel').hidden = !open;
    }
    fetchNews(0).then(function (rows) {
      if (!rows.length) { status.textContent = 'Zatím tu nejsou žádné novinky.'; return; }
      status.hidden = true;
      rows.forEach(function (n, i) {
        var id = slug(n);
        var art = el('article', 'rit news-item');
        art.id = id;
        var h = el('h2', 'rit__head');
        var btn = el('button', 'rit__toggle');
        btn.type = 'button';
        btn.setAttribute('aria-controls', id + '-panel');
        var title = el('span', 'rit__title');
        var time = el('time', 'news-item__date', dateText(n.published_on));
        time.setAttribute('datetime', n.published_on);
        title.appendChild(time);
        title.appendChild(el('span', 'rit__name', n.title));
        if (n.subtitle) title.appendChild(el('span', 'rit__line', n.subtitle));
        btn.appendChild(title);
        var plus = el('span', 'rit__plus');
        plus.setAttribute('aria-hidden', 'true');
        btn.appendChild(plus);
        h.appendChild(btn);
        art.appendChild(h);

        var panel = el('div', 'rit__panel');
        panel.id = id + '-panel';
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', n.title);
        var inner = el('div', 'rit__inner' + (n.image_url ? '' : ' news-item__inner--text'));
        if (n.image_url) {
          var img = el('img', 'rit__img');
          img.src = n.image_url;
          img.alt = '';
          img.loading = i ? 'lazy' : 'eager';
          inner.appendChild(img);
        }
        var body = el('div', 'rit__body');
        body.appendChild(paragraphs(n.body));
        inner.appendChild(body);
        panel.appendChild(inner);
        art.appendChild(panel);

        btn.addEventListener('click', function () { setOpen(art, !art.classList.contains('is-open')); });
        list.appendChild(art);
        setOpen(art, false);
      });
      var target = location.hash && document.getElementById(location.hash.slice(1));
      if (target && target.classList.contains('news-item')) {
        setOpen(target, true);
        target.scrollIntoView();
      } else {
        setOpen(list.firstElementChild, true); // nejnovější je otevřená
      }
    }).catch(function () {
      status.textContent = 'Novinky se teď nepodařilo načíst. Zkuste to prosím později.';
    });
  }
})();
