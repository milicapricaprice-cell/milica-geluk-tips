import pathlib

def rep(path, old, new):
    p = pathlib.Path(path)
    s = p.read_text(encoding='utf-8')
    if old not in s:
        raise SystemExit('PATTERN NOT FOUND in ' + path)
    if s.count(old) != 1:
        raise SystemExit('PATTERN NOT UNIQUE in ' + path + ': ' + str(s.count(old)))
    p.write_text(s.replace(old, new, 1), encoding='utf-8')
    print('patched', path)

SHARE_ICON_BLOCK = """  const SHARE_ICON =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"></path>' +
    '<path d="M16 6l-4-4-4 4"></path><path d="M12 2v13"></path></svg>';"""

SHARE_ICON_WITH_URL = SHARE_ICON_BLOCK + "\n\n  const SITE_URL = 'https://milicapricaprice-cell.github.io/milica-geluk-tips/';"

OLD_APP = """  async function shareAnalysisText(id, btn) {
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
  }"""

NEW_APP = """  async function shareAnalysisText(id, btn) {
    const baseText = (window.__SHARE_TEXTS || {})[id] || '';
    if (!baseText) return;
    const text = baseText.indexOf(SITE_URL) !== -1 ? baseText : baseText + '\\n\\n' + SITE_URL;
    const original = btn ? btn.innerHTML : '';
    let shared = false;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MILICA GELUK Football Tips', text, url: SITE_URL });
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
  }"""

OLD_DNEVNA = """  async function shareAnalysisText(id, btn) {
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
  }"""

NEW_DNEVNA = """  async function shareAnalysisText(id, btn) {
    const baseText = (window.__SHARE_TEXTS || {})[id] || '';
    if (!baseText) return;
    const text = baseText.indexOf(SITE_URL) !== -1 ? baseText : baseText + '\\n\\n' + SITE_URL;
    const original = btn ? btn.innerHTML : '';
    let shared = false;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MILICA GELUK Football Tips', text, url: SITE_URL });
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
  }"""

rep('app.js', SHARE_ICON_BLOCK, SHARE_ICON_WITH_URL)
rep('app.js', OLD_APP, NEW_APP)
rep('dnevna.js', SHARE_ICON_BLOCK, SHARE_ICON_WITH_URL)
rep('dnevna.js', OLD_DNEVNA, NEW_DNEVNA)

for path, old, new in [('index.html', './app.js?v=15', './app.js?v=16'),
                       ('index.html', './dnevna.js?v=3', './dnevna.js?v=4'),
                       ('index.html', './styles.css?v=8', './styles.css?v=9')]:
    p = pathlib.Path(path)
    s = p.read_text(encoding='utf-8')
    if old not in s:
        raise SystemExit('CACHE TOKEN NOT FOUND: ' + old)
    p.write_text(s.replace(old, new, 1), encoding='utf-8')
    print('bumped', old, '->', new)
print('DONE')
