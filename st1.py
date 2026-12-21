# -*- coding: utf-8 -*-
import re

# 1. index.html: insert stats section before BESPLATNI TIPOVI
p = 'index.html'
s = open(p, encoding='utf-8').read()
stats = '''    <!-- STATISTIKA -->
    <section class="section section-stats" id="stats">
      <div class="container">
        <div class="stats-grid">
          <div class="stat-card">
            <h3>Uspesnost besplatnih tipova</h3>
            <div id="freeStatsTop"></div>
          </div>
          <div class="stat-card">
            <h3>Uspesnost VIP tipova</h3>
            <div id="vipStatsTop"></div>
          </div>
        </div>
      </div>
    </section>

'''
marker = '    <!-- BESPLATNI TIPOVI -->'
assert marker in s
s = s.replace(marker, stats + marker, 1)
open(p, 'w', encoding='utf-8').write(s)

# 2. app.js: add renderFreeStats function and call in renderAll
p = 'app.js'
s = open(p, encoding='utf-8').read()
