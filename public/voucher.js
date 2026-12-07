// Dárkové poukazy: výběr částky / ošetření, cena a odeslání objednávky do Supabase.
// Objednávka jde přes databázovou funkci order_voucher (supabase/schema.sql), která
// sama ověří údaje a cenu spočítá z ceníku. Cena v prohlížeči je jen pro zobrazení.
(function () {
  var form = document.getElementById('vo-form');
  if (!form) return;

  var cfg = window.PRESTIGE_CONFIG || {};
  var configured = !!(cfg.supabaseUrl && cfg.supabaseKey);

  // Záloha pro náhled webu, než bude Supabase napojený. Po napojení se ceník načítá z databáze.
  var FALLBACK = [
    { id: 'relax-60', name: 'Relax head spa', variant: '60 minut', price: 1890 },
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

  // ---- Náhled poukazu: stejná pravidla jako voucher-pdf.js (velikosti v bodech PDF, 1 pt = --u) ----
  var measureCtx = document.createElement('canvas').getContext('2d');
  function textW(str, font, size) { measureCtx.font = font.replace('%', '100px'); return measureCtx.measureText(str).width * size / 100; }
  var SERIF = '%"VP Serif", Georgia, serif', ITAL = 'italic %"VP Serif", Georgia, serif';
  function u(n) { return 'calc(var(--u) * ' + n + ')'; }
  function wrap(str, size, maxW) {
    var lines = [], line = '';
    str.split(' ').forEach(function (w) {
      var t = line ? line + ' ' + w : w;
      if (line && textW(t, SERIF, size) > maxW) { lines.push(line); line = w; } else line = t;
    });
    if (line) lines.push(line);
    return lines;
  }
  var validDate = (function () {
    var now = new Date(), d = new Date(now.getFullYear(), now.getMonth() + (cfg.voucherValidMonths || 6), now.getDate());
    return d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear();
  })();
  function preview(c) {
    var titleEl = $('vp-title');
    if (!titleEl || !measureCtx) return; // volá se i před inicializací (záložní ceník)
    var title, sub = '', pill = '';
    if (kind === 'value') {
      title = c.price ? kc(c.price) : '– Kč';
      sub = 'NA LIBOVOLNÉ OŠETŘENÍ';
    } else {
      var m = (c.item || '').match(/^(.*?)(?:,\s(.+))?$/);
      title = m[1];
      var parts = m[2] ? m[2].split(/,\s*/) : [];
      pill = parts.filter(function (p) { return /minut/i.test(p); })[0] || '';
      sub = parts.filter(function (p) { return p !== pill; }).join(', ');
    }
    var colW = 595.28 * 0.34, size = 40, lines = [title];
    while (textW(title, SERIF, size) > colW && size > 30) size -= 1;
    if (textW(title, SERIF, size) > colW) {
      size = 36;
      do { lines = wrap(title, size, colW); size -= 1; }
      while ((lines.length > 2 || lines.some(function (l) { return textW(l, SERIF, size + 1) > colW; })) && size > 18);
      size += 1;
    }
    titleEl.style.fontSize = u(size);
    titleEl.textContent = '';
    lines.forEach(function (l, i) { if (i) titleEl.appendChild(document.createElement('br')); titleEl.appendChild(document.createTextNode(l)); });
    $('vp-sub').textContent = sub.toUpperCase();
    $('vp-pill').textContent = pill.toUpperCase();
    $('vp-valid').textContent = validDate;

    var ded = form.elements.dedication.value.trim(), box = $('vp-ded');
    box.hidden = !ded;
    if (ded) {
      var dSize = 28;
      while (textW(ded, ITAL, dSize) > 595.28 * 0.48 && dSize > 14) dSize -= 1;
      box.style.fontSize = u(dSize);
      box.style.height = u(dSize + 30);
      $('vp-ded-text').textContent = ded;
    }
  }
  form.elements.dedication.addEventListener('input', update);
  update();
  if (document.fonts) Promise.all([document.fonts.load('40px "VP Serif"'), document.fonts.load('italic 28px "VP Serif"')]).then(update, function () {});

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
      return api('rpc/order_voucher', { method: 'POST', body: JSON.stringify(body) }).then(function (r) {
        return r.json().then(function (res) {
          if (!r.ok) throw res;
          return Array.isArray(res) ? res[0] : res;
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
        var done = $('vo-done');
        done.querySelector('[data-done="no"]').textContent = res.order_no;
        done.querySelector('[data-done="summary"]').textContent = kind === 'value'
          ? 'Poukaz v hodnotě ' + kc(res.price)
          : 'Poukaz na ' + c.item + ' za ' + kc(res.price);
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
