/*
 * MILICA GELUK | Football Tips — konfiguracija
 */
window.APP_CONFIG = {
  SUPABASE_URL: "https://tcpgwvnaaetpmffghhpe.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRjcGd3dm5hYWV0cG1mZmdoaHBlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDI5NjgsImV4cCI6MjExMjY3ODk2OH0.-qIb2HEkYH5cgU-5XXLPthq1wm4p80aqGxx8FTgrONQ",

  /* Javni kontakt email (prikazuje se u kontakt sekciji). */
  CONTACT_EMAIL: "milicapricaprice@gmail.com",

  /* PayPal email za uplatu članstva (prikazuje se u uputstvu za uplatu). */
  PAYPAL_EMAIL: "milicapricaprice@gmail.com",

  /* Planovi članstva (prikazuju se na sajtu i u admin panelu). */
  PLANS: [
    {
      id: "weekly",
      name: "Nedeljna",
      duration: "7 dana",
      price: "1.000 RSD",
      perks: []
    },
    {
      id: "monthly",
      name: "Mesečna",
      duration: "30 dana",
      price: "3.000 RSD",
      featured: true,
      perks: []
    }
  ]
};


/* Injektuj polje za broj telefona u auth modal ako nedostaje. */
(function () {
  function inject() {
    var form = document.getElementById('authForm');
    if (!form) return;
    var emailField = form.querySelector('[name="email"]') || document.getElementById('authEmail');
    if (!emailField) return;
    if (document.getElementById('authPhoneField')) return;
    var label = document.createElement('label');
    label.id = 'authPhoneField';
    label.innerHTML = '<span>Broj telefona</span><input type="tel" name="phone" id="authPhone" placeholder="+381..." autocomplete="tel">';
    label.style.display = 'none';
    if (emailField.parentNode) emailField.parentNode.insertBefore(label, emailField.nextSibling);
    var emailLabel = document.querySelector('label[for="authEmail"]') || (emailField.previousElementSibling);
  }
  function updateAuthLabels(mode) {
    var phoneField = document.getElementById('authPhoneField');
    if (mode === 'register') {
      if (phoneField) phoneField.style.display = '';
    } else {
      if (phoneField) phoneField.style.display = 'none';
    }
  }
  window.updateAuthLabels = updateAuthLabels;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject);
  else inject();
})();

/* Zamijeni brend u headeru naslovom. */
(function () {
  function run() {
    var brand = document.querySelector('.brand');
    if (brand) {
      brand.textContent = 'Dobrodošli na zvanični sajt Milice Geluk.';
      brand.style.fontSize = '16px';
      brand.style.fontWeight = '700';
    }
    var heroH1 = document.querySelector('.hero h1');
    if (heroH1) heroH1.remove();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

/* Preuredi VIP sekciju. */
(function () {
  function run() {
    var vipSection = document.getElementById('vipklub');
    if (vipSection) {
      var container = vipSection.querySelector('.container');
      var statsEl = document.getElementById('vipStats');
      if (container) {
        var wrap = document.createElement('div');
        wrap.className = 'plans-grid';
        wrap.style.marginBottom = '24px';
        wrap.innerHTML =
          '<article class="plan-card" data-plan-cta="weekly" style="cursor:pointer">' +
            '<button class="btn btn-ghost" type="button" data-plan-cta="weekly">7 dana/1000 din</button>' +
          '</article>' +
          '<article class="plan-card is-featured" data-plan-cta="monthly" style="cursor:pointer">' +
            '<span class="plan-flag">Najpopularnije</span>' +
            '<button class="btn btn-gold" type="button" data-plan-cta="monthly">30 dana/2000 din</button>' +
          '</article>';
        if (statsEl && statsEl.parentNode === container) {
          container.insertBefore(wrap, statsEl);
        } else {
          container.insertBefore(wrap, container.firstChild ? container.firstChild.nextSibling : null);
        }
        wrap.querySelectorAll('article[data-plan-cta]').forEach(function (card) {
          card.addEventListener('click', function (e) {
            e.preventDefault();
            if (window.handlePlanClick) window.handlePlanClick(card.getAttribute('data-plan-cta'));
          });
        });
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

/* Prikazi uspesnost besplatnih tipova u sekciji "Istorija free tipova". */
(function () {
  function mount() {
    var section = document.getElementById('tipovi');
    if (!section || document.getElementById('freeStatsTop')) return;
    var card = document.createElement('div');
    card.className = 'stat-card';
    card.style.cssText = 'margin-bottom:18px;background:var(--card,#0f211c);border:1px solid var(--line,rgba(255,255,255,0.09));border-radius:12px;padding:18px 20px';
    card.innerHTML =
      '<h3 style="margin:0 0 8px;font-size:14px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted,#9fb4ad)">Uspesnost besplatnih tipova</h3>' +
      '<div id="freeStatsTop" style="color:#dbe7e1;font-size:15px;font-weight:600"></div>';
    var grid = section.querySelector('#freeTipsGrid');
    var container = section.querySelector('.container');
    if (grid && grid.parentNode) grid.parentNode.insertBefore(card, grid);
    else if (container) container.appendChild(card);
  }

  function paint(rows) {
    var el = document.getElementById('freeStatsTop');
    if (!el || !Array.isArray(rows)) return;
    var wins = rows.filter(function (t) { return t.outcome === 'dobitak'; }).length;
    var losses = rows.filter(function (t) { return t.outcome === 'gubitak'; }).length;
    var resolved = wins + losses;
    var pct = resolved ? Math.round(wins / resolved * 100) : null;
    el.innerHTML = '<div class="vip-stats-line"><strong style="color:var(--gold,#f2c14e)">Uspesnost besplatnih tipova:</strong> ' +
      (resolved ? pct + '% (' + wins + ' dobitaka od ' + resolved + ' resenih)' : 'Jos nema resenih besplatnih tipova.') +
      '</div>';
  }

  function load() {
    var el = document.getElementById('freeStatsTop');
    if (!el || el.innerHTML.trim()) return;
    var cfg = window.APP_CONFIG || {};
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return;
    fetch(cfg.SUPABASE_URL + '/rest/v1/tips?select=outcome&status=eq.published&access=eq.free', {
      headers: { apikey: cfg.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + cfg.SUPABASE_ANON_KEY }
    }).then(function (r) { return r.json(); }).then(paint).catch(function () {});
  }

  function start() { mount(); setTimeout(load, 1500); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
