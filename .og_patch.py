import pathlib, sys
p = pathlib.Path('index.html')
s = p.read_text(encoding='utf-8')
if 'og:image' not in s:
    anchor = '  <meta property="og:url" content="https://milicapricaprice-cell.github.io/milica-geluk-tips/">\n'
    if anchor not in s:
        sys.exit('anchor not found')
    extra = (
        '  <meta property="og:image" content="https://milicapricaprice-cell.github.io/milica-geluk-tips/og-image.jpg">\n'
        '  <meta property="og:image:width" content="1200">\n'
        '  <meta property="og:image:height" content="630">\n'
        '  <meta property="og:image:alt" content="MILICA GELUK | Football Tips">\n'
        '  <meta property="og:site_name" content="MILICA GELUK | Football Tips">\n'
        '  <meta property="og:locale" content="sr_RS">\n'
        '  <meta name="twitter:card" content="summary_large_image">\n'
        '  <meta name="twitter:image" content="https://milicapricaprice-cell.github.io/milica-geluk-tips/og-image.jpg">\n'
    )
    p.write_text(s.replace(anchor, anchor + extra, 1), encoding='utf-8')
print('patched ok')
