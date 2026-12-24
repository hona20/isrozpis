# AGENT_LOG — isrozpis
_Created: 2026-12-20_

## Stav
_Aktualizováno: 2026-12-23T16:33:07+01:00 (claude-sonnet-5-6)_

**Kde to stojí:** **`isrozpis.cz`** ([`https://isrozpis.pages.dev/`](https://isrozpis.pages.dev/)) běží v produkci s novým světlým glassmorphism úvodem, obnovenou 6-řádkovou mřížkou rozvrhu, kurátorovanými ikonkami a tematickými logy, opt-in Oblíbeností seminářů na D1 a kontaktním e-mailem **`jan.zubik@isrozpis.cz`** (`isrozpis-email-forward` → Seznam + Gmail, Brevo doména/odesílatel aktivní). Testovací 100 Kč platba na Fio účtu je vyřazena přes `FIO_EXCLUDE_TX_IDS` se zachováním SHA-256 odemknutí v `BONUS_UNLOCK_KEY_HASHES`.
**Platná rozhodnutí:**
- D-001: Samostatné čisté repo `C:\Users\zubik\Desktop\isrozpis` → GitHub `hona20/isrozpis` (`main`).
- D-002: Úvodní stránka na `/` + interaktivní plánovač na `/planovac/` (rozšíření otevírá `/planovac/#import=...`).
- D-003: Chrome rozšíření v2.0.0 je 100 % lokální a neobfuskované. Z UČO lokálně v `content.js` počítá jen jednosměrný SHA-256 klíč (`isrozpis-pink-key:`); surové UČO nikdy neopouští `content.js`.
- D-004: Tampon Counter na samostatném Fio účtu `2803688362/2010` se obnovuje striktně 1× za 30 min; `POST /api/verify-donation` přijímá výhradně 64-hex `keyHash` a má min. 45s odstup od Fio API (`fio_cache_v2`). Volitelné Pages env `FIO_EXCLUDE_TX_IDS` (ID pohybu `column22.value`) vyřadí testovací transakce z počítadla a `BONUS_UNLOCK_KEY_HASHES` udrží vybrané 64-hex SHA-256 otisky odemčené bez ukládání čitelného UČO do gitu.
- D-005: Charita Ostrava používá hlavní darovací účet `19-6352520277/0100` (KB Ostrava) s VS `11163` (Hospic sv. Lukáše) v QR kódu jako čistý přímý dar bez odemykání tématu ani evidence.
- D-007: Anonymní oblíbenost seminářů běží na Cloudflare D1 (`isrozpis-popularity`, `eu`, `POPULARITY_DB`, `ACADEMIC_YEAR=2026/2027`) — v defaultu vypnutá (opt-in), zobrazuje se jen po kliknutí na „Pro IS“ uvnitř exportního modalu a jen pro vybrané skupiny jako hrubá úroveň (`low`/`medium`/`high`/`full`, pevná kapacita 24, bez přesných počtů). `GET /api/popularity` vrací `405`. Anti-probing přes tabulku `seminar_probe_log`: max 1 skupina/předmět/POST, max 3 různé skupiny/hlasující/24 h (opakovaný dotaz na stejnou skupinu zdarma), max 8 různých skupin/IP/24 h, odebrání semináře nemaže probe log; max 5 unikátních hlasujících/IP/předmět.
- D-008: Úvodní stránka je vycentrovaný světlý minimalistický glassmorphism split-screen (100vh jemná světlá mřížka + frosted skleněná karta `Začít` + samostatná karta podpory s růžovo-modrým tónováním a 3px progress proužkem); celé UI v 1. osobě j. č. (Jan Zubík) bez zbytečných technikálií mimo `/soukromi/`.
- D-009: Rozšíření se instaluje jen z Chrome Web Store (`hljliphpknimjimdmikoepccppehohee`). Web žádný ZIP nenabízí, stará adresa ZIPu se přesměrovává v `public/_redirects`.
**Otevřené / další kroky:**
- Nahrát do Chrome Web Store v2.0.2 z `chrome-web-store/isrozpis-chrome-web-store.zip`; veřejně je v2.0.1.
- Po první vybrané tisícovce přidat fotku nákupu do `public/nakupy/` a záznam do `public/data/purchases.json`.
**Pasti:**
- ZIP pro Chrome Web Store musí mít dopředná lomítka `/` — vždy používat `npm.cmd run build:ext`.
- `FIO_API_TOKEN` je pouze ve Windows User env, ignorovaném `.dev.vars` a Cloudflare Pages `secret_text` — nikdy nevypisovat ani necommitovat.
- Fio API `/periods/` má pod PSD2 limit **90 dní zpět** (`FIO_START_DATE = "2026-12-01"`) — do března 2027 přejít na průběžný součet + `/last/` nebo klouzavé ≤89denní okno.
- Na Windows PowerShell 5.1 používat `npm.cmd`.

## Historie

### [2026-12-24T12:47:43+01:00] claude-sonnet-5-6 | Nasazení poznámky pod videem a úpravy soukromí
**Changed:** push `222216e` a `ee6d52c` do `main` se souhlasem uživatele
**Verified:** isrozpis.cz: poznámka na úvodní stránce i její styl, „Web Analytics“ na /soukromi/, /planovac/ 200.
**Status:** Done

### [2026-12-24T12:45:02+01:00] claude-sonnet-5-6 | Červená poznámka pod tlačítkem videa
**Changed:** public/index.html (`site.css?v=12`), public/assets/css/site.css (`.split-video-note`)
**Decisions:** Text na přání uživatele: video je dostupné jen přes odkaz z webu. Ověřeno na YouTube, že je „unlisted“; kdyby se zveřejnilo, poznámku upravit.
**Verified:** `npm.cmd test` 33/33; screenshoty 1280 a 600 px z lokálního náhledu.
**Next:** push do `main` po souhlasu (s ním půjde i nenasazená úprava soukromí).
**Status:** Done (nenasazeno)

### [2026-12-23T16:33:07+01:00] claude-sonnet-5-6 | Web Analytics v zásadách soukromí
**Changed:** public/soukromi/index.html (oddíl 5 + věta v EN shrnutí).
**Decisions:** Cloudflare Web Analytics pro isrozpis.cz už bylo zapnuté (RUM site `e980aa448d734b0a82bb11285b219ed6`, auto_install), v účtu se nic neměnilo. Počítání použití (události) uživatel nevybral.
**Verified:** GraphQL rumPageloadEvents: data 20.–23. 12.; beacon.min.js maže z URL hash i query; `npm.cmd test`.
**Next:** push do `main` (zatím nenasazeno).
**Status:** Done (nenasazeno)

### [2026-12-23T16:31:19+01:00] claude-sonnet-5-6 | Nasazení odkazu na video
**Changed:** push `03cc202` do `main` se souhlasem uživatele
**Verified:** isrozpis.cz vrací `config.js?v=6` s `VIDEO_URL` j5AYbZlCVRc; YouTube oEmbed 200 (video dostupné, kanál „Komenta Kom“).
**Status:** Done

### [2026-12-23T16:26:48+01:00] claude-sonnet-5-6 | Výměna odkazu na video
**Changed:** public/assets/js/config.js (`VIDEO_URL` = j5AYbZlCVRc místo lMrw_Nvt8q0, dosud nenasazeno)
**Verified:** `npm.cmd test` po změně; YouTube oEmbed vrací 403 (video zvenku nepřístupné).
**Status:** Done (nenasazeno)

### [2026-12-23T16:25:31+01:00] claude-sonnet-5-6 | Odkaz na video s vysvětlením
**Changed:** public/assets/js/config.js (`VIDEO_URL`), public/index.html a public/planovac/index.html (`config.js?v=6`)
**Verified:** `npm.cmd run build:ext` + `npm.cmd test` 33/33; tlačítko v prohlížeči nezkoušeno. YouTube oEmbed vracel 403 (video zřejmě Soukromé).
**Next:** uživatel přepne viditelnost videa a potvrdí push do `main`.
**Status:** Done (nenasazeno)

### [2026-12-23T14:28:44+01:00] claude-sonnet-5-6 | Nasazení instalace jen z obchodu
**Changed:** push `48ee799` do `main` se souhlasem uživatele
**Verified:** isrozpis.cz i pages.dev: /, /planovac/, /rozsireni/ 200, na stránce je odkaz do obchodu a žádný ZIP, stará adresa ZIPu vrací 302 do obchodu.
**Next:** nahrát v2.0.2 do Chrome Web Store (veřejně 2.0.1).
**Status:** Done

### [2026-12-23T14:21:11+01:00] claude-sonnet-5-6 | Rozšíření jen z Chrome Web Store
**Changed:** public/{rozsireni/index.html,_redirects,_headers,assets/js/config.js}, smazán public/downloads/isrozpis-rozsireni.zip, scripts/build-extension.mjs, tests/hygiene.test.mjs, AGENTS.md, .gitignore
**Decisions:** D-009: uživatel chce obchod jako jedinou cestu ke stažení. Test ZIPu nově čte `chrome-web-store/` (gitignored, po čistém klonu nejdřív `build:ext`).
**Verified:** `npm.cmd run build:ext` + `npm.cmd test` 33/33; screenshot /rozsireni/ z lokálního náhledu. Přesměrování na Cloudflare neověřeno.
**Next:** push po souhlasu; nahrát v2.0.2 do obchodu.
**Status:** Done (nenasazeno)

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
