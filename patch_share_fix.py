import re, pathlib

def rep(path, old, new):
    p = pathlib.Path(path)
    s = p.read_text(encoding='utf-8')
    if old not in s:
        raise SystemExit('PATTERN NOT FOUND in ' + path)
    if s.count(old) != 1:
        raise SystemExit('PATTERN NOT UNIQUE in ' + path + ': ' + str(s.count(old)))
    p.write_text(s.replace(old, new, 1), encoding='utf-8')
    print('patched', path)

OLD_APP = '''  async function shareAnalysisText(id, btn) {
    const text = (window.__SHARE_TEXTS || {})[id] || '';
    if (!text) return;
    const original = btn ? btn.innerHTML : '';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'MILICA GELUK Football Tips', text });
        return;
      }
    } catch (e) { /* korisnik otkazao ili nije podržano */ }
    try {
      await navigator.clipboard.writeText(text);
      if (btn) { btn.innerHTML = SHARE_ICON + ' Kopirano'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
    } catch (e) {
      window.prompt('Kopiraj tekst:', text);
    }
  }'''

NEW_APP = '''  async function shareAnalysisText(id, btn) {
    const text = (window.__SHARE_TEXTS || {})[id] || '';
    if (!text) return;
    const original = btn ? btn.innerHTML : '';
    let shared = false;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MILICA GELUK Football Tips', text });
        shared = true;
      } catch (e) { /* korisnik otkazao ili nije podržano */ }
    }
    if (shared) {
      if (btn) { btn.innerHTML = SHARE_ICON + ' Podeljeno'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
      return;
    }
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e2) { copied = false; }
    }
    if (copied) {
      if (btn) { btn.innerHTML = SHARE_ICON + ' Kopirano'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
    } else {
      window.prompt('Kopiraj tekst:', text);
    }
  }'''

OLD_DNEVNA = '''  async function shareAnalysisText(id, btn) {
    const text = (window.__SHARE_TEXTS || {})[id] || '';
    if (!text) return;
    const original = btn ? btn.innerHTML : '';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'MILICA GELUK Football Tips', text });
        return;
      }
    } catch (e) { /* korisnik otkazao ili nije podržano */ }
    try {
      await navigator.clipboard.writeText(text);
      if (btn) { btn.innerHTML = SHARE_ICON + ' Kopirano'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
    } catch (e) {
      window.prompt('Kopiraj tekst:', text);
    }
  }'''

NEW_DNEVNA = '''  async function shareAnalysisText(id, btn) {
    const text = (window.__SHARE_TEXTS || {})[id] || '';
    if (!text) return;
    const original = btn ? btn.innerHTML : '';
    let shared = false;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MILICA GELUK Football Tips', text });
        shared = true;
      } catch (e) { /* korisnik otkazao ili nije podržano */ }
    }
    if (shared) {
      if (btn) { btn.innerHTML = SHARE_ICON + ' Podeljeno'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
      return;
    }
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch (e) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e2) { copied = false; }
    }
    if (copied) {
      if (btn) { btn.innerHTML = SHARE_ICON + ' Kopirano'; setTimeout(() => { btn.innerHTML = original; }, 1500); }
    } else {
      window.prompt('Kopiraj tekst:', text);
    }
  }'''

rep('app.js', OLD_APP, NEW_APP)
rep('dnevna.js', OLD_DNEVNA, NEW_DNEVNA)

# cache bumps
for path, old, new in [('index.html', './app.js?v=14', './app.js?v=15'),
                       ('index.html', './dnevna.js?v=2', './dnevna.js?v=3'),
                       ('index.html', './styles.css?v=7', './styles.css?v=8')]:
    p = pathlib.Path(path)
    s = p.read_text(encoding='utf-8')
    if old not in s:
        raise SystemExit('CACHE TOKEN NOT FOUND: ' + old)
    p.write_text(s.replace(old, new, 1), encoding='utf-8')
    print('bumped', old, '->', new)
print('DONE')
