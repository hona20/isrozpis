# AGENT_LOG — isrozpis
_Created: 2026-12-20_

## Stav
_Aktualizováno: 2026-12-21T00:12:43+01:00 (Gemini Neon)_

**Kde to stojí:** **`isrozpis.cz`** je živě na Cloudflare Pages ([`https://isrozpis.pages.dev/`](https://isrozpis.pages.dev/)) s novým minimalistickým **glassmorphism** designem (font `Inter`, bez emoji, vlastní SVG ikonky), čistým QR pro Charitu Ostrava bez odemykání tématu a **Růžovým tématem** odemykaným výhradně lokálním **jednosměrným SHA-256 klíčem z UČO** po přidání prvního předmětu a daru 100+ Kč se svým UČO jako VS.
**Platná rozhodnutí:**
- D-001: Samostatné čisté repo `C:\Users\zubik\Desktop\isrozpis` → GitHub `hona20/isrozpis` (`main`).
- D-002: Úvodní stránka na `/` + interaktivní plánovač na `/planovac/` (rozšíření otevírá `/planovac/#import=...`).
- D-003: Chrome rozšíření v2.0.0 je 100 % lokální a neobfuskované. Z UČO lokálně v `content.js` počítá jen jednosměrný SHA-256 klíč (`isrozpis-pink-key:`); surové UČO nikdy neopouští `content.js`.
- D-004: Tampon Counter na samostatném Fio účtu `2803688362/2010` se obnovuje striktně 1× za 30 min; `POST /api/verify-donation` přijímá výhradně 64-hex `keyHash` a má min. 45s odstup od Fio API (`fio_cache_v2`).
- D-005: Charita Ostrava používá hlavní darovací účet `19-6352520277/0100` (KB Ostrava) jako čistý přímý dar bez odemykání tématu ani evidence.
- D-006: Minimalistický glassmorphism design bez emoji spamu (Inter, matné sklo, hairline děliče, vlastní SVG ikonky, 3 swatch tečky témat: Světlé, Tmavé, Růžové).
**Otevřené / další kroky:**
- Vyčkat na propagaci DNS zóny `isrozpis.cz` u CZ.NIC (a ověřit odebrání starého `KEYSET ID: WEDOS`).
- Nahrát `chrome-web-store/isrozpis-chrome-web-store.zip` do Chrome Web Store Developer Console a po schválení vyplnit `CWS_URL` v `public/assets/js/config.js`.
**Pasti:**
- ZIP pro Chrome Web Store musí mít dopředná lomítka `/` — vždy používat `npm.cmd run build:ext`.
- `FIO_API_TOKEN` je pouze ve Windows User env, ignorovaném `.dev.vars` a Cloudflare Pages `secret_text` — nikdy nevypisovat ani necommitovat.
- Na Windows PowerShell 5.1 používat `npm.cmd`.

## Historie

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
