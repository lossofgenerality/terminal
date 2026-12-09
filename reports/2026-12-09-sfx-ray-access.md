<div class="ccnmark"><img src="../icons-ccn/ccn-192.png" alt="CCN"><div class="ccnname"><span class="c1">Computational</span> <span class="c2">Classnotes</span></div></div>

# SFX Ray: access to the Terminal pages

## How the keys are organised, and their limits

*Report · 9 December 2026, 04:30 UTC · AI System Programming Laboratory, Computational Classnotes*\
*For: the owner and Mr Wayne (CCN). No key appears in this report.*

## 1. Summary

1.1. Since 9 December 2026, four SFX Ray pages on the public Terminal site open only with a key held by an authorised person: the SFX Ray welcome page, the Line simulator, Order Processing and the Journal.

1.2. Four people hold such a key: the owner, two SFX Ray managers and one CCN administrator. SFX Ray's employees do not hold one, and none of them needs one for these pages.

1.3. Any one of the keys opens every one of the four pages. After a person opens one page, the other pages open on that browser without the key being typed again, until someone presses **Lock this device**.

1.4. Each key opens the pages now. It will also open the apps' own functions (the Wolfram service) once the owner releases the new service version and registers the four people (section 8).

1.5. One important limitation needs a decision from the owner: the readable sources of these pages are visible in the public GitHub repository (section 10.1). They contain program code and made-up data only, no customer data.

## 2. Scope

2.1. Locked pages (public addresses):

| Page | Address |
|---|---|
| SFX Ray welcome page | https://lossofgenerality.github.io/terminal/welcome/sfx-ray/ |
| Line simulator | https://lossofgenerality.github.io/terminal/order/simulator.html |
| Order Processing | https://lossofgenerality.github.io/terminal/order/ |
| Journal | https://lossofgenerality.github.io/terminal/journal/ |

2.2. Not locked, because they were not part of the request: the Terminal builder, the authoring page, the demonstration pages, the SFX Ray manual and the Apron Builder. Any of these can be added to the same lock with a single command (section 6.4).

2.3. **Pages with their own sign-in** (addendum, 04:45 UTC). The demonstration station (`/demo/`) and the authoring page in test mode (`/author/?mock=1`) now accept any key on the ring at their own sign-in, as well as their public test key. The check runs in the browser against the same sealed copies (`lock_org.py admit`). Where a page signs in through the Wolfram service, as the authoring page and the Journal's service view (`/journal/?source=service`) do, the service decides. The keys are accepted there only once the service release in section 8.4 is done.

## 3. Who holds a key

| Holder | Kind of key | Role in the service (section 8) |
|---|---|---|
| The owner (CCN) | `CCN-…` | superadmin |
| SFX Ray manager 1 | `SFX-…` | admin |
| SFX Ray manager 2 | `SFX-…` | admin |
| CCN administrator (Mr Wayne) | `CCN-…` | admin |

3.1. Names and email addresses are recorded only in the owner's private keys file (section 7.1) and, as names alone, in the private key ring (section 7.2). They are not in this public report.

3.2. **Distribution.** Claude generated the keys and wrote them only to the owner's private keys file. The owner gives each person their own key, in person or by a private message to that person alone. No key has been sent by email, and none is in any repository, record or chat.

3.3. **Key format.** Each key has the form `XXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`: 25 characters drawn at random from an alphabet of 32, which leaves out 0, O, 1 and I to avoid misreading. That gives 125 random bits. When a key is typed, spaces and quotation marks are ignored. Letters must be typed as capitals.

## 4. How the lock works

4.1. **One page key.** A single random 256-bit page key encrypts the whole of each locked page with AES-256-GCM. A published page holds only the lock screen and the encrypted page. It holds no key and no name, and none of the page in readable form.

4.2. **A sealed copy for each person.** The page key is stored once for each person, sealed with a key derived from that person's own key: PBKDF2-SHA-256, 600 000 rounds, one random salt for the ring. These sealed copies (the *key ring*) go into every locked page without names.

4.3. **Opening a page.** The browser derives the sealing key from the typed key and tries each sealed copy. If one opens, it recovers the page key, decrypts the page, and runs the page's scripts in their original order. A wrong key opens nothing, and the page says so.

4.4. **One opening per browser.** After a successful opening, the browser keeps the page key in its own local storage, under the name `ccn-org-key:sfx-ray`. Every other SFX Ray page then opens in that browser without typing. Nothing is sent to any server: the lock works entirely in the browser and also works offline.

4.5. **Languages and appearance.** The lock screen follows the page's language setting (English or Polish) and its light or dark setting.

## 5. Signing out, and devices

5.1. Every unlocked page shows an orange **🔒 Lock this device** button at the bottom left. Pressing it deletes the stored page key from that browser and reloads the page, so all four SFX Ray pages are locked again in that browser.

5.2. **Per device and per browser.** No server keeps track of who is signed in. Each browser keeps its own copy of the page key. Locking a laptop therefore does not lock the same person's phone, and locking Chrome does not lock Safari on the same computer. Each browser has to be locked on its own. Clearing a browser's data for the site has the same effect as the button.

5.3. **Locking every device at once.** This takes a rotation (section 6.3). Once it is done, every stored copy on every device stops working.

## 6. Managing people

