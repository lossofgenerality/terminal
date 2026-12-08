<img src="../icons-ccn/ccn-192.png" alt="Computational Classnotes" width="64">

# CCN Terminal · Order Processing — functional and implementation specification

*Version 1.2 · 8 December 2026 · approved by the owner (17:50), open to SFX Ray's changes · Computational Classnotes*

## 1. Purpose

1.1. The Order Processing Terminal is where every pipeline at SFX Ray begins. One quote comes in **whole** as **one order**. The Terminal splits it into **jobs**, gives each job its **route** through the line, holds back what is incomplete, and **dispatches** the jobs, in order and through queues, to the stations that do the work: Cutting area, Embroidery, Sewing 1–4, Quality assurance and Shipping.

1.2. The Terminal can run fully automatically, or with a person checking each order before it is released. Both modes use the same rules; the person only confirms, corrects and releases.

1.3. The **interim state of the whole line** is kept in the Wolfram Cloud (account ccn2) as a **queue structure**: a FIFO queue for each station, with CloudSaved kernel functions and an APIFunction for each (section 13). That covers every order, every job, where each job is and which station queue it waits in. Every Terminal page, the Journal and the Factory layout diagram read the same state, and no browser holds the only copy.

1.4. The same Terminal serves **practice runs** for CCN and for SFX staff. These use made-up quotes with the shapes of real ones (section 16).

## 2. Words used

| Word | Meaning |
|---|---|
| **Quote** | SFX Ray's quote document (PDF), for example `QU-128588`. |
| **Order** | One quote taken in. It is the unit that enters the line and the unit that leaves it at Shipping. |
| **Job** | One piece made separately: an apron, a collar, a badge, one set re-covered. An order has one job or more. |
| **Set** | The jobs of one order that must be checked and packed together. |
| **Station** | A box of the Factory layout diagram: a work place with a Terminal. |
| **Pool** | Stations that do the same step side by side, for example Sewing 1–4. A pool shares **one** queue. |
| **Route** | The stations a job needs, in line order, for example Cutting → Embroidery → Sewing → QA. |
| **Queue** | The jobs waiting at a station or pool, kept in the Wolfram Cloud. Every queue is **FIFO: first in, first served**. |
| **Hold** | A job kept at Order Processing until a person supplies or confirms something. |
| **Pass-through** | A job with no work at a station goes on to the next station on its route without waiting there. |
| **Join** | Quality assurance passes a set on only when every job of it has arrived and passed. |

## 3. Who uses it

3.1. **Order Processing staff** need a key with the new role **orders**, beside worker, author and manager (one key per person, section 15). They sign in through `TerminalKernel` with the action `personSignin` (key and role), and receive a session token.

3.2. **Workers** at the stations see only their own station's queue and their own station's data (section 9).

3.3. **Managers** see the whole line in the Journal and on the line view of this Terminal (section 12.5).

3.4. **The owner** (CCN) releases the service, uploads the layout and adds people. Superadmin will take this over when it exists.

## 4. The line comes from the diagram

4.1. The line is the **Factory layout** drawn in the builder (section 5 of `index.html`): its stations (boxes) and its arrows. SFX Ray's sample layout runs, from top to bottom: Order Processing → Cutting area → Embroidery → Sewing 1, 2, 3, 4 → Quality assurance → Shipping.

