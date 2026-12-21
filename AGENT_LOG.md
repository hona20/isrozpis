# AGENT_LOG — isrozpis
_Created: 2026-12-20_

## Stav
_Aktualizováno: 2026-12-21T02:16:05+01:00 (Gemini Execution)_

**Kde to stojí:** **`isrozpis.cz`** ([`https://isrozpis.pages.dev/`](https://isrozpis.pages.dev/)) běží v produkci s novým světlým glassmorphism úvodem, obnovenou 6-řádkovou mřížkou rozvrhu, kurátorovanými ikonkami a tematickými logy, opt-in Oblíbeností seminářů na D1 a kontaktním e-mailem **`jan.zubik@isrozpis.cz`** (`isrozpis-email-forward` → Seznam + Gmail, Brevo doména/odesílatel aktivní). Testovací 100 Kč platba na Fio účtu je vyřazena přes `FIO_EXCLUDE_TX_IDS` se zachováním SHA-256 odemknutí v `BONUS_UNLOCK_KEY_HASHES`.
**Platná rozhodnutí:**
- D-001: Samostatné čisté repo `C:\Users\zubik\Desktop\isrozpis` → GitHub `hona20/isrozpis` (`main`).
- D-002: Úvodní stránka na `/` + interaktivní plánovač na `/planovac/` (rozšíření otevírá `/planovac/#import=...`).
- D-003: Chrome rozšíření v2.0.0 je 100 % lokální a neobfuskované. Z UČO lokálně v `content.js` počítá jen jednosměrný SHA-256 klíč (`isrozpis-pink-key:`); surové UČO nikdy neopouští `content.js`.
- D-004: Tampon Counter na samostatném Fio účtu `2803688362/2010` se obnovuje striktně 1× za 30 min; `POST /api/verify-donation` přijímá výhradně 64-hex `keyHash` a má min. 45s odstup od Fio API (`fio_cache_v2`). Volitelné Pages env `FIO_EXCLUDE_TX_IDS` (ID pohybu `column22.value`) vyřadí testovací transakce z počítadla a `BONUS_UNLOCK_KEY_HASHES` udrží vybrané 64-hex SHA-256 otisky odemčené bez ukládání čitelného UČO do gitu.
- D-005: Charita Ostrava používá hlavní darovací účet `19-6352520277/0100` (KB Ostrava) s VS `11163` (Hospic sv. Lukáše) v QR kódu jako čistý přímý dar bez odemykání tématu ani evidence.
- D-007: Anonymní oblíbenost seminářů běží na Cloudflare D1 (`isrozpis-popularity`, `eu`, `POPULARITY_DB`, `ACADEMIC_YEAR=2026/2027`) — v defaultu vypnutá (opt-in), zobrazuje se jen po kliknutí na „Pro IS“ uvnitř exportního modalu a jen pro vybrané skupiny jako hrubá úroveň (`low`/`medium`/`high`/`full`, pevná kapacita 24, bez přesných počtů). `GET /api/popularity` vrací `405`. Anti-probing přes tabulku `seminar_probe_log`: max 1 skupina/předmět/POST, max 3 různé skupiny/hlasující/24 h (opakovaný dotaz na stejnou skupinu zdarma), max 8 různých skupin/IP/24 h, odebrání semináře nemaže probe log; max 5 unikátních hlasujících/IP/předmět.
- D-008: Úvodní stránka je vycentrovaný světlý minimalistický glassmorphism split-screen (100vh jemná světlá mřížka + frosted skleněná karta `Začít` + samostatná karta podpory s růžovo-modrým tónováním a 3px progress proužkem); celé UI v 1. osobě j. č. (Jan Zubík) bez zbytečných technikálií mimo `/soukromi/`.
**Otevřené / další kroky:**
- Chrome Web Store: v2.0.1 (`hljliphpknimjimdmikoepccppehohee`) **odesláno ke kontrole** (předchozí `v2.0.0` zrušena, popis upraven na *Katalog předmětu*). Po schválení doplnit `CWS_URL = "https://chromewebstore.google.com/detail/hljliphpknimjimdmikoepccppehohee"` do `public/assets/js/config.js` a volitelně nahrát `v2.0.2` ZIP (zpevněný parser + přesnější čtení UČO z horní lišty).
- Po natočení videa nastavit `VIDEO_URL` v `public/assets/js/config.js`; po první vybrané tisícovce přidat fotku nákupu do `public/nakupy/` a záznam do `public/data/purchases.json`.
**Pasti:**
- ZIP pro Chrome Web Store musí mít dopředná lomítka `/` — vždy používat `npm.cmd run build:ext`.
- `FIO_API_TOKEN` je pouze ve Windows User env, ignorovaném `.dev.vars` a Cloudflare Pages `secret_text` — nikdy nevypisovat ani necommitovat.
- Fio API `/periods/` má pod PSD2 limit **90 dní zpět** (`FIO_START_DATE = "2026-12-01"`) — do března 2027 přejít na průběžný součet + `/last/` nebo klouzavé ≤89denní okno.
- Na Windows PowerShell 5.1 používat `npm.cmd`.

## Historie

### [2026-12-21T02:16:05+01:00] Gemini Execution | Finální předprodukční audit a hardening celého webu, API i rozšíření
**Changed:** `functions/api/{_fio.js,verify-donation.js,_popularity.js,popularity.js}`, `public/_headers`, `public/{404.html,robots.txt,sitemap.xml}`, `public/{index.html,navod/index.html,rozsireni/index.html,soukromi/index.html}`, `public/assets/css/site.css`, `public/assets/js/{config.js,spayd.js,support.js,tampon-counter.js}`, `public/planovac/{app.js,index.html,styles.css,popularity-addon.js,themes-addon.js}`, `extension/{content.js,parser.js,popup.js}`, `public/downloads/isrozpis-rozsireni.zip`, `tests/{fio.test.mjs,parser.test.mjs,popularity.test.mjs}`, smazáno 8 nepoužitých souborů v `public/`, `AGENT_LOG.md`; mimo git: D1 tabulka `verify_rate_limit`.
**Decisions:** Kompletní audit 3 subagentů + oprava P0/P1/P2: (1) Backend: `Europe/Prague` datum a `safeKvPut` + 10s timeout ve `_fio.js`, kontrola cache/bonus hashe před voláním Fio, `Origin` (403) + `application/json` (415) + D1 IP rate-limit (429, 15/hod) na `/api/verify-donation`, `UPPER()` normalizace skupin a campus-friendly limity pro ověřený `keyHash` v `_popularity.js`, `HSTS` a `Permissions-Policy` v `_headers`. (2) Plánovač: DOM XSS escapování (`escapeHtml`/`escapeAttr`/`sanitizeColor`/`textContent`), odstraněn `?d=` auto-overwrite a easter eggy/dead kód/emoji, opraveno `addVariant()` (hledá první volné písmeno), filtr předmětů a vyučujících v `#seminar-list`, přebarvení i přepínání témat v reálném čase, guard víkendů `So`/`Ne`, `updateStats()`, `Escape` zavírání modalů, tykání a překlep `seminářů`, doplněny chybějící `:root` proměnné (`--danger`, `--info`, `--border-focus`, …), dark-mode kontrast, print styly a funkční mobilní layout bez ořezu. (3) SEO/assets: `404.html`, `robots.txt`, `sitemap.xml`, `canonical`/OG/Twitter meta na všech 5 stránkách, sjednocené `?v=`, verze `v2.0.2`, smazán `check_muni.png` (411 KB → inline SVG) a další nepoužité duplicity. (4) Rozšíření: `content.js` čte UČO jen z hlavičky přihlášeného uživatele, `parser.js` kontroluje `lich`/`sud` jen před časem a nedělí `12/03`, `popup.js` bez `localhost` a s přesnou kontrolou hostname.
**Verified:** `npm.cmd run build:ext` + `npm.cmd test` **32/32 pass**; vizuálně ověřeny screenshoty `preview-final-dark-1280x800.png` a `preview-final-mobile-600x844.png`.
**Next:** Po deployi ověřit živé routy (`404`, `robots.txt`, `sitemap.xml`, `HSTS`, `Permissions-Policy`, `/api/tampon-stats`, `/api/popularity` 405). Po schválení CWS doplnit `CWS_URL` a po natočení videa `VIDEO_URL` do `public/assets/js/config.js`.
**Status:** Done

### [2026-12-21T02:01:33+01:00] Gemini Execution | Oblíbenost seminářů jen při kliknutí na Pro IS + anti-probing ochrana v D1
**Changed:** `functions/api/{_popularity.js,popularity.js}`, `public/planovac/{index.html,popularity-addon.js,styles.css}` (`styles.css?v=54`, `popularity-addon.js?v=3`), `tests/popularity.test.mjs`, `AGENT_LOG.md`; mimo git: D1 tabulka `seminar_probe_log` + indexy `idx_probe_voter_window`, `idx_probe_ip_window`.
**Decisions:** D-007 rozšířeno — odstraněny proužky oblíbenosti z mřížky a seznamu seminářů, `GET /api/popularity` vypnuto (`405`). Zájem se načítá a zobrazuje výhradně uvnitř `#is-export-modal` po kliknutí na „Pro IS“ a jen pro aktuálně vybranou skupinu jako hrubá úroveň (`low`/`medium`/`high`/`full`, serverová kapacita 24, bez čísel a bez cizích skupin). Proti proklikávání skupin nasazen 24h limit v `seminar_probe_log`: max 1 skupina na předmět v jednom POSTu, max 3 různé skupiny na hlasujícího (opakovaná kontrola stejné skupiny zdarma) a max 8 různých skupin na IP za 24 h; odebrání semináře nemaže `seminar_probe_log`. `Zkopírovat seznam` funguje vždy.
**Verified:** D1 migrace ověřena přes `sqlite_master`; `npm.cmd test` 26/26 pass; vizuálně ověřen screenshot `#is-export-modal` (`preview-export-popularity.png`).
**Next:** Ověřit živě `GET https://isrozpis.cz/api/popularity?subjects=MP810Zk` → HTTP 405.
**Status:** Done

### [2026-12-21T01:57:55+01:00] Gemini Execution | Uzavření obou bypassů pro odemčení Růžového tématu
**Changed:** `public/planovac/{app.js,themes-addon.js,index.html}` (`app.js?v=51`, `themes-addon.js?v=6`, `support.js?v=9`), `public/assets/js/support.js`, `public/index.html`, `AGENT_LOG.md`.
**Decisions:** Odstraněn URL bypass `?preview=pink` / `forcePreview` v `app.js` (`?preview=ostrava` ponecháno, jelikož je zdarma). V `verifyPinkThemeUnlock()` a `support.js` odstraněn `keyHashOverride` z ručního vstupu UČO v QR kartě — ruční UČO slouží výhradně pro vyplnění VS v QR kódu. Odemčení Růžového tématu nyní striktně vyžaduje `keyHash` lokálně vytvořený rozšířením z přihlášeného IS MUNI + alespoň 1 importovaný předmět + platbu 100+ Kč na Fio účtu (nebo SHA-256 otisk autora v Cloudflare Pages secretu `BONUS_UNLOCK_KEY_HASHES`).
**Verified:** `npm.cmd test` 22/22 pass; `git grep` potvrdil nulový výskyt čitelného UČO autora v repozitáři.
**Next:** Po deployi tohoto commitu hotovo.
**Status:** Done

### [2026-12-21T01:54:40+01:00] Gemini Execution | Trvalé uložení FIO_EXCLUDE_TX_IDS a oprava zplošťování seznamu seminářů
**Changed:** `wrangler.jsonc`, `public/planovac/styles.css`, `public/planovac/index.html` (`styles.css?v=53`), `AGENT_LOG.md`; mimo git: `BONUS_UNLOCK_KEY_HASHES` uloženo jako Cloudflare Pages `secret_text` (`production` i `preview`).
**Decisions:** `wrangler.jsonc` přepisuje při každém deployi všechny `plain_text` proměnné projektu, zatímco `secret_text` zachovává — proto `FIO_EXCLUDE_TX_IDS` (`28015231316`) přidáno do `wrangler.jsonc` a `BONUS_UNLOCK_KEY_HASHES` převedeno na Pages `secret_text`. U `.seminar-item` a `.sidebar-section:not(.seminars-section)` přidáno `flex-shrink: 0` (+ `min-height: 200px` pro `.seminars-section`), aby se 20 seminářů v postranním panelu nezplošťovalo.
**Verified:** `npm.cmd test` 22/22 pass; Pages `PATCH` potvrdil `BONUS_UNLOCK_KEY_HASHES`, `FIO_API_TOKEN` i `POPULARITY_SALT` jako `secret_text`.
**Next:** Ověřit živé `/api/tampon-stats` (`0 Kč / 0`) a `/api/verify-donation` po deployi tohoto commitu a promazání `fio_cache_v2`.
**Status:** Done

### [2026-12-21T01:53:00+01:00] Gemini Execution | Oprava karty předmětu, čitelnosti modalů a zpevnění parseru vyučujících
**Changed:** `public/planovac/{app.js,styles.css,index.html}` (`styles.css?v=52`, `app.js?v=50`), `extension/parser.js`, `tests/parser.test.mjs`, `public/downloads/isrozpis-rozsireni.zip`, `AGENT_LOG.md`.
**Decisions:** Karta předmětu v postranním panelu rozdělena na 2-řádkovou hlavičku (`.subject-header-top` s plným názvem a viditelným tlačítkem `×` + `.subject-header-meta` se zkratkou a odznakem) a zalamovací čipy vyučujících bez ořezu; odstraněno emoji z jednoho vyučujícího a doplněno HTML escapování. U standardních modalů opravena chybějící proměnná `--white` (bílé `h2` v hlavičce), nastaveno neprůhledné pozadí s blur backdropem (bez prosvítání `LPAS` čipů v tématech `pink`/`ostrava`). `extractInstructor()` zpevněno o strip `[i]`, čtení za časem, příjmení s pomlčkou, více iniciál a více vyučujících oddělených čárkou.
**Verified:** `npm.cmd run build:ext` + `npm.cmd test` 22/22 pass; vizuálně ověřeny oba `1280×800` Edge screenshoty (`preview-ostrava-sidebar-fixed.png`, `preview-ostrava-modal-fixed.png`). Zjištěno mimo rozsah: `DOSTUPNÉ SEMINÁŘE` v omezené výšce sidebaru zplošťují `.seminar-item` (`flex-shrink` uvnitř `overflow: hidden`).
**Next:** Po deployi tohoto commitu potvrdit, že Pages deployment nese `FIO_EXCLUDE_TX_IDS` a `BONUS_UNLOCK_KEY_HASHES`, promazat `fio_cache_v2` a ověřit `/api/tampon-stats` (`0 Kč / 0`).
**Status:** Done

### [2026-12-21T01:47:59+01:00] Gemini Execution | Vyřazení testovací 100 Kč platby z Tampon Counteru a zachování bonus SHA-256 klíče
**Changed:** `functions/api/_fio.js`, `tests/fio.test.mjs`, `AGENT_LOG.md`; mimo git: Cloudflare Pages env `FIO_EXCLUDE_TX_IDS`, `BONUS_UNLOCK_KEY_HASHES` (production i preview) a promazání `fio_cache_v2`.
**Decisions:** D-004 rozšířeno — přidána podpora `FIO_EXCLUDE_TX_IDS` (filtr podle Fio `column22.value`, takže se vyřadí jen konkrétní testovací platba a budoucí reálné dary se dál sčítají) a `BONUS_UNLOCK_KEY_HASHES` (slučuje se do `unlockedVsHashes` bez ukládání do KV cache a bez čitelného UČO v repozitáři).
**Verified:** `npm.cmd test` 21/21 pass; Cloudflare Pages `PATCH` zachoval oba `secret_text` (`FIO_API_TOKEN`, `POPULARITY_SALT`).
**Next:** Ověřit živé `/api/tampon-stats` (`0 Kč / 0`) a `/api/verify-donation` po deployi.
**Status:** Done

### [2026-12-21T01:41:39+01:00] Gemini Neon | VS 11163 (Hospic sv. Lukáše) v QR kódu Charity Ostrava
**Changed:** `public/assets/js/{config.js,support.js}` (`config.js?v=4`, `support.js?v=8`), `public/{index.html,planovac/index.html}`, `AGENT_LOG.md`.
**Decisions:** D-005 aktualizováno — podle oficiálních údajů `ostrava.charita.cz` doplněn variabilní symbol `11163` (středisko Hospic sv. Lukáše) výhradně do generování SPAYD QR kódu; viditelné texty na kartě zůstaly beze změny.
**Verified:** Node SPAYD check (`X-VS:11163` + IBAN pro `19-6352520277/0100`) a `npm.cmd test` 19/19 pass; pushnuto na `origin/main`.
**Next:** Po schválení `v2.0.1` v Chrome Web Store doplnit `CWS_URL` do `public/assets/js/config.js`.
**Status:** Done

### [2026-12-21T01:34:52+01:00] Gemini Neon | Doplnění vysvětlení účelu a hashování v (i) boxu Oblíbenosti seminářů
**Changed:** `public/planovac/index.html`, `AGENT_LOG.md`.
**Decisions:** Text v `#popularity-info-box` doplněn o jasné vysvětlení, že cílem není sledovat jednotlivce (díky hashování autor vidí jen souhrnné počty), ale dát představu, jak velká klikačka u skupiny bude.
**Verified:** `npm.cmd test` 19/19 pass; pushnuto na `origin/main`.
**Next:** Po schválení `v2.0.1` v Chrome Web Store doplnit `CWS_URL` do `public/assets/js/config.js`.
**Status:** Done

### [2026-12-21T01:32:58+01:00] Gemini Neon | Ověření parseru na živém IS MUNI (80/80 skupin), zpevnění v2.0.2 (MP810Zk + UČO lišta) a CWS v2.0.1
**Changed:** `extension/{parser.js,content.js,manifest.json}`, `tests/parser.test.mjs`, `public/downloads/isrozpis-rozsireni.zip`, `chrome-web-store/{isrozpis-chrome-web-store.zip,screenshot-2-planner-1280x800.png}`, `public/rozsireni/index.html`, `AGENT_LOG.md`.
**Decisions:** Ověřeno proti 4 živým předmětům IS MUNI (`MP810Zk`, `MP805Z`, `MP804Zk`, `MP803Z`) — `80/80` seminárních skupin + `4/4` přednášek bez chyby (skupiny bez rozvrhu `21–23` správně přeskočeny). Do `v2.0.2` (webový ZIP + připravený budoucí CWS update; běžící kontrola `v2.0.1` nerušena) doplněna podpora malých písmen (`[A-Za-z0-9]{2,12}`) pro slité `Ctrl+A` řádky, přeskočení odkazu `Rozvrh` v levém menu a přednostní čtení UČO z horní lišty `#sticky_panel a[href*="/auth/osoba/"]` / `.jmeno_small`.
**Verified:** `npm.cmd run build:ext` + `npm.cmd test` 19/19 pass; pushnuto na `origin/main`.
**Next:** Po schválení `v2.0.1` v Chrome Web Store doplnit `CWS_URL` do `public/assets/js/config.js` a volitelně nahrát `v2.0.2` jako update.
**Status:** Done

### [2026-12-21T01:19:28+01:00] Gemini Neon | Vyčištění popupu rozšíření v2.0.1 (bez Kopírovat JSON a štítku Lokální, Katalog předmětu)
**Changed:** `extension/{popup.html,popup.js,parser.js,manifest.json}`, `public/downloads/isrozpis-rozsireni.zip`, `chrome-web-store/isrozpis-chrome-web-store.zip`, `public/{navod,rozsireni}/index.html`, `chrome-web-store/LISTING.md`, `AGENT_LOG.md`.
**Decisions:** Odstraněn štítek `Lokální` i tlačítko `Kopírovat JSON` z popupu (zůstala jen 2 čistá tlačítka na plnou šířku: `Otevřít v plánovači` a `Načíst znovu`). Uživatelské texty sjednoceny z „Informace o předmětu“ na „Katalog předmětu“ (regex na `<title>` v `parser.js` ponechán kvůli kompatibilitě s IS MUNI). Verze rozšíření zvednuta na `2.0.1` pro snadnou aktualizaci po schválení `2.0.0` v Chrome Web Store.
**Verified:** `npm.cmd run build:ext` + `npm.cmd test` 18/18 pass; pushnuto na `origin/main`.
**Next:** Po schválení `2.0.0` v Chrome Web Store doplnit `CWS_URL` do `public/assets/js/config.js` a volitelně nahrát připravený `2.0.1` ZIP jako update.
**Status:** Done

### [2026-12-21T01:17:03+01:00] Gemini Neon | Symetrické zarovnání QR karet podpory a přesun Tampon Counteru pod ně
**Changed:** `public/index.html`, `public/planovac/index.html`, `public/assets/js/support.js` (`support.js?v=7`), `public/assets/css/site.css` (`site.css?v=10`), `AGENT_LOG.md`.
**Decisions:** V obou modalech podpory (`#home-support-modal` i `#support-modal`) přesunut Tampon Counter pod QR karty. V kartě `tampon` přesunut volitelný vstup UČO (VS) pod `.bank-meta` do `.unlock-box` a zkrácen placeholder, aby se neořezával. Přidán `min-height: 62px` pro `.sc-desc` na desktopu — všechny prvky od nadpisů přes pilulky částek, QR kódy až po 3 řádky údajů lícují na pixel.
**Verified:** `npm.cmd test` 18/18 pass (232 ms); vizuálně ověřen lokální `1280×1040` screenshot (`preview-support-aligned.png`).
**Next:** Po schválení rozšíření `hljliphpknimjimdmikoepccppehohee` v Chrome Web Store doplnit `CWS_URL` do `public/assets/js/config.js`.
**Status:** Done

### [2026-12-21T01:13:39+01:00] Gemini Neon | Kontaktní e-mail jan.zubik@isrozpis.cz na celém webu a push na origin/main
**Changed:** `public/{index.html,navod/index.html,planovac/index.html,rozsireni/index.html,soukromi/index.html,assets/js/config.js}`, `AGENT_LOG.md`.
**Decisions:** Všechny výskyty kontaktního e-mailu `honza.zubik@gmail.com` na webu přepsány na `jan.zubik@isrozpis.cz` (příjem běží přes `isrozpis-email-forward` na Seznam + Gmail). Push `main` na `origin/main` spouští auto-deploy na Cloudflare Pages se všemi změnami `d3da323..HEAD`.
**Verified:** `npm.cmd test` + `git push origin main` + live HTTP 200 kontrola `isrozpis.pages.dev` provedena ihned po commitu.
**Next:** Dokončit `authenticate` domény `isrozpis.cz` v Brevu po vypršení DNS cache; po schválení CWS doplnit `CWS_URL` do `public/assets/js/config.js`.
**Status:** Done

### [2026-12-21T01:11:30+01:00] Gemini Neon | E-mail jan.zubik@isrozpis.cz (CF Email Routing + Brevo) a růžové/modré loga témat
**Changed:** `public/planovac/{logo-pink.png,logo-ostrava.png,podpis-pink.png,podpis-ostrava.png,app.js,styles.css,index.html}` (`styles.css?v=51`, `app.js?v=49`), `AGENT_LOG.md`; mimo git: Cloudflare Email Routing + Worker `isrozpis-email-forward` + Brevo doména `isrozpis.cz` a odesílatel `id: 6`.
**Decisions:** Příjem `jan.zubik@isrozpis.cz` směrován přes Email Worker `isrozpis-email-forward` na obě ověřené adresy (`zubik.jan@seznam.cz`, `honza.zubik@gmail.com`). Do Cloudflare zóny přidány `brevo1._domainkey`, `brevo2._domainkey` (CNAME, DNS only), `brevo-code:...` TXT, `_dmarc` TXT a sloučen jediný apex SPF (`include:_spf.mx.cloudflare.net include:spf.brevo.com ~all`). Vygenerovány růžové a modré varianty loga a podpisu (`By Honza Zubík`) + přepínání v `updateHeaderLogo(theme)` a barvy nápisu `RozpIS`.
**Verified:** Cloudflare `routingStatus: "ready"`, `mail` DNS 8/8 záznamů ověřeno (`1.1.1.1` i `8.8.8.8` vrací nové MX/SPF/CNAME/TXT, `8.8.8.8` má ale ještě v cache staré NS `ns.wedos.*`, takže Brevo `authenticate` zatím vrátilo `400` a `sender.active: false` — stačí ověřit po doznění cache). `npm.cmd test` 18/18 pass (248 ms); vizuálně ověřeny oba `1280×800` náhledy i všechny 4 PNG varianty log/podpisů.
**Next:** Po doznění DNS cache dokončit `authenticate` domény v Brevu; na pokyn uživatele přepsat kontaktní e-mail na webu na `jan.zubik@isrozpis.cz` a pushnout `main` (`d3da323..HEAD`).
**Status:** Done

### [2026-12-21T01:06:55+01:00] Gemini Neon | Kurátorované ikonky v záhlavích týdnů/karet a 4 jemné okrajové akcenty
**Changed:** `public/assets/icons/{pink-bow,pink-tea,pink-moon,ostrava-tower,ostrava-hands,ostrava-tram,ostrava-heart}.png`, `public/planovac/{styles.css,index.html}` (`styles.css?v=50`), `AGENT_LOG.md`.
**Decisions:** Místo opakované tapety přidány do `pink` a `ostrava` 4 jemné okrajové akcenty na `body::after` pod sklem a malé podpisové ikonky vpravo do záhlaví týdnů (`.schedule-week:has(#schedule-grid-odd|even) .week-title::after`: sedmikráska/měsíc a tramvaj/`!!!`) i postranního panelu (`Předměty` a `Statistiky`: mašlička/čaj a těžní věž/pomáhající ruce).
**Verified:** `npm.cmd test` 18/18 pass (220 ms); vizuálně ověřeny oba čerstvé `1280×800` náhledy (`preview-pink-icons-1280x800.png` a `preview-ostrava-icons-1280x800.png` — nulové překrytí textu, vyvážené, střídmé, `Reset` viditelné).
**Next:** Po potvrzení uživatele pushnout `main` (`d3da323..HEAD`) na Cloudflare Pages.
**Status:** Done

### [2026-12-21T01:04:09+01:00] Gemini Neon | Obnovení 6-řádkové mřížky rozvrhu, střídmý rohový akcent a taštička v kartě podpory
**Changed:** `public/assets/icons/{pink-pouch,pink-daisy,ostrava-excl}.png`, smazány `public/planovac/patterns/{pink-icons-tile,ostrava-icons-tile}.png`, `public/planovac/{index.html,styles.css}`, `public/assets/js/support.js`, `public/index.html`, `AGENT_LOG.md`.
**Decisions:** V `public/planovac/index.html` vráceno všech 60 buněk `.schedule-cell` (6 bloků `8:00–19:40` pro Lichý i Sudý týden), `#conflict-warning` (bez emoji) a `#import-file-input`. Zrušena opakovaná tapeta na pozadí `pink` a `ostrava` ve prospěch jednoho střídmého rohového akcentu (`pink-daisy.png` a čisté `ostrava-excl.png` přes `body::after` pod `.main-content, .app-footer` s `z-index: 1`). V kartě podpory i úvodní liště nahrazen tampon látkovou taštičkou `pink-pouch.png`. Přidán breakpoint `@media (max-width: 1360px)` skrývající `.header-quick-links`, aby na `1280px` nepřetékalo tlačítko `Reset`.
**Verified:** `npm.cmd test` 18/18 pass (194 ms); vizuálně ověřeny `pink-pouch.png` i všechny 4 lokální `1280×800` náhledy (`preview-green-grid`, `preview-pink-icons`, `preview-ostrava-icons`, `preview-home-support`). `z-index: 1` na `.main-content, .app-footer` přidaný vzápětí zajišťuje, že `body::after` zůstává pod textem `PÁTEK`.
**Next:** Po potvrzení uživatele pushnout `main` (`d3da323..HEAD`) na Cloudflare Pages.
**Status:** Done

### [2026-12-21T00:58:27+01:00] Gemini Neon | Zapracování roztomilých ikonek do Růžového a Ostrava tématu + karet podpory
**Changed:** `public/assets/icons/{pink-tampon,pink-heart,ostrava-ambulance,ostrava-excl}.png`, `public/planovac/patterns/{pink-icons-tile,ostrava-icons-tile}.png`, `public/planovac/{styles.css,app.js,index.html}`, `public/assets/js/support.js`, `public/assets/css/site.css`, `public/index.html`, `AGENT_LOG.md`.
**Decisions:** Vyříznuty 4 čisté `128×128` RGBA ikonky a 2 bezešvé `520×520` dlaždice (BFS flood-fill z okrajů + vyhlazené hrany; v `ostrava-excl.png` i `ostrava-icons-tile.png` odstraněna tyrkysová jiskřička vedle `!!!`). V `[data-theme="pink"]` a `[data-theme="ostrava"]` nastaveno `.sidebar, .schedule-container { background: transparent; }`, protože jinak neprůhledné `--bg-page` úplně zakrývalo vzor na `body`. Ikonky přidány k nadpisům obou karet podpory (`38px`) a do lišty podpory na úvodní stránce (`22px`). Do boxu se štítem soukromí (`#pink-lock-modal` i `support.js`) doplněno srozumitelné vysvětlení jednosměrného nevratného otisku (hashování). V `app.js` se parametr `?preview=pink|ostrava` po jednorázové aplikaci okamžitě maže z URL (`history.replaceState`), aby se při refreshi nevracel náhled zamčeného tématu.
**Verified:** `npm.cmd test` 18/18 pass (181 ms); vizuálně ověřeny `pink-tampon.png`, `ostrava-ambulance.png`, `ostrava-excl.png` (bez jiskřičky) a všechny 3 lokální `1280×800` screenshoty přes headless Edge (`preview-pink-icons`, `preview-ostrava-icons`, `preview-home-support`).
**Next:** Po potvrzení uživatele pushnout `main` (`d3da323`, `a7ffd21`, `9570e42` + tento commit) na Cloudflare Pages.
**Status:** Done

### [2026-12-21T00:54:24+01:00] Gemini Neon | Světlý glassmorphism úvod a samostatná karta podpory
**Changed:** `public/index.html`, `public/assets/css/site.css` (`site.css?v=7`), `AGENT_LOG.md`.
**Decisions:** D-008 aktualizováno — úvodní stránka předělána z tmavě zeleného blueprint pozadí na světlý glassmorphism (`#f4f6f5` + jemné ambientní gradienty + lehká mřížka), kompaktnější vycentrovaný 2-sloupcový layout (`max-width: 1020px`) a podpora vyjmuta z `.split-card` do samostatné frosted karty `.split-support-card` na 1 řádek (`Tampony na fakultu · Charita Ostrava`, pilulka `0 / 1 000 Kč`, 3px progress proužek). Souběžně vygenerovány návrhy roztomilých ikonek pro Růžové a Ostrava téma (mimo repo, v artefaktech).
**Verified:** `npm.cmd test` 18/18 pass (188 ms); vizuálně ověřen lokální `1280×800` screenshot přes headless Edge (`home-light-glass-1280x800.png` — čisté zarovnání, bez lámání textu).
**Next:** Po schválení uživatele pushnout `main` (`d3da323`, `a7ffd21` + tento commit) na Cloudflare Pages a případně zapracovat vybrané ikonky do témat.
**Status:** Done

### [2026-12-21T00:48:12+01:00] Gemini Neon | Odeslání rozšíření RozpIS v2.0.0 do Chrome Web Store ke kontrole
**Changed:** `AGENT_LOG.md` (akce provedena v Chrome Web Store Developer Console).
**Decisions:** Položka `hljliphpknimjimdmikoepccppehohee` odeslána s automatickým publikováním po schválení; `CWS_URL` v `public/assets/js/config.js` zůstává zatím prázdné, aby na webu nevedlo na 404 během kontroly (záložní ZIP funguje dál).
**Verified:** Chrome Web Store Developer Console potvrdila stav „Čeká na kontrolu“ (`Položka byla odeslána.`), kontaktní e-mail `honza.zubik@gmail.com` ověřen (`evr=SUCCESS`), bez blokátorů.
**Next:** Po schválení od Googlu vyplnit `CWS_URL` v `public/assets/js/config.js` a pushnout `main` (včetně `d3da323`).
**Status:** Done

### [2026-12-21T00:36:08+01:00] Gemini Neon | Zkrácení popisu v manifest.json pro Chrome Web Store (<= 132 znaků)
**Changed:** `extension/manifest.json`, `public/downloads/isrozpis-rozsireni.zip`, `chrome-web-store/isrozpis-chrome-web-store.zip`, `AGENT_LOG.md`.
**Decisions:** `description` v `extension/manifest.json` zkrácen ze 142 na 129 znaků (přesně podle `chrome-web-store/LISTING.md`), aby vyhověl limitu 132 znaků v Chrome Web Store.
**Verified:** `npm.cmd run build:ext` (`19 969 B`, 8 souborů, POSIX `/`); `npm.cmd test` 18/18 pass (205 ms). Chrome Web Store Developer Console je aktivní (vydavatel Jan Zubík, limit `0/2`, žádné existující položky), dialog „Přidat novou položku“ je otevřený; MCP `upload_file` nemá přístup k lokálnímu disku.
**Next:** Po ručním nahrání ZIPu uživatelem nechat prohlížečového subagenta vyplnit a uložit koncept (Záznam v Obchodě + Ochrana soukromí), uživatel ručně nahraje obrázky a potvrdí odeslání ke kontrole; poté zapsat přidělenou `CWS_URL` do `public/assets/js/config.js`.
**Status:** In Progress

### [2026-12-21T00:29:52+01:00] Gemini Neon | Oblíbenost seminářů s (i), barevným proužkem a ukládáním při Pro IS + CWS podklady
**Changed:** `public/planovac/{index.html,styles.css,app.js,popularity-addon.js}`, `chrome-web-store/{LISTING.md,screenshot-1-home-1280x800.png,screenshot-2-planner-1280x800.png}`, `AGENT_LOG.md`.
**Decisions:** Karta Oblíbenost seminářů zjednodušena na kulaté `(i)` v hlavičce + jediný checkbox `Zobrazit zájem o semináře` (v defaultu vypnuto). Ukládání `POST /api/popularity` se děje výhradně při kliknutí na `Pro IS` (`#export-is-btn`). Místo textových pilulek/procent se zobrazuje jen spodní barevný proužek (zelená/oranžová/červená/černá bez odhalení prahů). Do `chrome-web-store/` připraveny `1280×800` screenshoty přes Edge a aktualizován `LISTING.md` v 1. os. j. č.
**Verified:** `npm.cmd test` 18/18 pass (203 ms). `isrozpis.cz` v Cloudflare je `active` (SSL `full`); `508` na screenshotu pocházelo z WEDOS Global Protection (`185.8.237.6`). Chrome Web Store Dev Console otevřena v prohlížeči a čeká na passkey ověření uživatele.
**Next:** Po passkey ověření zkontrolovat CWS Developer Console a nahrát ZIP + screenshoty; sledovat vypršení WEDOS DNS cache u `isrozpis.cz`.
**Status:** Done

### [2026-12-21T00:22:25+01:00] Gemini Neon | Split-screen úvod, oprava modalu, jednotné číslo, jemné tónování QR karet a D1 Oblíbenost seminářů
**Changed:** `public/index.html`, `public/assets/css/site.css`, `public/assets/js/{config.js,tampon-counter.js,support.js}`, `public/{rozsireni,navod,soukromi}/index.html`, `extension/{popup.html,popup.js}`, `public/downloads/isrozpis-rozsireni.zip`, `public/planovac/{index.html,styles.css,app.js,themes-addon.js,popularity-addon.js}`, `functions/api/{_popularity.js,popularity.js}`, `scripts/dev-server.mjs`, `tests/popularity.test.mjs`, `wrangler.jsonc`, `AGENTS.md`, `AGENT_LOG.md`.
**Decisions:** D-007 a D-008. Vytvořena D1 databáze `isrozpis-popularity` (`e94cf32c-57a1-457f-9f7b-ae5c3123dda5`) a binding `POPULARITY_DB` + `ACADEMIC_YEAR=2026/2027` + secret `POPULARITY_SALT`. Opraven úzký `.modal-content` na `max-width: 880px` s čistou skleněnou hlavičkou; jemné pudrově růžové a ledově modré tónování karet podpory i Tampon Counteru. Text tlačítka v hlavičce: „Pomohl ti RozpIS? Přispěj na charitu / školní tampony“.
**Verified:** `npm.cmd run build:ext` (19 980 B, 8 souborů, POSIX `/`); `npm.cmd test` 18/18 pass (196 ms).
**Next:** Ověřit Cloudflare Pages auto-deploy, živý D1 smoke test `/api/popularity` a stav propagace `isrozpis.cz`.
**Status:** Done

### [2026-12-21T00:16:56+01:00] Gemini Neon | Text tlačítka podpory v hlavičce plánovače
**Changed:** `public/planovac/index.html`, `public/planovac/styles.css`, `AGENT_LOG.md`.
**Decisions:** Text tlačítka `#open-support-btn` změněn na „Pomohl Vám RozpIS? Přispěj na charitu.“, breakpoint pro `.header-quick-links` posunut z `1120px` na `1280px` kvůli jednomu řádku v hlavičce (`styles.css?v=45`).
**Verified:** `npm.cmd test` + live deploy níže.
**Next:** Sledovat propagaci `isrozpis.cz`.
**Status:** Done

### [2026-12-21T00:12:43+01:00] Gemini Neon | Glassmorphism redesign, Růžové téma přes SHA-256 klíč z UČO, čistá Charita
**Changed:** `public/assets/css/site.css`, `public/assets/js/tampon-counter.js`, `public/assets/js/support.js`, `public/index.html`, `public/rozsireni/index.html`, `public/navod/index.html`, `public/soukromi/index.html`, `public/planovac/{index.html,styles.css,app.js,themes-addon.js}`, `extension/{content.js,popup.js,popup.html}`, `functions/api/{_fio.js,verify-donation.js}`, `chrome-web-store/LISTING.md`, `tests/fio.test.mjs`, `public/downloads/isrozpis-rozsireni.zip`.
**Decisions:** D-003 až D-006 aktualizovány. Odstraněno modré téma Charita i 15s náhled banner. Téma přejmenováno na **Růžové** (`data-theme="pink"`). Kliknutí na zamčené Růžové téma otevře glass modal `#pink-lock-modal` s vlastním SVG zámečkem a štítem soukromí. Zero-plaintext UČO: `content.js` lokálně hashuje přes `SHA-256("isrozpis-pink-key:" + normUco)`, API `/api/verify-donation` přijímá jen `{ keyHash }` (64 hex).
**Verified:** `npm.cmd run build:ext` (19 991 B, 8 souborů, POSIX `/`); `npm.cmd test` 15/15 pass (včetně odmítnutí plain VS na `/api/verify-donation` a 0 zakázaných řetězců); emoji check 0 na všech nových/upravených souborech.
**Next:** Push na `origin/main` → auto-deploy na Cloudflare Pages, ověření live endpointů a propagace `isrozpis.cz`.
**Status:** Done

### [2026-12-21T00:00:15+01:00] Gemini Neon | Nasazení na GitHub + Cloudflare Pages + KV + Fio API + DNS zóna
**Changed:** `public/assets/js/config.js`, `wrangler.jsonc`, `AGENTS.md`, `AGENT_LOG.md`; lokální ignorovaný `.dev.vars` + Windows User env `FIO_API_TOKEN` (hodnota nikdy necommitována ani nevypisována).
**Decisions:** Doplněn dedikovaný Fio účet `2803688362/2010` (`FIO_START_DATE=2026-12-01`) a Cloudflare KV `isrozpis-tampon-kv` (`71c545d7250d4ed38f12144d140d8e29`). Vytvořeno repo `hona20/isrozpis` (`repo_id: 1504909806`), Pages projekt `isrozpis` s GitHub auto-deployem, custom domény `isrozpis.cz` + `www.isrozpis.cz` a zóna `isrozpis.cz` (`d9baa23295452684ffd34815190a42ad`) s proxied CNAME záznamy na `isrozpis.pages.dev`.
**Verified:** Fio API `200 OK` (účet `2803688362/2010`, zůstatek 0 Kč); `npm.cmd test` 14/14 pass; Cloudflare Pages deployment `60100bf6-6c27-4462-a6fc-76d2a4809ff4` status `success`; live HTTP 200 na `/`, `/planovac/`, `/rozsireni/`, `/navod/`, `/soukromi/`, `/downloads/isrozpis-rozsireni.zip` a `/api/tampon-stats` (`configured: true`, `mode: "fresh"`, `refreshIntervalMinutes: 30`, bez `unlockedVsHashes`).
**Next:** Přepnutí DNS serverů u WEDOSu (odpojit `KEYSET ID: WEDOS` + nastavit `brett.ns.cloudflare.com`, `chan.ns.cloudflare.com`) a publikace do Chrome Web Store.
**Status:** Done

### [2026-12-20T23:55:44+01:00] Gemini Neon | Výchozí stav projektu isrozpis.cz
**Changed:** `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `package.json`, `wrangler.jsonc`, `extension/*`, `scripts/*`, `public/*` (včetně `planovac/`, `assets/`, `downloads/isrozpis-rozsireni.zip`), `functions/api/*`, `chrome-web-store/LISTING.md`, `chrome-web-store/promo-tile-440x280.png`, `tests/*`.
**Decisions:** D-001 až D-005 viz Stav. Odděleno od výzkumného repa, kompletně odstraněn legacy licenční/auto-reload kód, přidána dvě bonusová témata (`tampon`, `charita`) s 15s živým náhledem, lokální offline `qrcode.min.js` (23.8 KB) a POSIX ZIP builder bez závislostí.
**Verified:** `npm.cmd run build:ext` vytvořil čisté ZIPy (18 991 B, 8 souborů, dopředná lomítka); `npm.cmd test` 14/14 pass (včetně 0 výskytů zakázaných řetězců); lokální smoke test `scripts/dev-server.mjs` vrátil HTTP 200 na všech routách (`/`, `/planovac/`, `/rozsireni/`, `/navod/`, `/soukromi/`, `/downloads/isrozpis-rozsireni.zip`, `/api/tampon-stats`, `/data/purchases.json`, `/assets/js/qrcode.min.js`) a korektní `POST /api/verify-donation`.
**Next:** Po potvrzení uživatele pushnout na nové GitHub repo, založit Cloudflare Pages + KV, vložit `TAMPON_ACCOUNT` a `FIO_API_TOKEN`, napojit `isrozpis.cz` a odeslat balíček do Chrome Web Store.
**Status:** Done

### [2026-12-21T00:15:38+01:00] Gemini Neon | Zjemnění Růžového tématu, úhledné téma Charita Ostrava a SVG vzory v pozadí
**Changed:** `public/planovac/patterns/{pink-pattern.svg,ostrava-pattern.svg}`, `public/planovac/{styles.css,app.js,index.html}`, `public/assets/css/site.css`, `public/{index.html,navod/index.html}`, `tests/fio.test.mjs`, `AGENT_LOG.md`.
**Decisions:** D-006 aktualizováno. Růžové téma zklidněno na dusty-rose (`#b56b84`) se světlými pudrovými hlavičkami a jemným `pink-pattern.svg`. Přidáno volně dostupné téma `ostrava` (bez zámku, bez falešného ověřování darů) v přesné paletě `OSTRAVA!!!` (`#009ec2` + `#00385e`) se světlými ledovými hlavičkami a `ostrava-pattern.svg` (`!!!`, sanitka, srdce s křížkem, těžní věž). Přidán neperzistentní `?preview=pink` parametr pro rychlý náhled.
**Verified:** `npm.cmd test` 15/15 pass (176 ms, opraveno `Date.now()` v `fio.test.mjs`).
**Next:** Push na `origin/main` → ověřit Cloudflare Pages auto-deploy a dostupnost obou SVG vzorů.
**Status:** Done
