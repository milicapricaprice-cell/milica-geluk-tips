# -*- coding: utf-8 -*-
path = 'index.html'
src = open(path, encoding='utf-8', errors='replace').read()

# 1. Add analiza.css link
src = src.replace(
    '<link rel="stylesheet" href="./styles.css?v=2">',
    '<link rel="stylesheet" href="./styles.css?v=2">\n  <link rel="stylesheet" href="./analiza.css?v=2">'
)

# 2. Add Analiza nav link before Clanstvo
src = src.replace(
    '<a href="#clanstvo">\u010clanstvo</a>',
    '<a href="#analiza">Analiza</a>\n        <a href="#clanstvo">\u010Clanstvo</a>'
)

# 3. Modify VIP section
src = src.replace(
    '<div class="vip-grid" id="vipTipsGrid" aria-live="polite"></div>',
    '<div class="tips-grid" id="vipArea" aria-live="polite"></div>'
)
src = src.replace('        <div class="vip-locked" id="vipLocked" hidden></div>\n', '')
