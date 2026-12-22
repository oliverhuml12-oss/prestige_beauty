// Dárkové poukazy: výběr částky / ošetření, cena a odeslání objednávky do Supabase.
// Objednávka jde na /api/poukaz (src/order.js) a odtud do databázové funkce order_voucher (supabase/schema.sql),
// která sama ověří údaje a cenu spočítá z ceníku. Cena v prohlížeči je jen pro zobrazení.
(function () {
  var form = document.getElementById('vo-form');
  if (!form) return;

  var cfg = window.PRESTIGE_CONFIG || {};
  var configured = !!(cfg.supabaseUrl && cfg.supabaseKey);

  // Záloha pro náhled webu, než bude Supabase napojený. Po napojení se ceník načítá z databáze.
  var FALLBACK = [
    { id: 'relax-60', name: 'Relax head spa', variant: '60 minut', price: 2290 },
    { id: 'relax-90', name: 'Relax head spa', variant: '90 minut', price: 2890 },
    { id: 'idenel-60', name: 'Prestige by Idenel', variant: '60 minut', price: 2990 },
    { id: 'idenel-90', name: 'Prestige by Idenel', variant: '90 minut', price: 3990 },
    { id: 'parove-60', name: 'Prestige by Idenel pro dva', variant: '60 minut, pro dva', price: 4990 },
    { id: 'parove-90', name: 'Prestige by Idenel pro dva', variant: '90 minut, pro dva', price: 6490 },
    { id: 'parove-relax-60', name: 'Relax head spa pro dva', variant: '60 minut, pro dva', price: 3490 },
    { id: 'parove-relax-90', name: 'Relax head spa pro dva', variant: '90 minut, pro dva', price: 4990 },
    { id: 'peptaxel-jalu', name: 'Peptaxel + Meso Queen Jalu', variant: null, price: 4800 },
    { id: 'peptaxel-glutagen', name: 'Peptaxel + Glutagen', variant: null, price: 5700 },
    { id: 'peptaxel-exo19', name: 'Peptaxel + Richesse EXO19', variant: null, price: 6900 },
    { id: 'peptaxel-collaone', name: 'Peptaxel + Colla’One', variant: null, price: 6900 },
    { id: 'renasculpt-1', name: 'RenaSculpt', variant: '1 partie, 30 minut', price: 1790 },
    { id: 'maderoterapie-30', name: 'Přístrojová maderoterapie', variant: '30 minut', price: 1490 }
  ];

  var kind = 'procedure';
  var procedures = [];
  var $ = function (id) { return document.getElementById(id); };
  var select = $('vo-proc');
  var custom = $('vo-custom');

  function kc(n) { return n.toLocaleString('cs-CZ').replace(/\s/g, ' ') + ' Kč'; }
  function label(p) { return p.name + (p.variant ? ', ' + p.variant : ''); }

  function headers() {
    var h = { 'Content-Type': 'application/json', apikey: cfg.supabaseKey };
    // Starší "anon" klíč je JWT a posílá se i jako Bearer; nový publishable klíč stačí v apikey.
    if (/^eyJ/.test(cfg.supabaseKey)) h.Authorization = 'Bearer ' + cfg.supabaseKey;
    return h;
  }
  function api(path, opts) {
    return fetch(cfg.supabaseUrl.replace(/\/$/, '') + '/rest/v1/' + path, Object.assign({ headers: headers() }, opts));
  }

  function fillProcedures(list) {
    procedures = list;
    select.textContent = '';
    list.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = label(p) + ' · ' + p.price.toLocaleString('cs-CZ') + ' Kč';
      select.appendChild(o);
    });
    update();
  }

  if (configured) {
    api('voucher_procedures?select=id,name,variant,price&active=eq.true&order=sort')
      .then(function (r) { if (!r.ok) throw r; return r.json(); })
      .then(function (rows) { fillProcedures(rows.length ? rows : FALLBACK); })
      .catch(function () { fillProcedures(FALLBACK); });
  } else {
    fillProcedures(FALLBACK);
  }

  // Aktuální výběr: { item: text na poukaz, price: číslo nebo null }
  function current() {
    if (kind === 'procedure') {
      var p = procedures.filter(function (x) { return x.id === select.value; })[0];
      return p ? { item: label(p), price: p.price, procedure: p.id } : { item: '', price: null };
    }
    var r = form.querySelector('input[name="amount"]:checked');
    var v = r && r.value === 'custom' ? parseInt(custom.value, 10) : parseInt(r && r.value, 10);
    var ok = v >= 500 && v <= 50000;
    return { item: ok ? 'Hodnota ' + kc(v) : 'Hodnota dle výběru', price: ok ? v : null, amount: v };
  }

  function update() {
    var c = current();
    $('vo-item').textContent = c.item;
    $('vo-price').textContent = c.price ? kc(c.price) : '–';
    preview(c);
  }

  // ---- Náhled poukazu: rozměry a pravidla bere přímo z voucher-pdf.js (PrestigeVoucherPdf.layout),
  // takže sedí s PDF. Velikosti v bodech PDF, 1 pt = --u. Písma VP* mají v styles.css upravené metriky
  // (ascent 100 %, descent 0), takže s line-height 1 leží účaří přesně na spodní hraně prvku.
  var V = window.PrestigeVoucherPdf, Lt = V && V.layout;
  var measureCtx = document.createElement('canvas').getContext('2d');
  var CINZEL = '700 %"VP Cinzel", Georgia, serif', ITAL = 'italic %"VP Italic", Georgia, serif';
  function textW(str, font, size, track) {
    measureCtx.font = font.replace('%', '100px');
    return measureCtx.measureText(str).width * size / 100 + (track || 0) * (Array.from(str).length - 1);
  }
  function u(n) { return 'calc(var(--u) * ' + n + ')'; }
  // Umístí text: x = střed (nebo levý okraj s align 'left'), y = účaří, obojí v pt od levého horního rohu.
  // Centrovaný text je pruh 340 pt kolem středu s text-align center (bez transform: Chrome s background-clip: text
  // kreslí posunuté potomky na špatném místě).
  function place(el, x, y, size, track, align, offsetTop) {
    var left = align === 'left';
    el.style.left = u(left ? x : x - 170);
    el.style.width = left ? '' : u(340);
    el.style.textAlign = left ? 'left' : 'center';
    el.style.top = u(y - size - (offsetTop || 0));
    el.style.fontSize = u(size);
    el.style.letterSpacing = track ? u(track) : '';
    el.style.paddingLeft = track && !left ? u(track) : '';
  }
  function goldBox(el, top, bottom) { el.style.top = u(top); el.style.height = u(bottom - top); }
  function initStatic() {
    var k = Lt.kicker;
    place(document.querySelector('.vp__brand'), Lt.cx, Lt.brand.y, Lt.brand.size, Lt.brand.track);
    place(document.querySelector('.vp__brandsub'), Lt.cx, Lt.brandSub.y, Lt.brandSub.size, Lt.brandSub.track);
    var kTop = k.y - k.size * 1.05;
    goldBox($('vp-kicker'), kTop, k.y + k.size * 0.05);
    place($('vp-kicker').firstElementChild, Lt.cx, k.y, k.size, k.track, null, kTop);
    var B = Lt.brush, img = document.querySelector('.vp__brush');
    img.style.left = u(B.x); img.style.top = u(B.y); img.style.width = u(B.w); img.style.height = u(B.h);
  }
  if (Lt) initStatic();
  var validDate = (function () {
    var now = new Date(), d = new Date(now.getFullYear(), now.getMonth() + (cfg.voucherValidMonths || 6), now.getDate());
    return d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear();
  })();
  function preview(c) {
    var titleEl = $('vp-title');
    if (!titleEl || !Lt) return; // volá se i před inicializací (záložní ceník)
    var cnt = kind === 'value'
      ? (c.price ? V.content({ kind: 'value', price: c.price }) : { title: '– Kč', sub: 'NA LIBOVOLNÉ OŠETŘENÍ', pill: '' })
      : V.content({ kind: 'procedure', procedure_name: c.item || '' });
    var fit = V.fitTitle(cnt.title, function (s, sz) { return textW(s, CINZEL, sz, Lt.titleTrack); });
    var size = fit.size, step = size * Lt.lead, first = Lt.titleTop + size * Lt.cap;
    var last = first + (fit.lines.length - 1) * step;
    var boxTop = Lt.titleTop - size * 0.3;
    goldBox(titleEl, boxTop, last + size * 0.08);
    titleEl.textContent = '';
    fit.lines.forEach(function (l, i) {
      var sp = document.createElement('span');
      sp.className = 'vp__t';
      sp.textContent = l;
      place(sp, Lt.cx, first + i * step, size, Lt.titleTrack, null, boxTop);
      titleEl.appendChild(sp);
    });

    var y = last, subEl = $('vp-sub'), pillEl = $('vp-pill');
    subEl.textContent = cnt.sub;
    if (cnt.sub) { y += Lt.sub.gap; place(subEl, Lt.cx, y, Lt.sub.size, Lt.sub.track); }
    pillEl.hidden = !cnt.pill;
    if (cnt.pill) {
      var P = Lt.pill, top = y + (cnt.sub ? P.afterSub : P.afterTitle);
      var pw = textW(cnt.pill, CINZEL, P.size, P.track) + P.padL + P.padR;
      pillEl.style.left = u(Lt.cx - pw / 2); pillEl.style.top = u(top);
      pillEl.style.width = u(pw); pillEl.style.height = u(P.h);
      var pt = $('vp-pill-text');
      pt.textContent = cnt.pill;
      place(pt, P.padL - P.track, P.h / 2 + P.size * 0.36, P.size, P.track, 'left');
    }
    $('vp-valid').textContent = validDate;

    var ded = form.elements.dedication.value.trim(), box = $('vp-ded');
    box.hidden = !ded;
    if (ded) {
      var D = Lt.ded, dSize = D.max;
      while (textW(ded, ITAL, dSize) > D.maxW && dSize > D.min) dSize -= 1;
      var dt = $('vp-ded-text');
      dt.textContent = ded;
      place(dt, D.cx, D.cy + dSize * 0.3, dSize);
    }
  }
  form.elements.dedication.addEventListener('input', update);
  update();
  if (document.fonts) Promise.all([document.fonts.load('700 40px "VP Cinzel"'), document.fonts.load('600 20px "VP Cinzel"'), document.fonts.load('italic 28px "VP Italic"')]).then(update, function () {});

  form.querySelectorAll('input[name="kind"]').forEach(function (r) {
    r.addEventListener('change', function () {
      kind = r.value;
      form.querySelectorAll('[data-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== kind; });
      update();
    });
  });
  form.querySelectorAll('input[name="amount"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var isCustom = r.value === 'custom';
      form.querySelector('.vo__custom').hidden = !isCustom;
      if (isCustom) custom.focus();
      update();
    });
  });
  custom.addEventListener('input', function () { $('vo-custom-err').hidden = true; update(); });
  select.addEventListener('change', update);

  function setErr(input, bad) {
    var err = input.parentNode.querySelector('.field__err');
    input.setAttribute('aria-invalid', String(bad));
    if (err) err.hidden = !bad;
    return bad;
  }
  form.querySelectorAll('.field input').forEach(function (i) {
    i.addEventListener('input', function () { if (i.getAttribute('aria-invalid') === 'true') setErr(i, false); });
  });

  var ERRORS = {
    invalid_amount: 'Zadejte částku od 500 do 50 000 Kč.',
    invalid_procedure: 'Vybraná procedura už není v nabídce. Obnovte stránku a vyberte znovu.',
    invalid_email: 'Zadejte platný e-mail.',
    invalid_phone: 'Zkontrolujte telefon.',
    invalid_name: 'Vyplňte jméno.',
    invalid_dedication: 'Věnování může mít nejvýš 60 znaků.',
    too_many_orders: 'Právě teď nejde objednávku odeslat. Zkuste to za pár minut, nebo nám zavolejte.'
  };
  var GENERIC = 'Objednávku se nepodařilo odeslat. Zkuste to znovu, nebo nám zavolejte na +420 799 022 333.';

  // Upozornění salonu e-mailem přes Web3Forms (klíč notifyKey v config.js).
  // Posílá se až po uložení objednávky a jeho chyba objednávku nijak neovlivní.
  function notifySalon(res, c, p) {
    if (!cfg.notifyKey) return;
    var what = kind === 'value' ? 'Hodnota ' + kc(res.price) : c.item + ' (' + kc(res.price) + ')';
    var data = {
      access_key: cfg.notifyKey,
      subject: 'Nová objednávka poukazu ' + res.order_no,
      from_name: 'Web Prestige',
      'Číslo objednávky': res.order_no,
      'Poukaz': what,
      'Jméno': p.p_name,
      'E-mail': p.p_email,
      'Telefon': p.p_phone || '–',
      'Věnování': p.p_dedication || '–',
      'Platební údaje zákazníkovi': res.emailed ? 'Odeslány automaticky' : 'NEODESLÁNY, pošlete je ručně'
    };
    try {
      fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
        keepalive: true
      }).catch(function () {});
    } catch (e) {}
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var errBox = $('vo-error');
    errBox.hidden = true;

    var name = form.elements.name, email = form.elements.email, phone = form.elements.phone;
    var dedication = form.elements.dedication.value.trim();
    var c = current();
    var bad = false;
    if (kind === 'value' && !c.price) { $('vo-custom-err').hidden = false; bad = true; }
    bad = setErr(name, !name.value.trim()) || bad;
    bad = setErr(email, !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) || bad;
    bad = setErr(phone, !!phone.value.trim() && !/^[0-9+ ()\/-]+$/.test(phone.value.trim())) || bad;
    if (bad) {
      var first = form.querySelector('[aria-invalid="true"]') || (kind === 'value' && custom);
      if (first) first.focus();
      return;
    }
    if (form.elements.website.value) return; // robot

    if (!configured) {
      errBox.textContent = 'Objednávky zatím nejdou odeslat online. Zavolejte nám na +420 799 022 333.';
      errBox.hidden = false;
      return;
    }

    var btn = form.querySelector('.vo__submit');
    btn.disabled = true;
    btn.textContent = 'Odesílám…';

    var payload = {
      p_kind: kind,
      p_amount: kind === 'value' ? c.price : null,
      p_procedure: kind === 'procedure' ? c.procedure : null,
      p_name: name.value.trim(),
      p_email: email.value.trim(),
      p_phone: phone.value.trim() || null
    };
    if (dedication) payload.p_dedication = dedication;
    function order(body) {
      return fetch('/api/poukaz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }).then(function (r) {
        return r.json().then(function (res) {
          if (!r.ok) throw res;
          return res;
        });
      });
    }
    order(payload)
      .catch(function (err) {
        // Databáze ještě bez věnování (003-venovani.sql nespuštěn): objednat bez něj, ať objednávka neselže.
        if (err && err.code === 'PGRST202' && payload.p_dedication) {
          delete payload.p_dedication;
          return order(payload);
        }
        throw err;
      })
      .then(function (res) {
        notifySalon(res, c, payload);
        if (window.prestigeTrack) {
          window.prestigeTrack('Purchase', 'purchase', {
            meta: { value: res.price, currency: 'CZK', content_name: c.item, content_type: 'product' },
            ga: { transaction_id: res.order_no, value: res.price, currency: 'CZK', items: [{ item_name: c.item, price: res.price, quantity: 1 }] }
          });
        }
        var done = $('vo-done');
        done.querySelector('[data-done="no"]').textContent = res.order_no;
        done.querySelector('[data-done="summary"]').textContent = kind === 'value'
          ? 'Poukaz v hodnotě ' + kc(res.price)
          : 'Poukaz na ' + c.item + ' za ' + kc(res.price);
        done.querySelector('[data-done="sent"]').hidden = !res.emailed;
        done.querySelector('[data-done="later"]').hidden = !!res.emailed;
        done.querySelector('[data-done="email"]').textContent = email.value.trim().toLowerCase();
        form.hidden = true;
        done.hidden = false;
        done.focus();
        done.scrollIntoView({ block: 'start' });
      })
      .catch(function (err) {
        errBox.textContent = (err && ERRORS[err.message]) || GENERIC;
        errBox.hidden = false;
        btn.disabled = false;
        btn.textContent = 'Objednat poukaz';
      });
  });
})();
