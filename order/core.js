/* CCN Terminal · Order Processing — the core: quote reader, rules, and the line store.
   Specification: order/SPEC.md (version 1.1, 8 December 2026). © Computational Classnotes · CC BY-NC-SA 4.0
   The same file runs in the page and in the tests (node). It touches no page element.
   The local line store follows the Wolfram Cloud service function by function (SPEC 13.5), so the page
   works the same in test mode and live: each method takes a payload and returns a reply {ok, …}. */
(function (G) {
'use strict';

/* ============ 1 · Reading quotes (SPEC 5) ============
   Input: lines, each a list of segments {x, s} in reading order. Text mode: x is the character column
   (as pdftotext -layout gives it). PDF mode: x is in points. Every distance is measured against the
   item table's own columns, so both work alike. */

function textToLines(text) {
  return String(text).replace(/\r/g, '').split('\n').map(line => {
    const segs = []; const re = /\S+(?: \S+)*/g; let m;
    while ((m = re.exec(line))) segs.push({ x: m.index, s: m[0] });
    return segs;
  });
}

const lineText = L => L.map(g => g.s).join(' ');
const isHeaderRow = L => { const t = lineText(L); return /\bItem\b/.test(t) && /\bDescription\b/.test(t) && /\bQuantity\b/.test(t); };
const NUM = /^-?[\d,]+\.\d+$/;
const num = s => parseFloat(String(s).replace(/,/g, ''));

// split the whole text into quotes: a line that is exactly QUOTE starts one; chunks with the same number join
function splitQuotes(lines) {
  // in a PDF the heading QUOTE shares its row with the address on the right, and the Date label sits above
  // it: lines after the last page footer belong to the quote that follows
  const chunks = []; let cur = null, pre = [];
  const isFooter = L => FOOTER.test(lineText(L)) || /^United Kingdom\.?$/.test(lineText(L));
  lines.forEach(L => {
    if (L.length && L[0].s === 'QUOTE') {
      let carry = pre;
      if (cur) { let k = cur.length - 1; while (k >= 0 && !isFooter(cur[k])) k--; carry = cur.splice(k + 1); }
      cur = carry.concat([L.slice(1)]); chunks.push(cur); pre = []; return;
    }
    if (cur) cur.push(L); else pre.push(L);
  });
  if (!chunks.length && lines.some(isHeaderRow)) chunks.push(lines);   // a pasted quote without its heading
  const byNo = new Map(), order = [];
  chunks.forEach(c => {
    const no = (lineText(c.flat ? c.flat() : []).match(/QU-\d+/) || c.map(lineText).join(' ').match(/QU-\d+/) || ['?'])[0];
    if (byNo.has(no)) {   // a continuation page that repeats the top: keep only what follows its item heading
      const k = c.findIndex(isHeaderRow); byNo.get(no).push(...(k >= 0 ? c.slice(k + 1) : c));
    } else { byNo.set(no, c.slice()); order.push(no); }
  });
  return order.map(no => byNo.get(no));
}

const FOOTER = /Company Registration No|Registered Office/;
// keys of fields as SFX Ray writes them; others are accepted if they look like a key (SPEC 5.4.3)
const KNOWN_KEYS = ['Kilt overlap','Inside Fabric','Frame Colour','Coating','Velcro','Velcro Position','Additional Embroidery','Barrier Material','Lead','Lead Equivalency','Size','Length','Outer Fabric','Inner Fabric','Binding','Pocket','Embroidery Text','Embroidery Position','Embroidery Colour','Buckle','Closure','Belt Option','Item Closure / Customisation','Other Customer Instruction','Customer description','Thyroid Collar Attachment','Thyroid Collar Type','Work Required','Apron Type','Apron Colour','Apron Lining','ITC (existing)','Prescription'];
const KNOWN_LC = new Set(KNOWN_KEYS.map(k => k.toLowerCase()));
function fieldOf(t) {
  const m = t.match(/^([A-Z][^:]{0,44}?):\s*(.*)$/); if (!m) return null;
  const key = m[1].trim(), lc = key.toLowerCase();
  if (KNOWN_LC.has(lc) || /^size\b/i.test(key)) return [key, m[2].trim()];
  // a key: up to 5 words, each beginning with a capital, a digit, a bracket, a slash or a dash
  const words = key.split(/\s+/);
  if (!/\d/.test(key) && words.length <= 5 && words.every(w => /^[A-Z(\/—–-]/.test(w) || /^(of|and|or|the|to|cm)\)?$/.test(w))) return [key, m[2].trim()];
  return null;
}
const looksLikeCode = s => /^[A-Z0-9][A-Z0-9.\-\/]*[A-Z0-9.\-]$/i.test(s) && /[A-Z]/.test(s) && s === s.toUpperCase() && !/\s/.test(s) && s.length >= 3;

function parseQuote(L) {
  const warnings = [];
  const h = L.findIndex(isHeaderRow);
  if (h < 0) return { error: 'No item table was found.' };
  const H = L[h], col = w => (H.find(g => new RegExp('\\b' + w + '\\b').test(g.s)) || {}).x;
  const xItem = H[0].x, xDesc = col('Description'), xQty = col('Quantity');
  // in text mode Description shares a segment with Item only when the gap is one space; find its offset then
  let descX = xDesc, qtyX = xQty;
  if (descX == null) { const g = H.find(g => /Description/.test(g.s)); descX = g.x + g.s.indexOf('Description'); }
  if (qtyX == null) { const g = H.find(g => /Quantity/.test(g.s)); qtyX = g.x + g.s.indexOf('Quantity'); }
  const tol = Math.max(1, (qtyX - descX) * 0.05);
  const cur = (lineText(H).match(/Amount\s+([A-Z]{3})/) || [])[1] || '';
  // --- the top: quote number, date, reference; the customer's block on the left
  const top = L.slice(0, h), all = top.map(lineText).join('\n');
  const quote = (all.match(/QU-\d+/) || [''])[0];
  const labelAt = name => { for (let i = 0; i < top.length; i++) { const g = top[i].find(g => g.s === name); if (g) return [i, g.x]; } return null; };
  const valueUnder = name => { const a = labelAt(name); if (!a) return ''; const [i, x] = a;
    for (let j = i + 1; j < Math.min(top.length, i + 4); j++) { const g = top[j].find(g => Math.abs(g.x - x) <= tol * 3); if (g) return g.s; } return ''; };
  const date = valueUnder('Date'), reference = valueUnder('Reference');
  const lab = labelAt('Date') || labelAt('Quote Number'); const rightX = lab ? lab[1] : xQty;
  const customer = []; let vat = '';
  top.forEach(Lr => Lr.forEach(g => { if (g.x < rightX - tol * 4) { if (/^VAT Number:/i.test(g.s)) vat = g.s.replace(/^VAT Number:\s*/i, ''); else customer.push(g.s); } }));
  // --- the items. Each item's own description column is found on its first line, because a long code
  //     pushes the description left or right (pdftotext squeezes the Item column)
  const items = []; let it = null, site = '', skipNext = false, blockDesc = descX;
  const codeLike = w => /^[A-Z0-9(][A-Z0-9.()\-\/]*$/.test(w) && /[A-Z]/.test(w) && w.length >= 1;
  for (let i = h + 1; i < L.length; i++) {
    const Lr = L[i]; if (!Lr.length) continue;
    const t = lineText(Lr);
    if (skipNext) { skipNext = false; if (/^United Kingdom\.?$/.test(t)) continue; }
    if (FOOTER.test(t)) { skipNext = true; continue; }
    if (isHeaderRow(Lr)) continue;
    const rightSegs = Lr.filter(g => g.x >= qtyX - tol * 2), leftSegs = Lr.filter(g => g.x < qtyX - tol * 2);
    if (/^(Subtotal|TOTAL)\b/.test(rightSegs.map(g => g.s).join(' ').trim()) && !leftSegs.length) { if (/Subtotal/.test(t)) break; continue; }
    const r = rightSegs.map(g => g.s).join(' ').split(/\s+/).filter(Boolean), nums = r.filter(w => NUM.test(w));
    const starts = nums.length >= 2 && NUM.test(r[0]);
    let left = '', desc = [];
    if (starts) {
      it = { line: items.length + 1, code: '', name: '', qty: num(nums[0]), unit: num(nums[1]), amount: num(nums[nums.length - 1]), fields: [] };
      items.push(it); blockDesc = descX;
      const g0 = leftSegs[0];
      if (g0 && g0.x < descX - tol) {   // a code in the Item column
        const k = g0.s.indexOf(' ');
        if (k < 0) { left = g0.s; blockDesc = leftSegs[1] ? leftSegs[1].x : descX; desc = leftSegs.slice(1).map(g => g.s); }
        else { left = g0.s.slice(0, k); blockDesc = g0.x + k + 1; desc = [g0.s.slice(k + 1)].concat(leftSegs.slice(1).map(g => g.s)); }
      } else desc = leftSegs.map(g => g.s);
      it.code = left;
      const d = desc.join(' ').trim();
      if (d) { const w = d.split(' ')[0], cn = d.match(/^([A-Z0-9][A-Z0-9.()\-\/]*\d[A-Z0-9.()\-\/]*):\s+(.+)$/);
        if (!left && codeLike(w) && d === w && w.length >= 3) it.code = d;
        else if (!left && cn) { it.code = cn[1]; it.name = cn[2]; }
        else { const f = fieldOf(d); if (f) it.fields.push(f); else it.name = d; } }
      continue;
    }
    // a line inside an item: anything left of this item's description column is the Item column
    leftSegs.forEach(g => {
      if (it && g.x < blockDesc - tol) {
        const k = g.s.indexOf(' '), w = k < 0 ? g.s : g.s.slice(0, k);
        if (/-$/.test(it.code) && /^[A-Z0-9(][A-Z0-9.()\-\/]*$/.test(w)) { it.code += w; if (k >= 0) desc.push(g.s.slice(k + 1)); }
        else desc.push(g.s);
      } else desc.push(g.s);
    });
    const d = desc.join(' ').trim();
    if (!it) { if (d && !rightSegs.length) site = site ? site + ' ' + d : d; continue; }
    if (!d) continue;
    const f = fieldOf(d);
    if (f) it.fields.push(f);
    else if (it.fields.length) { const last = it.fields[it.fields.length - 1]; last[1] = (last[1] ? last[1] + ' ' : '') + d; }
    else if (!it.code && codeLike(d) && /[-.\d]/.test(d) && !it.name) it.code = d;
    else it.name = it.name ? it.name + ' ' + d : d;
  }
  items.forEach(x => { x.name = x.name || x.code; x.fields = x.fields.map(([k, v]) => [k, v.replace(/\s+/g, ' ').trim()]); });
  if (!quote) warnings.push('No quote number (QU-…) was found.');
  if (!items.length) warnings.push('No items were found.');
  return { quote, date, reference, currency: cur, customer, vat, site, items, warnings };
}

function readQuotes(lines) { return splitQuotes(lines).map(parseQuote); }

/* PDF.js text items → lines of segments (points). Items closer than a third of their height are one segment. */
function pdfItemsToLines(pages) {
  const out = [];
  pages.forEach(items => {
    const rows = [];
    items.filter(t => t.str && t.str.trim()).forEach(t => {
      const x = t.transform[4], y = t.transform[5], hgt = Math.abs(t.transform[3]) || 8;
      let r = rows.find(r => Math.abs(r.y - y) <= hgt * 0.35); if (!r) { r = { y, h: hgt, items: [] }; rows.push(r); }
      r.items.push({ x, w: t.width || t.str.length * hgt * 0.5, s: t.str });
    });
    rows.sort((a, b) => b.y - a.y).forEach(r => {
      r.items.sort((a, b) => a.x - b.x);
      const segs = [];
      r.items.forEach(t => {
        const last = segs[segs.length - 1];
        if (last && t.x - last.end <= r.h * 0.6) { last.s += (t.x - last.end > r.h * 0.12 && !/\s$/.test(last.s) && !/^\s/.test(t.s) ? ' ' : '') + t.s; last.end = t.x + t.w; }
        else segs.push({ x: t.x, s: t.s, end: t.x + t.w });
      });
      out.push(segs.map(g => ({ x: g.x, s: g.s.replace(/\s+/g, ' ').trim() })).filter(g => g.s));
    });
  });
  return out;
}

/* ============ 2 · The line from the diagram (SPEC 4) ============ */
const SAMPLE_LAYOUT = (() => {
  const N = (id, name, x, y, note) => ({ id, name, x, y, note: note || '' });
  const nodes = [N('n1', 'Order Processing', 320, 20, 'The start of every pipeline'), N('n2', 'Cutting area', 320, 130), N('n3', 'Embroidery', 320, 240, "SFX Ray's logos are sewn into the aprons"),
    N('n4', 'Sewing 1', 20, 350), N('n5', 'Sewing 2', 220, 350), N('n6', 'Sewing 3', 420, 350), N('n7', 'Sewing 4', 620, 350), N('n8', 'Quality assurance', 320, 460, "Bea's station"), N('n9', 'Shipping', 320, 570)];
  const W = (a, b) => ({ id: 'w' + a + b, a, b, l: '' });
  return { nodes, wires: [W('n1', 'n2'), W('n2', 'n3'), W('n3', 'n4'), W('n3', 'n5'), W('n3', 'n6'), W('n3', 'n7'), W('n4', 'n8'), W('n5', 'n8'), W('n6', 'n8'), W('n7', 'n8'), W('n8', 'n9')] };
})();

const ROLE_OF = [[/order/i, 'op'], [/cut/i, 'cut'], [/embroid/i, 'emb'], [/sew/i, 'sew'], [/quality|^qa\b/i, 'qa'], [/ship|dispatch|pack/i, 'ship']];
const roleOf = name => { for (const [re, r] of ROLE_OF) if (re.test(name)) return r; return 'other'; };

// stations and pools, in line order (top to bottom), from the builder's layout
function lineFromLayout(layout) {
  const nodes = (layout && layout.nodes || []).filter(n => n && n.name), wires = layout && layout.wires || [];
  const ins = id => wires.filter(w => w.b === id).map(w => w.a).sort().join(','), outs = id => wires.filter(w => w.a === id).map(w => w.b).sort().join(',');
  const groups = new Map();
  nodes.forEach(n => { const k = ins(n.id) + '|' + outs(n.id); (groups.get(k) || groups.set(k, []).get(k)).push(n); });
  const units = [];
  groups.forEach(g => {
    const pool = g.length > 1 && (ins(g[0].id) || outs(g[0].id));
    if (pool) {
      let p = g[0].name; g.forEach(n => { while (!n.name.startsWith(p)) p = p.slice(0, -1); });
      const name = p.replace(/[\s\d\-–#]+$/, '').trim() || g.map(n => n.name).join(' / ');
      units.push({ name, members: g.map(n => n.name), nodes: g.map(n => n.id), y: g.reduce((s, n) => s + n.y, 0) / g.length, x: Math.min(...g.map(n => n.x)), role: roleOf(name) });
    } else g.forEach(n => units.push({ name: n.name, members: [n.name], nodes: [n.id], y: n.y, x: n.x, role: roleOf(n.name) }));
  });
  units.sort((a, b) => a.y - b.y || a.x - b.x);
  const unitOfNode = {}; units.forEach(u => u.nodes.forEach(id => { unitOfNode[id] = u.name; }));
  const arrows = []; const seen = new Set();
  wires.forEach(w => { const a = unitOfNode[w.a], b = unitOfNode[w.b]; if (a && b && a !== b && !seen.has(a + '→' + b)) { seen.add(a + '→' + b); arrows.push([a, b]); } });
  return { units: units.map(({ name, members, role }) => ({ name, members, role })), order: units.map(u => u.name), arrows };
}
const unitByRole = (line, role) => line.units.find(u => u.role === role);

/* ============ 3 · Splitting an order into jobs (SPEC 6–9) ============ */
const ADDON = /^(D-)?(TC-MAG|TC-EMB|TC-ATTACH|EMB|ENG|DOS|ERGO(-[A-Z]+)?|T-FEE|RG-FOG|ALTERATION|ALT)$/i;   // added to the item above (SPEC 6.1, rule 1)
const fget = (fields, re) => { const f = fields.find(([k]) => re.test(k)); return f ? f[1] : ''; };
const has = (fields, re) => fields.some(([k, v]) => re.test(k) && String(v).trim());

function kindOf(it) {
  const c = (it.code || '').toUpperCase(), n = it.name || '';
  if (ADDON.test(c) || (/^(magnetic closure|embroidery)$/i.test(n.trim()) && it.fields.every(([k]) => /^embroidery/i.test(k)))) return 'addon';
  if (/^D?-?VNB\b/.test(c) || /name badge/i.test(n)) return 'badge';
  if (/^(D-)?RG-/.test(c) || /glasses|eye protection/i.test(n)) return 'glasses';
  if (/^RAR/.test(c) || /repair|alteration/i.test(n)) return 'repair';
  if (has(it.fields, /^(barrier material|lead|lead equivalency|outer fabric)$/i) || has(it.fields, /^size\b/i) || /\b(apron|vest|kilt|coat|skirt|collar)\b/i.test(n)) return 'garment';
  return 'unknown';
}

const NEEDS_FABRIC = /re-?cover|new outer|replace\b.{0,40}\b(cover|fabric)/i;
function routeRoles(kind, fields) {
  const emb = has(fields, /^(embroidery text|additional embroidery|embroidery|logo)$/i);
  switch (kind) {
    case 'badge': return ['emb', 'sew', 'qa'];
    case 'glasses': return ['qa'];
    case 'repair': return NEEDS_FABRIC.test(fget(fields, /^work required$/i)) ? ['cut', 'sew', 'qa'] : ['sew', 'qa'];
    case 'garment': return emb ? ['cut', 'emb', 'sew', 'qa'] : ['cut', 'sew', 'qa'];
    default: return [];
  }
}

function holdsOf(job, line) {
  const H = [], F = job.fields;
  if (has(F, /^embroidery text$/i)) {
    if (!has(F, /^embroidery position$/i)) H.push({ code: 'emb-position', text: 'Embroidery position not given', field: 'Embroidery Position' });
    if (!has(F, /^embroidery colou?r$/i)) H.push({ code: 'emb-colour', text: 'Embroidery colour not given', field: 'Embroidery Colour' });
  }
  if (job.kind === 'garment' && /apron|vest|kilt|coat|skirt/i.test(job.name) && !has(F, /^size\b/i)) H.push({ code: 'size', text: 'No size given', field: 'Size' });
  if (job.kind === 'repair' && !has(F, /^work required$/i)) H.push({ code: 'work', text: 'No work described', field: 'Work Required' });
  if (job.kind === 'unknown' && !job.routeConfirmed) H.push({ code: 'unknown', text: 'Unknown item: choose its route' });
  if (job.kind === 'repair' && !job.goodsReceived) H.push({ code: 'goods', text: 'Waiting for the goods from the customer' });
  const missing = job.route.filter(u => !line.order.includes(u));
  if (missing.length) H.push({ code: 'route', text: 'Not in the diagram: ' + missing.join(', ') });
  if (!job.route.length && job.kind !== 'unknown') H.push({ code: 'route', text: 'No route' });
  return H;
}

const letters = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

// a parsed quote → {order, jobs} (SPEC 6)
function splitOrder(q, line) {
  const jobs = []; let lastOfItem = [];
  const toUnits = roles => roles.map(r => (unitByRole(line, r) || { name: { cut: 'Cutting area', emb: 'Embroidery', sew: 'Sewing', qa: 'Quality assurance' }[r] || r }).name);
  q.items.forEach(it => {
    let kind = kindOf(it);
    if (kind === 'addon' && lastOfItem.length) {
      lastOfItem.forEach(j => {
        it.fields.forEach(([k, v]) => { if (!j.fields.some(([k2, v2]) => k2 === k && v2 === v)) j.fields.push([k, v]); });
        j.addons.push(it.name && it.name !== it.code ? `${it.code} · ${it.name}` : it.code);
        if (/ALTERATION/i.test(it.code) && !has(it.fields, /^work required$/i)) j.fields.push(['Work Required', it.name]);
        j.route = toUnits(routeRoles(j.kind, j.fields));
      });
      return;
    }
    if (kind === 'addon') kind = /ALTERATION/i.test(it.code) ? 'repair' : 'unknown';
    const n = Math.max(1, Math.round(it.qty || 1));
    const many = n > 1 && !(kind === 'repair' && !it.fields.length);
    lastOfItem = [];
    for (let u = 1; u <= (many ? n : 1); u++) {
      const j = { id: '', quote: q.quote, piece: '', line: it.line, unit: many ? `${u}/${n}` : '', qty: many ? 1 : it.qty, code: it.code, name: it.name, kind,
        fields: it.fields.map(f => f.slice()), addons: [], route: [], routeConfirmed: false, goodsReceived: false, holds: [], state: 'held', history: [] };
      j.route = toUnits(routeRoles(kind, j.fields));
      jobs.push(j); lastOfItem.push(j);
    }
  });
  jobs.forEach((j, i) => { j.piece = letters(i); j.id = `${q.quote}-${j.piece}`; j.holds = holdsOf(j, line); j.state = j.holds.length ? 'held' : 'ready'; });
  const order = { quote: q.quote, date: q.date, reference: q.reference, currency: q.currency, customer: q.customer, vat: q.vat, site: q.site,
    items: q.items.map(it => ({ line: it.line, code: it.code, name: it.name, qty: it.qty, unit: it.unit, amount: it.amount })),
    jobs: jobs.map(j => j.id), state: 'taken-in', newFields: newFields(jobs) };
  return { order, jobs };
}

/* ---- what each station receives (SPEC 9) ---- */
const FMAP = [
  [/^(barrier material|lead|lead equivalency)$/i, ['cut', 'qa']],
  [/^size\b|^length$/i, ['cut', 'sew', 'qa']],
  [/^(outer|inner|inside) fabric$/i, ['cut', 'emb', 'sew', 'qa']],
  [/^apron (type|colou?r|lining)$/i, ['cut', 'sew', 'qa']],
  [/^pocket$/i, ['cut', 'sew', 'qa']],
  [/^(embroidery( (text|position|colou?r))?|additional embroidery|logo)$/i, ['emb', 'qa']],
  [/^engraving/i, ['qa']],
  [/^(frame colou?r|coating|rx)$/i, ['qa']],
  [/^(waist|chest|hips|ergo)/i, ['cut', 'sew', 'qa']],
  [/^(kilt overlap|velcro( position)?)$/i, ['cut', 'sew', 'qa']],
  [/^(binding|buckle|closure|belt option)$/i, ['sew', 'qa']],
  [/^item closure/i, ['sew', 'qa']],
  [/^thyroid collar/i, ['cut', 'sew', 'qa']],
  [/^work required$/i, ['cut', 'sew', 'qa']],
  [/^(other customer instruction|customer description)$/i, ['cut', 'emb', 'sew', 'qa']],
  [/^prescription$/i, ['qa']],
  [/^itc\b/i, ['cut', 'sew', 'qa', 'ship']],
];
const rolesOfField = k => { for (const [re, r] of FMAP) if (re.test(k)) return r; return null; };
const NOTE_FIELD = /^(other customer instruction|customer description)$/i;
function newFields(jobs) { const s = new Set(); jobs.forEach(j => j.fields.forEach(([k]) => { if (!rolesOfField(k)) s.add(k); })); return [...s]; }
// the job as one station sees it: its ticket, its own fields, its history; never prices or the customer
function stationView(job, role) {
  const fields = job.fields.filter(([k]) => { const r = rolesOfField(k); return r ? r.includes(role) : (role === 'sew' || role === 'qa'); })
    .map(([k, v]) => ({ key: k, value: v, note: NOTE_FIELD.test(k) }));
  return { id: job.id, quote: job.quote, piece: job.piece, line: job.line, unit: job.unit, code: job.code, name: job.name, addons: job.addons.slice(),
    route: job.route.slice(), fields, history: job.history.slice(), problem: job.problem || '', sentBack: job.sentBack || '' };
}

/* ============ 4 · The line store (SPEC 13): FIFO queues, jobs, orders, snapshot, log ============
   Objects are kept under the same paths as in the cloud: layout, queue/<unit>, job/<id>, order/<quote>, state, log.
   `backend` is {get(path), put(path, value), keys(prefix)}: localStorage in the page, a Map in the tests. */
function memoryBackend() { const m = new Map(); return { get: p => m.has(p) ? JSON.parse(m.get(p)) : null, put: (p, v) => { m.set(p, JSON.stringify(v)); }, keys: pre => [...m.keys()].filter(k => k.startsWith(pre)), raw: m }; }
function localBackend(prefix) {
  const S = G.localStorage;
  return { get: p => { try { return JSON.parse(S.getItem(prefix + p) || 'null'); } catch (e) { return null; } },
    put: (p, v) => { S.setItem(prefix + p, JSON.stringify(v)); },
    keys: pre => { const out = []; for (let i = 0; i < S.length; i++) { const k = S.key(i); if (k.startsWith(prefix + pre)) out.push(k.slice(prefix.length)); } return out; } };
}

function LineStore(lineName, backend, clock) {
  const B = backend, now = clock || (() => new Date().toISOString());
  const rid = () => Math.random().toString(36).slice(2, 10);
  const L = () => B.get('layout');
  const line = () => (L() || {}).line || lineFromLayout(SAMPLE_LAYOUT);
  const ok = x => Object.assign({ ok: true }, x || {}), no = m => ({ ok: false, message: m });
  const log = (fn, ev) => { const day = now().slice(0, 10), p = 'log/' + day, a = B.get(p) || []; a.push(Object.assign({ time: now(), fn, line: lineName }, ev)); B.put(p, a); };
  const job = id => B.get('job/' + id), putJob = j => B.put('job/' + j.id, j);
  const order = q => B.get('order/' + q), putOrder = o => B.put('order/' + o.quote, o);
  const unitOf = name => line().units.find(u => u.name === name);
  const unitOfMember = ws => line().units.find(u => u.members.includes(ws) || u.name === ws);

  /* ---- queue functions (SPEC 13.3, 13.5) ---- */
  function queueNew({ station, members }) { if (B.get('queue/' + station)) return ok({ queue: B.get('queue/' + station) });
    const q = { line: lineName, station, members: members || [station], seq: 0, items: [], version: 0, updated: now() }; B.put('queue/' + station, q); return ok({ queue: q }); }
  function qget(station) { return B.get('queue/' + station) || queueNew({ station, members: (unitOf(station) || {}).members }).queue; }
  function qput(q) { q.version++; q.updated = now(); B.put('queue/' + q.station, q); }
  function queueEnqueue({ station, job: id, kind, from }) {   // FIFO: at the tail, with the next number
    const q = qget(station); if (q.items.some(i => i.job === id)) return ok({ n: q.items.find(i => i.job === id).n, queue: q });
    const n = ++q.seq; q.items.push({ job: id, kind: kind || 'job', n, in: now(), from: from || '' }); qput(q);
    log('queueEnqueue', { station, job: id, n, from: from || '' }); return ok({ n, length: q.items.length }); }
  function queuePeek({ station }) { const q = qget(station); return ok({ head: q.items[0] || null, length: q.items.length }); }
  function queueLength({ station }) { return ok({ length: qget(station).items.length }); }
  function queueList({ station, role }) {
    queueRepair({ station, quiet: true });
    const q = qget(station), u = unitOf(station), r = role || (u ? u.role : roleOf(station));
    const view = i => i.kind === 'order' ? Object.assign({}, i, { order: shippingView(i.job) }) : Object.assign({}, i, { view: stationView(job(i.job), r) });
    const working = (B.keys('job/').map(k => B.get(k)).filter(j => j.state === 'working' && j.at === station)).map(j => ({ job: j.id, ws: j.ws, worker: j.worker, since: j.since, view: stationView(j, r) }));
    const shipWorking = r === 'ship' ? B.keys('order/').map(k => B.get(k)).filter(o => o.state === 'shipping').map(o => ({ job: o.quote, kind: 'order', ws: o.ws, worker: o.worker, since: o.since, order: shippingView(o.quote) })) : [];
    return ok({ station, members: q.members, items: q.items.map(view), working: working.concat(shipWorking), version: q.version }); }
  function queueRemove({ station, job: id }) { const q = qget(station), k = q.items.findIndex(i => i.job === id); if (k < 0) return no('Not in this queue.');
    q.items.splice(k, 1); qput(q); log('queueRemove', { station, job: id }); return ok(); }
  // the job objects are the truth: a queued job missing from its queue goes back to its first-in place (SPEC 13.7.1)
  function queueRepair({ station, quiet }) {
    const q = qget(station);
    const should = B.keys('job/').map(k => B.get(k)).filter(j => j.state === 'queued' && j.at === station).map(j => ({ job: j.id, kind: 'job', n: j.n, in: j.queuedAt, from: j.from || '' }));
    const orders = B.keys('order/').map(k => B.get(k)).filter(o => o.state === 'at-shipping' && o.at === station).map(o => ({ job: o.quote, kind: 'order', n: o.n, in: o.queuedAt, from: 'Quality assurance' }));
    const want = should.concat(orders).sort((a, b) => a.n - b.n);
    const same = want.length === q.items.length && want.every((w, i) => w.job === q.items[i].job);
    if (!same) { q.items = want; q.seq = Math.max(q.seq, ...want.map(w => w.n), 0); qput(q); if (!quiet) log('queueRepair', { station }); }
    return ok({ repaired: !same, length: q.items.length }); }
  function queueDequeue({ station, workstation, worker }) {   // the head only (SPEC 10.3, 13.7.2)
    // a head that another workstation claimed in the last 30 seconds is being taken: it is left to them
    const fresh = c => c && c.at && (Date.parse(now()) - Date.parse(c.at)) < 30000;
    queueRepair({ station, quiet: true });
    const q = qget(station);
    for (const head of q.items.slice()) {
      const claim = { id: rid(), ws: workstation, at: now() };
      if (head.kind === 'order') {
        const o = order(head.job); if (!o || o.state !== 'at-shipping' || fresh(o.claim)) continue;
        o.claim = claim; putOrder(o);
        if ((order(head.job).claim || {}).id !== claim.id) continue;
        o.state = 'shipping'; o.ws = workstation; o.worker = worker || ''; o.since = now(); putOrder(o);
        dropFromQueue(station, head.job); log('queueDequeue', { station, order: o.quote, ws: workstation, worker: worker || '' }); stateRebuild();
        return ok({ kind: 'order', order: shippingView(o.quote) });
      }
      const j = job(head.job); if (!j || j.state !== 'queued' || j.at !== station || fresh(j.claim)) continue;
      j.claim = claim; putJob(j);
      if ((job(j.id).claim || {}).id !== claim.id) continue;   // another workstation claimed it first: it is theirs; try the next
      j.state = 'working'; j.ws = workstation; j.worker = worker || ''; j.since = now();
      j.history.push({ station, ws: workstation, worker: worker || '', start: j.since, end: '', what: 'working' }); putJob(j);
      dropFromQueue(station, j.id);
      log('queueDequeue', { station, job: j.id, n: head.n, ws: workstation, worker: worker || '' });
      stateRebuild();
      const u = unitOf(station);
      return ok({ kind: 'job', job: stationView(j, u ? u.role : roleOf(station)) });
    }
    return ok({ empty: true });
  }
  function dropFromQueue(station, id) { const q = qget(station), k = q.items.findIndex(i => i.job === id); if (k >= 0) { q.items.splice(k, 1); qput(q); } }

  /* ---- moving a job along its route (SPEC 10.4) ---- */
  function enqueueJob(j, station, from) {
    const r = queueEnqueue({ station, job: j.id, from }); j.claim = null; j.ws = ''; j.state = 'queued'; j.at = station; j.n = r.n; j.queuedAt = now(); j.from = from || ''; putJob(j); }
  function passThroughs(j, fromUnit, toUnit) {
    const ord = line().order, a = ord.indexOf(fromUnit), b = toUnit ? ord.indexOf(toUnit) : ord.length;
    ord.slice(a + 1, b).forEach(u => { const uu = unitOf(u); if (uu && !['op', 'ship'].includes(uu.role) && !j.route.includes(u)) j.history.push({ station: u, what: 'passed through', start: now(), end: now() }); });
  }
  function lineLayoutSave({ layout }) {
    const ln = lineFromLayout(layout); if (!ln.units.length) return no('The diagram has no stations.');
    const old = L(); if (old) for (const u of old.line.units) if (!ln.order.includes(u.name) && (B.get('queue/' + u.name) || { items: [] }).items.length) return no(`${u.name} still has jobs waiting; it cannot leave the diagram.`);
    B.put('layout', { layout, line: ln, version: ((old || {}).version || 0) + 1, saved: now() });
    ln.units.filter(u => u.role !== 'op').forEach(u => queueNew({ station: u.name, members: u.members }));
    log('lineLayoutSave', { units: ln.order.length }); stateRebuild(); return ok({ line: ln }); }
  function orderIntake({ order: o, jobs, revision }) {
    if (!o || !o.quote) return no('The order has no quote number.');
    const old = order(o.quote);
    if (old && !revision) return no(`${o.quote} has already been taken in.`);
    if (old && revision) {   // replace the jobs not yet started; hold the others for a decision (SPEC 5.2)
      old.jobs.forEach(id => { const j = job(id); if (!j) return; if (['held', 'ready'].includes(j.state)) { j.state = 'cancelled'; j.holds = []; putJob(j); }
        else if (j.state === 'queued') { queueRemove({ station: j.at, job: j.id }); j.state = 'held'; j.holds = [{ code: 'revision', text: 'The quote was revised: release again or cancel' }]; putJob(j); } }); }
    const taken = now(); o.taken = taken; o.state = 'taken-in'; o.seq = (B.get('seqOrders') || 0) + 1; B.put('seqOrders', o.seq);
    const ids = old ? old.jobs.slice() : [];
    jobs.forEach(j => { if (ids.includes(j.id) && old) j.id = j.id + 'r' + o.seq; j.history = [{ station: 'Order Processing', what: 'taken in', start: taken, end: taken }]; putJob(j); ids.push(j.id); });
    o.jobs = ids; putOrder(o); log('orderIntake', { quote: o.quote, jobs: jobs.length }); stateRebuild(); return ok({ order: o.quote, jobs: jobs.map(j => j.id) }); }
  function orderRelease({ quote, pieces }) {
    const o = order(quote); if (!o) return no('No such order.');
    const ln = line(), out = [];
    o.jobs.map(job).filter(Boolean).filter(j => !pieces || pieces.includes(j.piece) || pieces.includes(j.id))
      .sort((a, b) => a.line - b.line || a.piece.localeCompare(b.piece))
      .forEach(j => { if (j.state !== 'ready') return; j.holds = holdsOf(j, ln); if (j.holds.length) { j.state = 'held'; putJob(j); return; }
        const first = j.route[0]; j.history.push({ station: 'Order Processing', what: 'released', start: now(), end: now() });
        passThroughs(j, ln.order[0], first); enqueueJob(j, first, 'Order Processing'); out.push(j.id); });
    if (out.length && o.state === 'taken-in') { o.state = 'in-line'; putOrder(o); }
    log('orderRelease', { quote, jobs: out }); stateRebuild(); return ok({ released: out }); }
  function orderUpdate({ quote, piece, fields, route, goodsReceived, confirmRoute }) {
    const o = order(quote); if (!o) return no('No such order.');
    const j = job(o.jobs.find(id => id.endsWith('-' + piece) || id === piece)); if (!j) return no('No such job.');
    if (!['held', 'ready'].includes(j.state)) return no('This job is already in the line.');
    if (fields) Object.entries(fields).forEach(([k, v]) => { const f = j.fields.find(([k2]) => k2.toLowerCase() === k.toLowerCase()); if (f) f[1] = v; else j.fields.push([k, v]); });
    if (route) { const ord = line().order; j.route = route.filter(u => ord.includes(u)).sort((a, b) => ord.indexOf(a) - ord.indexOf(b)); }
    if (confirmRoute) j.routeConfirmed = true;
    if (goodsReceived) { j.goodsReceived = true; j.history.push({ station: 'Order Processing', what: 'goods received', start: now(), end: now() }); }
    j.holds = holdsOf(j, line()); j.state = j.holds.length ? 'held' : 'ready'; putJob(j);
    log('orderUpdate', { quote, job: j.id }); stateRebuild(); return ok({ job: j }); }
  function orderCancel({ quote, pieces }) {
    const o = order(quote); if (!o) return no('No such order.');
    o.jobs.map(job).filter(Boolean).filter(j => !pieces || pieces.includes(j.piece) || pieces.includes(j.id)).forEach(j => {
      if (['shipped', 'cancelled'].includes(j.state)) return;
      if (j.state === 'queued') queueRemove({ station: j.at, job: j.id });
      j.history.push({ station: j.at || 'Order Processing', what: 'cancelled', start: now(), end: now() }); j.state = 'cancelled'; putJob(j); });
    if (!pieces) { if (o.state === 'at-shipping') queueRemove({ station: o.at, job: o.quote }); o.state = 'cancelled'; putOrder(o); }
    else maybeToShipping(o);
    log('orderCancel', { quote, pieces: pieces || 'all' }); stateRebuild(); return ok(); }
  function finishStep(j, what, note) { const h = [...j.history].reverse().find(h => h.what === 'working' && !h.end); if (h) { h.end = now(); h.what = what; if (note) h.note = note; } }
  function jobDone({ job: id, note }) {
    const j = job(id); if (!j || j.state !== 'working') return no('This job is not in work.');
    const ln = line(), here = j.at, u = unitOf(here);
    if (u && u.role === 'qa') return no('At quality assurance, use Pass or Send back.');
    finishStep(j, 'done', note); j.problem = '';
    const k = j.route.indexOf(here), next = j.route[k + 1];
    passThroughs(j, here, next);
    if (next) enqueueJob(j, next, here); else { j.state = 'passed'; j.at = ''; putJob(j); maybeToShipping(order(j.quote)); }
    log('jobDone', { job: id, station: here, next: next || '' }); stateRebuild(); return ok({ next: next || '' }); }
  function jobProblem({ job: id, note }) { const j = job(id); if (!j) return no('No such job.'); j.problem = note || 'Problem';
    j.history.push({ station: j.at, ws: j.ws, what: 'problem', note: j.problem, start: now(), end: now() }); putJob(j); log('jobProblem', { job: id, note: j.problem }); stateRebuild(); return ok(); }
  function qaPass({ job: id, note }) {
    const j = job(id); if (!j || j.state !== 'working') return no('This job is not in work.');
    const u = unitOf(j.at); if (!u || u.role !== 'qa') return no('Only quality assurance passes a job.');
    finishStep(j, 'passed', note); j.state = 'passed'; j.at = ''; j.problem = ''; putJob(j);
    const o = order(j.quote); maybeToShipping(o);
    log('qaPass', { job: id }); stateRebuild(); return ok({ order: order(j.quote).state }); }
  function maybeToShipping(o) {   // the join (SPEC 10.6–10.7)
    if (!o || o.state === 'at-shipping' || o.state === 'shipping' || o.state === 'shipped' || o.state === 'cancelled') return;
    const js = o.jobs.map(job).filter(j => j && j.state !== 'cancelled');
    if (!js.length || !js.every(j => j.state === 'passed')) return;
    const sh = unitByRole(line(), 'ship'); if (!sh) return;
    const r = queueEnqueue({ station: sh.name, job: o.quote, kind: 'order', from: 'Quality assurance' });
    o.state = 'at-shipping'; o.at = sh.name; o.n = r.n; o.queuedAt = now(); putOrder(o);
  }
  function qaSendBack({ job: id, station, note }) {
    const j = job(id); if (!j || j.state !== 'working') return no('This job is not in work.');
    const u = unitOf(j.at); if (!u || u.role !== 'qa') return no('Only quality assurance sends a job back.');
    const k = j.route.indexOf(station); if (k < 0 || k >= j.route.indexOf(j.at)) return no('Send it back to an earlier station on its route.');
    finishStep(j, 'sent back', note); j.sentBack = `${station}: ${note || ''}`.trim();
    enqueueJob(j, station, j.at); log('qaSendBack', { job: id, station, note: note || '' }); stateRebuild(); return ok(); }
  function orderShipped({ quote }) {
    const o = order(quote); if (!o || o.state !== 'shipping') return no('Take the order first.');
    o.state = 'shipped'; o.shipped = now(); putOrder(o);
    o.jobs.map(job).filter(j => j && j.state === 'passed').forEach(j => { j.state = 'shipped'; j.history.push({ station: o.at, ws: o.ws, what: 'shipped', start: o.since, end: now() }); putJob(j); });
    log('orderShipped', { quote }); stateRebuild(); return ok(); }

  /* ---- the snapshot of the whole diagram (SPEC 13.4) ---- */
  function stateRebuild() {
    const ln = line(), jobs = B.keys('job/').map(k => B.get(k)), orders = B.keys('order/').map(k => B.get(k)), day = now().slice(0, 10);
    const units = ln.units.map(u => {
      const q = u.role === 'op' ? null : qget(u.name);
      const op = u.role === 'op';
      return { name: u.name, role: u.role, members: u.members,
        waiting: op ? jobs.filter(j => ['held', 'ready'].includes(j.state)).length : q.items.length,
        held: op ? jobs.filter(j => j.state === 'held').length : 0,
        head: q && q.items[0] ? q.items[0].job : '',
        working: u.role === 'ship' ? orders.filter(o => o.state === 'shipping' && o.at === u.name).map(o => ({ job: o.quote, ws: o.ws })) : jobs.filter(j => j.state === 'working' && j.at === u.name).map(j => ({ job: j.id, ws: j.ws, problem: !!j.problem })) };
    });
    const flows = {}; (B.get('log/' + day) || []).forEach(e => { if (e.fn === 'queueEnqueue' && e.from) { const k = e.from + '→' + e.station; flows[k] = (flows[k] || 0) + 1; } });
    const prev = B.get('state'); const s = { line: lineName, units, flows, orders: orders.filter(o => !['closed', 'cancelled', 'shipped'].includes(o.state)).length, version: (prev ? prev.version : 0) + 1, time: now() };
    B.put('state', s); return s; }
  function lineState({ since, rebuild }) { const s = rebuild ? stateRebuild() : (B.get('state') || stateRebuild()); if (since && s.version === since) return ok({ unchanged: true, version: s.version }); return ok({ state: s, line: line() }); }

  /* ---- for the page: lists (live: the same through the service) ---- */
  function orderList() { return ok({ orders: B.keys('order/').map(k => B.get(k)).sort((a, b) => a.seq - b.seq) }); }
  function orderGet({ quote }) { const o = order(quote); if (!o) return no('No such order.'); return ok({ order: o, jobs: o.jobs.map(job).filter(Boolean) }); }
  function shippingView(quote) { const o = order(quote); if (!o) return null;
    const js = o.jobs.map(job).filter(j => j && j.state !== 'cancelled');
    return { quote: o.quote, reference: o.reference, customer: o.customer, vat: o.vat, site: o.site, export: !!(o.vat && !/^GB/i.test(o.vat)),
      packing: js.map(j => ({ piece: j.piece, code: j.code, name: j.name, qty: j.qty || 1, unit: j.unit, itc: j.fields.filter(([k]) => /^itc\b/i.test(k)).map(f => f[1]).join(', ') })) }; }

  return { queueNew, queueEnqueue, queueDequeue, queuePeek, queueList, queueLength, queueRemove, queueRepair,
    lineLayoutSave, lineState, lineStateRebuild: () => ok({ state: stateRebuild() }), orderIntake, orderRelease, orderUpdate, orderCancel, orderShipped,
    jobDone, jobProblem, qaPass, qaSendBack, orderList, orderGet, _backend: B };
}

/* ============ 5 · Practice quotes (SPEC 16.2): made-up customers, wearers, VAT and ITC numbers ============ */
function layoutQuote(q) {
  const pad = (s, n) => (s + ' '.repeat(n)).slice(0, Math.max(n, s.length));
  const L = [];
  const R = 97, S = 129;   // the right columns, as in SFX Ray's quotes
  const top = [['', 'Date', 'SFXRAY Limited'], ['', q.date, 'Unit 0, Example Business Park'], ['', 'Quote Number', 'Belfast'], [q.customer[0], '', ''], ['', q.quote, 'Northern Ireland'],
    ['Attention: ' + q.attention, '', ''], ['', 'Reference', 'UNITED KINGDOM'], [q.customer[1] || '', q.reference, ''], ...q.customer.slice(2).map(c => [c, '', '']), ['VAT Number: ' + q.vat, '', '']];
  L.push('QUOTE');
  top.forEach(([a, b, c]) => { let s = a ? pad('        ' + a, R) : ' '.repeat(R); if (b) s = pad(s.slice(0, R), R) + pad(b, S - R); if (c) s = pad(s, S) + c; L.push(s.replace(/\s+$/, '')); });
  L.push('', '', 'Item             Description                                                          Quantity              Unit Price             VAT           Amount ' + q.currency, '');
  if (q.site) L.push('                 ' + q.site, '');
  q.items.forEach(it => {
    const rows = it.rows;
    rows.forEach((r, i) => {
      let s = pad(r[0] || '', 17) + (r[1] || '');
      if (i === 0) s = pad(s, 90) + pad(it.qty.toFixed(2), 22) + pad(it.price.toFixed(2), 1) + ' Zero Rated' + ' '.repeat(23) + it.price.toFixed(2);
      else if (i === 1) s = pad(s, 120) + 'EC Goods'; else if (i === 2) s = pad(s, 122) + 'Income';
      L.push(s.replace(/\s+$/, ''));
    });
    L.push('');
  });
  L.push(' '.repeat(126) + 'Subtotal                  ' + q.items.reduce((a, it) => a + it.price * it.qty, 0).toFixed(2), '');
  L.push('Company Registration No: NI000000. Registered Office: Unit 0, Example Business Park, Belfast, Northern Ireland,', 'United Kingdom.');
  return L.join('\n');
}
const PRACTICE = [
  { key: 'A', title: 'Vest and kilt, embroidery and an alteration', quote: 'QU-900101', date: '8 Dec 2026', reference: '4500000001', currency: 'GBP', attention: 'Ana',
    customer: ['Clínica Ejemplo, S.L.', 'Calle Inventada 12', '28000 Madrid', 'SPAIN'], vat: 'ESX0000000X',
    items: [
      { qty: 1, price: 355.42, rows: [['', 'D-CVBL-S3S5.50.25'], ['', 'Vest and Kilt Full Overlap'], ['', 'Barrier Material: Bi-Layer Low Lead'], ['', 'Lead: 0.50 Front / 0.25 Back'], ['', 'Size — vest/top: S3F'], ['', 'Size — kilt: S5F'], ['', 'Length: Regular'],
        ['', 'Outer Fabric: PU Airforce/Navy Blue Airforce'], ['', 'Inner Fabric: Nylon Black'], ['', 'Embroidery Position: Above pocket'], ['', 'Embroidery Text: CARDIOLOGIA'], ['', 'Embroidery Colour: Black'], ['', 'Binding: Black'], ['', 'Buckle: Vest and Kilt'],
        ['', 'Other Customer Instruction: The wearer is'], ['', 'slim: the vest armhole must fit closely.'], ['', 'Item Closure / Customisation: Velcro: Vest - 3'], ['', 'Horizontal (internal panel) and Wide Vertical'], ['', '(external panel); Kilt - Horizontal']] },
      { qty: 1, price: 35.00, rows: [['', 'ALTERATION'], ['', 'Other'], ['', 'Work Required: Alteration: take in the front of'], ['', 'the armhole by 1 cm']] }] },
  { key: 'B', title: 'Apron, collar and name badge (the badge is held)', quote: 'QU-900102', date: '8 Dec 2026', reference: '4500000002', currency: 'EUR', attention: 'Herr Beispiel',
    customer: ['Musterklinik GmbH', 'Beispielstraße 1', '10115 Berlin', 'GERMANY'], vat: 'DE000000000',
    items: [
      { qty: 1, price: 172.00, rows: [['F9BL-', 'Frontal Apron'], ['S3M.35-L', 'Barrier Material: Bi-Layer Low Lead'], ['', 'Lead: 0.35 Front'], ['', 'Size: S3M'], ['', 'Length: Long'], ['', 'Outer Fabric: PU Green'], ['', 'Inner Fabric: Nylon Black'], ['', 'Binding: Black'], ['', 'Pocket: Yes'],
        ['', 'Other Customer Instruction: Length 110 cm,'], ['', 'with chest pocket']] },
      { qty: 1, price: 38.00, rows: [['', 'D-TC-CAP-BL.50'], ['', 'Capstyle Thyroid Collar (0.50LE)'], ['', 'Barrier Material: Bi-Layer Low Lead'], ['', 'Outer Fabric: PU Green'], ['', 'Binding: Black'], ['', 'Closure: Magnetic'], ['', 'Lead Equivalency: 0.50 LE'], ['', 'Inner Fabric: Nylon Black'],
        ['', 'Embroidery Position: Front, centred'], ['', 'Embroidery Colour: White']] },
      { qty: 1, price: 28.00, rows: [['TC-MAG', 'Magnetic Closure']] },
      { qty: 1, price: 10.00, rows: [['TC-EMB', 'Embroidery'], ['', 'Embroidery Text: Dr. Muster']] },
      { qty: 1, price: 11.00, rows: [['VNB', 'Velcro Name Badge'], ['', 'Embroidery Text: Dr. Muster'], ['', 'Other Customer Instruction: One-line'], ['', 'attachable name embroidery for the apron']] }] },
  { key: 'C', title: 'Six sets re-covered (goods in from the customer)', quote: 'QU-900103', date: '8 Dec 2026', reference: 'PO-0003', currency: 'GBP', attention: 'Theatre Manager', site: 'Example Private Hospital',
    customer: ['Example Private Hospital', '1 Sample Street', 'Cork', 'IRELAND'], vat: 'IE0000000X',
    items: [['Anna', 90001, 'CTBL-S3M.50.35-S', 'Ripstop Tan', 'Royal Blue'], ['Ben', 90003, 'CTBL-S3M.50.35-S', 'Ripstop Tan', 'Red'], ['Clara', 90005, 'CTBL-S5M.50.35-R', 'Ripstop Purple', 'Royal Blue'],
      ['Dan', 90007, 'CVBL-S5F.50.35-R', 'PU Purple', 'Green'], ['Eve', 90009, 'CVBL-S7F.50.35-S', 'Ripstop Purple', 'Grey'], ['Finn', 90011, 'CTBL-S8M.50.35-R', 'PU Purple', 'Red']]
      .map(([who, itc, type, outer, lining]) => ({ qty: 1, price: 175.00, rows: [['RAR1', 'Repair / Alteration'], ['', 'Apron Type: ' + type], ['', 'Apron Colour: ' + outer], ['', 'Apron Lining: ' + lining + ' nylon'],
        ['', `Work Required: ${who}: RECOVER the set`], ['', `(ITC ${itc}) and its capstyle collar (ITC`], ['', `${itc + 1}) from PU Black to ${outer}`], ['', `outside, ${lining} lining and ${lining} binding.`], ['', 'Lead, sizes and build unchanged.'], ['', 'ITC (existing): ' + itc]] })) },
  { key: 'D', title: 'Glasses and an unknown item (hold and short route)', quote: 'QU-900104', date: '8 Dec 2026', reference: 'PO-0004', currency: 'GBP', attention: 'Stores',
    customer: ['Example General Hospital', '2 Sample Road', 'Galway', 'IRELAND'], vat: 'IE0000001X', site: 'Example General Hospital',
    items: [
      { qty: 1, price: 87.00, rows: [['RG-52-BK-', 'Radiation Glasses'], ['75SS', 'Prescription: Plano']] },
      { qty: 2, price: 132.00, rows: [['', 'RG-39-BK-50SS'], ['', 'Radiation Glasses'], ['', 'Prescription: Plano']] },
      { qty: 1, price: 6.50, rows: [['GIFT-BOX', 'Presentation box']] }] },
];
const practiceText = key => layoutQuote(PRACTICE.find(p => p.key === key));

G.CCNOrder = { textToLines, pdfItemsToLines, readQuotes, parseQuote, splitQuotes, lineFromLayout, SAMPLE_LAYOUT, roleOf, splitOrder, holdsOf, kindOf, stationView, rolesOfField,
  LineStore, memoryBackend, localBackend, PRACTICE, practiceText, layoutQuote, letters };
})(typeof window !== 'undefined' ? window : globalThis);
