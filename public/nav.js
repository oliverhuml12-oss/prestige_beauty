// Phone menu: the burger in the header opens and closes the main navigation.
(function () {
  var btn = document.querySelector('.burger');
  var nav = document.getElementById('site-nav');
  if (!btn || !nav) return;
  function set(open) {
    nav.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.setAttribute('aria-label', open ? 'Zavřít menu' : 'Otevřít menu');
  }
  btn.addEventListener('click', function () { set(!nav.classList.contains('is-open')); });
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
  document.addEventListener('click', function (e) {
    if (nav.classList.contains('is-open') && !nav.contains(e.target) && !btn.contains(e.target)) set(false);
  });
})();

// WhatsApp help bubble on every public page (same number as the phone line).
(function () {
  if (document.body.classList.contains('adm-body')) return;
  var a = document.createElement('a');
  a.className = 'wa-bubble';
  a.href = 'https://wa.me/420799022333?text=' + encodeURIComponent('Dobrý den, chtěl/a bych poradit s výběrem ošetření nebo rezervovat termín.');
  a.target = '_blank';
  a.rel = 'noopener';
  a.setAttribute('aria-label', 'Chcete poradit či rezervovat termín? Napište nám na WhatsApp');
  a.innerHTML =
    '<span class="wa-bubble__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.2 21.8l5.1-1.3A9.7 9.7 0 1 0 12 2.2Zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9Zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.5 6.5 0 0 1-3.2-2.8c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.6-.3Z"/></svg></span>' +
    '<span class="wa-bubble__text"><b>Chcete poradit či rezervovat termín?</b><small>Napište nám na WhatsApp</small></span>';
  document.body.appendChild(a);
})();
