/*
 * MILICA GELUK | Football Tips — konfiguracija
 *
 * Popuni SUPABASE_URL i SUPABASE_ANON_KEY da bi sajt radio sa Supabase bazom.
 * Oba podatka su javna (anon ključ je namenjen frontendu).
 * NIKADA ne stavljaj service_role ključ u ovaj fajl ili bilo gde u frontend.
 *
 * Ako su obe vrednosti prazne, sajt automatski radi u lokalnom demo režimu
 * i sve podatke čuva u pregledaču (localStorage).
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
    var nameField = document.getElementById('nameField');
    if (!nameField) return;
    if (!document.getElementById('authPhoneField')) {
      var phoneField = document.createElement('label');
      phoneField.className = 'field';
      phoneField.id = 'authPhoneField';
      phoneField.hidden = true;
      phoneField.innerHTML = '<span>Broj telefona</span><input type="tel" id="authPhone" name="phone" maxlength="20" autocomplete="tel" placeholder="06x xxx xxxx">';
      nameField.insertAdjacentElement('afterend', phoneField);
    }
    var emailInput = document.getElementById('authEmail');
    if (emailInput && emailInput.parentElement) {
      var span = emailInput.parentElement.querySelector('span');
      if (span && !span.id) span.id = 'authEmailLabel';
    }

    /* Naslov na vrhu umesto brenda u headeru, jedna linija. */
    var brand = document.querySelector('.brand-text');
    if (brand) {
      brand.innerHTML = '<strong>Dobrodošli na zvanični sajt Milice Geluk.</strong>';
      brand.style.whiteSpace = 'nowrap';
    }
    var heroH1 = document.querySelector('.hero h1');
    if (heroH1) heroH1.remove();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject);
  else inject();
})();


/* Preuredi VIP sekciju: ukloni VIP statistiku sa vrha, dodaj dve kartice, prikaži VIP statistiku u klubu, ukloni sekciju članstva. */
(function () {
  function run() {
    /* Ukloni karticu VIP statistike sa vrha. */
    var vipTop = document.getElementById('vipStatsTop');
    if (vipTop) {
      var topCard = vipTop.closest ? vipTop.closest('.stat-card') : null;
      if (topCard) topCard.remove();
    }

    /* Dodaj dve VIP kartice u sekciju VIP klub. */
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
        } else {
          container.insertBefore(wrap, container.firstChild ? container.firstChild.nextSibling : null);
        }
      }
    }

    /* Ukloni sekciju članstva. */
    var membership = document.getElementById('clanstvo');
    if (membership) membership.remove();

    /* Ukloni linkove ka uklonjenoj sekciji članstva. */
    var navLinks = document.querySelectorAll('a[href="#clanstvo"]');
    navLinks.forEach(function (a) { a.remove(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();


/* Ukloni uspesnost free tipova sa vrha; preimenuj besplatne tipove u istoriju free tipova. */
(function () {
  function run() {
    /* Ukloni karticu uspesnosti besplatnih tipova sa vrha. */
    var freeTop = document.getElementById('freeStatsTop');
    if (freeTop) {
      var topCard = freeTop.closest ? freeTop.closest('.stat-card') : null;
      if (topCard) topCard.remove();
    }

    /* Preimenuj sekciju besplatnih tipova u istoriju free tipova. */
    var freeSection = document.getElementById('tipovi');
    if (freeSection) {
      var h2 = freeSection.querySelector('h2');
      if (h2) h2.textContent = 'Istorija free tipova';
      var sub = freeSection.querySelector('.section-sub');
      if (sub) sub.textContent = 'Pregled resenih besplatnih tipova i uspesnost.';
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
