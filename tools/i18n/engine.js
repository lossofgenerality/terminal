/* ---------- LANGUAGE: English (default) or Polish, chosen in the top bar; kept in this browser for every CCN page ---------- */
(() => {
  const D = window.CCN_I18N, KEY = 'ccn-lang';
  if (!D || window.__ccnI18nOn) return; window.__ccnI18nOn = true;
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const INL = new Set(['B','I','EM','STRONG','A','SPAN','CODE','KBD','BR','SMALL','SUP','SUB','U','MARK','ABBR','TIME','Q','S']);
  const SKIP = 'script,style,svg,textarea,[translate="no"],.ccn-lang-pick';
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const origText = new WeakMap(), setText = new WeakMap(), origHTML = new WeakMap(), setHTML = new WeakMap(), origAttr = new WeakMap();
  let lang = 'en'; try { lang = localStorage.getItem(KEY) === 'pl' ? 'pl' : 'en'; } catch (e) {}
  let busy = false;
  const plural = (n, a, b, c) => { n = Math.abs(+String(n).replace(/[,\s]/g, '')); const t = n % 10, h = n % 100; return n === 1 ? a : (t >= 2 && t <= 4 && !(h >= 12 && h <= 14)) ? b : c; };
  const wdRe = new RegExp('\\b(' + Object.keys(D.wd).sort((a,b)=>b.length-a.length).join('|') + ')(?=,? \\d)', 'g');
  const moRe = new RegExp('(\\d )(' + Object.keys(D.mo).sort((a,b)=>b.length-a.length).join('|') + ')\\b', 'g');
  const dates = s => s.replace(wdRe, m => D.wd[m]).replace(moRe, (m, d, mo) => d + D.mo[mo]);
  const pats = (D.patterns || []).map(([r, rep, pre]) => [new RegExp(r), rep, (pre || []).map(([a, b]) => [new RegExp(a, 'g'), b])]);
  function tr(s) {   // English text -> Polish, or null when there is nothing to change
    const k = norm(s); if (!k) return null;
    if (Object.prototype.hasOwnProperty.call(D.exact, k)) return D.exact[k];
    for (const [re, rep, pre] of pats) {
      let x = k; for (const [a, b] of pre) x = x.replace(a, b);
      const m = x.match(re); if (!m) continue;
      let out = rep.replace(/\{p:\$(\d+)\|([^|}]*)\|([^|}]*)\|([^|}]*)\}/g, (_, i, a, b, c) => m[+i] + ' ' + plural(m[+i], a, b, c))
                   .replace(/\{t:\$(\d+)\}/g, (_, i) => tr(m[+i]) ?? m[+i])
                   .replace(/\$(\d+)/g, (_, i) => m[+i] ?? '');
      return dates(out);
    }
    const d = dates(k); return d !== k ? d : null;
  }
  const keepSpace = (orig, t) => (orig.match(/^\s*/)[0]) + t + (orig.match(/\s*$/)[0]);
  const skip = n => { const e = n.nodeType === 1 ? n : n.parentElement; return !e || !!e.closest(SKIP); };
  function doText(n) {
    if (skip(n)) return;
    const v = n.nodeValue;
    if (setText.has(n) && setText.get(n) === v) return;            // our own Polish
    origText.set(n, v);
    const t = tr(v); if (t == null) { setText.delete(n); return; }
    const nv = keepSpace(v, t); setText.set(n, nv); n.nodeValue = nv;
  }
  function doAttrs(e) {
    if (e.closest && e.closest(SKIP)) return;
    for (const a of ATTRS) {
      const v = e.getAttribute && e.getAttribute(a); if (!v) continue;
      const rec = origAttr.get(e) || {}; if (rec[a] && rec[a].pl === v) continue;
      const t = tr(v); rec[a] = {en: v, pl: t == null ? v : t}; origAttr.set(e, rec);
      if (t != null) e.setAttribute(a, t);
    }
  }
  function doBlock(e) {   // whole sentences with bold or links inside: translated as one
    if (!D.blocks || INL.has(e.nodeName) || e.closest(SKIP)) return false;
    if (![...e.children].every(c => INL.has(c.nodeName))) return false;
    const h = e.innerHTML; if (setHTML.get(e) === h) return true;
    const k = norm(h); if (!Object.prototype.hasOwnProperty.call(D.blocks, k)) return false;
    origHTML.set(e, h); e.innerHTML = D.blocks[k]; setHTML.set(e, e.innerHTML); return true;
  }
  function apply(root) {
    if (lang !== 'pl' || !root) return;
    busy = true;
    try {
      if (root.nodeType === 3) { const p = root.parentElement; if (p && doBlock(p)) return; doText(root); return; }
      if (root.nodeType !== 1) return;
      const els = [root, ...root.querySelectorAll('*')];
      if (D.blocks) els.forEach(doBlock);
      els.forEach(doAttrs);
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) doText(n);
      if (D.titles && D.titles[document.title]) { origTitle = origTitle || document.title; document.title = D.titles[document.title]; }
    } finally { busy = false; }
  }
  let origTitle = null;
  function revert() {
    busy = true;
    try {
      document.querySelectorAll('*').forEach(e => {
        if (origHTML.has(e) && setHTML.get(e) === e.innerHTML) { e.innerHTML = origHTML.get(e); origHTML.delete(e); setHTML.delete(e); }
        const rec = origAttr.get(e); if (rec) { for (const a in rec) if (e.getAttribute(a) === rec[a].pl) e.setAttribute(a, rec[a].en); origAttr.delete(e); }
      });
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) if (setText.has(n) && setText.get(n) === n.nodeValue) { n.nodeValue = origText.get(n); setText.delete(n); }
      if (origTitle) { document.title = origTitle; origTitle = null; }
    } finally { busy = false; }
  }
  new MutationObserver(ms => {
    if (busy || lang !== 'pl') return;
    for (const m of ms) {
      if (m.type === 'characterData') apply(m.target);
      else if (m.type === 'attributes') { busy = true; try { doAttrs(m.target); } finally { busy = false; } }
      else { m.addedNodes.forEach(apply); if (m.target.nodeType === 1 && D.blocks) { busy = true; try { doBlock(m.target); } finally { busy = false; } } }
    }
    pick();
  }).observe(document.documentElement, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS});
  // the pulldown, beside Install and Update
  function pick() {
    const anchor = document.getElementById('ccn-install') || document.getElementById('ccn-update');
    let sel = document.getElementById('ccn-lang');
    if (!sel && anchor) {
      busy = true;
      try {
        if (!document.getElementById('ccn-lang-style')) document.head.insertAdjacentHTML('beforeend', '<style id="ccn-lang-style">.ccn-lang-pick{width:auto!important;flex:0 0 auto;min-height:40px;padding:0 10px;border-radius:10px;border:1.5px solid #fa8f2b;background:#fff;color:#17202b;font:600 14px system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer}</style>');
        sel = document.createElement('select'); sel.id = 'ccn-lang'; sel.className = 'ccn-lang-pick'; sel.setAttribute('aria-label', 'Language / Język'); sel.title = 'Language / Język';
        sel.innerHTML = '<option value="en">English</option><option value="pl">Polski</option>';
        anchor.parentNode.insertBefore(sel, anchor);
      } finally { busy = false; }
    }
    if (sel && !sel.dataset.on) { sel.dataset.on = '1'; sel.value = lang; sel.addEventListener('change', () => setLang(sel.value)); }
  }
  function setLang(l) {
    lang = l === 'pl' ? 'pl' : 'en'; try { localStorage.setItem(KEY, lang); } catch (e) {}
    document.documentElement.lang = lang === 'pl' ? 'pl' : 'en';
    document.querySelectorAll('#ccn-lang').forEach(s => s.value = lang);
    if (lang === 'pl') apply(document.body); else revert();
    try { window.dispatchEvent(new Event('ccn-lang')); } catch (e) {}
  }
  window.ccnSetLang = setLang;
  window.ccnTr = s => lang === 'pl' ? (tr(s) ?? s) : s;   // for text the page draws itself, such as SVG labels
  const start = () => { pick(); if (lang === 'pl') { document.documentElement.lang = 'pl'; apply(document.body); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
