// Cookie lišta + měření (Meta Pixel, později Google Analytics 4).
// Nic z měření se nenačte, dokud návštěvník nesouhlasí. Volba se ukládá do localStorage
// na 6 měsíců, pak se lišta ukáže znovu. Změnit ji jde přes "Nastavení cookies" v patičce.
//
// Kódy měření:
// - metaPixelId: Meta Events Manager → Zdroje dat → Pixel ID.
// - ga4Id: Google Analytics → Správce → Datové proudy → ID měření (G-XXXXXXX). Prázdné = GA se nenačítá.
// - gtmId: Google Tag Manager (GTM-XXXXXXX). Načte se až po souhlasu (analytické nebo marketingové cookies).
//   Consent Mode v2 je nastavený před načtením, Google značky v kontejneru ho respektují samy.
//   Ostatní značky v GTM navázat na událost "prestige_consent" (proměnné consent_analytics / consent_marketing).
//   Meta Pixel už běží odsud: v GTM ho znovu nepřidávat, jinak se události počítají dvakrát.
//   Události webu jdou do dataLayer pod stejnými názvy jako v GA (rezervace_klik, kontakt, purchase).
//
// Události pro reklamy (posílají se jen se souhlasem):
// - klik na Rezervovat (Restime)   → Meta "Schedule",  GA "rezervace_klik"
// - klik na WhatsApp               → Meta "Contact",   GA "kontakt" (metoda whatsapp)
// - klik na telefon / e-mail       → Meta "Contact",   GA "kontakt" (metoda telefon / email)
// - odeslaná objednávka poukazu    → Meta "Purchase" s cenou v CZK, GA "purchase" (volá voucher.js)
(function () {
  var CONFIG = {
    metaPixelId: '702589695823599',
    ga4Id: '',
    gtmId: 'GTM-M7PGC43F',
    // true = v prvním kroku lišty i malý textový odkaz "Odmítnout vše" (vedle Přijmout vše a Upravit nastavení).
    rejectLink: false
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
  var loaded = { meta: false, ga: false, gtm: false };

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

  function loadGTM() {
    if (!CONFIG.gtmId || loaded.gtm) return;
    loaded.gtm = true;
    /* Oficiální zavaděč Google Tag Manageru */
    window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
    addScript('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(CONFIG.gtmId));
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
    if (c.analytics || c.marketing) loadGTM();
    window.dataLayer.push({ event: 'prestige_consent', consent_analytics: c.analytics, consent_marketing: c.marketing });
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
      if (loaded.gtm && gaEvent && (state.analytics || state.marketing)) {
        if (gaEvent === 'purchase') {
          window.dataLayer.push({ ecommerce: null });
          window.dataLayer.push({ event: 'purchase', ecommerce: params.ga || {} });
        } else {
          var ev = { event: gaEvent };
          var g = params.ga || {};
          for (var k in g) ev[k] = g[k];
          window.dataLayer.push(ev);
        }
      }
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

  // Jedna kategorie: popis vlevo, přepínač vpravo.
  function opt(name, title, text, on, locked) {
    return '<label class="cc__opt">' +
      '<span class="cc__opt-text"><b>' + title + '</b>' + text + '</span>' +
      '<span class="cc__switch"><input type="checkbox" role="switch"' + (name ? ' name="' + name + '"' : '') +
        (on ? ' checked' : '') + (locked ? ' disabled' : '') + '><span aria-hidden="true"></span></span>' +
    '</label>';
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
        // Krok 1: Přijmout vše, nebo Upravit nastavení.
        '<div class="cc__intro"' + (showDetail ? ' hidden' : '') + '>' +
          '<p class="cc__title">Cookies</p>' +
          '<p class="cc__text">Rádi bychom vám na Facebooku a&nbsp;Instagramu zobrazovali relevantní nabídky a&nbsp;měřili, jak fungují. ' +
          'K&nbsp;tomu potřebujeme váš souhlas. Nezbytné cookies pro chod webu používáme vždy. ' +
          '<a href="cookies.html">Více o&nbsp;cookies</a></p>' +
        '</div>' +
        // Krok 2: jednotlivé kategorie, volitelné jsou vypnuté a návštěvník je zapíná sám.
        '<div class="cc__detail"' + (showDetail ? '' : ' hidden') + '>' +
          '<p class="cc__title">Nastavení cookies</p>' +
          '<p class="cc__text">Vyberte, které cookies můžeme používat. Volbu můžete kdykoli změnit v&nbsp;patičce webu. <a href="cookies.html">Více o&nbsp;cookies</a></p>' +
          '<div class="cc__opts">' +
            opt('', 'Nezbytné', 'Chod webu a&nbsp;uložení této volby. Bez nich web nefunguje, proto jsou vždy zapnuté.', true, true) +
            (CONFIG.ga4Id || CONFIG.gtmId ? opt('analytics', 'Analytické', 'Anonymní statistiky návštěvnosti (Google Analytics), podle kterých web zlepšujeme.', c.analytics) : '') +
            opt('marketing', 'Marketingové', 'Měření a&nbsp;cílení reklam na Facebooku a&nbsp;Instagramu (Meta Pixel), abychom vám ukazovali nabídky, které vás zajímají.', c.marketing) +
          '</div>' +
        '</div>' +
        // Přijmout vše je vidět v obou krocích.
        '<div class="cc__actions">' +
          '<button type="button" class="cc__btn" data-cc="accept">Přijmout vše</button>' +
          '<button type="button" class="cc__btn cc__btn--line" data-cc="settings"' + (showDetail ? ' hidden' : '') + '>Upravit nastavení</button>' +
          '<button type="button" class="cc__btn cc__btn--line" data-cc="save"' + (showDetail ? '' : ' hidden') + '>Uložit výběr</button>' +
          (CONFIG.rejectLink ? '<button type="button" class="cc__link" data-cc="reject"' + (showDetail ? ' hidden' : '') + '>Odmítnout vše</button>' : '') +
        '</div>' +
      '</div>';
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cc]');
      if (!b) return;
      var act = b.getAttribute('data-cc');
      if (act === 'settings') {
        bar.querySelector('.cc__intro').hidden = true;
        bar.querySelector('.cc__detail').hidden = false;
        b.hidden = true;
        bar.querySelector('[data-cc="save"]').hidden = false;
        var rj = bar.querySelector('[data-cc="reject"]');
        if (rj) rj.hidden = true;
        bar.querySelector('.cc__inner').scrollTop = 0;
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
