       "    const topEl = $('#vipStatsTop');\n"
       "    if (topEl) topEl.innerHTML = el.innerHTML;")
assert old in s
s = s.replace(old, new, 1)
open(p, 'w', encoding='utf-8').write(s)
print('done')
