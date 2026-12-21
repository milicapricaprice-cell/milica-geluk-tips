src = src.replace('        <div class="vip-history" id="vipHistory"></div>\n', '')

# 4. Modify membership section
src = src.replace(
    '        <div class="plans-grid" id="plansGrid"></div>\n',
    '        <div class="account-card" style="margin-bottom:16px;">\n          <div><h3>Zatrazi VIP clanstvo</h3><p>Aktivacija se vrsi preko administratora. Klikni dugme za uputstvo.</p></div>\n          <div class="account-actions">\n            <button class="btn btn-gold" type="button" data-plan-cta="monthly">Zatrazi VIP clanstvo</button>\n          </div>\n        </div>\n'
)

# 5. Insert sections before CLANSTVO
analiza = '''    <!-- BESPLATNI ALAT: 3+, GG, H1 GG -->
    <section class="section" id="analiza">
      <div class="container">
        <div class="section-head">
          <div>
