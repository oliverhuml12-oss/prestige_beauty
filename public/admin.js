// Admin dárkových poukazů: přihlášení přes Supabase Auth, seznam objednávek,
// zaškrtnutí "zaplaceno" a vygenerování PDF poukazu (pdf-lib, načítá se až při prvním PDF).
// Data chrání pravidla v databázi (RLS): bez přihlášeného admina nevrátí Supabase nic.
(function () {
  var cfg = window.PRESTIGE_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };

  if (!cfg.supabaseUrl || !cfg.supabaseKey || !window.supabase) {
    $('adm-config').hidden = false;
    return;
  }

  var sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
  var rows = [];
  var filter = 'all';

  function kc(n) { return n.toLocaleString('cs-CZ') + ' Kč'; }
  function date(d) { return new Date(d).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' }); }
  function dateTime(d) { return new Date(d).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function itemText(v) { return v.kind === 'value' ? 'Hodnota ' + kc(v.price) : v.procedure_name; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text; // vždy textContent: údaje píše veřejnost
    return e;
  }

  // ---------- Přihlášení ----------
  function show(view) {
    $('adm-login').hidden = view !== 'login';
    $('adm-list').hidden = view !== 'list';
    $('adm-log').hidden = view !== 'log';
    $('adm-logout').hidden = view === 'login';
  }

  $('adm-login').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('adm-login-err');
    err.hidden = true;
    var user = $('adm-user').value.trim();
    var email = user.indexOf('@') > -1 ? user : user + '@' + cfg.adminEmailDomain;
    sb.auth.signInWithPassword({ email: email, password: $('adm-pass').value }).then(function (res) {
      if (res.error) {
        err.textContent = 'Špatné jméno nebo heslo.';
        err.hidden = false;
        return;
      }
      $('adm-pass').value = '';
      enter();
    });
  });

  $('adm-logout').addEventListener('click', function () {
    sb.auth.signOut().then(function () {
      rows = []; logRows = [];
      $('adm-rows').textContent = ''; $('adm-log-rows').textContent = '';
      show('login');
    });
  });

  function enter() {
    sb.rpc('is_admin').then(function (res) {
      if (res.data === true) { show('list'); load(); return; }
      sb.auth.signOut();
      show('login');
      var err = $('adm-login-err');
      err.textContent = 'Tento účet nemá přístup do administrace.';
      err.hidden = false;
    });
  }

  sb.auth.getSession().then(function (res) {
    if (res.data && res.data.session) enter(); else show('login');
  });

  // ---------- Seznam ----------
  function load() {
    $('adm-list-err').hidden = true;
    sb.from('vouchers').select('*').order('created_at', { ascending: false }).then(function (res) {
      if (res.error) {
        $('adm-list-err').textContent = 'Objednávky se nepodařilo načíst: ' + res.error.message;
        $('adm-list-err').hidden = false;
        return;
      }
      rows = res.data;
      render();
    });
  }
  $('adm-refresh').addEventListener('click', load);
  $('adm-search').addEventListener('input', function () { render(); });

  document.querySelectorAll('[data-filter]').forEach(function (b) {
    b.addEventListener('click', function () {
      filter = b.getAttribute('data-filter');
      document.querySelectorAll('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      render();
    });
  });

  function render() {
    var tbody = $('adm-rows');
    tbody.textContent = '';
    var q = $('adm-search').value.trim().toLowerCase();
    var list = rows.filter(function (v) {
      if (filter !== 'all' && (filter === 'paid') !== v.paid) return false;
      if (!q) return true;
      return [v.code, v.buyer_name, v.buyer_email, v.buyer_phone, String(v.order_no)].some(function (x) {
        return x && x.toLowerCase().indexOf(q) > -1;
      });
    });
    $('adm-empty').hidden = list.length > 0;
    list.forEach(function (v) {
      var tr = el('tr');
      if (v.paid) tr.className = 'is-paid';
      if (v.redeemed_at) tr.className += ' is-used';

      var c1 = el('td');
      c1.setAttribute('data-label', 'Objednávka');
      c1.appendChild(el('b', null, 'č. ' + v.order_no));
      c1.appendChild(el('span', 'adm-sub', dateTime(v.created_at)));

      var c2 = el('td');
      c2.setAttribute('data-label', 'Kupující');
      c2.appendChild(el('b', null, v.buyer_name));
      var mail = el('a', 'adm-sub', v.buyer_email);
      mail.href = 'mailto:' + encodeURIComponent(v.buyer_email) + '?subject=' +
        encodeURIComponent('Dárkový poukaz, objednávka č. ' + v.order_no);
      c2.appendChild(mail);
      if (v.buyer_phone) {
        var tel = el('a', 'adm-sub', v.buyer_phone);
        tel.href = 'tel:' + v.buyer_phone.replace(/[^0-9+]/g, '');
        c2.appendChild(tel);
      }

      var c3 = el('td', null, itemText(v));
      if ('dedication' in v) {
        if (v.dedication) c3.appendChild(el('span', 'adm-sub adm-ded', '„' + v.dedication + '“'));
        var dedBtn = el('button', 'adm-link adm-link--sm', v.dedication ? 'Upravit věnování' : 'Přidat věnování');
        dedBtn.type = 'button';
        dedBtn.addEventListener('click', function () { editDedication(v); });
        c3.appendChild(dedBtn);
      }
      c3.setAttribute('data-label', 'Poukaz');

      var c4 = el('td', 'num', kc(v.price));
      c4.setAttribute('data-label', 'Cena');

      var c5 = el('td');
      c5.setAttribute('data-label', 'Zaplaceno');
      var lab = el('label', 'adm-check');
      var cb = el('input');
      cb.type = 'checkbox';
      cb.checked = v.paid;
      cb.addEventListener('change', function () {
        var on = cb.checked;
        cb.checked = !on; // změna platí až po potvrzení
        ask(on ? 'Označit jako zaplacené?' : 'Zrušit zaplacení?',
          'Objednávka č. ' + v.order_no + ', ' + v.buyer_name + ', ' + kc(v.price) + '.' +
            (on ? ' Poté půjde vygenerovat poukaz.' : ''),
          on ? 'Ano, zaplaceno' : 'Ano, zrušit').then(function (yes) {
          if (!yes) return;
          cb.checked = on;
          save(v, cb, { paid: on, paid_at: on ? new Date().toISOString() : null });
        });
      });
      if (v.redeemed_at) cb.disabled = true; // využitý poukaz už neodznačovat
      lab.appendChild(cb);
      lab.appendChild(el('span', null, v.paid && v.paid_at ? date(v.paid_at) : 'Ne'));
      c5.appendChild(lab);

      var c6 = el('td');
      c6.setAttribute('data-label', 'Poukaz PDF');
      var tip = el('span', 'adm-tip');
      var pdf = el('button', 'adm-btn', 'Generovat poukaz');
      pdf.type = 'button';
      if (!v.paid) {
        // Neaktivní, ale s nápovědou (u disabled tlačítka by se nápověda neukázala).
        pdf.setAttribute('aria-disabled', 'true');
        pdf.setAttribute('aria-describedby', 'tip-' + v.id);
        var bubble = el('span', 'adm-tip__text', 'Nejdřív zaškrtněte Zaplaceno, pak půjde poukaz vygenerovat.');
        bubble.id = 'tip-' + v.id;
        bubble.setAttribute('role', 'tooltip');
        tip.appendChild(pdf);
        tip.appendChild(bubble);
        pdf.addEventListener('click', function () { tip.classList.add('is-open'); });
        pdf.addEventListener('blur', function () { tip.classList.remove('is-open'); });
      } else {
        pdf.addEventListener('click', function () { downloadPdf(v, pdf, false); });
        tip.appendChild(pdf);
      }
      c6.appendChild(tip);
      if (v.paid) {
        // Tisková verze podle Oliverovy předlohy DL: přední strana se spadávkou a značkami + zadní s QR.
        var ptip = el('span', 'adm-tip adm-tip--print');
        var prn = el('button', 'adm-btn', 'Tisková verze');
        prn.type = 'button';
        ptip.appendChild(prn);
        if (v.dedication) {
          // Tisková předloha nemá místo pro věnování.
          prn.setAttribute('aria-disabled', 'true');
          prn.setAttribute('aria-describedby', 'ptip-' + v.id);
          var pb = el('span', 'adm-tip__text', 'Tisková předloha pro poukaz s věnováním zatím není.');
          pb.id = 'ptip-' + v.id;
          pb.setAttribute('role', 'tooltip');
          ptip.appendChild(pb);
          prn.addEventListener('click', function () { ptip.classList.add('is-open'); });
          prn.addEventListener('blur', function () { ptip.classList.remove('is-open'); });
        } else {
          prn.addEventListener('click', function () { downloadPdf(v, prn, true); });
        }
        c6.appendChild(ptip);
      }
      if (v.valid_until) c6.appendChild(el('span', 'adm-sub', v.code + ' · platí do ' + date(v.valid_until)));

      // Uplatnění v salonu: jde až u vystaveného poukazu.
      var cU = el('td');
      cU.setAttribute('data-label', 'Využito');
      if (v.valid_until) {
        var ul = el('label', 'adm-check');
        var ub = el('input');
        ub.type = 'checkbox';
        ub.checked = !!v.redeemed_at;
        ub.addEventListener('change', function () {
          var on = ub.checked;
          ub.checked = !on;
          ask(on ? 'Označit poukaz jako využitý?' : 'Zrušit využití poukazu?',
            'Poukaz ' + v.code + ', ' + itemText(v) + ', objednávka č. ' + v.order_no + '.',
            on ? 'Ano, využito' : 'Ano, zrušit').then(function (yes) {
            if (!yes) return;
            ub.checked = on;
            save(v, ub, { redeemed_at: on ? new Date().toISOString() : null });
          });
        });
        ul.appendChild(ub);
        ul.appendChild(el('span', null, v.redeemed_at ? date(v.redeemed_at) : 'Ne'));
        cU.appendChild(ul);
      } else {
        cU.appendChild(el('span', 'adm-sub', '–'));
      }

      var c7 = el('td', 'adm-del');
      var del = el('button', 'adm-link', 'Smazat');
      del.type = 'button';
      del.addEventListener('click', function () { remove(v); });
      c7.appendChild(del);

      // Obsah buňky do jednoho bloku, aby na mobilu (karta s popiskem vlevo) zůstal pohromadě.
      [c1, c2, c3, c4, c5, c6, cU].forEach(function (c) {
        var box = el('div');
        while (c.firstChild) box.appendChild(c.firstChild);
        c.appendChild(box);
      });
      [c1, c2, c3, c4, c5, c6, cU, c7].forEach(function (c) { tr.appendChild(c); });
      tbody.appendChild(tr);
    });
  }

  function setPaid(v, cb) {
    save(v, cb, { paid: cb.checked, paid_at: cb.checked ? new Date().toISOString() : null });
  }

  function save(v, cb, patch) {
    cb.disabled = true;
    sb.from('vouchers').update(patch).eq('id', v.id).select().then(function (res) {
      cb.disabled = false;
      if (res.error || !res.data.length) {
        cb.checked = !cb.checked;
        alert('Nepodařilo se uložit. Zkuste stránku obnovit.');
        return;
      }
      Object.assign(v, res.data[0]);
      render();
    });
  }

  function editDedication(v) {
    ask('Věnování na poukaz', 'Objednávka č. ' + v.order_no + ', ' + itemText(v) + '. Text se vytiskne na poukaz tak, jak ho napíšete. Prázdné pole = bez věnování.',
      'Uložit', v.dedication || '').then(function (val) {
      if (val === null || val === (v.dedication || '')) return;
      sb.from('vouchers').update({ dedication: val || null }).eq('id', v.id).select().then(function (res) {
        if (res.error || !res.data.length) { alert('Nepodařilo se uložit věnování.'); return; }
        Object.assign(v, res.data[0]);
        render();
      });
    });
  }

  function remove(v) {
    ask('Smazat objednávku č. ' + v.order_no + '?', v.buyer_name + ', ' + itemText(v) + '. Smazání nejde vrátit, v historii zůstane záznam.', 'Ano, smazat')
      .then(function (yes) { if (yes) doRemove(v); });
  }
  function doRemove(v) {
    sb.from('vouchers').delete().eq('id', v.id).then(function (res) {
      if (res.error) { alert('Nepodařilo se smazat: ' + res.error.message); return; }
      rows = rows.filter(function (x) { return x.id !== v.id; });
      render();
    });
  }

  // ---------- Potvrzovací okno ----------
  // input: undefined = jen potvrzení; řetězec = okno s textovým polem (vrací zadaný text, nebo null při Zrušit).
  function ask(title, text, okLabel, input) {
    var d = $('adm-confirm');
    var withInput = typeof input === 'string';
    $('adm-confirm-field').hidden = !withInput;
    if (withInput) $('adm-confirm-input').value = input;
    $('adm-confirm-title').textContent = title;
    $('adm-confirm-text').textContent = text;
    $('adm-confirm-ok').textContent = okLabel || 'Potvrdit';
    d.returnValue = '';
    return new Promise(function (resolve) {
      d.addEventListener('close', function onClose() {
        d.removeEventListener('close', onClose);
        var ok = d.returnValue === 'ok';
        resolve(withInput ? (ok ? $('adm-confirm-input').value.trim() : null) : ok);
      });
      d.showModal();
      if (withInput) $('adm-confirm-input').focus();
    });
  }

  // Enter v textovém poli = Uložit (jinak by formulář vzal první tlačítko, tj. Zrušit).
  $('adm-confirm-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); $('adm-confirm').close('ok'); }
  });

  // ---------- Historie ----------
  var ACTIONS = {
    created: 'Nová objednávka',
    dedication: 'Změněno věnování',
    paid: 'Označeno jako zaplacené',
    unpaid: 'Zrušeno zaplacení',
    issued: 'Vygenerován poukaz',
    redeemed: 'Označeno jako využité',
    unredeemed: 'Zrušeno využití',
    deleted: 'Objednávka smazána'
  };
  var logRows = [];
  function loadLog() {
    $('adm-log-err').hidden = true;
    sb.from('voucher_log').select('*').order('at', { ascending: false }).limit(1000).then(function (res) {
      if (res.error) {
        $('adm-log-err').textContent = 'Historii se nepodařilo načíst: ' + res.error.message +
          ' (je v Supabase spuštěný soubor 002-historie.sql?)';
        $('adm-log-err').hidden = false;
        return;
      }
      logRows = res.data;
      renderLog();
    });
  }
  function renderLog() {
    var tbody = $('adm-log-rows');
    tbody.textContent = '';
    var q = $('adm-log-search').value.trim().toLowerCase();
    var list = logRows.filter(function (r) {
      if (!q) return true;
      return [String(r.order_no), r.user_email, ACTIONS[r.action], r.detail].some(function (x) {
        return x && x.toLowerCase().indexOf(q) > -1;
      });
    });
    $('adm-log-empty').hidden = list.length > 0;
    list.forEach(function (r) {
      var tr = el('tr');
      [['Kdy', dateTime(r.at)], ['Kdo', r.user_email ? r.user_email.replace('@' + cfg.adminEmailDomain, '') : 'Zákazník (web)'], ['Objednávka', r.order_no ? 'č. ' + r.order_no : '–'],
       ['Změna', ACTIONS[r.action] || r.action], ['Podrobnosti', r.detail || '']].forEach(function (c) {
        var td = el('td');
        td.setAttribute('data-label', c[0]);
        td.appendChild(el('div', null, c[1]));
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }
  $('adm-show-log').addEventListener('click', function () { show('log'); loadLog(); });
  $('adm-hide-log').addEventListener('click', function () { show('list'); load(); });
  $('adm-log-refresh').addEventListener('click', loadLog);
  $('adm-log-search').addEventListener('input', renderLog);

  // ---------- PDF poukaz ----------
  function loadScript(src) {
    return new Promise(function (ok, fail) {
      var s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = fail;
      document.head.appendChild(s);
    });
  }
  var libs;
  function pdfLibs() {
    if (!libs) {
      libs = Promise.all([loadScript('vendor/pdf-lib-1.17.1.min.js'), loadScript('vendor/fontkit-1.1.1.umd.min.js'), loadScript('voucher-pdf.js')]).then(function () {
        var get = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.arrayBuffer(); }); };
        var files = {
          cinzel600: 'assets/fonts/Cinzel-600.ttf', cinzel700: 'assets/fonts/Cinzel-700.ttf',
          serif: 'assets/fonts/Playfair-600.ttf', ital: 'assets/fonts/EBGaramond-Italic.ttf',
          bg: 'assets/voucher-bg.jpg', brush: 'assets/voucher-brush.png',
          gold: 'assets/voucher-gold.png', goldDark: 'assets/voucher-gold-dark.png', pill: 'assets/voucher-pill.png'
        };
        var keys = Object.keys(files);
        return Promise.all(keys.map(function (k) { return get(files[k]); })).then(function (bufs) {
          var out = {};
          keys.forEach(function (k, i) { out[k] = bufs[i]; });
          return out;
        });
      });
      libs.catch(function () { libs = null; });
    }
    return libs;
  }

  var printLibs;
  function printAssets() {
    if (!printLibs) {
      printLibs = pdfLibs().then(function () { return loadScript('voucher-print.js'); }).then(function () {
        var get = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.arrayBuffer(); }); };
        var files = {
          print: 'assets/voucher/dl-print.pdf', title: 'assets/fonts/Cinzel-900.ttf', sub: 'assets/fonts/Cinzel-700.ttf',
          ital: 'assets/fonts/EBGaramond-Italic.ttf', sans: 'assets/fonts/OpenSans-400.ttf', copper: 'assets/voucher-copper.png'
        };
        var keys = Object.keys(files);
        return Promise.all(keys.map(function (k) { return get(files[k]); })).then(function (bufs) {
          var out = {};
          keys.forEach(function (k, i) { out[k] = bufs[i]; });
          return out;
        });
      });
      printLibs.catch(function () { printLibs = null; });
    }
    return printLibs;
  }

  // Platnost se nastaví při prvním stažení PDF a pak už se nemění.
  function ensureIssued(v) {
    if (v.valid_until) return Promise.resolve(v);
    var now = new Date();
    var until = new Date(now.getFullYear(), now.getMonth() + (cfg.voucherValidMonths || 6), now.getDate());
    var iso = until.getFullYear() + '-' + String(until.getMonth() + 1).padStart(2, '0') + '-' + String(until.getDate()).padStart(2, '0');
    return sb.from('vouchers').update({ issued_at: now.toISOString(), valid_until: iso }).eq('id', v.id).select().then(function (res) {
      if (res.error || !res.data.length) throw new Error('save');
      return Object.assign(v, res.data[0]);
    });
  }

  function downloadPdf(v, btn, print) {
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Připravuji…';
    Promise.all([print ? printAssets() : pdfLibs(), ensureIssued(v)])
      .then(function (r) {
        var P = print ? window.PrestigeVoucherPrint : window.PrestigeVoucherPdf;
        return P(window.PDFLib, window.fontkit, r[0], v);
      })
      .then(function (bytes) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        a.download = 'poukaz-' + v.code + (print ? '-tisk' : '') + '.pdf';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        render();
      })
      .catch(function (e) {
        console.error(e);
        alert('PDF se nepodařilo vytvořit. Zkuste to znovu.');
        btn.disabled = false;
        btn.textContent = label;
      });
  }
})();
