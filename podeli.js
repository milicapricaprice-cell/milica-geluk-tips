/* MILICA GELUK | Football Tips — deljenje celog sajta
 * Dugmad: Facebook, Instagram, Poruka (SMS), jos opcija (sistemski share) i kopiranje linka.
 * Na telefonu "Instagram" i "Jos" otvaraju sistemski prozor za deljenje u kome se bira aplikacija.
 */
(function () {
  'use strict';

  var SITE_URL = 'https://milicapricaprice-cell.github.io/milica-geluk-tips/?v=2';
  var SITE_TITLE = 'MILICA GELUK | Football Tips';
  var SITE_TEXT = 'MILICA GELUK | Football Tips — besplatni fudbalski tipovi, analize i VIP tipovi.';
  var fullText = SITE_TEXT + '\n' + SITE_URL;

  var ICONS = {
    facebook: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.25-1.5 1.55-1.5h1.65V3.6c-.3-.04-1.3-.13-2.45-.13-2.4 0-4.05 1.47-4.05 4.17v2.26H7.5V13h2.7v8h3.3z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/></svg>',
    sms: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></svg>',
    more: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg>',
    link: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.8 5.1"/><path d="M14 11a5 5 0 0 0-7.07 0L4.8 13.12a5 5 0 0 0 7.07 7.07l1.3-1.3"/></svg>'
  };

  function injectCss() {
    if (document.getElementById('siteShareCss')) return;
    var css = document.createElement('style');
    css.id = 'siteShareCss';
    css.textContent =
      '.site-share{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px}' +
      '.site-share-label{font-size:12.5px;color:#9fb4ad;font-weight:700}' +
      '.site-share-btn{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#e9efe9;font-size:12.5px;font-weight:700;cursor:pointer;text-decoration:none;transition:background .15s ease,color .15s ease,border-color .15s ease}' +
      '.site-share-btn:hover{background:rgba(31,201,138,.14);color:#1fc98a;border-color:rgba(31,201,138,.45)}' +
      '.site-share-btn svg{flex-shrink:0}' +
      '.site-share-btn.is-fb:hover{background:rgba(24,119,242,.18);color:#7fb4ff;border-color:rgba(24,119,242,.5)}' +
      '.site-share-btn.is-ig:hover{background:rgba(225,48,108,.16);color:#ff8fb1;border-color:rgba(225,48,108,.5)}' +
      '.site-share-msg{margin-top:8px;font-size:12.5px;color:#1fc98a;font-weight:600;min-height:1em}';
    document.head.appendChild(css);
  }

  function build() {
    var host = document.getElementById('siteShare');
    if (!host || host.getAttribute('data-ready') === '1') return;
    host.setAttribute('data-ready', '1');
    host.className = 'site-share';
    host.innerHTML =
      '<span class="site-share-label">Podeli sajt:</span>' +
      '<button type="button" class="site-share-btn is-fb" data-share="facebook">' + ICONS.facebook + 'Facebook</button>' +
      '<button type="button" class="site-share-btn is-ig" data-share="instagram">' + ICONS.instagram + 'Instagram</button>' +
      '<button type="button" class="site-share-btn" data-share="sms">' + ICONS.sms + 'Poruka</button>' +
      '<button type="button" class="site-share-btn" data-share="more">' + ICONS.more + 'Još</button>' +
      '<button type="button" class="site-share-btn" data-share="copy">' + ICONS.link + 'Kopiraj link</button>';
    var msg = document.createElement('div');
    msg.className = 'site-share-msg';
    msg.id = 'siteShareMsg';
    msg.setAttribute('aria-live', 'polite');
    host.parentNode.insertBefore(msg, host.nextSibling);

    host.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-share]') : null;
      if (!btn) return;
      var kind = btn.getAttribute('data-share');
      if (kind === 'facebook') {
        var fbUrl = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(SITE_URL);
        var w = window.open(fbUrl, '_blank', 'noopener,width=640,height=560');
        if (!w) window.location.href = fbUrl;
      } else if (kind === 'instagram') {
        shareNative('Instagram', 'Link je kopiran. Nalepi ga u Instagram poruku ili biografiju.');
      } else if (kind === 'sms') {
        window.location.href = 'sms:?body=' + encodeURIComponent(fullText);
      } else if (kind === 'more') {
        shareNative('Podeli', 'Link je kopiran.');
      } else if (kind === 'copy') {
        copyLink();
      }
    });
  }

  function showMsg(text) {
    var el = document.getElementById('siteShareMsg');
    if (!el) return;
    el.textContent = text;
    clearTimeout(showMsg._t);
    showMsg._t = setTimeout(function () { el.textContent = ''; }, 4000);
  }

  function copyLink() {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(SITE_URL).then(function () { showMsg('Link je kopiran.'); }, fallbackCopy);
        return;
      }
    } catch (e) { /* probaj fallback */ }
    fallbackCopy();

    function fallbackCopy() {
      var done = false;
      try {
        var ta = document.createElement('textarea');
        ta.value = SITE_URL;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        done = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e2) { done = false; }
      if (done) showMsg('Link je kopiran.');
      else window.prompt('Kopiraj link:', SITE_URL);
    }
  }

  function shareNative(title, fallbackMsg) {
    if (navigator.share) {
      navigator.share({ title: title, text: SITE_TEXT, url: SITE_URL })
        .then(function () { showMsg('Podeljeno.'); })
        .catch(function (err) {
          if (err && err.name === 'AbortError') return;
          copyFallback(fallbackMsg);
        });
      return;
    }
    copyFallback(fallbackMsg);
  }

  function copyFallback(fallbackMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(SITE_URL).then(function () { showMsg(fallbackMsg); }, manualFallback);
        return;
      }
    } catch (e) { /* probaj fallback */ }
    manualFallback();

    function manualFallback() {
      var done = false;
      try {
        var ta = document.createElement('textarea');
        ta.value = SITE_URL;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        done = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e2) { done = false; }
      if (done) showMsg(fallbackMsg);
      else window.prompt('Kopiraj link:', SITE_URL);
    }
  }

  function init() {
    injectCss();
    build();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
