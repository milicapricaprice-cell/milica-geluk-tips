# -*- coding: utf-8 -*-
p = 'index.html'
s = open(p, encoding='utf-8').read()

# 1. Add telefon.js script tag after kontakt.js
s = s.replace(
    '  <script src="./kontakt.js?v=2"></script>',
    '  <script src="./kontakt.js?v=2"></script>\n  <script src="./telefon.js?v=2"></script>'
)

# 2. Add contact section before BESPLATNI TIPOVI
contact = '''    <!-- KONTAKT -->
    <section class="section" id="kontakt">
      <div class="container">
        <div class="section-head">
          <div>
            <p class="section-kicker">Kontakt</p>
            <h2>Piši nam</h2>
            <p class="section-sub">Pošalji poruku i javićemo ti se.</p>
          </div>
        </div>
        <form id="contactForm" class="contact-form" novalidate>
          <div class="form-grid">
            <div class="field">
              <span>Ime</span>
              <input type="text" id="contactName" maxlength="120" placeholder="Tvoje ime">
            </div>
            <div class="field">
              <span>Email</span>
              <input type="email" id="contactEmail" placeholder="tvoj@email.com">
            </div>
            <div class="field field-full">
              <span>Poruka</span>
              <textarea id="contactMessage" rows="4" maxlength="4000" placeholder="Tvoja poruka"></textarea>
            </div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary" id="contactSubmit">Pošalji</button>
          </div>
          <p class="form-error" id="contactStatus" hidden></p>
          <div id="contactAlt" hidden></div>
        </form>
      </div>
    </section>

'''
marker = '    <!-- BESPLATNI TIPOVI -->'
assert marker in s
s = s.replace(marker, contact + marker, 1)
open(p, 'w', encoding='utf-8').write(s)
print('done')
