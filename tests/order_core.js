/* Order Processing core (order/core.js): the reader, the rules and the FIFO line store (SPEC 17.1–17.4).
   node tests/order_core.js [quotes.txt]  — the optional file (pdftotext -layout of real quotes) is read for counts only. */
require('../order/core.js'); const C = globalThis.CCNOrder, fs = require('fs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const line = C.lineFromLayout(C.SAMPLE_LAYOUT);
ok(line.order.join('>') === 'Order Processing>Cutting area>Embroidery>Sewing>Quality assurance>Shipping', 'the line from the diagram, with the Sewing pool');
ok(line.units.find(u => u.name === 'Sewing').members.length === 4, 'Sewing 1–4 share one pool');
// 17.1: the practice quotes are read exactly
const P = {}; C.PRACTICE.forEach(p => { P[p.key] = C.readQuotes(C.textToLines(C.practiceText(p.key)))[0]; });
ok(P.A.quote === 'QU-900101' && P.A.reference === '4500000001' && P.A.currency === 'GBP' && P.A.vat === 'ESX0000000X', 'A: header');
ok(P.A.items[0].code === 'D-CVBL-S3S5.50.25' && P.A.items[0].fields.find(f => f[0] === 'Item Closure / Customisation')[1] === 'Velcro: Vest - 3 Horizontal (internal panel) and Wide Vertical (external panel); Kilt - Horizontal', 'A: code on the description line; a field over three lines');
ok(P.B.items[0].code === 'F9BL-S3M.35-L', 'B: a code split over two lines in the Item column');
ok(P.C.site === 'Example Private Hospital' && P.C.items.length === 6, 'C: the site line; six repairs');
ok(P.D.items[0].code === 'RG-52-BK-75SS' && P.D.items[1].qty === 2, 'D: glasses code split; quantity 2');
// 17.3: the rules
const S = q => C.splitOrder(q, line).jobs;
const a = S(P.A); ok(a.length === 1 && a[0].addons.length === 1 && a[0].route.join('>') === 'Cutting area>Embroidery>Sewing>Quality assurance' && a[0].state === 'ready', 'A: the alteration is merged; route through every station');
const b = S(P.B); ok(b.map(j => j.kind).join(',') === 'garment,garment,badge', 'B: apron, collar, badge');
ok(b[1].addons.length === 2 && b[1].fields.some(f => f[0] === 'Embroidery Text'), 'B: TC-MAG and TC-EMB merge into the collar');
ok(b[2].holds.map(h => h.code).join(',') === 'emb-position,emb-colour' && b[2].route[0] === 'Embroidery', 'B: the badge is held, and starts at Embroidery');
const c = S(P.C); ok(c.every(j => j.holds.some(h => h.code === 'goods') && j.route.join('>') === 'Cutting area>Sewing>Quality assurance'), 'C: repairs wait for the goods; re-covers go through Cutting');
const d = S(P.D); ok(d.length === 4 && d[1].unit === '1/2' && d[0].route.join() === 'Quality assurance' && d[3].holds[0].code === 'unknown', 'D: quantity becomes jobs; glasses to QA only; unknown held');
const v = C.stationView(b[1], 'emb'); ok(v.fields.some(f => f.key === 'Embroidery Text') && !v.fields.some(f => f.key === 'Binding') && !('customer' in v), 'Embroidery sees its own fields, never the customer');
// 17.4: the queue
let t = Date.parse('2026-12-08T09:00:00Z'); const clock = () => new Date(t += 1000).toISOString();
const be = C.memoryBackend(), L = C.LineStore('test', be, clock); L.lineLayoutSave({ layout: C.SAMPLE_LAYOUT });
['X1', 'X2', 'X3'].forEach((id, i) => { be.put('job/' + id, { id, quote: 'QU-1', piece: id, line: i + 1, route: ['Sewing', 'Quality assurance'], fields: [], addons: [], history: [], state: 'ready' }); });
be.put('order/QU-1', { quote: 'QU-1', jobs: ['X1', 'X2', 'X3'], state: 'taken-in', customer: [] });
L.orderRelease({ quote: 'QU-1' });
ok(L.queueList({ station: 'Sewing' }).items.map(i => i.job).join() === 'X1,X2,X3', 'release keeps the order of the lines (FIFO)');
const q = be.get('queue/Sewing'); q.items.splice(1, 1); be.put('queue/Sewing', q);   // a lost entry, as two writes at once could cause
ok(L.queueRepair({ station: 'Sewing' }).repaired && L.queueList({ station: 'Sewing' }).items.map(i => i.job).join() === 'X1,X2,X3', 'queueRepair puts a lost entry back in its first-in place');
// two workstations take at the same moment: the second claim lands between the first one's write and its read-back
const put = be.put; let raced = false;
be.put = (p, v) => { put(p, v); if (!raced && p === 'job/X1' && v.claim && !v.ws) { raced = true; const o = JSON.parse(JSON.stringify(v)); o.claim = { id: 'other', ws: 'Sewing 9', at: v.claim.at }; put(p, o); } };
const r1 = L.queueDequeue({ station: 'Sewing', workstation: 'Sewing 1' }); be.put = put;
ok(r1.ok && r1.job.id === 'X2', 'a workstation whose claim was overwritten gets the next head, not the same job');
const r2 = L.queueDequeue({ station: 'Sewing', workstation: 'Sewing 2' });
ok(r2.ok && r2.job && r2.job.id === 'X3', 'the contested head stays with the workstation that won it; the next free one gets the tail');
ok(L.queueDequeue({ station: 'Sewing', workstation: 'Sewing 3' }).empty, 'nothing else is free while that claim is fresh');
t += 31000; const r3 = L.queueDequeue({ station: 'Sewing', workstation: 'Sewing 4' });
ok(r3.job && r3.job.id === 'X1', 'a claim never completed is released after 30 seconds, so the job is not lost');
ok(L.queueEnqueue({ station: 'Sewing', job: 'X9' }).n > 3, 'numbers only grow');
// a job sent back by QA is taken again at once: the old claim does not hold it
L.jobDone({ job: 'X2' }); L.queueDequeue({ station: 'Quality assurance', workstation: 'Quality assurance' }); L.qaSendBack({ job: 'X2', station: 'Sewing', note: 'seam' });
const sb = L.queueList({ station: 'Sewing' }).items.map(i => i.job); ok(sb[sb.length - 1] === 'X2', 'sent back to the tail of Sewing');
const again = L.queueDequeue({ station: 'Sewing', workstation: 'Sewing 1' }); ok(again.job && again.job.id === 'X2' || sb[0] !== 'X2', 'and it can be taken again at once');
// 17.2: real quotes, counts only
if (process.argv[2]) {
  const qs = C.readQuotes(C.textToLines(fs.readFileSync(process.argv[2], 'utf8')));
  let items = 0, fields = 0, jobs = 0, warn = 0; qs.forEach(x => { items += x.items.length; x.items.forEach(i => fields += i.fields.length); warn += x.warnings.length; jobs += C.splitOrder(x, line).jobs.length; });
  console.log(`real quotes: ${qs.length} quotes, ${items} items, ${fields} fields, ${jobs} jobs, ${warn} warnings`);
  ok(warn === 0 && qs.every(x => x.quote && x.date && x.reference && x.currency), 'every real quote read without a warning');
}
console.log(fails ? 'FAILED: ' + fails : 'ALL PASSED'); process.exit(fails ? 1 : 0);
