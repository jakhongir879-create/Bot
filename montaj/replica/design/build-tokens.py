"""tokens.json + tokens.dark.json -> tokens.css and tailwind-theme.css, copied into web/src/styles.
Run: python3 replica/design/build-tokens.py   (from montaj/)"""
import json, pathlib, shutil
here = pathlib.Path(__file__).parent
L = json.loads((here / 'tokens.json').read_text()); D = json.loads((here / 'tokens.dark.json').read_text())
v = lambda c, ind='  ': '\n'.join(f'{ind}--color-{k}: {x};' for k, x in c.items())
out = ['/* Generated from tokens.json + tokens.dark.json by build-tokens.py. Do not edit by hand. */', ':root {', v(L['color'])]
out += [f'  --font-{k}: {x};' for k, x in L['font'].items()]
for k, t in L['type'].items():
    out += [f'  --text-{k}: {t["size"]}px;', f'  --text-{k}--line-height: {t["line"]}px;', f'  --text-{k}--font-weight: {t["weight"]};']
out += [f'  --space-{i}: {x}px;' for i, x in enumerate(L['space'])]
out += [f'  --radius-{k}: {x}px;' for k, x in L['radius'].items()]
out += [f'  --shadow-{k}: {x};' for k, x in L['shadow'].items()]
out += [f'  --motion-{k}: {x};' for k, x in L['motion'].items()]
out += [f'  --layout-app-max: {L["layout"]["app-max"]}px;', f'  --layout-site-max: {L["layout"]["site-max"]}px;', '  color-scheme: light;', '}',
        '@media (prefers-color-scheme: dark) {', '  :root:not([data-theme="light"]) {', v(D['color'], '    '), '    color-scheme: dark;', '  }', '}',
        ':root[data-theme="dark"] {', v(D['color']), '  color-scheme: dark;', '}']
(here / 'tokens.css').write_text('\n'.join(out) + '\n')
tw = ['/* Tailwind v4 theme mapping (generated). */', '@theme inline {']
tw += [f'  --color-{k}: var(--color-{k});' for k in L['color']]
tw += [f'  --font-{k}: var(--font-{k});' for k in L['font']]
for k in L['type']:
    tw += [f'  --text-{k}: var(--text-{k});', f'  --text-{k}--line-height: var(--text-{k}--line-height);', f'  --text-{k}--font-weight: var(--text-{k}--font-weight);']
tw += [f'  --radius-{k}: var(--radius-{k});' for k in L['radius']] + [f'  --shadow-{k}: var(--shadow-{k});' for k in L['shadow']] + ['  --spacing: 4px;', '}']
(here / 'tailwind-theme.css').write_text('\n'.join(tw) + '\n')
dst = here.parent.parent / 'web' / 'src' / 'styles'
for f in ('tokens.css', 'tailwind-theme.css'): shutil.copy(here / f, dst / f)
print('tokens written and copied to', dst)
