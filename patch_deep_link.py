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

# app.js: tipCardHtml dodati id na article
rep('app.js',
r'''    return (
      '<article class="tip-card' + (vip ? ' is-vip' : '') + '">' +''',
r'''    return (
      '<article class="tip-card' + (vip ? ' is-vip' : '') + '" id="' + esc(shareId) + '">' +''')

# app.js: shareAnalysisText dodati shareUrl
rep('app.js',
r'''    const text = baseText.indexOf(SITE_URL) !== -1 ? baseText : baseText + '\n\n' + SITE_URL;''',
r'''    const shareUrl = SITE_URL + '#' + encodeURIComponent(id);
    const text = baseText.indexOf(SITE_URL) !== -1 ? baseText : baseText + '\n\n' + shareUrl;''')

# app.js: navigator.share url
rep('app.js',
r'''        await navigator.share({ title: 'MILICA GELUK Football Tips', text, url: SITE_URL });''',
r'''        await navigator.share({ title: 'MILICA GELUK Football Tips', text, url: shareUrl });''')

# app.js: init poziv scrollToSharedTip
rep('app.js',
r'''    state.loading = false;
    renderAll();
    setInterval(() => { if (isAdmin()) refreshUnreadMessages(); }, 30000);''',
r'''    state.loading = false;
    renderAll();
    scrollToSharedTip();
    setInterval(() => { if (isAdmin()) refreshUnreadMessages(); }, 30000);''')

# app.js: scrollToSharedTip funkcija pre init
rep('app.js',
r'''  async function init() {''',
r'''  function scrollToSharedTip() {
    const hash = (window.location.hash || '').replace(/^#/, '');
    if (!hash) return;
    const id = decodeURIComponent(hash);
    const el = document.getElementById(id);
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { el.scrollIntoView(); }
    el.classList.add('is-shared-highlight');
    setTimeout(() => el.classList.remove('is-shared-highlight'), 3000);
    const titleEl = el.querySelector('.tip-match, .tip-title, h3');
    const title = titleEl ? titleEl.textContent.trim() : '';
    if (title) document.title = title + ' — MILICA GELUK';
  }

  async function init() {''')

# dnevna.js: singleCardHtml dodati id
rep('dnevna.js',
r'''      '<article class="tip-card auto-card">' +''',
r'''      '<article class="tip-card auto-card" id="' + esc(shareId) + '">' +''')

# dnevna.js: shareAnalysisText dodati shareUrl
rep('dnevna.js',
r'''    const text = baseText.indexOf(SITE_URL) !== -1 ? baseText : baseText + '\n\n' + SITE_URL;''',
r'''    const shareUrl = SITE_URL + '#' + encodeURIComponent(id);
    const text = baseText.indexOf(SITE_URL) !== -1 ? baseText : baseText + '\n\n' + shareUrl;''')

# dnevna.js: navigator.share url
rep('dnevna.js',
r'''        await navigator.share({ title: 'MILICA GELUK Football Tips', text, url: SITE_URL });''',
r'''        await navigator.share({ title: 'MILICA GELUK Football Tips', text, url: shareUrl });''')

# dnevna.js: init poziv scrollToSharedTip
rep('dnevna.js',
r'''    render(today, offer, offers, failed);
  }''',
r'''    render(today, offer, offers, failed);
    scrollToSharedTip();
  }''')

# dnevna.js: scrollToSharedTip funkcija pre init
rep('dnevna.js',
r'''  async function init() {''',
r'''  function scrollToSharedTip() {
    const hash = (window.location.hash || '').replace(/^#/, '');
    if (!hash) return;
    const id = decodeURIComponent(hash);
    const el = document.getElementById(id);
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { el.scrollIntoView(); }
    el.classList.add('is-shared-highlight');
    setTimeout(() => el.classList.remove('is-shared-highlight'), 3000);
    const titleEl = el.querySelector('.tip-title, h3');
    const title = titleEl ? titleEl.textContent.trim() : '';
    if (title) document.title = title + ' — MILICA GELUK';
  }

  async function init() {''')

# index.html: OG meta tagovi
rep('index.html',
r'''  <meta name="description" content="MILICA GELUK | Football Tips — svakodnevni besplatni fudbalski tipovi, detaljne analize i ekskluzivni VIP tipovi.">
  <meta name="theme-color" content="#07110f">''',
r'''  <meta name="description" content="MILICA GELUK | Football Tips — svakodnevni besplatni fudbalski tipovi, detaljne analize i ekskluzivni VIP tipovi.">
  <meta property="og:title" content="MILICA GELUK | Football Tips">
  <meta property="og:description" content="Svakodnevni besplatni fudbalski tipovi, detaljne analize i ekskluzivni VIP tipovi.">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://milicapricaprice-cell.github.io/milica-geluk-tips/">
  <meta name="theme-color" content="#07110f">''')

# index.html: cache bump
p = pathlib.Path('index.html')
s = p.read_text(encoding='utf-8')
for old, new in [('./app.js?v=16', './app.js?v=17'),
                 ('./dnevna.js?v=4', './dnevna.js?v=5'),
                 ('./styles.css?v=9', './styles.css?v=10')]:
    if old not in s:
        raise SystemExit('CACHE TOKEN NOT FOUND: ' + old)
    s = s.replace(old, new, 1)
p.write_text(s, encoding='utf-8')
print('patched index.html cache')

# styles.css: append highlight CSS
p = pathlib.Path('styles.css')
s = p.read_text(encoding='utf-8')
if 'is-shared-highlight' not in s:
    p.write_text(s + '\n.tip-card.is-shared-highlight { outline: 2px solid var(--gold, #f2c14e); box-shadow: 0 0 0 4px rgba(242,193,78,.25); transition: box-shadow .3s; }\n', encoding='utf-8')
    print('patched styles.css')

print('DONE')
