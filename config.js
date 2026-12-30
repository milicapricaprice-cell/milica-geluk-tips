/*
 * MILICA GELUK | Football Tips — konfiguracija
 */
window.APP_CONFIG = {
  SUPABASE_URL: "https://tcpgwvnaaetpmffghhpe.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRjcGd3dm5hYWV0cG1mZmdoaHBlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDI5NjgsImV4cCI6MjExMjY3ODk2OH0.-qIb2HEkYH5cgU-5XXLPthq1wm4p80aqGxx8FTgrONQ",

  /* Javni kontakt email (prikazuje se u kontakt sekciji). */
  CONTACT_EMAIL: "milicapricaprice@gmail.com",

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

