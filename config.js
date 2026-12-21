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
      perks: ["Svi VIP tipovi 7 dana", "Detaljna analiza svakog tipa", "Podrška na mejlu"]
    },
    {
      id: "monthly",
      name: "Mesečna",
      duration: "30 dana",
      price: "3.000 RSD",
      featured: true,
      perks: ["Svi VIP tipovi 30 dana", "Detaljna analiza svakog tipa", "Prioritetna podrška", "Najbolja vrednost"]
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
    var vipTop = document.getElementById('vipStatsTop');
    if (vipTop) {
      var topCard = vipTop.closest ? vipTop.closest('.stat-card') : null;
      if (topCard) topCard.remove();
    }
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
            '<h3 class="plan-name">VIP nedeljno</h3>' +
            '<p class="plan-duration">7 dana</p>' +
            '<p class="plan-price">1.000 RSD</p>' +
            '<ul class="plan-perks"><li>Svi VIP tipovi 7 dana</li><li>Detaljna analiza svakog tipa</li><li>Prioritetna podrška</li></ul>' +
            '<button class="btn btn-ghost" type="button" data-plan-cta="weekly">7 dana/1000 din</button>' +
          '</article>' +
          '<article class="plan-card is-featured" data-plan-cta="monthly" style="cursor:pointer">' +
            '<span class="plan-flag">Najpopularnije</span>' +
            '<h3 class="plan-name">VIP mesečno</h3>' +
            '<p class="plan-duration">30 dana</p>' +
            '<p class="plan-price">3.000 RSD</p>' +
            '<ul class="plan-perks"><li>Svi VIP tipovi 30 dana</li><li>Detaljna analiza svakog tipa</li><li>Prioritetna podrška</li><li>Najbolja vrednost</li></ul>' +
            '<button class="btn btn-gold" type="button" data-plan-cta="monthly">30 dana/2000 din</button>' +
          '</article>';
        if (statsEl && statsEl.parentNode === container) {
          container.insertBefore(wrap, statsEl);
          statsEl.remove();
        } else {
          container.insertBefore(wrap, container.firstChild ? container.firstChild.nextSibling : null);
          if (statsEl) statsEl.remove();
        }
        wrap.querySelectorAll('article[data-plan-cta]').forEach(function (card) {
          card.addEventListener('click', function (e) {
            e.preventDefault();
            if (window.handlePlanClick) window.handlePlanClick(card.getAttribute('data-plan-cta'));
          });
        });
      }
    }
    var membership = document.getElementById('clanstvo');
    if (membership) membership.remove();
    var navLinks = document.querySelectorAll('a[href="#clanstvo"]');
    navLinks.forEach(function (a) { a.remove(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

/* Ukloni uspješnost free tipova sa vrha; preimenuj sekciju. */
(function () {
  function run() {
    var freeStats = document.getElementById('freeStatsTop');
    if (freeStats) {
      var c = freeStats.closest ? freeStats.closest('.stat-card') : null;
      if (c) c.remove();
    }
    var freeSection = document.getElementById('free');
    if (freeSection) {
      var h = freeSection.querySelector('h2, h3');
      if (h) h.textContent = 'Istorija free tipova';
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
