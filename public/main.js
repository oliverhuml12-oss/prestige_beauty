// Hero slider: cross-fades to the next service every 3 s while the line under
// the active tab fills left to right; loops. Tabs also work by click and arrows.
(function () {
  var hero = document.querySelector('.hero');
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.hero__tab'));
  if (!hero || !tabs.length) return;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var current = 0;

  // Each slide may carry a muted clip: data-src for phones, data-src-wide for
  // desktop. A slide without a clip for this screen keeps its photo. Each clip
  // loads just before it is needed, and only the visible one plays.
  var wide = window.matchMedia('(min-width: 901px)').matches;
  var saveData = navigator.connection && navigator.connection.saveData;
  var videos = Array.prototype.slice.call(hero.querySelectorAll('.slide__video')).map(function (v) {
    var src = v.getAttribute(wide ? 'data-src-wide' : 'data-src');
    if (!src) return null;
    v.setAttribute('data-use', src);
    v.parentNode.classList.add('has-video');
    return v;
  });
  var useVideo = !reduceMotion && !saveData && videos.some(Boolean);
  if (!useVideo) hero.querySelectorAll('.slide.has-video').forEach(function (s) { s.classList.remove('has-video'); });

  var warmTimer;
  function load(v) { if (v && !v.src) { v.preload = 'auto'; v.src = v.getAttribute('data-use'); } }
  var lastVideo = null;
  function playVideo(index) {
    if (!useVideo) return;
    // A slide that shares its clip with the previous slide continues it.
    var prev = lastVideo, next = videos[index];
    var resumeAt = prev && next && prev !== next && prev.getAttribute('data-use') === next.getAttribute('data-use') ? prev.currentTime : 0;
    if (next) lastVideo = next;
    videos.forEach(function (v, i) {
      if (!v) return;
      if (i === index) {
        load(v);
        if (resumeAt) {
          if (v.readyState >= 1) v.currentTime = resumeAt;
          else v.addEventListener('loadedmetadata', function () { v.currentTime = resumeAt; }, { once: true });
        } else if (v.currentTime) v.currentTime = 0;
        if (!hero.classList.contains('is-offscreen')) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      } else {
        v.pause();
      }
    });
    // Fetch the next clip once this one has had time to start, so they never
    // compete for bandwidth during the cross-fade.
    clearTimeout(warmTimer);
    warmTimer = setTimeout(function () { load(videos[(index + 1) % videos.length]); }, 1500); // load() ignores slides without a clip
  }
  // Decode nothing while the hero is scrolled away or the tab is hidden.
  function syncPlayback() {
    if (!useVideo) return;
    var v = videos[current];
    if (!v) return;
    if (hero.classList.contains('is-offscreen') || document.hidden) v.pause();
    else if (v.src && v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  }
  document.addEventListener('visibilitychange', syncPlayback);

  function run(tab) {
    tabs.forEach(function (t) { t.classList.remove('is-running'); });
    if (reduceMotion) return;
    void tab.offsetWidth; // restart the fill animation
    tab.classList.add('is-running');
  }

  function select(index, focus) {
    current = index;
    tabs.forEach(function (tab, i) {
      var on = i === index;
      var panel = document.getElementById(tab.getAttribute('aria-controls'));
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
      panel.classList.toggle('is-active', on);
      panel.setAttribute('aria-hidden', on ? 'false' : 'true');
      panel.inert = !on;
    });
    run(tabs[index]);
    playVideo(index);
    if (focus) tabs[index].focus();
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { select(i, false); });
    tab.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
      if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = tabs.length - 1;
      if (next !== null) { e.preventDefault(); select(next, true); }
    });
    // The line finished filling: move on to the next service.
    tab.addEventListener('animationend', function () {
      if (i === current) select((current + 1) % tabs.length, false);
    });
  });

  playVideo(0);

  if (!reduceMotion) {
    hero.classList.add('is-auto');
    // Hold the current slide while the visitor points at or tabs into the hero.
    var pause = function () { hero.classList.add('is-paused'); };
    var resume = function () { hero.classList.remove('is-paused'); };
    hero.addEventListener('mouseenter', pause);
    hero.addEventListener('mouseleave', resume);
    hero.addEventListener('focusin', pause);
    hero.addEventListener('focusout', resume);
    // Stop the loop while the hero is off screen or the tab is hidden.
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        hero.classList.toggle('is-offscreen', !entries[0].isIntersecting);
        syncPlayback();
      }).observe(hero);
    }
    // Decode the other slides up front so the cross-fade never waits on an image.
    hero.querySelectorAll('.slide img').forEach(function (img) { if (img.decode) img.decode().catch(function () {}); });
    run(tabs[0]);
  }
})();


