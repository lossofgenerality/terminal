import json, re, sys
import os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from pl_common import E
from pl_more import E2, P, WD, MO
from pl_manual import TITLES, B, M
from pl_order import E3, P3
B['<b>An app looks out of date:</b> reload the page.'] = '<b>Aplikacja wygląda na nieaktualną:</b> odśwież stronę.'
ENGINE = open(os.path.join(HERE, 'engine.js')).read()
def dict_for(kind):
    exact = dict(E); exact.update(E2); exact.update(E3)
    if kind in ('manual', 'welcome'): exact.update(M)
    d = {'exact': exact, 'patterns': P + P3, 'wd': WD, 'mo': MO, 'titles': TITLES}
    if kind in ('manual', 'welcome'): d['blocks'] = B
    return d
def block(kind):
    js = json.dumps(dict_for(kind), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    return ('<!-- ccn-i18n:start (English and Polish; generated, do not edit by hand) -->\n<script id="ccn-i18n-data">window.CCN_I18N = ' + js + ';</script>\n<script id="ccn-i18n">\n' + ENGINE + '</script>\n<!-- ccn-i18n:end -->\n')
def inject(path, kind):
    s = open(path, encoding='utf-8').read()
    s = re.sub(r'<!-- ccn-i18n:start.*?<!-- ccn-i18n:end -->\n', '', s, flags=re.S)
    i = s.rfind('</body>'); assert i > 0, path
    s = s[:i] + block(kind) + s[i:]
    open(path, 'w', encoding='utf-8').write(s); print('i18n', path, len(s))
if __name__ == '__main__':
    for p, k in zip(sys.argv[1::2], sys.argv[2::2]): inject(p, k)
