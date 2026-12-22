#!/usr/bin/env python3
import os
BASE = os.path.dirname(os.path.abspath(__file__))

p = os.path.join(BASE, "app.js")
s = open(p, encoding="utf-8").read()
old = '  const CLOCK_ICON =\n    \'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" \' +\n    \'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle>\' +\n    \'<path d="M12 7v5l3 2"></path></svg>\';'
new = '  const CLOCK_ICON =\n    \'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" \' +\n    \'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle>\' +\n    \'<path d="M12 7v5l3 2"></path></svg>\';\n\n  const SHARE_ICON =\n    \'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" \' +\n    \'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"></path>\' +\n    \'<path d="M16 6l-4-4-4 4"></path><path d="M12 2v13"></path></svg>\';'
assert old in s, "app.js: blok nije pronadjen"
s = s.replace(old, new, 1)
old = '  function tipCardHtml(tip) {\n    const vip = tip.access === \'vip\';\n    const analysis = String(tip.analysis || \'\').trim();\n    return (\n      \'<article class="tip-card\' + (vip ? \' is-vip\' : \'\') + \'">\' +\n        \'<p class="tip-match">\' + esc(tip.match) + \'</p>\' +\n        \'<div class="tip-pick">\' +\n          \'<div><span>Tip</span><strong>\' + esc(tip.selection) + \'</strong></div>\' +\n        \'</div>\' +\n        (analysis ? \'<p class="tip-analysis">\' + esc(analysis) + \'</p>\' : \'\') +\n        \'<div class="tip-foot">\' +\n          \'<span class="tip-kickoff">\' + CLOCK_ICON + esc(fmtDateTime(tip.kickoff_at)) + \'</span>\' +\n          \'<span class="tip-published">Objavljeno: \' + esc(fmtDateTime(tip.created_at)) + \'</span>\' +\n        \'</div>\' +\n      \'</article>\'\n    );\n  }'
new = '  function tipCardHtml(tip) {\n    const vip = tip.access === \'vip\';\n    const analysis = String(tip.analysis || \'\').trim();\n    const shareId = tip.id != null ? \'tip-\' + String(tip.id) : null;\n    const shareText = [\n      tip.match, tip.selection ? \'Tip: \' + tip.selection : \'\',\n      tip.odds ? \'Kvota: \' + Number(tip.odds).toFixed(2) : \'\',\n      tip.kickoff_at ? \'Početak: \' + fmtDateTime(tip.kickoff_at) : \'\',\n      analysis\n    ].filter(Boolean).join(\'\\n\\n\');\n    if (shareId && shareText) {\n      window.__SHARE_TEXTS = window.__SHARE_TEXTS || {};\n      window.__SHARE_TEXTS[shareId] = shareText;\n    }\n    return (\n      \'<article class="tip-card\' + (vip ? \' is-vip\' : \'\') + \'">\' +\n        \'<p class="tip-match">\' + esc(tip.match) + \'</p>\' +\n        \'<div class="tip-pick">\' +\n          \'<div><span>Tip</span><strong>\' + esc(tip.selection) + \'</strong></div>\' +\n        \'</div>\' +\n        (analysis ? \'<p class="tip-analysis">\' + esc(analysis) + \'</p>\' : \'\') +\n        \'<div class="tip-foot">\' +\n          \'<span class="tip-kickoff">\' + CLOCK_ICON + esc(fmtDateTime(tip.kickoff_at)) + \'</span>\' +\n          \'<span class="tip-published">Objavljeno: \' + esc(fmtDateTime(tip.created_at)) + \'</span>\' +\n          (shareId ? \'<button type="button" class="share-btn" data-share-id="\' + esc(shareId) + \'" onclick="window.shareAnalysisText(this.dataset.shareId, this)">\' + SHARE_ICON + \' Podeli</button>\' : \'\') +\n        \'</div>\' +\n      \'</article>\'\n    );\n  }'
assert old in s, "app.js: blok nije pronadjen"
s = s.replace(old, new, 1)
old = '  function ticketStart(ticket) {'
new = "  async function shareAnalysisText(id, btn) {\n    const text = (window.__SHARE_TEXTS || {})[id] || '';\n    if (!text) return;\n    const original = btn ? btn.innerHTML : '';\n    try {\n      if (navigator.share) {\n        await navigator.share({ title: 'MILICA GELUK Football Tips', text });\n        return;\n      }\n    } catch (e) { /* korisnik otkazao ili nije podržano */ }\n    try {\n      await navigator.clipboard.writeText(text);\n      if (btn) { btn.innerHTML = SHARE_ICON + ' Kopirano'; setTimeout(() => { btn.innerHTML = original; }, 1500); }\n    } catch (e) {\n      window.prompt('Kopiraj tekst:', text);\n    }\n  }\n  window.shareAnalysisText = shareAnalysisText;\n\n  function ticketStart(ticket) {"
assert old in s, "app.js: blok nije pronadjen"
s = s.replace(old, new, 1)
open(p, "w", encoding="utf-8").write(s)
print("app.js patched")