6.1. **Adding a person.** Any key on the ring can authorise adding a new person: `lock_org.py add "Name"`. The four pages are then locked again so that they carry the new sealed copy. Existing keys and already-opened browsers are not affected. Mr Wayne was added this way, at 04:16 UTC.

6.2. **Removing a person.** `lock_org.py remove "Name"` takes the person's sealed copy off the ring. This alone is not enough, because a browser where that person already opened a page still holds the page key.

6.3. **Rotation**, which is required after anyone leaves or a device is lost: `rotate` makes a new page key, the remaining people are added again, and the four pages are locked again. Every person keeps their own key and types it once more on each device. The old page key opens nothing.

6.4. **Locking another page:** `lock_org.py lock <readable page> <public page> "<App name>"`.

6.5. All of these commands run only on the owner's side. Each needs an existing key, given through the environment and never on the command line or in a file.

## 7. Where things are kept

| Item | Place | Visibility |
|---|---|---|
| The keys, with names, emails, roles and the service commands | `/Volumes/Noor-worx/Terminal/_private/` on the owner's drive | Owner only (file readable by its owner only); not in any repository |
| Key ring: sealed copies with names | `keys/sfx-ray.ring.json` in the repository `ccn-sfx-ray` | Private repository |
| Lock tool and its test | `tools/lock_org.py`, `tools/test_lock_org.py` in `ccn-sfx-ray` | Private repository |
| Locked pages | `journal/`, `order/`, `welcome/sfx-ray/` in the repository `terminal` | Public; encrypted |
| Readable sources of those pages | `_src/` in the repository `terminal` | **Public on GitHub** (section 10.1); not served by GitHub Pages |
| Readable source of the welcome page | `welcome/source.html` in `ccn-sfx-ray` | Private repository |

7.1. The private keys file should stay offline. Once every person has received their key, it may be deleted.

## 8. Inside the apps: the Wolfram service

8.1. The apps' own functions, such as the live Journal, Order Processing's queues and the station Terminals, check each person through the Terminal service (Wolfram Cloud, account ccn2). The rule is that one key per person opens everything that person is allowed.

8.2. The service now has two further roles:\
8.2.1. **admin**, for management and CCN administrators, which passes every role check (station, authoring, Journal, orders);\
8.2.2. **superadmin**, for the owner.

8.3. Tests with every cloud write blocked: OrderProcessingTests 29/29 and TerminalTests 79/79.

8.4. **Not yet in use.** Under the standing rule, only the owner writes to the cloud. The owner releases `ff_terminal` and then registers the four people with the `terminalAddPerson` commands written in the private keys file. Until then, the keys open the pages but not the service functions behind them.

## 9. Tests performed

9.1. The lock tool's own test suite, run with throwaway keys: 15 of 15 passed.

9.2. The published pages, tested with the real keys on a local copy of the site:\
9.2.1. each manager key, the owner's key and Mr Wayne's key opened all four pages;\
9.2.2. after one opening, the other three pages opened without typing;\
9.2.3. a wrong key was refused;\
9.2.4. Lock this device locked all four pages again;\
9.2.5. the simulator, Journal and Order Processing worked after opening, with no page errors;\
9.2.6. the lock screen appeared correctly in Polish.

9.3. Every locked page was searched for each key and each name. None was found.

9.4. The functional tests of Order Processing, its core and the simulator-to-Journal link were run against the readable sources. All passed.

## 10. Limitations and risks

10.1. **The readable sources are public on GitHub.** The `terminal` repository is public. GitHub Pages does not serve the `_src/` folder, but anyone can read that folder on github.com, along with earlier readable versions in the repository's history (including one readable version of the welcome page, from 8 December 2026). The lock therefore protects the published site, not the program code.\
10.1.1. These files contain program code and made-up practice data only. They hold no customer names, quotes, VAT numbers or keys.\
10.1.2. **Options for the owner:** (a) accept this, since the Terminal is CCN's own product code; or (b) move `_src/` into a private repository and lock the pages from there. Option (b) does not remove the earlier versions from the public history; removing them would mean rewriting that history, which needs the owner's explicit decision.

10.2. **An unlocked browser is open to whoever uses it.** On shared or unattended computers, people must press Lock this device. The page key does not expire on its own.

10.3. **No central record of access.** Because the lock works in the browser, there is no server log of who opened what, and no server-side limit on guessing. With 125 random bits per key, guessing is not feasible, even offline. The 600 000 rounds would matter only for a short, human-chosen key, and the tool refuses keys shorter than 12 characters.

10.4. **Removing a person needs a rotation** (section 6.3), not just removal from the ring.

10.5. **Keys must be typed in capitals.** A lower-case key is currently refused. This can be relaxed without changing any existing key, if the owner wishes.

10.6. **The service is not yet released** (section 8.4).

10.7. **Earlier work is still under review.** The planned stronger storage of keys inside the service (a salt per person, a slow key-derivation function, a minimum length) is awaiting the owner's decision.

## 11. Next steps

11.1. The owner gives each person their key privately. Mr Wayne obtains his key from the owner directly.

11.2. The owner decides on section 10.1.

11.3. The owner releases `ff_terminal` and registers the four people (section 8.4).

11.4. Mr Wayne's review of this arrangement is invited, in particular sections 4, 6 and 10.

<p class="foot">© Computational Classnotes · CC BY-NC-SA 4.0</p>