![Figure 1 · SFX Ray's line, with a FIFO queue in front of each station and one shared by the Sewing pool](img/fig1-line.svg)

4.2. The layout is saved to the service as the **line definition** (`lineLayoutSave`, section 13.5); saving it also makes the FIFO queue of each station and pool (13.3). Every route is checked against it, so a station that is not in the diagram can never receive a job.

4.3. **Pools are read from the diagram.** Boxes with the same arrows in and the same arrows out form one pool. Sewing 1–4 all come from Embroidery and all go to Quality assurance, so they form the pool *Sewing*. If SFX later wants each sewer to have their own queue, the diagram decides it and the code does not change.

4.4. **Line order** is the order of the diagram from top to bottom. A route is a list of stations, or pools, in that order. Skipping a station is allowed; it is a pass-through (section 10.4), and no extra arrows need to be drawn.

4.5. If the layout changes while jobs are in the line, a job keeps the route it was given. A route that names a station no longer in the diagram puts the job on hold, with a note, at Order Processing.

## 5. Taking in a quote

5.1. **Inputs**, in the order staff will use them:

5.1.1. **Open a quote PDF.** It is read in the browser with PDF.js, and the PDF itself is never uploaded. One PDF may hold many quotes; each is found by its heading *QUOTE* and its quote number, and listed for choosing.

5.1.2. **Paste the quote's text**, as `pdftotext -layout` gives it or as copied from the PDF.

5.1.3. **Practice quotes**: made-up quotes built into the page (section 16).

5.1.4. **Later:** quotes fetched from SFX Ray's order system, once its connection is agreed.

5.2. **One quote is one order.** Taking in the same quote number twice is refused, unless a person chooses *Take in again as revision*. The revision replaces the jobs that have not yet started and holds the rest for a decision.

5.3. **Header fields read:**

| Field | How it is found | Kept for |
|---|---|---|
| Quote number | `QU-` and digits | every station (on the job ticket) |
| Date | the line under *Date* | Order Processing |
| Reference (PO) | the line under *Reference* | Order Processing, Shipping |
| Customer and delivery block | left column, above the item table | Order Processing, Shipping only |
| Customer VAT number | *VAT Number:* in that block | Shipping only |
| Currency | *Amount GBP* or *Amount EUR* in the table heading | Order Processing only |
| Site line | a line with no quantity above the first item (for example a hospital's name) | Order Processing, Shipping |

5.4. **Item lines.** The item table is read by its columns, found from the heading *Item · Description · Quantity · Unit Price · VAT · Amount*:

5.4.1. A line with a quantity and a unit price **starts an item**.

5.4.2. The **code** is in the *Item* column. When the column is too narrow, the code continues on the next line (for example `RG-52-BK-` and `75SS`). When the *Item* column is empty, the first word of the description is the code if it looks like one (capitals, digits, dashes and dots, with no spaces), and the next line is the product name.

5.4.3. Lines of the form `Key: Value` are **fields**. A line without a colon **continues** the field above it.

5.4.4. Words in the VAT column (*Zero Rated*, *EC Goods*, *Income*) and the repeated page headings and footers are ignored.

5.4.5. Prices and amounts are kept at Order Processing only.

5.5. **Checked against all 50 of SFX Ray's last quotes.** The parser must read every one of the 50 quotes supplied on 8 December 2026 without losing a field. Section 17.2 sets this as a test, run locally; the quotes themselves are never placed in a repository.

## 6. Splitting an order into jobs

6.1. The rules are applied in this order. The first rule that matches decides.

| # | Item | Becomes |
|---|---|---|
| 1 | **Add-on** to the item above it: `TC-MAG` (magnetic closure), `TC-EMB` (embroidery), `ALTERATION`, or any code the add-on list names | It is merged into the job above it: its fields are added, and it may add a station (for example `TC-EMB` adds Embroidery). If there is no job above it, it becomes a job of its own (rule 4). |
| 2 | **Name badge** (`VNB`) | A job: Embroidery → Sewing → QA |
| 3 | **Glasses** (`RG-…`, or *Radiation Glasses* in the name) | A job: QA only. The item is bought in and checked. |
| 4 | **Repair or alteration** (`RAR1`, or an `ALTERATION` standing alone) | One job per line. The route depends on *Work Required* (section 7.3). The goods come **in from the customer**: the job waits at Order Processing until it is marked *Goods received*. |
| 5 | **Garment** (it has any of *Barrier Material*, *Lead*, *Lead Equivalency*, *Size*, *Outer Fabric*) | A job: Cutting → (Embroidery, if it has embroidery text) → Sewing → QA |
| 6 | Anything else | A job **on hold**: *Unknown item: choose its route.* |

![Figure 2 · One quote, one order: split into jobs, each with its route](img/fig2-split.svg)

6.2. **Quantity.** An item with quantity *n* becomes *n* jobs, numbered 1/n … n/n, because each piece is made separately. A repair line with quantity *n* and no work described is one job on hold.

6.3. **Sets.** All jobs of one order form one set unless a person splits it (for example six re-covered sets for six wearers can leave as they pass, if SFX wishes; by default they leave together).

6.4. Every job carries a **ticket**: quote number, line number, piece (A, B, C … within the order), set, and its route.

## 7. Routes

7.1. A route lists stations and pools in line order and ends at **Quality assurance**. **Shipping** works on whole orders, not jobs (section 10.8).

7.2. **Embroidery** is on a route only when the job has *Embroidery Text*, or an add-on that brings it.

7.3. **Repairs:** if *Work Required* asks for new fabric (it contains *recover*, *re-cover*, *new outer*, *replace … cover* or *replace … fabric*), the route is Cutting → Sewing → QA; otherwise it is Sewing → QA. A person can always change it.

7.4. A person at Order Processing can tick or untick stations on any job's route before it is released. The route must still follow line order (4.4).

## 8. Holds and checks

8.1. A job is held, with the reason shown, when:

8.1.1. it has *Embroidery Text* but no *Embroidery Position* or no *Embroidery Colour*;

8.1.2. it is an apron, vest, kilt, coat or skirt with no *Size*;

8.1.3. it is a repair with no *Work Required*;

8.1.4. its item is unknown (rule 6);

8.1.5. its route names a station not in the diagram (4.5);

8.1.6. the goods for a repair have not yet arrived (rule 4).

8.2. **Releasing:** a person fills in or confirms what is missing, then presses **Release**. In automatic mode, jobs with no hold are released at once; held jobs wait for a person in either mode.

8.3. Notes for the line, such as *Other Customer Instruction*, are never a reason to hold. They are shown in amber at every station that receives them.

## 9. What each station receives

9.1. Each station sees the job ticket and **only its own fields**. Prices, currency and the customer's details stay at Order Processing; delivery details go to Shipping alone.

| Field | Cutting | Embroidery | Sewing | QA | Shipping |
|---|:-:|:-:|:-:|:-:|:-:|
| Code, product name | ✓ | ✓ | ✓ | ✓ | ✓ (packing list) |
| Barrier Material, Lead, Lead Equivalency | ✓ | | | ✓ | |
| Size (every kind), Length | ✓ | | ✓ | ✓ | |
| Outer Fabric, Inner Fabric | ✓ | ✓ (colour of the ground) | ✓ | ✓ | |
| Apron Type, Apron Colour, Apron Lining (repairs) | ✓ | | ✓ | ✓ | |
| Pocket | ✓ | | ✓ | ✓ | |
| Embroidery Text, Position, Colour | | ✓ | | ✓ | |
| Binding, Buckle, Closure, Belt Option | | | ✓ | ✓ | |
| Item Closure / Customisation | | | ✓ | ✓ | |
| Thyroid Collar Type, Thyroid Collar Attachment | ✓ | | ✓ | ✓ | |
| Work Required, alteration | ✓ (if on route) | | ✓ | ✓ | |
| Other Customer Instruction, Customer description | ✓ | ✓ | ✓ | ✓ | |
| Prescription (glasses) | | | | ✓ | |
| ITC numbers (existing) | ✓ | | ✓ | ✓ | ✓ |
| Quote number, reference | ticket | ticket | ticket | ticket | ✓ |
| Delivery name and address, VAT number, site line | | | | | ✓ |

9.2. A field not in this table goes to Sewing and QA, and is flagged at Order Processing as *new field*, so the table can be extended.

9.3. Each station also receives the **history** of the job so far: which station and workstation did each step, who, and when it started and finished.

## 10. Dispatch and queues

10.1. **First station only.** On release, a job is put into the queue of the first station (or pool) on its route, and nowhere else.

10.2. **Every queue is FIFO: first in, first served.** A job joins the **tail** of the queue when it arrives, and only the job at the **head** can be taken. Nothing jumps the queue: there is no priority, and no choosing from the list. Orders are therefore taken in, and released, in the order they are to be made.

10.3. **Taking a job.** A worker presses **Take next**, and the job at the head of the queue becomes *working* at that workstation, under that worker. In a pool the first free workstation takes the head of the pool's one queue.

10.4. **Done and passed on.** When a worker presses **Done**, the job goes to the queue of the next station on its route. Stations in the diagram that are not on the route are passed through at once and recorded as *passed through*.

10.5. **Problem.** A worker can press **Problem** with a note. The job stops where it is and Order Processing and the manager see it at once.

10.6. **Quality assurance and the join.** QA checks each job as it arrives and either **Passes** it or **Sends it back** to an earlier station on its route, with a note (for example, back to Embroidery for a misspelling). A job sent back joins the **tail** of that station's queue, like any arrival. The order's line in QA shows how many of its jobs have arrived, for example *2 of 3*.

10.7. When **every** job of the order has passed QA, the **order** goes to Shipping's queue as one unit.

10.8. **Shipping** sees the order: the delivery details, the reference, the packing list (item, piece, quantity, ITC numbers; no prices), and the export note when the order leaves the UK (*Zero rated*, the customer's VAT number). **Shipped** closes the order.

10.9. **Cancel.** Order Processing can cancel an order or a job. A queued job is taken out of its queue; a job already in work is stopped where it is, and the station is told. Cancelling is the only way a job leaves a queue other than at its head.

## 11. States

11.1. **Job:** `held` → `queued` (at a station or pool) → `working` → `queued` at the next … → `passed` (QA) → `shipped` (with its order). From any state: `problem`, `cancelled`. From `working` at QA: `sent-back` → `queued` at an earlier station.

11.2. **Order:** `taken-in` → `in-line` (some job released) → `at-shipping` (all jobs passed) → `shipped` → `closed`. Also `cancelled`.

![Figure 6 · The states of a job](img/fig6-job-states.svg)

![Figure 7 · The states of an order](img/fig7-order-states.svg)

11.3. Every change of state is an **event** with its time, station, workstation, worker and note. The events are the record (13.4); the state is what they add up to.

## 12. The Order Processing Terminal page

12.1. **Address:** `order/` in the terminal repository (GitHub Pages), with the same top bar as every Terminal page: CCN logo on the left; Install, Update and the language pulldown (English, Polski) on the right.

12.2. **Sign in** with one's key (role *orders*). After that, a session token is used, as on the other pages.

12.3. **Take in:** *Open PDF*, *Paste text*, or *Practice quotes*. A PDF with several quotes lists them, each with its number, date and item count; staff choose one, or *Take in all*.

12.4. **Review** (one order at a time): the header on the left, and on the right its jobs as cards. Each card shows the piece letter, item, route as tick boxes in line order, the fields grouped by station, and any hold in red with the field to fill. The buttons are **Release** (per job), **Release all ready**, **Mark goods received** (repairs) and **Cancel**. Jobs are released in the order of the quote's lines, and orders in the order they were taken in. A switch, *Automatic*, releases ready jobs as soon as they are taken in.

12.5. **Line view:** the Factory layout diagram itself, live. Each box shows its queue and the jobs in work (for example *Embroidery · 3 waiting · 1 working*). Each arrow shows how many jobs passed it today. Clicking a box lists its jobs; clicking a job shows its ticket and history. The view refreshes every 15 seconds from the service.

12.6. **Orders list:** every open order with its state, how many jobs are where, and its age; filters for held and at Shipping.

12.7. **Practice** (test mode only): the line view gains *Take next* (always the head of the queue) and *Done* on each box, so one person can play every station and watch an order go through. The practice line is a separate line (`sfx-practice`), so it never mixes with real work.

## 13. The queue structure in the Wolfram Cloud

13.1. **Why in the cloud.** Every Terminal page, at every station, must see the same line. The **interim state of the whole diagram** is therefore kept in the Wolfram Cloud (account ccn2): every order, every job, and every station's queue. The browser keeps only what is on screen, so a page reloaded or a tablet replaced loses nothing.

13.2. **How the kernels keep it.** Each call to an APIFunction runs in a fresh kernel, which keeps no memory from one call to the next. The state lives in **cloud objects**. Each kernel function reads the objects it needs, changes them, writes them back, and returns the result. The functions themselves are **CloudSaved** kernel functions (13.5). Each one that a page calls is deployed as **its own APIFunction** (13.6).

![Figure 3 · Pages, APIFunctions, kernel functions and cloud objects](img/fig3-architecture.svg)

13.3. **The queue structure.** There is one queue per station or pool of the diagram, and each queue is its own cloud object, under `$terminalRoot` → `line/<line>/queue/<station>`:

```
<|
  "line"     -> "sfx-ray",
  "station"  -> "Sewing",              (a station, or a pool such as Sewing 1–4)
  "members"  -> {"Sewing 1", "Sewing 2", "Sewing 3", "Sewing 4"},
  "seq"      -> 41,                    (the last number given out; it only grows)
  "items"    -> {                      (FIFO: the head is the first item)
     <|"job" -> "QU-900102-B", "n" -> 39, "in" -> "2026-12-08T09:14:03Z", "from" -> "Embroidery"|>,
     <|"job" -> "QU-900101-A", "n" -> 40, "in" -> "2026-12-08T09:20:47Z", "from" -> "Embroidery"|>,
     <|"job" -> "QU-900103-A", "n" -> 41, "in" -> "2026-12-08T09:31:10Z", "from" -> "Cutting area"|>
  },
  "version"  -> 118,
  "updated"  -> "2026-12-08T09:31:10Z"
|>
```

13.3.1. **FIFO: first in, first served.** A job is added only at the **tail**, with the next number `n` and the service's time `in`. Only the **head**, the item with the smallest `n`, can be taken. A job sent back by QA is added at the tail again, with a new number.

13.3.2. The only other way out of a queue is **cancel** (10.9).

![Figure 4 · A FIFO queue: enqueue at the tail, dequeue at the head](img/fig4-fifo.svg)

13.4. **The other cloud objects:**

| Object | Holds | Written by |
|---|---|---|
| `line/<line>/layout` | the diagram: stations, arrows, pools, line order; version | `lineLayoutSave` |
| `line/<line>/queue/<station>` | the station's or pool's FIFO queue (13.3) | the queue functions only |
| `line/<line>/job/<quote>-<piece>` | one job: ticket, route, fields, state, where it is, workstation, worker, claim, history | the job functions |
| `line/<line>/order/<quote>` | the order: header, Shipping details, its jobs, state | the order functions |
| `line/<line>/state` | the snapshot of the whole diagram: per station, the queue length, head and jobs in work; per arrow, today's count; version and time | `lineStateRebuild`, after every change |
| `log/<date>/…` | every event, as a click record the Journal already reads | every function |

13.5. **Kernel functions, CloudSaved.** These are all in `ff_terminal.nb`, lined up in its one Input cell, with names beginning in lower case. `ffTerminalSave[]` CloudSaves each one to `AI/freeform/ff/terminal/<function>`, and the whole set to the bundle `ffTerminal`:

| Group | Function | Does |
|---|---|---|
| Queue | `queueNew[line, station, members]` | makes an empty queue for a station or pool |
| | `queueEnqueue[line, station, job, from]` | adds the job at the tail, with the next `n` and the time |
| | `queueDequeue[line, station, workstation, worker]` | takes the head, claims its job, and returns it (or `Missing["Empty"]`) |
| | `queuePeek[line, station]` | the head, without taking it |
| | `queueList[line, station]` | every item, in FIFO order |
| | `queueLength[line, station]` | how many are waiting |
| | `queueRemove[line, station, job]` | takes a job out (cancel only) |
| | `queueRepair[line, station]` | rebuilds the queue from the job objects (13.7) |
| Line | `lineLayoutSave[line, layout]` | saves the diagram, and makes a queue for each station or pool |
| | `lineState[line, sinceVersion]` | the snapshot, or `<|"unchanged" -> True|>` |
| | `lineStateRebuild[line]` | recomputes the snapshot from the queues and jobs |
| Order | `orderIntake[line, order, jobs]` | stores the order and its jobs, with routes and holds |
| | `orderRelease[line, quote, pieces]` | enqueues each ready job at its first station, in the order of the quote's lines |
| | `orderUpdate[line, quote, changes]` | fields, routes, goods received |
| | `orderCancel[line, quote, pieces]` | cancels; takes queued jobs out with `queueRemove` |
| | `orderShipped[line, quote]` | closes the order |
| | `orderList[line]`, `orderGet[line, quote]` | the orders, and one order with its jobs, for Order Processing |
| Job | `jobDone[line, job, workstation, worker, note]` | finishes the step and enqueues the job at its next station (with pass-throughs) |
| | `jobProblem[line, job, note]` | stops the job where it is |
| | `qaPass[line, job]` | passes the job; when the order's last job passes, enqueues the **order** at Shipping |
| | `qaSendBack[line, job, station, note]` | enqueues the job again at an earlier station, at the tail |
| Release | `ffTerminalSave[]` | CloudSaves every function and the bundle |
| | `terminalQueueDeploy[]` | deploys each APIFunction (13.6) |

13.6. **One APIFunction for each.** `terminalQueueDeploy[]` deploys each function a page calls as its own APIFunction, at `https://www.wolframcloud.com/obj/ccn2/Terminal/api/<function>`. Each APIFunction:

13.6.1. takes one parameter, `payload_b64`: the base64 of the UTF-8 JSON request, which is the same wire as `TerminalKernel` today;

13.6.2. checks the session token and the role (orders, worker, manager), then calls the CloudSaved function from the bundle;

13.6.3. writes the event to the log;

13.6.4. returns `{"reply_b64": …}`.

Deployed (20): `queueEnqueue`, `queueDequeue`, `queuePeek`, `queueList`, `queueLength`, `queueRemove`, `queueRepair`, `lineLayoutSave`, `lineState`, `orderIntake`, `orderRelease`, `orderUpdate`, `orderCancel`, `orderShipped`, `orderList`, `orderGet`, `jobDone`, `jobProblem`, `qaPass`, `qaSendBack`. `lineLayoutSave` receives the diagram together with its line definition (stations, pools, line order), which the page works out from the diagram and the service checks. Redeploying with the same names keeps the addresses. The existing `TerminalKernel` (sign-in, ticks, messages, Emergency, Journal) is unchanged.

13.7. **Two people at once.** The Wolfram Cloud has no lock that two calls can share safely, so the design keeps a clash rare, harmless and visible:

13.7.1. **The job objects are the truth; the queue is the order.** A job's own object says whether it is queued, where, and with which number `n`. The queue object lists the order of service. `queueRepair` rebuilds the queue from the jobs queued at that station, sorted by `n`. It runs whenever a queue and its jobs disagree, so an entry lost to two writes at once returns to its first-in place.

13.7.2. **Dequeue claims the job.** `queueDequeue` writes a claim on the head job (workstation, worker, a random claim ID) and reads it back. If two sewers press *Take next* at the same moment, the one whose claim was overwritten is told *Taken by Sewing 2* and gets the next head. No job is ever handed to two people.

13.7.3. **Numbers only grow.** `n` comes from the queue's `seq`. If two enqueues give out the same number, the job released earlier keeps it and the other gets the next. Each case is logged so the Journal can show it.

13.7.4. The snapshot `state` is only a convenience, with a version. `lineStateRebuild` recomputes it from the queues and jobs.

![Figure 5 · Take next: dequeue, claim and read back](img/fig5-dequeue.svg)

13.8. **Polling.** Station pages call `queueList` (for their own station) every 15 seconds and at once after each of their own actions. The line view calls `lineState` with the version it has, so an unchanged line costs a short reply.

13.9. **Release rules.** These are the same as for every Wolfram release (`common/wolfram-cloud-build-process.md`):

13.9.1. no `.wl` files, and one Input cell;

13.9.2. names begin in lower case;

13.9.3. no `*)` outside comments;

13.9.4. tests in `tests/TerminalTests.nb`, run with every cloud write blocked;

13.9.5. **nothing written to the Wolfram Cloud without the owner.** The owner releases (mode = ccn2): open `ff_terminal.nb` fresh, evaluate, quit. Then, in a new notebook closed without saving: `CloudGet[".../ffTerminal"]; terminalQueueDeploy[]`;

13.9.6. **no cloud object is ever deleted by Claude.** Closed orders stay until the owner decides on their keeping (15.4).

## 14. Changes to the station Terminals

14.1. The **Job** pulldown of a station Terminal becomes its **queue**, shown in FIFO order with the head marked. Only *Take next*, which takes the head, can start a job.

14.2. The **job specifics** shown are the station's fields (section 9) and the job's history; the **sub-tasks** are the station's own steps for that kind of item, written in Job Authoring as today.

14.3. **Signing out** after the last sub-task calls `jobDone` and passes the job on, in place of recording the job as done on its own. The one-job-per-session rule stays.

14.4. **Quality assurance** gains *Pass* and *Send back*; **Shipping** works on orders and gains *Shipped*.

14.5. Each Terminal page names its station at install (already done) and that name must match a box of the diagram.

## 15. Privacy and security

15.1. **The quote PDF is never uploaded.** It is read in the browser, and only the order and its jobs are sent to the service.

15.2. **Customer data:** the customer's name, delivery address and VAT number are stored only on the **order**, are returned only to Order Processing and Shipping, and never appear on a job, a station page or in the Journal. Wearers' names written in the work notes (for example in *Work Required*) stay with that job, since the workers need them to keep sets apart.

15.3. **Prices and currency** stay at Order Processing.

15.4. **Keeping:** SFX Ray, as the employer and data controller, decides how long closed orders are kept, and tells its staff what is recorded (as agreed for the Journal on 24 November 2026). CCN keeps them in its ccn2 account for SFX until then; only the owner deletes.

15.5. **Keys:** one key per person with roles, including the new role *orders*; salted SHA-256 hashes in the service; session tokens after sign-in (see `SECURITY.md`). Real quotes, customers' details, keys and passwords are never placed in a repository, a record or a chat.

## 16. Test mode and practice runs

16.1. **Test mode** (`?test=1`, as on the other pages) keeps the whole line in the browser, behind the same calls as the service's APIFunctions (13.6), so the page works the same with or without it. The test store follows the same rules: the same queue structure, FIFO, one record per job, events logged.

16.2. **Practice quotes:** at least three, with the shapes of real ones and **made-up** customers, addresses, VAT numbers, wearers and ITC numbers:

16.2.1. a vest and kilt with embroidery and an armhole alteration (one job, every station);

16.2.2. a frontal apron, a capstyle collar with magnetic closure and embroidery, and a name badge (three jobs meeting at QA; the badge's embroidery position and colour are missing, so it is held);

16.2.3. six sets re-covered in new colours (six repair jobs, goods received first, no embroidery).

More are added as SFX asks; glasses and an unknown item are included for the hold and the short route.

![Figure 8 · Practice quote B through the line: three jobs, one held, joined at QA](img/fig8-practice-b.svg)

16.3. **Practice on the real line:** the `sfx-practice` line on the service lets SFX staff run the practice quotes on their real station tablets, kept apart from real work.

## 17. Tests

17.1. **Parser:** every practice quote is read exactly (header, items, fields, continuations, split codes).

17.2. **The 50 quotes** of 8 December 2026 are read without error and without a lost field. This is checked locally against the PDFs on the owner's drive (`Noor-worx/Terminal`), and the result is a count only (quotes read, items, fields, jobs, holds). No quote text is written to the repository or the test output.

17.3. **Rules:** splitting, add-on merging, quantity, routes, holds and the station data table, one case each.

17.4. **Queue:** FIFO order kept through enqueue, dequeue, send back and cancel; dequeue from an empty queue; `queueRepair` returns a lost entry to its first-in place; two dequeues at once never hand out the same job.

17.5. **Line, in test mode, with Playwright:** take in the three practice quotes, release, run every job through every station (pool claim, pass-through, send back, QA join), ship, and check each state and the line view's counts at each step. Two pages claiming the same sewing job at once: exactly one wins.

17.6. **Service:** every queue, line, order and job function in `tests/TerminalTests.nb`, cloud writes blocked, called both directly and through its APIFunction; then, after the owner's release, the same run as 17.5 against the `sfx-practice` line.

17.7. **Languages:** the page in Polish shows no untranslated label.

## 18. Plan

18.1. **Step 1:** the Order Processing page in test mode: intake (PDF, paste, practice), split, routes, holds, review, release, line view with practice buttons. Tests 17.1 to 17.5 and 17.7.

18.2. **Step 2:** the queue structure and its functions (section 13) in `ff_terminal.nb`, each CloudSaved and each with its APIFunction, with tests 17.4 and 17.6. The owner releases (`ffTerminalSave[]`) and deploys (`terminalQueueDeploy[]`).

18.3. **Step 3:** the station Terminals read their queues (section 14); the builder saves the layout to the service; the Journal shows the line.

18.4. **Step 4:** practice runs with SFX staff on the `sfx-practice` line; then the real line.

## 19. To confirm with SFX Ray

19.1. Is embroidery done on the cut panel before sewing, for name badges and collars too?

19.2. Do re-covers and repairs go through Cutting when new fabric is needed, as in 7.3?

19.3. The sewers share one FIFO queue, and each takes its head when free (10.3). Does that suit SFX, or should each sewer have a queue of their own? In that case the diagram decides it (4.3).

19.4. May Quality assurance send a job back to an earlier station (10.6)?

19.5. Should an order's jobs always leave together, or may some sets leave as they pass (6.3)?

19.6. Who works at Order Processing, and should it start in automatic mode or with a person releasing every order?

19.7. How long are closed orders to be kept (15.4)?

## 20. Built (8 December 2026)

20.1. **Step 1, the page:** `order/index.html` and `order/core.js`, in test mode (`?test=1`, key 123) and live. The reader reads all 50 of SFX Ray's quotes of 8 December, from the PDFs and from text alike, with the same result: 50 quotes, 163 items, 1,261 fields, 517 jobs, no warning. Tests: `tests/order_core.js` (the reader, the rules and the queue) and `tests/order.py` (the four practice quotes through every station in the browser, the PDF read in the page, Polish).

20.2. **Step 2, the service:** the queue structure and its 60 functions in `ff_terminal.nb`, 20 of them with an APIFunction each, deployed by `terminalQueueDeploy[]`; `tests/OrderProcessingTests.nb`, 25/25, with every cloud write blocked. **Not released:** the owner releases and deploys (section 13.9).

20.3. **Step 3** (the station Terminals read their queues) and **step 4** (practice runs with SFX) follow.

---
© Computational Classnotes · CC BY-NC-SA 4.0
