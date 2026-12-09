#!/usr/bin/env python3
"""Light and dark on every CCN Terminal page, with a toggle in the top bar (9 December 2026).

   © Computational Classnotes · CC BY-NC-SA 4.0

   1. Every page gets, at the top of <head>, a two-line script that applies the saved choice
      (localStorage 'ccn-theme' = 'light' or 'dark') before the page is drawn, so it never flashes.
   2. The shared top bar (script#ccn-update-script) gets a ☾ / ☀ button beside Install and Update.
      With no choice saved, a page looks as it did: it follows the device, or keeps its own colours.
   3. The page's colours answer to html[data-theme]:
        prefers  — pages that follow the device: each '@media (prefers-color-scheme: dark)' block
                   is written twice, for the device (unless the user chose light) and for a chosen dark;
        dark     — pages that are dark by design (the Journal): a light palette for html[data-theme=light];
        light    — pages that are light by design (the manual, the welcome page): a dark palette.
   Run again at will: it replaces what it wrote before.
      python3 tools/theme/apply_theme.py <page.html> prefers|dark|light
"""
import re, sys

EARLY = ('<script id="ccn-theme-early">try{var t=localStorage.getItem("ccn-theme");'
         'if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>')

BUTTON = ('<button type="button" class="ccn-update ccn-theme" id="ccn-theme" aria-label="Dark or light" '
          'title="Dark or light">☾</button>')
STYLE = ('.ccn-theme { background:transparent !important; color:#fa8f2b !important; min-width:44px; padding:0 12px !important; '
         'font-size:18px !important; line-height:1 }')
HANDLER = r'''
{ /* DARK OR LIGHT: the user's choice, kept on this device for every CCN page (tools/theme) */
  const tb = wrap.querySelector('#ccn-theme');
  const isDark = () => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g); if (!m) return false; const [r, g, b] = m.map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45; };
  const show = () => { const d = isDark(); tb.textContent = d ? '☀' : '☾'; tb.title = d ? 'Light' : 'Dark'; tb.setAttribute('aria-label', d ? 'Light' : 'Dark'); };
  tb.onclick = () => { const next = isDark() ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', next); try { localStorage.setItem('ccn-theme', next); } catch (e) {} show(); dispatchEvent(new Event('ccn-theme')); };
  addEventListener('storage', e => { if (e.key === 'ccn-theme') { if (e.newValue) document.documentElement.setAttribute('data-theme', e.newValue); else document.documentElement.removeAttribute('data-theme'); show(); dispatchEvent(new Event('ccn-theme')); } });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', show);
  requestAnimationFrame(show); }
'''

def css_blocks(s, start):
    """Yield (selector, body) of the plain rules inside a CSS block that starts after '{' at start; return end index."""
    out, i, depth, sel_start = [], start, 0, start
    while i < len(s):
        c = s[i]
        if c == '{':
            j = s.index('}', i)
            out.append((s[sel_start:i].strip(), s[i + 1:j]))
            i = j + 1; sel_start = i; continue
        if c == '}':
            return out, i
        i += 1
    raise ValueError('unclosed block')

def scoped(rules, scope):
    def one(sel):
        sel = sel.strip()
        if sel.startswith(':root'): return scope + sel[5:]
        if sel.startswith('html'): return scope + sel[4:]
        return scope + ' ' + sel
    return '\n'.join(','.join(one(x) for x in sel.split(',')) + ' {' + body + '}' for sel, body in rules)

def prefers(css):
    """Each '@media (prefers-color-scheme: dark) { … }' → device dark unless light was chosen, plus chosen dark."""
    out, pos = [], 0
    for m in re.finditer(r'@media\s*\(prefers-color-scheme:\s*dark\)\s*\{', css):
        if m.start() < pos: continue
        rules, end = css_blocks(css, m.end())
        out.append(css[pos:m.start()])
        out.append('@media (prefers-color-scheme: dark) {\n' + scoped(rules, ':root:not([data-theme=light])') + '\n}\n' + scoped(rules, ':root[data-theme=dark]') + '\n')
        pos = end + 1
    out.append(css[pos:])
    return ''.join(out)

def mark(kind, css):
    return f'/* ccn-theme:{kind}:start */\n{css}\n/* ccn-theme:{kind}:end */'

