      <div class="container">
        <div class="section-head">
          <div>
            <p class="section-kicker gold">VIP klub</p>
            <h2>Istorija VIP tipova</h2>
            <p class="section-sub">Pregled resenih VIP tipova i uspesnost.</p>
          </div>
        </div>
        <div id="vipStats" hidden></div>
        <div class="vip-history" id="vipHistory"></div>
      </div>
    </section>
'''

marker = '    <!-- CLANSTVO -->'
src = src.replace(marker, analiza + marker, 1)

# Fix footer bad byte
src = src.replace('\xca\xc4\x8c', '\xc4\x8c')

# Add script tags
src = src.replace(
    '  <script src="./autofill.js?v=2"></script>',
    '  <script src="./kontakt.js?v=2"></script>\n  <script src="./analiza.js?v=2"></script>\n  <script src="./autofill.js?v=2"></script>'
)

