/* MILICA GELUK | Football Tips — registracija i prijava brojem telefona (bez SMS-a, bez plaćanja)
 *
 * Radi uz app.js: registracija šalje broj telefona u profiles (preko auth metapodataka i trigera),
 * prijava dozvoljava unos broja telefona umesto email-a (email se nađe bezbednom funkcijom u bazi).
 */
(function () {
  'use strict';

  const CFG = window.APP_CONFIG || {};
  const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  const IS_SUPABASE = /^https?:\/\/[^\s]+$/i.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;
  const SESSION_KEY = 'mg_supabase_session_v1';
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const PHONE_RE = /^0\d{8,9}$/;

  const $ = (sel) => document.querySelector(sel);

  function normalizePhone(value) {
    let digits = String(value || '').replace(/\D+/g, '');
    if (digits.indexOf('00381') === 0) digits = '0' + digits.slice(5);
    else if (digits.indexOf('381') === 0) digits = '0' + digits.slice(3);
    else if (/^6\d{7,8}$/.test(digits)) digits = '0' + digits;
    return digits;
  }

  function validPhone(value) {
    return PHONE_RE.test(normalizePhone(value));
  }

  function extractMessage(data, fallback) {
    if (!data) return fallback;
    if (typeof data === 'string') return data;
    return data.error_description || data.msg || data.message || data.error || data.hint || fallback;
  }

  async function supaFetch(path, opts) {
    const options = opts || {};
    const headers = { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + (options.token || SUPABASE_ANON_KEY) };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(SUPABASE_URL + path, {
        method: options.method || 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
      });
    } catch (e) {
      const err = new Error('Nema veze sa serverom. Proveri internet vezu.');
      err.network = true;
      throw err;
    }
    const text = await res.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
    if (!res.ok) {
      const err = new Error(extractMessage(data, 'Greška (' + res.status + ')'));
      err.status = res.status;
      err.code = data && data.code;
      throw err;
    }
    return data;
  }

  function rpc(name, body) {
    return supaFetch('/rest/v1/rpc/' + name, { method: 'POST', token: SUPABASE_ANON_KEY, body });
  }

  function friendlyError(err) {
    if (!err) return 'Došlo je do greške. Pokušaj ponovo.';
    if (err.network) return err.message;
    const msg = String(err.message || '');
    if (/invalid login credentials/i.test(msg)) return 'Pogrešna lozinka. Proveri lozinku i pokušaj ponovo.';
    if (/already registered|already exists|već postoji/i.test(msg)) return 'Nalog sa ovim email-om već postoji.';
    if (/database error saving new user/i.test(msg)) return 'Registracija nije uspela. Proveri podatke i pokušaj ponovo.';
    return msg || 'Došlo je do greške. Pokušaj ponovo.';
  }

  function showAuthError(message, isSuccess) {
    const el = $('#authError');
    if (!el) return;
    if (!message) {
      el.hidden = true;
      el.textContent = '';
      el.classList.remove('form-success');
      return;
    }
    el.textContent = message;
    el.hidden = false;
    el.classList.toggle('form-success', Boolean(isSuccess));
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    button.disabled = Boolean(busy);
    button.textContent = label;
  }

  function saveSessionFromAuth(data) {
    const user = data && data.user ? data.user : {};
    const expiresAt = data.expires_at || (Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600));
    const session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: expiresAt,
      user: { id: user.id, email: user.email || '' }
    };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  /* ---------- Polje "Broj telefona" prati izabrani tab (Prijava / Registracija) ---------- */

  function syncPhoneField() {
    const nameField = $('#nameField');
    const phoneField = $('#authPhoneField');
    const emailLabel = $('#authEmailLabel');
    const emailInput = $('#authEmail');
    if (!nameField || !phoneField) return;
    const register = !nameField.hidden;
    phoneField.hidden = !register;
    if (emailLabel) emailLabel.textContent = register ? 'Email' : 'Email ili broj telefona';
    if (emailInput) {
      emailInput.setAttribute('placeholder', register ? 'tvoj@email.com' : 'tvoj@email.com ili 06x xxx xxxx');
      emailInput.setAttribute('inputmode', register ? 'email' : 'text');
    }
  }

  function watchAuthForm() {
    const nameField = $('#nameField');
    if (nameField && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(syncPhoneField);
      observer.observe(nameField, { attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    document.addEventListener('click', (event) => {
      const t = event.target;
      if (!t || !t.closest) return;
      if (t.closest('#authTabLogin') || t.closest('#authTabRegister') || t.closest('#authFoot') || t.closest('[data-open-auth]')) {
        setTimeout(syncPhoneField, 0);
      }
    });
    syncPhoneField();
  }

  /* ---------- Registracija sa brojem telefona ---------- */

  async function handleRegister() {
    const fullName = String(($('#authName') || {}).value || '').trim();
    const email = String(($('#authEmail') || {}).value || '').trim();
    const password = String(($('#authPassword') || {}).value || '');
    const rawPhone = String(($('#authPhone') || {}).value || '').trim();
    const phone = normalizePhone(rawPhone);
    const submit = $('#authSubmit');

    showAuthError('');
    if (fullName.length > 80) return showAuthError('Ime je predugačko.');
    if (!EMAIL_RE.test(email)) return showAuthError('Unesi ispravan email.');
    if (password.length < 6) return showAuthError('Lozinka mora imati najmanje 6 znakova.');
    if (!rawPhone) return showAuthError('Unesi broj telefona (npr. 06x xxx xxxx).');
    if (!validPhone(rawPhone)) return showAuthError('Broj telefona nije ispravan. Unesi ga u formatu npr. 06x xxx xxxx.');

    setBusy(submit, true, 'Registracija…');
    try {
      let existing = null;
      try { existing = await rpc('find_email_by_phone', { p_phone: phone }); } catch (e) { existing = null; }
      if (existing) {
        setBusy(submit, false, 'Registruj se');
        return showAuthError('Ovaj broj telefona je već registrovan. Prijavi se brojem telefona ili koristi drugi broj.');
      }
      const data = await supaFetch('/auth/v1/signup', {
        method: 'POST',
        token: SUPABASE_ANON_KEY,
        body: { email, password, data: { full_name: fullName, phone } }
      });
      if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error('Nalog sa ovim email-om već postoji.');
      }
      if (data && data.access_token) {
        saveSessionFromAuth(data);
        window.location.reload();
        return;
      }
      setBusy(submit, false, 'Registruj se');
      showAuthError('Nalog je napravljen. Proveri email i potvrdi adresu, pa se prijavi.', true);
    } catch (err) {
      setBusy(submit, false, 'Registruj se');
      showAuthError(friendlyError(err));
    }
  }

  /* ---------- Prijava brojem telefona i lozinkom ---------- */

  async function handlePhoneLogin(rawPhone, password) {
    const submit = $('#authSubmit');
    showAuthError('');
    if (!validPhone(rawPhone)) return showAuthError('Broj telefona nije ispravan. Unesi ga u formatu npr. 06x xxx xxxx ili upiši email.');
    if (password.length < 6) return showAuthError('Lozinka mora imati najmanje 6 znakova.');

    setBusy(submit, true, 'Prijava…');
    try {
      const phone = normalizePhone(rawPhone);
      let email = null;
      try { email = await rpc('find_email_by_phone', { p_phone: phone }); } catch (e) { email = null; }
      if (!email) {
        setBusy(submit, false, 'Prijavi se');
        return showAuthError('Broj nije pronađen, probaj email ili se registruj.');
      }
      const data = await supaFetch('/auth/v1/token?grant_type=password', {
        method: 'POST',
        token: SUPABASE_ANON_KEY,
        body: { email, password }
      });
      if (!data || !data.access_token) throw new Error('Pogrešna lozinka. Proveri lozinku i pokušaj ponovo.');
      saveSessionFromAuth(data);
      window.location.reload();
    } catch (err) {
      setBusy(submit, false, 'Prijavi se');
      showAuthError(friendlyError(err));
    }
  }

  /* ---------- Reset lozinke ---------- */

  async function handleForgotPassword() {
    const email = String(($('#authEmail') || {}).value || '').trim();
    const btn = $('#authForgot');
    showAuthError('');
    if (!EMAIL_RE.test(email)) return showAuthError('Unesi email adresu za reset lozinke.');
    if (btn) btn.disabled = true;
    try {
      await supaFetch('/auth/v1/recover', { method: 'POST', token: SUPABASE_ANON_KEY, body: { email } });
      showAuthError('Link za reset lozinke je poslat na email. Proveri inbox.', true);
    } catch (err) {
      showAuthError(friendlyError(err));
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ---------- Presretanje slanja auth forme (samo registracija i prijava telefonom) ---------- */

  function interceptSubmit() {
    document.addEventListener('submit', (event) => {
      const form = event.target;
      if (!form || form.id !== 'authForm') return;
      if (!IS_SUPABASE) return;

      const nameField = $('#nameField');
      const register = Boolean(nameField && !nameField.hidden);
      const identifier = String(($('#authEmail') || {}).value || '').trim();
      const password = String(($('#authPassword') || {}).value || '');

      if (register) {
        // Registracija uvek ide preko naše obrade (broj telefona je obavezan).
        event.preventDefault();
        event.stopImmediatePropagation();
        handleRegister();
        return;
      }
      if (identifier && identifier.indexOf('@') === -1) {
        // Prijava: unos bez @ tretiramo kao broj telefona. Email i dalje ide kroz app.js.
        event.preventDefault();
        event.stopImmediatePropagation();
        handlePhoneLogin(identifier, password);
      }
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { watchAuthForm(); interceptSubmit();
      const forgot = document.getElementById('authForgot');
      if (forgot) forgot.addEventListener('click', handleForgotPassword);
    });
  } else {
    watchAuthForm();
    interceptSubmit();
    const forgot = document.getElementById('authForgot');
    if (forgot) forgot.addEventListener('click', handleForgotPassword);
  }
})();
