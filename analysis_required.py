# -*- coding: utf-8 -*-
# 1. index.html: make analysis textarea required
p = 'index.html'
s = open(p, encoding='utf-8').read()
old = '<textarea id="tipAnalysis" name="analysis" rows="4" maxlength="2000" placeholder="Kratka analiza i razlog za tip"></textarea>'
new = '<textarea id="tipAnalysis" name="analysis" rows="4" maxlength="2000" placeholder="Kratka analiza i razlog za tip" required></textarea>'
assert old in s, 'index pattern not found'
s = s.replace(old, new, 1)
open(p, 'w', encoding='utf-8').write(s)

# 2. app.js: require analysis on submit
p2 = 'app.js'
s2 = open(p2, encoding='utf-8').read()
old2 = "    if (!payload.selection) return showFormError('#tipFormError', 'Unesi tip (opciju).');\n"
new2 = "    if (!payload.selection) return showFormError('#tipFormError', 'Unesi tip (opciju).');\n    if (!payload.analysis) return showFormError('#tipFormError', 'Unesi analizu.');\n"
assert old2 in s2, 'app pattern not found'
s2 = s2.replace(old2, new2, 1)
open(p2, 'w', encoding='utf-8').write(s2)
print('done')
