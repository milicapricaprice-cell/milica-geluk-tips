# -*- coding: utf-8 -*-
p = 'styles.css'
s = open(p, encoding='utf-8').read()
old = 'letter-spacing: 0.14em; text-transform: uppercase; color: var(--gold); margin-bottom: 8px;'
new = 'letter-spacing: 0.14em; text-transform: uppercase; color: var(--gold); margin-bottom: 0;'
assert old in s, 'pattern not found'
s = s.replace(old, new, 1)
open(p, 'w', encoding='utf-8').write(s)
print('done')