// Ambient clips outside the hero (head spa card, category intro): load once
// near the viewport, play only while visible. data-src-wide is used on
// desktop when present. Reduced motion or data saver keeps the still image.
(function () {
  var clips = Array.prototype.slice.call(document.querySelectorAll('video.ambient'));
  var wide = window.matchMedia('(min-width: 901px)').matches;
  // data-poster: the phone still, when phones get a different clip.
  if (!wide) clips.forEach(function (v) { if (v.getAttribute('data-poster')) v.poster = v.getAttribute('data-poster'); });
  if (!clips.length || !('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  function play(v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  clips.forEach(function (v) {
    v.addEventListener('playing', function () { v.classList.add('is-playing'); });
  });
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) {
        if (!v.src) { v.preload = 'auto'; v.src = (wide && v.getAttribute('data-src-wide')) || v.getAttribute('data-src'); }
        if (!document.hidden) play(v);
      } else if (v.src) {
        v.pause();
      }
    });
  }, { rootMargin: '200px 0px' });
  clips.forEach(function (v) { io.observe(v); });
  document.addEventListener('visibilitychange', function () {
    clips.forEach(function (v) { if (!v.src) return; if (document.hidden) v.pause(); });
  });
})();


// Category page: rituals open and close; the option pills set the price.
(function () {
  var rows = Array.prototype.slice.call(document.querySelectorAll('.rit'));
  if (!rows.length) return;
  function setOpen(row, open) {
    var btn = row.querySelector('.rit__toggle');
    row.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    row.querySelector('.rit__panel').hidden = !open;
  }
  rows.forEach(function (row) {
    row.querySelector('.rit__toggle').addEventListener('click', function () {
      setOpen(row, !row.classList.contains('is-open'));
    });
    var pick = row.querySelector('.rit__pick');
    var out = row.querySelector('[data-price]');
    if (!pick || !out) return;
    var prices = JSON.parse(pick.getAttribute('data-prices'));
    function update() {
      var key = Array.prototype.map.call(pick.querySelectorAll('.seg'), function (g) {
        return g.querySelector('[aria-pressed="true"]').getAttribute('data-value');
      }).join('-');
      if (!(key in prices)) return;
      out.textContent = prices[key] == null ? 'Cena na dotaz' : prices[key].toLocaleString('cs-CZ') + '\u00a0Kč';
      // Optional data-notes: the small line under the price follows the chosen option.
      var notes = pick.getAttribute('data-notes');
      var note = row.querySelector('.rit__price small');
      if (notes && note) { notes = JSON.parse(notes); if (key in notes) note.textContent = notes[key]; }
    }
    pick.addEventListener('click', function (e) {
      var opt = e.target.closest('.seg__opt');
      if (!opt) return;
      opt.parentNode.querySelectorAll('.seg__opt').forEach(function (o) { o.setAttribute('aria-pressed', o === opt ? 'true' : 'false'); });
      update();
    });
  });
  // In-page links (e.g. "HeadSpa pro dva") open the target ritual.
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var row = document.getElementById(a.getAttribute('href').slice(1));
    if (row && row.classList.contains('rit')) setOpen(row, true);
  });
  // Old links to the single Relax / Idenel rows now land on "pro jednotlivce".
  var hashId = { relax: 'jednotlivci', idenel: 'jednotlivci' }[location.hash.slice(1)] || location.hash.slice(1);
  var fromHash = hashId && document.getElementById(hashId);
  if (fromHash && fromHash.classList.contains('rit')) {
    setOpen(fromHash, true);
    if (hashId !== location.hash.slice(1)) fromHash.scrollIntoView();
  }
})();
