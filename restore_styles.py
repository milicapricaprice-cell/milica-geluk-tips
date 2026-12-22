import subprocess, pathlib

restored = False
try:
    shas = subprocess.check_output(['git', 'rev-list', '--all'], text=True).split()
except Exception as e:
    raise SystemExit('git rev-list failed: ' + str(e))

for sha in shas:
    res = subprocess.run(['git', 'show', sha + ':styles.css'], capture_output=True, text=True)
    if res.returncode == 0 and len(res.stdout) > 1000:
        pathlib.Path('styles.css').write_text(res.stdout, encoding='utf-8')
        print('restored styles.css from', sha)
        restored = True
        break

if not restored:
    raise SystemExit('No good styles.css found in history')

s = pathlib.Path('styles.css').read_text(encoding='utf-8')
if 'is-shared-highlight' not in s:
    s = s.rstrip('\n') + '\n.tip-card.is-shared-highlight { outline: 2px solid var(--gold, #f2c14e); box-shadow: 0 0 0 4px rgba(242,193,78,.25); transition: box-shadow .3s; }\n'
    pathlib.Path('styles.css').write_text(s, encoding='utf-8')
    print('appended highlight CSS')
else:
    print('highlight CSS already present')

print('DONE')