# the Journal's own parts are turned light by inverting their colours and turning the hues back, so every chart
# and badge keeps its meaning; the CCN top bar is left as it is, and pictures are turned back
JOURNAL_LIGHT = '''html[data-theme=light], html[data-theme=light] body { background:#F5F1EC }
html[data-theme=light] body > :not(.ccn-update-bar):not(script):not(style) { filter:invert(1) hue-rotate(180deg) }
html[data-theme=light] body > :not(.ccn-update-bar) img { filter:invert(1) hue-rotate(180deg) }'''

def journal_light(css):
    return css + '\n' + mark('light', JOURNAL_LIGHT)

DARK_FOR_LIGHT = {
  # Apron Builder: the page around the builder goes dark; the builder's own cards stay light,
  # so the fabric and binding colours are seen as they really are
  'apron': '''html[data-theme=dark], html[data-theme=dark] body { background:#0D1116 !important; color:#E6EDF3 }
:root[data-theme=dark] #root [data-preview-root] { background:#0D1116 !important }
:root[data-theme=dark] .preview-banner { background:#0A2826 }
:root[data-theme=dark] .supplier-charts { background:#141A21; border-color:#2A3440; color:#E6EDF3 }''',
  'manual': ''':root[data-theme=dark]{--ink:#E6EDF3;--soft:#C5D1DC;--mute:#9FB0BF;--line:#2A3440;--card:#141A21;--bg:#0D1116;--teal:#2DD4BF;--tealInk:#5EEAD4;--tealBg:#12302F;--grey:#8B98A5;--conf:#4ADE80;--again:#F87171;--warn:#2D2210;--warnLine:#7A5A12}
:root[data-theme=dark] .alpha, :root[data-theme=dark] .kbd { background:#1C2631; color:var(--ink) }
:root[data-theme=dark] nav.toc { background:rgba(13,17,22,.96) }''',
  'welcome': ''':root[data-theme=dark]{--ink:#E6EDF3;--soft:#C5D1DC;--mute:#9FB0BF;--line:#2A3440;--card:#141A21;--bg:#0D1116;--teal:#2DD4BF;--tealInk:#5EEAD4;--tealBg:#12302F;--grey:#8B98A5;--ok:#4ADE80;--again:#F87171}''',
}

def main(path, kind, extra=''):
    s = open(path, encoding='utf-8').read()
    # 1 · early script
    s = re.sub(r'<script id="ccn-theme-early">.*?</script>', '', s)
    s = re.sub(r'(<meta charset=["\']?[^"\'>]*["\']?\s*/?>)', lambda m: m.group(1) + '\n' + EARLY, s, count=1, flags=re.I)
    assert 'ccn-theme-early' in s, 'no <meta charset>'
    # 2 · the toggle in the top bar
    if 'id="ccn-update-script"' in s:
        if 'id="ccn-theme"' not in s:
            first = '<button type="button" class="ccn-update" id="ccn-install"' if 'id="ccn-install"' in s else '<button type="button" class="ccn-update" id="ccn-update"'
            s = s.replace(first, BUTTON + first, 1)
            s = s.replace('.ccn-update-st { font-size:13px;', STYLE + '\n  .ccn-update-st { font-size:13px;', 1)
            s = s.replace("const st = wrap.querySelector('.ccn-update-st')", HANDLER.strip() + "\nconst st = wrap.querySelector('.ccn-update-st')", 1)
            s = s.replace("pick(); matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', pick); }",
                          "pick(); matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', pick); addEventListener('ccn-theme', pick); }", 1)
            assert s.count('id="ccn-theme"') == 1 and 'DARK OR LIGHT' in s, 'the top bar was not as expected'
    # 3 · the page's own colours (its first <style>)
    m = re.search(r'<style>(.*?)</style>', s, re.S)
    css = re.sub(r'\n?/\* ccn-theme:\w+:start \*/.*?/\* ccn-theme:\w+:end \*/', '', m.group(1), flags=re.S)
    if kind == 'prefers': css = css if ':root[data-theme=dark]' in css else prefers(css)
    elif kind == 'dark': css = journal_light(css)
    elif kind in DARK_FOR_LIGHT: css = css + '\n' + mark('dark', DARK_FOR_LIGHT[kind] + ('\n' + extra if extra else ''))
    else: raise SystemExit('kind: prefers | dark | manual | welcome | apron')
    s = s[:m.start(1)] + css + s[m.end(1):]
    open(path, 'w', encoding='utf-8').write(s)
    print('theme', kind, path)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else '')
