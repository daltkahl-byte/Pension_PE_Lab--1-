"""Build an all-in-one offline HTML copy. Run after editing modular sources."""
from pathlib import Path
root = Path(__file__).resolve().parent
html = (root / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="styles.css">', '<style>\n' + (root / 'styles.css').read_text(encoding='utf-8') + '\n</style>')
# Inline classic scripts execute after the body, preserving deferred-script timing.
html = html.replace('<script src="model.js" defer></script>', '').replace('<script src="app.js" defer></script>', '')
js = '\n'.join((root / name).read_text(encoding='utf-8') for name in ['model.js', 'app.js'])
html = html.replace('</body>', '<script>\n' + js + '\n</script></body>')
(root / 'standalone.html').write_text(html, encoding='utf-8')
print('Built standalone.html')
