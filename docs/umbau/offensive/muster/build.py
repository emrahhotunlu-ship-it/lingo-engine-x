"""Baut die Musterseite: Schriften (OFL) als data-URI in quelle.html einsetzen. Aufruf: build.py <schriftordner> <ziel>"""
import base64, pathlib, sys
here = pathlib.Path(__file__).parent; fonts = pathlib.Path(sys.argv[1])
s = (here / 'quelle.html').read_text()
for n in ('schibsted-grotesk', 'plus-jakarta-sans', 'red-hat-display'):
    f = next(fonts.rglob(f'{n}-latin-wght-normal.woff2'))
    s = s.replace(f'@@{n}@@', 'data:font/woff2;base64,' + base64.b64encode(f.read_bytes()).decode())
assert '@@' not in s
pathlib.Path(sys.argv[2]).write_text(s)
