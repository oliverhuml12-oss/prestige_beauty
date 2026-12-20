// Cookie lišta + měření (Meta Pixel, později Google Analytics 4).
// Nic z měření se nenačte, dokud návštěvník nesouhlasí. Volba se ukládá do localStorage
// na 6 měsíců, pak se lišta ukáže znovu. Změnit ji jde přes "Nastavení cookies" v patičce.
//
// Kódy měření:
// - metaPixelId: Meta Events Manager → Zdroje dat → Pixel ID.
// - ga4Id: Google Analytics → Správce → Datové proudy → ID měření (G-XXXXXXX). Prázdné = GA se nenačítá.
//
// Události pro reklamy (posílají se jen se souhlasem):
// - klik na Rezervovat (Restime)   → Meta "Schedule",  GA "rezervace_klik"
// - klik na WhatsApp               → Meta "Contact",   GA "kontakt" (metoda whatsapp)
// - klik na telefon / e-mail       → Meta "Contact",   GA "kontakt" (metoda telefon / email)
// - odeslaná objednávka poukazu    → Meta "Purchase" s cenou v CZK, GA "purchase" (volá voucher.js)
(function () {
  var CONFIG = {
    metaPixelId: '702589695823599',
    ga4Id: ''
  };
  var KEY = 'prestige-consent';
  var VERSION = 1;
  var MAX_AGE = 1000 * 60 * 60 * 24 * 182; // ~6 měsíců

  if (document.body && document.body.classList.contains('adm-body')) return;

  function read() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY));
      if (!c || c.v !== VERSION || Date.now() - c.ts > MAX_AGE) return null;
      return c;
    } catch (e) { return null; }
  }
  function save(analytics, marketing) {
    var c = { v: VERSION, ts: Date.now(), analytics: !!analytics, marketing: !!marketing };
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {}
    return c;
  }

  // ---------- Načtení měření ----------
  var state = { analytics: false, marketing: false };
  var loaded = { meta: false, ga: false };

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  // Google Consent Mode v2: vše zakázané, dokud návštěvník nesouhlasí.
  window.gtag('consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    analytics_storage: 'denied', functionality_storage: 'granted', security_storage: 'granted',
    wait_for_update: 500
  });

  function addScript(src) {
    var s = document.createElement('script');
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
  }

  function loadMeta() {
    if (!CONFIG.metaPixelId) return;
    if (loaded.meta) { window.fbq('consent', 'grant'); return; }
    loaded.meta = true;
    /* Oficiální zavaděč Meta Pixelu */
    var n = window.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    addScript('https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', CONFIG.metaPixelId);
    window.fbq('track', 'PageView');
  }

  function loadGA() {
    if (!CONFIG.ga4Id || loaded.ga) return;
    loaded.ga = true;
    addScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(CONFIG.ga4Id));
    window.gtag('js', new Date());
    window.gtag('config', CONFIG.ga4Id);
  }

  function dropCookies(prefixes) {
    var host = location.hostname.replace(/^www\./, '');
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!prefixes.some(function (p) { return name.indexOf(p) === 0; })) return;
      ['', '; domain=' + host, '; domain=.' + host].forEach(function (d) {
        document.cookie = name + '=; Max-Age=0; path=/' + d;
      });
    });
  }

  function apply(c) {
    state.analytics = c.analytics;
    state.marketing = c.marketing;
    window.gtag('consent', 'update', {
      analytics_storage: c.analytics ? 'granted' : 'denied',
      ad_storage: c.marketing ? 'granted' : 'denied',
      ad_user_data: c.marketing ? 'granted' : 'denied',
      ad_personalization: c.marketing ? 'granted' : 'denied'
    });
    if (c.marketing) loadMeta();
    else {
      if (loaded.meta) window.fbq('consent', 'revoke');
      dropCookies(['_fbp', '_fbc']);
    }
    if (c.analytics) loadGA();
    else dropCookies(['_ga']);
  }

  // ---------- Události ----------
  // window.prestigeTrack(metaEvent, gaEvent, params) – posílá jen tam, kde je souhlas.
  window.prestigeTrack = function (metaEvent, gaEvent, params) {
    params = params || {};
    try {
      if (state.marketing && loaded.meta && metaEvent) window.fbq('track', metaEvent, params.meta || {});
      if (state.analytics && loaded.ga && gaEvent) window.gtag('event', gaEvent, params.ga || {});
    } catch (e) {}
  };

  function pageName() {
    var p = location.pathname.split('/').pop().replace('.html', '');
    return p || 'index';
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    var where = pageName();
    if (/restime\.app/.test(href)) {
      // Název procedury z nejbližší karty (jinak jen stránka, např. tlačítko v hlavičce).
      var box = a.closest('.proc, .rit, .hs-card, .hs-menu__group');
      var h = null;
      ['.rit__name', '.proc__name', '.hs-card__name', '.hs-menu__name', 'h3', 'h4'].some(function (sel) {
        return (h = box && box.querySelector(sel));
      });
      var label = h ? (h.firstChild && h.firstChild.nodeType === 3 && h.children.length ? h.firstChild.textContent : h.textContent).replace(/\s+/g, ' ').trim() : '';
      window.prestigeTrack('Schedule', 'rezervace_klik', {
        meta: { content_name: label || where },
        ga: { stranka: where, polozka: label }
      });
    } else if (/wa\.me|whatsapp/.test(href)) {
      window.prestigeTrack('Contact', 'kontakt', { meta: { content_name: 'whatsapp' }, ga: { metoda: 'whatsapp', stranka: where } });
    } else if (/^tel:/.test(href)) {
      window.prestigeTrack('Contact', 'kontakt', { meta: { content_name: 'telefon' }, ga: { metoda: 'telefon', stranka: where } });
    } else if (/^mailto:/.test(href)) {
      window.prestigeTrack('Contact', 'kontakt', { meta: { content_name: 'email' }, ga: { metoda: 'email', stranka: where } });
    }
  }, true);

  // ---------- Lišta ----------
  var bar;
  function close() {
    if (!bar) return;
    bar.remove();
    bar = null;
    document.documentElement.classList.remove('has-cc');
  }

  function open(showDetail) {
    close();
    var c = read() || { analytics: false, marketing: false };
    bar = document.createElement('section');
    bar.className = 'cc';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', 'Nastavení cookies');
    bar.setAttribute('aria-modal', 'true');
    bar.innerHTML =
      '<div class="cc__inner">' +
        '<p class="cc__title">Cookies</p>' +
        '<p class="cc__text">Rádi bychom vám na Facebooku a&nbsp;Instagramu zobrazovali relevantní nabídky a&nbsp;měřili, jak fungují. ' +
        'K&nbsp;tomu potřebujeme váš souhlas. Nezbytné cookies pro chod webu používáme vždy. ' +
        '<a href="cookies.html">Více o&nbsp;cookies</a></p>' +
        '<div class="cc__detail"' + (showDetail ? '' : ' hidden') + '>' +
          '<label class="cc__opt"><input type="checkbox" checked disabled> <span><b>Nezbytné</b>Chod webu a&nbsp;uložení této volby.</span></label>' +
          (CONFIG.ga4Id ? '<label class="cc__opt"><input type="checkbox" name="analytics"' + (c.analytics ? ' checked' : '') + '> <span><b>Analytické</b>Anonymní statistiky návštěvnosti (Google Analytics).</span></label>' : '') +
          '<label class="cc__opt"><input type="checkbox" name="marketing"' + (c.marketing ? ' checked' : '') + '> <span><b>Marketingové</b>Měření a&nbsp;cílení reklam na Facebooku a&nbsp;Instagramu (Meta Pixel).</span></label>' +
        '</div>' +
        '<div class="cc__actions">' +
          '<button type="button" class="cc__btn" data-cc="reject">Odmítnout vše</button>' +
          '<button type="button" class="cc__btn" data-cc="accept">Přijmout vše</button>' +
        '</div>' +
        '<button type="button" class="cc__link" data-cc="settings"' + (showDetail ? ' hidden' : '') + '>Nastavení</button>' +
        '<button type="button" class="cc__link" data-cc="save"' + (showDetail ? '' : ' hidden') + '>Uložit výběr</button>' +
      '</div>';
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cc]');
      if (!b) return;
      var act = b.getAttribute('data-cc');
      if (act === 'settings') {
        bar.querySelector('.cc__detail').hidden = false;
        b.hidden = true;
        bar.querySelector('[data-cc="save"]').hidden = false;
        return;
      }
      var saved;
      if (act === 'accept') saved = save(true, true);
      else if (act === 'reject') saved = save(false, false);
      else {
        var an = bar.querySelector('[name="analytics"]');
        saved = save(an ? an.checked : false, bar.querySelector('[name="marketing"]').checked);
      }
      close();
      apply(saved);
    });
    document.body.appendChild(bar);
    document.documentElement.classList.add('has-cc');
    var panel = bar.querySelector('.cc__inner');
    panel.setAttribute('tabindex', '-1');
    panel.focus({ preventScroll: true });
  }
  window.prestigeCookies = function () { open(true); };

  function footerLink() {
    var links = document.querySelector('.site-footer__links');
    if (!links) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'site-footer__cc';
    b.textContent = 'Nastavení cookies';
    b.addEventListener('click', function () { open(true); });
    links.appendChild(b);
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-cc-open]')) open(true);
  });

  function init() {
    footerLink();
    var c = read();
    if (c) apply(c);
    else open(false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
