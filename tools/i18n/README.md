<img src="../../icons-ccn/ccn-192.png" alt="Computational Classnotes" width="64">

# Languages of the Terminal pages

1. Every Terminal page has a **language pulldown** in its top bar, beside Install and Update: **English** (the default) and **Polski**. The choice is kept in the browser (`localStorage` key `ccn-lang`) and holds for every CCN page on the same site.
2. **What is translated:** every label, button, message and help text, including those that appear later (after sign-in, in dialogs, in messages with names and numbers). **What is not:** standard technical names (CCN, CCN Terminal, CCN Camera, SFX Ray, Wolfram Cloud, JSON, CSV, PDF, ZIP, SHA-256 and the like), and the content people write: job names, sub-tasks, instructions, workers' and tables' names, messages.
3. **Files:**
   3.1. `engine.js`: the switcher. It translates text, `placeholder`, `title`, `aria-label` and `alt`, watches the page for new text, and restores English in place when English is chosen again.
   3.2. `pl_common.py` (exact texts), `pl_more.py` (texts with names and numbers, as patterns with Polish plural forms; day and month names next to numbers), `pl_manual.py` (the manual and the welcome page, sentence by sentence).
   3.3. `build_i18n.py`: writes the dictionary and the switcher into a page, between `<!-- ccn-i18n:start -->` and `<!-- ccn-i18n:end -->`.
4. **After changing a page's English text, or the dictionaries:**
   ```
   python3 tools/i18n/build_i18n.py index.html ui author/index.html ui _src/journal/index.html ui terminal-template.html ui manual/sfx-ray/index.html manual _src/order/index.html ui _src/order/simulator.html ui
   (the readable Journal, Order Processing and simulator are in _src/; lock them again afterwards with ccn-sfx-ray/tools/lock_org.py)
   ```
   then rebuild `demo/` and `live/` from the template. The welcome page's source (GitHub ccn-sfx-ray, `welcome/source.html`) takes the block in its `<head>` (kind `welcome`), and is then locked again with `tools/lock_welcome.py`.
5. **A new English text with no Polish** simply stays in English; add it to the dictionaries and rebuild.

---
© Computational Classnotes · CC BY-NC-SA 4.0
