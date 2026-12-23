/* MILICA GELUK | Football Tips — tiho beleženje poseta sajta
 *
 * Upisuje posetu u tabelu site_visits (Supabase) sa anonimnIM ID posetioca.
 * Ne blokira sajt i ne prikazuje greške ako server ne odgovori.
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  var KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  if (!/^https?:\/\//i.test(URL) || KEY.length < 20) return;
  if (location.protocol === 'file:') return;

  var STORAGE_KEY = 'mg_visitor_id_v1';

  function makeId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    } catch (e) { /* nije podržano */ }
    return 'v-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function getVisitorId() {
    try {
      var id = window.localStorage.getItem(STORAGE_KEY);
      if (id && id.length >= 8) return id;
      id = makeId();
      window.localStorage.setItem(STORAGE_KEY, id);
      return id;
    } catch (e) {
      return makeId();
    }
  }

  function send(path) {
    try {
      if (navigator.onLine === false) return;
      var row = { visitor_id: VISITOR_ID, path: String(path || '/').slice(0, 300) };
      fetch(URL + '/rest/v1/site_visits', {
        method: 'POST',
        keepalive: true,
        headers: {
          apikey: KEY,
          Authorization: 'Bearer ' + KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(row)
      }).catch(function () { /* greška se ignoriše */ });
    } catch (e) { /* greška se ignoriše */ }
  }

  var VISITOR_ID = getVisitorId();

  /* Jedna poseta po učitavanju stranice. */
  send(location.pathname || '/');

  /* Ping dok je tab otvoren, da bi „Trenutno online“ bio tačan. */
  setInterval(function () {
    if (document.visibilityState === 'visible') send('__ping__');
  }, 120000);
})();
