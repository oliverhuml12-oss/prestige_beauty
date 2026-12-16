// Admin: správa novinek (tabulka news + fotky v úložišti "novinky" v Supabase).
// Nastavení databáze: supabase/006-novinky.sql. Na webu se novinky zobrazují přes news.js.
(function () {
  var A = window.PrestigeAdmin;
  if (!A) return; // Supabase není napojený (hlášku ukáže admin.js)
  var sb = A.sb, ask = A.ask, el = A.el;
  var $ = function (id) { return document.getElementById(id); };
  var BUCKET = 'novinky';
  var MAX_SIDE = 1800; // delší strana fotky po zmenšení (px)

  var rows = [];
  var editing = null;  // upravovaná novinka, null = nová
  var photo = null;    // { blob, url } nově vybraná fotka
  var dropPhoto = false;

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dateText(d) { var p = String(d).split('-'); return Number(p[2]) + '. ' + Number(p[1]) + '. ' + p[0]; }
  function showErr(id, msg) { $(id).textContent = msg; $(id).hidden = !msg; }

  // ---------- Seznam ----------
  function load() {
    showErr('adm-news-err', '');
    return sb.from('news').select('*').order('published_on', { ascending: false }).order('created_at', { ascending: false }).then(function (res) {
      if (res.error) {
        var missing = /news/.test(res.error.message) && /exist|schema cache|not find/i.test(res.error.message);
        showErr('adm-news-err', missing
          ? 'Novinky ještě nejsou v databázi nastavené. Spusťte v Supabase soubor supabase/006-novinky.sql.'
          : 'Novinky se nepodařilo načíst: ' + res.error.message);
        return;
      }
      rows = res.data;
      render();
    });
  }

  function render() {
    var ul = $('adm-news-rows');
    ul.textContent = '';
    $('adm-news-empty').hidden = rows.length > 0;
    rows.forEach(function (n) {
      var li = el('li', 'adm-news-item' + (n.published ? '' : ' is-hidden'));
      if (n.image_url) {
        var img = el('img', 'adm-news-item__img');
        img.src = n.image_url; img.alt = ''; img.loading = 'lazy';
        li.appendChild(img);
      } else {
        li.appendChild(el('span', 'adm-news-item__img adm-news-item__img--none', 'bez fotky'));
      }
      var text = el('div', 'adm-news-item__text');
      var meta = el('span', 'adm-sub', dateText(n.published_on));
      if (!n.published) meta.appendChild(el('span', 'adm-news-item__state', 'Skrytá'));
      text.appendChild(meta);
      text.appendChild(el('b', null, n.title));
      if (n.subtitle) text.appendChild(el('span', 'adm-sub', n.subtitle));
      li.appendChild(text);
      var actions = el('div', 'adm-news-item__actions');
      var edit = el('button', 'adm-btn', 'Upravit');
      edit.type = 'button';
      edit.addEventListener('click', function () { openForm(n); });
      var del = el('button', 'adm-link', 'Smazat');
      del.type = 'button';
      del.addEventListener('click', function () { remove(n); });
      actions.appendChild(edit);
      actions.appendChild(del);
      li.appendChild(actions);
      ul.appendChild(li);
    });
  }

  function remove(n) {
    ask('Smazat novinku?', '„' + n.title + '“ zmizí z webu i z adminu. Nejde to vrátit.', 'Smazat').then(function (ok) {
      if (!ok) return;
      sb.from('news').delete().eq('id', n.id).then(function (res) {
        if (res.error) { showErr('adm-news-err', 'Smazání se nepovedlo: ' + res.error.message); return; }
        if (n.image_path) sb.storage.from(BUCKET).remove([n.image_path]);
        if (editing && editing.id === n.id) closeForm();
        load();
      });
    });
  }

  // ---------- Formulář ----------
  function setPreview(url) {
    $('news-photo-img').hidden = !url;
    if (url) $('news-photo-img').src = url; else $('news-photo-img').removeAttribute('src');
    $('news-photo-remove').hidden = !url;
    $('news-photo-label').textContent = url ? 'Vyměnit fotku' : 'Vybrat fotku';
  }

  function openForm(n) {
    editing = n || null;
    photo = null; dropPhoto = false;
    $('adm-news-form-title').textContent = n ? 'Upravit novinku' : 'Nová novinka';
    $('news-title').value = n ? n.title : '';
    $('news-subtitle').value = n ? (n.subtitle || '') : '';
    $('news-body').value = n ? (n.body || '') : '';
    $('news-date').value = n ? n.published_on : today();
    $('news-published').checked = n ? n.published : true;
    $('news-photo').value = '';
    $('news-title').removeAttribute('aria-invalid');
    setPreview(n && n.image_url);
    showErr('adm-news-form-err', '');
    $('adm-news-form').hidden = false;
    $('adm-news-new').hidden = true;
    $('adm-news-form').scrollIntoView({ block: 'start' });
    $('news-title').focus({ preventScroll: true });
  }

  function closeForm() {
    if (photo) URL.revokeObjectURL(photo.url);
    photo = null; editing = null;
    $('adm-news-form').hidden = true;
    $('adm-news-new').hidden = false;
  }

  $('adm-news-new').addEventListener('click', function () { openForm(null); });
  $('adm-news-cancel').addEventListener('click', closeForm);

  // Fotku zmenšíme v prohlížeči (max 1800 px, WebP, v Safari JPEG), ať se web načítá rychle.
  function shrink(file) {
    return new Promise(function (ok, fail) {
      var img = new Image();
      var src = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k);
        c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(src);
        c.toBlob(function (webp) {
          if (webp && webp.type === 'image/webp') return ok(webp);
          c.toBlob(function (jpg) { jpg ? ok(jpg) : fail(new Error('encode')); }, 'image/jpeg', 0.86);
        }, 'image/webp', 0.84);
      };
      img.onerror = function () { URL.revokeObjectURL(src); fail(new Error('decode')); };
      img.src = src;
    });
  }

  $('news-photo').addEventListener('change', function () {
    var file = this.files && this.files[0];
    if (!file) return;
    showErr('adm-news-form-err', '');
    shrink(file).then(function (blob) {
      if (photo) URL.revokeObjectURL(photo.url);
      photo = { blob: blob, url: URL.createObjectURL(blob) };
      dropPhoto = false;
      setPreview(photo.url);
    }).catch(function () {
      showErr('adm-news-form-err', 'Tuhle fotku se nepodařilo načíst. Zkuste JPG nebo PNG.');
    });
  });

  $('news-photo-remove').addEventListener('click', function () {
    if (photo) URL.revokeObjectURL(photo.url);
    photo = null;
    dropPhoto = true;
    $('news-photo').value = '';
    setPreview(null);
  });

  function upload(blob) {
    var ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    var id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
    var path = today() + '/' + id + '.' + ext;
    return sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' }).then(function (res) {
      if (res.error) throw new Error('Fotku se nepodařilo nahrát: ' + res.error.message);
      return { path: path, url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
    });
  }

  $('adm-news-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var title = $('news-title').value.trim();
    if (!title) {
      $('news-title').setAttribute('aria-invalid', 'true');
      showErr('adm-news-form-err', 'Doplňte nadpis.');
      $('news-title').focus();
      return;
    }
    $('news-title').removeAttribute('aria-invalid');
    showErr('adm-news-form-err', '');
    var save = $('adm-news-save');
    save.disabled = true;
    save.textContent = 'Ukládám…';

    var old = editing;
    var data = {
      title: title,
      subtitle: $('news-subtitle').value.trim() || null,
      body: $('news-body').value.replace(/\s+$/, '') || null,
      published_on: $('news-date').value || today(),
      published: $('news-published').checked
    };
    var oldPath = old && old.image_path;

    (photo ? upload(photo.blob) : Promise.resolve(null)).then(function (up) {
      if (up) { data.image_url = up.url; data.image_path = up.path; }
      else if (dropPhoto) { data.image_url = null; data.image_path = null; }
      var q = old ? sb.from('news').update(data).eq('id', old.id) : sb.from('news').insert(data);
      return q.select().then(function (res) {
        if (res.error || !res.data.length) {
          if (up) sb.storage.from(BUCKET).remove([up.path]); // neuložené: nenechat viset fotku
          throw new Error('Novinku se nepodařilo uložit' + (res.error ? ': ' + res.error.message : '.'));
        }
        // Starou fotku smažeme až po úspěšném uložení.
        if (oldPath && (up || dropPhoto)) sb.storage.from(BUCKET).remove([oldPath]);
      });
    }).then(function () {
      closeForm();
      return load();
    }).catch(function (err) {
      showErr('adm-news-form-err', err.message);
    }).then(function () {
      save.disabled = false;
      save.textContent = 'Uložit';
    });
  });

  window.PrestigeAdminNews = { load: load };
})();
