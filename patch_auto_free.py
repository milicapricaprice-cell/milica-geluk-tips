# -*- coding: utf-8 -*-
# Dnevna automatska free ponuda: index.html + styles.css
import io

def patch(path, pairs):
    s = io.open(path, encoding='utf-8').read()
    for old, new in pairs:
        n = s.count(old)
        if n != 1:
            raise SystemExit('%s: expected 1 match, got %d for: %r' % (path, n, old[:80]))
        s = s.replace(old, new)
    io.open(path, 'w', encoding='utf-8').write(s)

index = []

index.append((r'''  <link rel="stylesheet" href="./styles.css?v=5">''', r'''  <link rel="stylesheet" href="./styles.css?v=6">'''))

index.append((r'''        <div class="tips-grid" id="freeTipsGrid" aria-live="polite"></div>''', r'''        <div class="auto-free" id="autoFreeArea" aria-live="polite">
          <div class="auto-free-head">
            <div>
              <p class="section-kicker">Automatska dnevna ponuda</p>
              <h3>Dnevni tip, tiket i Ludi tiket</h3>
              <p class="section-sub">Sajt svakog dana sam bira jedan tip sa analizom iz dnevne ponude, jedan tiket sa kvotom 5–10 i jedan „Ludi tiket“ sa rizičnim tipovima.</p>
            </div>
            <span class="badge-soft" id="autoFreeDate"></span>
          </div>
          <div class="tips-grid" id="autoFreeGrid"></div>
          <p class="auto-free-note" id="autoFreeNote">Kvote su procenjene iz statistike. Automatski predlog nije garancija ishoda. 18+ — igrajte odgovorno.</p>
        </div>
        <div class="tips-grid" id="freeTipsGrid" aria-live="polite"></div>'''))

index.append((r'''  <script src="./autofill.js?v=5"></script>''', r'''  <script src="./autofill.js?v=5"></script>
  <script src="./dnevna.js?v=1"></script>'''))

patch('index.html', index)

css = r'''
/* ---------- AUTOMATSKA DNEVNA PONUDA (FREE) ---------- */
.auto-free {
  margin-bottom: 30px; padding: 22px; border: 1px solid var(--line); border-radius: var(--radius);
  background: linear-gradient(170deg, rgba(19, 42, 35, 0.75), rgba(10, 23, 20, 0.6));
}
.auto-free-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 18px; }
.auto-free-head h3 { font-size: 21px; font-weight: 800; }
.auto-free-head .section-kicker { margin-bottom: 5px; }
.auto-free-head .section-sub { margin-top: 6px; font-size: 14px; max-width: 720px; }
.auto-free-note { margin-top: 14px; color: var(--muted); font-size: 12.5px; }
.auto-badge {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
  background: rgba(31, 201, 138, 0.12); border: 1px solid rgba(31, 201, 138, 0.35);
  color: var(--green); font-size: 11px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase;
}
.auto-card .ticket-badge { background: rgba(31, 201, 138, 0.12); border-color: rgba(31, 201, 138, 0.35); color: var(--green); }
.auto-card .ticket-leg-odds, .auto-card .ticket-total strong { color: var(--green); }
.auto-card .ticket-total { background: rgba(31, 201, 138, 0.08); border-color: rgba(31, 201, 138, 0.3); }
.auto-card.is-ludi { border-color: rgba(255, 107, 107, 0.35); }
.auto-card.is-ludi .ticket-badge { background: rgba(255, 107, 107, 0.12); border-color: rgba(255, 107, 107, 0.4); color: #ff8f8f; }
.auto-card.is-ludi .ticket-leg-odds, .auto-card.is-ludi .ticket-total strong { color: #ff8f8f; }
.auto-card.is-ludi .ticket-total { background: rgba(255, 107, 107, 0.08); border-color: rgba(255, 107, 107, 0.32); }
.auto-loading { grid-column: 1 / -1; color: var(--muted); padding: 18px 0; font-size: 14px; }
@media (max-width: 640px) {
  .auto-free { padding: 16px; }
  .auto-free-head h3 { font-size: 18px; }
}
'''
s = io.open('styles.css', encoding='utf-8').read()
if '/* ---------- AUTOMATSKA DNEVNA PONUDA (FREE) ---------- */' not in s:
    io.open('styles.css', 'w', encoding='utf-8').write(s + css)

print('auto free patch done')
