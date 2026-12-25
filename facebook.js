/* MILICA GELUK | Football Tips — prijava preko Fejsbuka (Supabase Facebook OAuth)
 *
 * Radi uz postojeću email i telefon prijavu (app.js i telefon.js se ne menjaju).
 * Tok: dugme u prozoru za prijavu vodi na Supabase /auth/v1/authorize?provider=facebook,
 * Supabase vraća korisnika na sajt sa #access_token=...; skripta upiše sesiju u isti
 * localStorage ključ koji app.js koristi i osveži stranicu.
 *
 * Podešavanje (radi Milica u Supabase i na Facebook stranici zaduženoj za aplikaciju):
 *  1) Facebook App (developers.facebook.com): App ID i App Secret; Valid OAuth Redirect URI:
 *     https://<projekat>.supabase.co/auth/v1/callback
 *  2) Supabase: Authentication → Providers → Facebook → uključi i upiši App ID i App Secret.
 *  3) Supabase: Authentication → URL Configuration → Redirect URLs: adresa sajta.
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  var SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  var IS_SUPABASE = /^https?:\/\/[^\s]+$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;
  var SESSION_KEY = 'mg_supabase_session_v1';
  var ERROR_KEY = 'mg_fb_error_v1';

  function $(sel) { return document.querySelector(sel); }

  function siteUrl() {
    return window.location.origin + window.location.pathname;
  }

  function showAuthError(message) {
    var el = $('#authError');
    if (el) {
      el.textContent = message;
      el.classList.remove('form-success');
      el.hidden = false;
    } else if (window.MGApp && window.MGApp.showToast) {
      window.MGApp.showToast(message, true);
    }
  }

  function parseHashParams(hash) {
    var out = {};
    String(hash || '').replace(/^#/, '').split('&').forEach(function (part) {
      if (!part) return;
      var i = part.indexOf('=');
      var k = decodeURIComponent((i === -1 ? part : part.slice(0, i)).replace(/\+/g, ' '));
      var v = i === -1 ? '' : decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' '));
      out[k] = v;
    });
    return out;
  }

  /* ---------- Povratak sa Fejsbuka (#access_token=... ili #error=...) ---------- */

  async function handleOAuthReturn() {
    var hash = window.location.hash || '';
    if (hash.indexOf('access_token=') === -1 && hash.indexOf('error') === -1) return false;
    var params = parseHashParams(hash);
    if (!params.access_token && !params.error) return false;

    // Ukloni OAuth parametre iz adrese odmah (da se ne dele i ne ostaju u istoriji).
    try { window.history.replaceState(null, '', siteUrl()); } catch (e) { /* ignorisano */ }

    if (params.error || params.error_description) {
      var msg = params.error_description || params.error || '';
      if (/provider is not enabled|not enabled|unsupported provider/i.test(msg)) {
        msg = 'Prijava preko Fejsbuka još nije podešena na sajtu. Koristi email ili telefon, ili sačekaj da administrator uključi Fejsbuk.';
      } else if (!msg) {
        msg = 'Prijava preko Fejsbuka nije uspela. Pokušaj ponovo ili koristi email ili telefon.';
      }
      try { window.sessionStorage.setItem(ERROR_KEY, msg); } catch (e) { /* ignorisano */ }
      return false;
    }

    try {
      var res = await fetch(SUPABASE_URL + '/auth/v1/user', {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + params.access_token }
      });
      if (!res.ok) throw new Error('Sesija nije ispravna.');
      var user = await res.json();
      if (!user || !user.id) throw new Error('Sesija nije ispravna.');
      var session = {
        access_token: params.access_token,
        refresh_token: params.refresh_token || '',
        expires_at: params.expires_at ? Number(params.expires_at) : (Math.floor(Date.now() / 1000) + (Number(params.expires_in) || 3600)),
        user: { id: user.id, email: user.email || '' }
      };
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      window.location.reload();
      return true;
    } catch (err) {
      try { window.sessionStorage.setItem(ERROR_KEY, 'Prijava preko Fejsbuka nije uspela. Pokušaj ponovo ili koristi email ili telefon.'); } catch (e) { /* ignorisano */ }
      return false;
    }
  }

  function showPendingError() {
    var msg = null;
    try {
      msg = window.sessionStorage.getItem(ERROR_KEY);
      if (msg) window.sessionStorage.removeItem(ERROR_KEY);
    } catch (e) { /* ignorisano */ }
    if (!msg) return;
    if (window.MGApp && window.MGApp.openAuth) {
      window.MGApp.openAuth('login');
      showAuthError(msg);
    } else if (window.MGApp && window.MGApp.showToast) {
      window.MGApp.showToast(msg, true);
    }
  }

  /* ---------- Dugme "Nastavi preko Fejsbuka" ---------- */

  function startFacebookLogin(btn) {
    if (!IS_SUPABASE) {
      showAuthError('Prijava preko Fejsbuka radi kada je sajt povezan sa bazom.');
      return;
    }
    var before = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Preusmeravanje na Fejsbuk…'; }
    var url = SUPABASE_URL + '/auth/v1/authorize?provider=facebook'
      + '&redirect_to=' + encodeURIComponent(siteUrl())
      + '&scopes=' + encodeURIComponent('email');
    window.location.href = url;
    // Ako korisnik odustane i vrati se na sajt, dugme se vraća kroz nekoliko sekundi.
    setTimeout(function () {
      if (btn) { btn.disabled = false; btn.textContent = before; }
    }, 8000);
  }

  function wireButton() {
    var btn = $('#authFacebook');
    if (!btn || btn.getAttribute('data-fb-wired') === '1') return;
    btn.setAttribute('data-fb-wired', '1');
    if (!IS_SUPABASE) {
      btn.hidden = true;
      var note = $('#authFacebookNote');
      if (note) note.hidden = true;
      return;
    }
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      startFacebookLogin(btn);
    });
  }

  function init() {
    wireButton();
    setTimeout(showPendingError, 500);
  }

  handleOAuthReturn().then(function (handled) {
    if (handled) return;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  });
})();
