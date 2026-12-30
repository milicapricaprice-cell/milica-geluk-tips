/* Info kutak: čita info-kutak.json i prikazuje vesti, povrede/suspenzije,
   odložene utakmice i kratku istoriju. Sav tekst iz JSON-a se escapuje. */
(function () {
  'use strict';

  var DATA_URL = './info-kutak.json';
  var TZ = 'Europe/Belgrade';

  function $(id) { return document.getElementById(id); }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(u) {
    try {
      var x = new URL(String(u || '').trim(), window.location.href);
      if (x.protocol === 'http:' || x.protocol === 'https:') return x.href;
    } catch (e) { /* ignore */ }
    return '';
  }

  function fmtDateTime(iso) {
    if (!iso) return 'vreme nije dostupno';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return 'vreme nije dostupno';
    try {
      return new Intl.DateTimeFormat('sr-RS', {
        timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      }).format(d);
    } catch (e) {
      return d.toLocaleString();
    }
  }

  function fmtDate(value) {
    if (!value) return 'datum nije dostupan';
    var d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T12:00:00Z') : new Date(value);
    if (isNaN(d.getTime())) return 'datum nije dostupan';
    try {
      return new Intl.DateTimeFormat('sr-RS', {
        timeZone: /^\d{4}-\d{2}-\d{2}$/.test(value) ? 'UTC' : TZ,
        day: '2-digit', month: '2-digit', year: 'numeric'
      }).format(d);
    } catch (e) {
      return String(value);
    }
  }

  function categoryLabel(cat, raw) {
    if (cat === 'suspension') return 'Suspenzija';
    if (cat === 'injury') return 'Povreda';
    return raw && raw !== 'nije dostupno' ? raw : 'Nije navedeno';
  }

  function categoryClass(cat) {
    if (cat === 'suspension') return 'info-tag-suspension';
    if (cat === 'injury') return 'info-tag-injury';
    return 'info-tag-other';
  }

  function absenceItemHtml(x) {
    var label = categoryLabel(x.category, x.type_raw);
    var sub = [];
    if (x.reason) sub.push(x.reason);
    if (x.availability_raw) sub.push(x.availability_raw === 'Missing Fixture' ? 'neće igrati' : (x.availability_raw === 'Questionable' ? 'pod znakom pitanja' : x.availability_raw));
    if (x.league && x.league !== 'nije dostupno') sub.push(x.league);
    if (x.fixture_date) sub.push(fmtDateTime(x.fixture_date));
    return '<li class="info-item">' +
      '<span class="info-tag ' + categoryClass(x.category) + '">' + esc(label) + '</span>' +
      '<div class="info-item-main">' +
        '<div class="info-item-title">' + esc(x.player) + (x.team && x.team !== 'nije dostupno' ? ' — ' + esc(x.team) : '') + '</div>' +
        '<div class="info-item-sub">' + esc(sub.join(' · ') || 'detalji nisu dostupni') + '</div>' +
      '</div>' +
    '</li>';
  }

  function postponedItemHtml(x) {
    var isCancelled = x.status === 'CANC';
    return '<li class="info-item">' +
      '<span class="info-tag info-tag-off">' + (isCancelled ? 'Otkazano' : 'Odloženo') + '</span>' +
      '<div class="info-item-main">' +
        '<div class="info-item-title">' + esc(x.home) + ' — ' + esc(x.away) + '</div>' +
        '<div class="info-item-sub">' + esc([x.league && x.league !== 'nije dostupno' ? x.league : '', x.date ? fmtDateTime(x.date) : 'termin nije dostupan'].filter(Boolean).join(' · ')) + '</div>' +
      '</div>' +
    '</li>';
  }

  function listBlock(title, items, render, emptyText, totalText) {
    var html = '<div class="info-group">' +
      '<p class="info-group-title">' + esc(title) + (totalText ? ' <span class="info-count">' + esc(totalText) + '</span>' : '') + '</p>';
    if (items == null) {
      html += '<p class="info-empty">' + esc(emptyText) + '</p>';
    } else if (!items.length) {
      html += '<p class="info-empty">' + esc(emptyText) + '</p>';
    } else {
      html += '<ul class="info-list">' + items.map(render).join('') + '</ul>';
    }
    return html + '</div>';
  }

  function renderApi(data) {
    var body = $('infoApiBody');
    var dateBadge = $('infoApiDate');
    if (!body) return;
    var api = data.api_football || {};
    var avail = data.availability || null;
    var html = '';

    if (api.message) {
      html += '<p class="info-note">' + esc(api.message) + '</p>';
    }

    if (avail) {
      if (dateBadge) {
        dateBadge.textContent = 'Podaci za ' + fmtDate(avail.date);
        dateBadge.hidden = false;
      }
      var totalInj = typeof avail.total_injuries === 'number' && avail.total_injuries > (avail.injuries ? avail.injuries.length : 0)
        ? ' (' + avail.injuries.length + ' od ' + avail.total_injuries + ')' : '';
      var totalSus = typeof avail.total_suspensions === 'number' && avail.total_suspensions > (avail.suspensions ? avail.suspensions.length : 0)
        ? ' (' + avail.suspensions.length + ' od ' + avail.total_suspensions + ')' : '';
      var totalPost = typeof avail.total_postponed === 'number' && avail.total_postponed > (avail.postponed ? avail.postponed.length : 0)
        ? ' (' + avail.postponed.length + ' od ' + avail.total_postponed + ')' : '';

      html += listBlock('Povrede', avail.injuries, absenceItemHtml,
        avail.injuries == null ? 'Podaci o povredama trenutno nisu dostupni.' : 'Nema evidentiranih povreda za ovaj datum.', totalInj);
      html += listBlock('Suspenzije', avail.suspensions, absenceItemHtml,
        avail.suspensions == null ? 'Suspenzije nisu dostupne.' : 'Suspenzije nisu dostupne u podacima za ovaj datum (nema evidentiranih suspenzija).', totalSus);
      html += listBlock('Odložene i otkazane utakmice', avail.postponed, postponedItemHtml,
        avail.postponed == null ? 'Podaci o odloženim utakmicama trenutno nisu dostupni.' : 'Nema odloženih ili otkazanih utakmica za ovaj datum.', totalPost);
    } else {
      if (dateBadge) dateBadge.hidden = true;
      if (!api.message) {
        html += '<p class="info-empty">Trenutno nema važnih informacija.</p>';
      }
    }
    body.innerHTML = html || '<p class="info-empty">Trenutno nema važnih informacija.</p>';
  }

  function newsItemHtml(n) {
    var link = safeUrl(n.link);
    var title = link
      ? '<a href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + esc(n.title) + '</a>'
      : '<span class="info-news-title">' + esc(n.title) + '</span>';
    var meta = [n.source, n.published_at ? fmtDateTime(n.published_at) : 'vreme nije dostupno'].filter(Boolean).join(' · ');
    return '<li class="info-news-item">' +
      title +
      '<div class="info-item-sub">' + esc(meta) + '</div>' +
      (n.summary ? '<p class="info-news-summary">' + esc(n.summary) + '</p>' : '') +
    '</li>';
  }

  function renderNews(data) {
    var body = $('infoNewsBody');
    if (!body) return;
    var news = Array.isArray(data.news) ? data.news : [];
    if (!news.length) {
      body.innerHTML = '<p class="info-empty">Trenutno nema važnih informacija.</p>';
      return;
    }
    body.innerHTML = '<ul class="info-news-list">' + news.map(newsItemHtml).join('') + '</ul>';
  }

  function renderHistory(data) {
    var body = $('infoHistoryBody');
    if (!body) return;
    var hist = Array.isArray(data.history) ? data.history : [];
    if (!hist.length) {
      body.innerHTML = '<p class="info-empty">Nema zabeležene istorije.</p>';
      return;
    }
    var html = hist.map(function (h) {
      var counts = [];
      if (typeof h.injuries_count === 'number') counts.push('Povrede: ' + h.injuries_count);
      if (typeof h.suspensions_count === 'number') counts.push('Suspenzije: ' + h.suspensions_count);
      if (typeof h.postponed_count === 'number') counts.push('Odloženo/otkazano: ' + h.postponed_count);
      var inner = '<div class="info-history-head"><span class="info-history-date">' + esc(fmtDate(h.date)) + '</span>' +
        '<span class="info-item-sub">zabeleženo ' + esc(fmtDateTime(h.captured_at)) + '</span></div>';
      if (counts.length) inner += '<p class="info-history-line">' + esc(counts.join(' · ')) + '</p>';

      var novi = Array.isArray(h.new_availability) ? h.new_availability : [];
      if (novi.length) {
        inner += '<p class="info-history-line"><strong>Novo:</strong></p><ul>' +
          novi.slice(0, 12).map(function (x) {
            var label = categoryLabel(x.category, x.type_raw);
            return '<li>' + esc(label) + ': ' + esc(x.player) + (x.team && x.team !== 'nije dostupno' ? ' — ' + esc(x.team) : '') +
              (x.reason ? ' (' + esc(x.reason) + ')' : '') + '</li>';
          }).join('') + '</ul>';
      }
      var post = Array.isArray(h.postponed) ? h.postponed : [];
      if (post.length) {
        inner += '<p class="info-history-line"><strong>Promena termina:</strong></p><ul>' +
          post.slice(0, 12).map(function (p) {
            return '<li>' + (p.status === 'CANC' ? 'Otkazano' : 'Odloženo') + ': ' + esc(p.home) + ' — ' + esc(p.away) +
              (p.league && p.league !== 'nije dostupno' ? ' (' + esc(p.league) + ')' : '') + '</li>';
          }).join('') + '</ul>';
      }
      var heads = Array.isArray(h.headlines) ? h.headlines : [];
      if (heads.length) {
        inner += '<p class="info-history-line"><strong>Vesti:</strong></p><ul>' +
          heads.slice(0, 3).map(function (n) {
            var link = safeUrl(n.link);
            return '<li>' + (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + esc(n.title) + '</a>' : esc(n.title)) +
              (n.source ? ' — ' + esc(n.source) : '') + '</li>';
          }).join('') + '</ul>';
      }
      return '<div class="info-history-day">' + inner + '</div>';
    }).join('');
    body.innerHTML = html;
  }

  function renderAll(data) {
    var updated = $('infoUpdated');
    if (updated) {
      updated.textContent = data && data.updated_at ? 'Ažurirano: ' + fmtDateTime(data.updated_at) : '';
      updated.hidden = !updated.textContent;
    }
    renderApi(data || {});
    renderNews(data || {});
    renderHistory(data || {});
  }

  function load() {
    fetch(DATA_URL + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || typeof data !== 'object') throw new Error('loš format');
        renderAll(data);
      })
      .catch(function () {
        var updated = $('infoUpdated');
        if (updated) updated.hidden = true;
        var apiBody = $('infoApiBody');
        var newsBody = $('infoNewsBody');
        var histBody = $('infoHistoryBody');
        if (apiBody) apiBody.innerHTML = '<p class="info-empty">Trenutno nema važnih informacija.</p>';
        if (newsBody) newsBody.innerHTML = '<p class="info-empty">Trenutno nema važnih informacija.</p>';
        if (histBody) histBody.innerHTML = '<p class="info-empty">Nema zabeležene istorije.</p>';
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', load);
  } else {
    load();
  }
})();
