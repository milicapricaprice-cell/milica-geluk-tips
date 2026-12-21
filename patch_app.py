from pathlib import Path
import sys

path = Path('app.js')
text = path.read_text(encoding='utf-8')

repls = []

# 1) Helper za znak ishoda + tipCardHtml
old = "  function tipCardHtml(tip) {"
new = r'''  function outcomeBadgeHtml(outcome) {
    const key = String(outcome || 'na cekanju');
    const map = {
      dobitak: ['outcome-win', 'Dobitak'],
      gubitak: ['outcome-loss', 'Gubitak'],
      vraceno: ['outcome-void', 'Vraćeno'],
      'na cekanju': ['outcome-pending', 'Na čekanju']
    };
    const item = map[key] || map['na cekanju'];
    return '<span class="outcome-badge ' + item[0] + '">' + item[1] + '</span>';
  }

  function tipCardHtml(tip) {'''
repls.append(('outcome helper', old, new))

# 2) Znak ishoda na kartici tipa
old = """          '<span class="tip-kickoff">' + CLOCK_ICON + esc(fmtDateTime(tip.kickoff_at)) + '</span>' +
          '<span>MILICA GELUK</span>' +"""
new = """          '<span class="tip-kickoff">' + CLOCK_ICON + esc(fmtDateTime(tip.kickoff_at)) + '</span>' +
          outcomeBadgeHtml(tip.outcome) +
          '<span>MILICA GELUK</span>' +"""
repls.append(('tip card foot', old, new))

# 3) Gost ne vidi besplatan tip
old = """  function renderFreeTips() {
    const grid = $('#freeTipsGrid');
    const countBadge = $('#freeCount');
    if (!grid) return;

    const tips = state.freeTips;"""
new = r"""  function renderFreeTips() {
    const grid = $('#freeTipsGrid');
    const countBadge = $('#freeCount');
    if (!grid) return;

    if (!state.session) {
      if (countBadge) countBadge.textContent = 'Samo za prijavljene';
      grid.innerHTML =
        '<div class="vip-locked free-locked">' +
          '<span class="vip-lock-icon">' + LOCK_ICON + '</span>' +
          '<span class="pill pill-free">Zaključano</span>' +
          '<h3>Besplatan tip</h3>' +
          '<p>Besplatan tip vide samo prijavljeni korisnici. Prijavi se ili napravi nalog da vidiš tip.</p>' +
          '<div class="locked-actions">' +
            '<button class="btn btn-primary btn-sm" type="button" data-open-auth="login">Prijavi se</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-open-auth="register">Registruj se</button>' +
          '</div>' +
        '</div>';
      return;
    }

    const tips = state.freeTips;"""
repls.append(('free tips locked', old, new))

# 4) Admin: izbor ishoda u tabeli tipova
old = """        '<td>' + esc(fmtDateTime(tip.kickoff_at)) + '</td>' +
        '<td><div class="cell-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-edit-tip="' + esc(tip.id) + '">Izmeni</button>' +"""
new = r"""        '<td>' + esc(fmtDateTime(tip.kickoff_at)) + '</td>' +
        '<td><div class="outcome-editor">' +
          '<select class="outcome-select" data-outcome-select="' + esc(tip.id) + '" aria-label="Ishod tipa">' +
            '<option value="na cekanju"' + ((tip.outcome || 'na cekanju') === 'na cekanju' ? ' selected' : '') + '>Na čekanju</option>' +
            '<option value="dobitak"' + (tip.outcome === 'dobitak' ? ' selected' : '') + '>Dobitak</option>' +
            '<option value="gubitak"' + (tip.outcome === 'gubitak' ? ' selected' : '') + '>Gubitak</option>' +
            '<option value="vraceno"' + (tip.outcome === 'vraceno' ? ' selected' : '') + '>Vraćeno</option>' +
          '</select>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-save-outcome="' + esc(tip.id) + '">Sačuvaj</button>' +
        '</div></td>' +
        '<td><div class="cell-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-edit-tip="' + esc(tip.id) + '">Izmeni</button>' +"""
repls.append(('admin outcome editor', old, new))

# 5) Prazna tabela tipova: 7 kolona
old = """'<tr><td colspan="6" class="table-empty">Još nema tipova. Dodaj prvi tip pomoću forme iznad.</td></tr>'"""
new = """'<tr><td colspan="7" class="table-empty">Još nema tipova. Dodaj prvi tip pomoću forme iznad.</td></tr>'"""
repls.append(('admin tips colspan', old, new))

for name, old, new in repls:
    count = text.count(old)
    if count != 1:
        sys.exit(f'Pattern "{name}" pronadjen {count} puta (ocekivano 1)')
    text = text.replace(old, new)

path.write_text(text, encoding='utf-8')
print('app.js patched OK')
