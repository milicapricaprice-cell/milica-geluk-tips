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
