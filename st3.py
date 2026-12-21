            "        (resolved ? pct + '% (' + wins + ' dobitaka od ' + resolved + ' resenih)' : 'Jos nema resenih besplatnih tipova.') +\n"
            "      '</div>';\n"
            "  }")
assert old_func in s
s = s.replace(old_func, new_func, 1)

old_render = "    renderFreeTips();\n    renderVip();"
new_render = "    renderFreeTips();\n    renderFreeStats();\n    renderVip();"
assert old_render in s
s = s.replace(old_render, new_render, 1)
open(p, 'w', encoding='utf-8').write(s)

# 3. kontakt.js: update vipStatsTop in refreshVipStats
p = 'kontakt.js'
s = open(p, encoding='utf-8').read()
# Find the el.innerHTML assignment end and add top element update
old = "        '</div>' +\n        (list.length ? '<div class=\"vip-outcomes\"><span>Ishodi VIP tipova:</span> ' + list.map((r) => outcomeBadgeHtml(r.outcome)).join(' ') + '</div>' : '');"
new = (old + "\n"