p = os.path.join(BASE, "index.html")
s = open(p, encoding="utf-8").read()
old = '  <link rel="stylesheet" href="./styles.css?v=6">'
new = '  <link rel="stylesheet" href="./styles.css?v=7">'
assert old in s, "index.html: blok nije pronadjen"
s = s.replace(old, new, 1)
old = '  <script src="./dnevna.js?v=1"></script>'
new = '  <script src="./dnevna.js?v=2"></script>'
assert old in s, "index.html: blok nije pronadjen"
s = s.replace(old, new, 1)
old = '              <p class="section-sub">Sajt svakog dana sam bira jedan tip sa analizom iz dnevne ponude, jedan tiket sa kvotom 5–10 i jedan „Ludi tiket“ sa rizičnim tipovima.</p>'
new = '              <p class="section-sub">Sajt svakog dana sam bira jedan tip sa analizom iz dnevne ponude, jedan tiket sa kvotom 5–10 i jedan „Ludi tiket“ sa kombinovanim, rizičnijim tipovima (npr. 1 + GG). Sam beleži i ishode.</p>'
assert old in s, "index.html: blok nije pronadjen"
s = s.replace(old, new, 1)
old = '          <p class="auto-free-note" id="autoFreeNote">Kvote su procenjene iz statistike. Automatski predlog nije garancija ishoda. 18+ — igrajte odgovorno.</p>\n        </div>'
new = '          <p class="auto-free-note" id="autoFreeNote">Kvote su procenjene iz statistike. Sajt sam beleži ishode automatskih tipova. Automatski predlog nije garancija ishoda. 18+ — igrajte odgovorno.</p>\n          <details class="auto-history" id="autoFreeHistory" hidden>\n            <summary>Istorija automatske dnevne ponude i ishodi</summary>\n            <div class="auto-history-list" id="autoFreeHistoryList"></div>\n          </details>\n        </div>'
assert old in s, "index.html: blok nije pronadjen"
s = s.replace(old, new, 1)
open(p, "w", encoding="utf-8").write(s)
print("index.html patched")

p = os.path.join(BASE, "styles.css")
s = open(p, encoding="utf-8").read()
marker = "/* ---------- DELJENJE ANALIZE ---------- */"
if marker not in s:
    s = s.rstrip() + '\n/* ---------- AUTOMATSKA PONUDA: ISHODI I ISTORIJA ---------- */\n.auto-badges { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }\n.outcome-badge {\n  display: inline-flex; align-items: center; padding: 3px 9px; border-radius: 999px;\n  font-size: 11px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase;\n  border: 1px solid transparent; white-space: nowrap;\n}\n.outcome-win { color: #7ff0c6; background: rgba(31, 201, 138, 0.16); border-color: rgba(31, 201, 138, 0.5); }\n.outcome-loss { color: #ffb3b3; background: rgba(255, 107, 107, 0.14); border-color: rgba(255, 107, 107, 0.45); }\n.outcome-pending { color: #c3d1cc; background: rgba(159, 180, 173, 0.14); border-color: rgba(159, 180, 173, 0.35); }\n.outcome-void { color: var(--gold, #f2c14e); background: rgba(242, 193, 78, 0.15); border-color: rgba(242, 193, 78, 0.45); }\n.auto-history { margin-top: 16px; border-top: 1px solid var(--line, rgba(255,255,255,0.09)); padding-top: 14px; }\n.auto-history summary { cursor: pointer; font-weight: 800; font-size: 14px; color: var(--text, #e9efe9); }\n.auto-history summary:hover { color: var(--green, #1fc98a); }\n.auto-history-list { display: grid; gap: 12px; margin-top: 12px; }\n.auto-history-item {\n  border: 1px solid var(--line, rgba(255,255,255,0.09)); border-radius: 14px;\n  padding: 12px 14px; background: rgba(0, 0, 0, 0.22); display: grid; gap: 10px;\n}\n.auto-history-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13.5px; }\n.auto-history-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }\n.auto-history-row-main { display: grid; gap: 3px; min-width: 0; font-size: 13.5px; }\n.auto-history-tag { font-size: 10.5px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: var(--green, #1fc98a); }\n.auto-history-tag.is-ludi { color: #ff8f8f; }\n.auto-history-legs { color: var(--muted, #9fb4ad); font-size: 12.5px; line-height: 1.5; overflow-wrap: anywhere; }\n\n/* ---------- DELJENJE ANALIZE ---------- */\n.share-btn {\n  display: inline-flex; align-items: center; gap: 6px; margin-left: auto;\n  padding: 4px 10px; border-radius: 999px; border: 1px solid var(--line, rgba(255,255,255,0.12));\n  background: rgba(255, 255, 255, 0.04); color: var(--text, #e9efe9);\n  font-size: 12px; font-weight: 700; cursor: pointer; transition: background .15s ease, color .15s ease;\n}\n.share-btn:hover { background: rgba(31, 201, 138, 0.14); color: var(--green, #1fc98a); border-color: rgba(31, 201, 138, 0.45); }\n.share-btn svg { flex-shrink: 0; }\n'
    open(p, "w", encoding="utf-8").write(s)
    print("styles.css patched")
else:
    print("styles.css already patched")
