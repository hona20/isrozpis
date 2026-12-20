# AGENT_LOG — isrozpis
_Created: 2026-12-20_

## Stav
_Aktualizováno: 2026-12-20T23:55:44+01:00 (Gemini Neon)_

**Kde to stojí:** Nový čistý projekt `isrozpis.cz` je kompletně připravený lokálně v `C:\Users\zubik\Desktop\isrozpis` — veřejný web (`/`, `/planovac/`, `/rozsireni/`, `/navod/`, `/soukromi/`), čisté Chrome rozšíření v2.0.0 bez jakéhokoli legacy kódu, Cloudflare Pages Functions pro Fio API (Tampon Counter s obnovou 1× za 30 min + ověření VS pro růžové téma) a dvě bonusová témata (`tampon`, `charita`) s 15s živým náhledem. Všech 14 automatických testů i lokální HTTP smoke test procházejí.
**Platná rozhodnutí:**
- D-001: Samostatné čisté repo `C:\Users\zubik\Desktop\isrozpis` (výzkumné `Web pro pruzkum` zůstává netknuté).
- D-002: Úvodní stránka na `/` + interaktivní plánovač na `/planovac/` (rozšíření otevírá rovnou `/planovac/#import=...`).
- D-003: Chrome rozšíření v2.0.0 je 100 % lokální a neobfuskované (parser v `extension/parser.js`, žádné čtení UČO, žádný background/auto-reload). Distribuce: odkaz na CWS + záložní ZIP `/downloads/isrozpis-rozsireni.zip`.
- D-004: Tampon Counter na samostatný Fio účet se obnovuje striktně 1× za 30 minut (`REFRESH_INTERVAL_MS`); on-demand ověření VS je chráněno min. 45s odstupem od Fio API.
- D-005: Charita Ostrava používá hlavní darovací účet `19-6352520277/0100` (KB Ostrava); modré téma se odemyká čestným potvrzením.
**Otevřené / další kroky:**
- Založit samostatný Fio účet na tampony, doplnit číslo účtu (`TAMPON_ACCOUNT`) a read-only secret `FIO_API_TOKEN`.
- Vytvořit GitHub repo a Cloudflare Pages projekt + KV namespace (`TAMPON_KV` ID do `wrangler.jsonc`), připojit doménu `isrozpis.cz`.
- Nahrát `chrome-web-store/isrozpis-chrome-web-store.zip` do Chrome Web Store Developer Console a po schválení vyplnit `CWS_URL` v `public/assets/js/config.js`.
**Pasti:**
- ZIP pro Chrome Web Store musí mít dopředná lomítka `/` — vždy používat `npm.cmd run build:ext` (ne `Compress-Archive`).
- Na Windows PowerShell 5.1 používat `npm.cmd` (execution policy blokuje `npm.ps1`).
- Vizuální test reálného QR kódu a nákupní galerie zatím bez ostrého Fio účtu — lokálně lze QR pro tampony vyzkoušet s `?demo=1`.

## Historie

### [2026-12-20T23:55:44+01:00] Gemini Neon | Výchozí stav projektu isrozpis.cz
**Changed:** `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `package.json`, `wrangler.jsonc`, `extension/*`, `scripts/*`, `public/*` (včetně `planovac/`, `assets/`, `downloads/isrozpis-rozsireni.zip`), `functions/api/*`, `chrome-web-store/LISTING.md`, `chrome-web-store/promo-tile-440x280.png`, `tests/*`.
**Decisions:** D-001 až D-005 viz Stav. Odděleno od výzkumného repa, kompletně odstraněn legacy licenční/auto-reload kód, přidána dvě bonusová témata (`tampon`, `charita`) s 15s živým náhledem, lokální offline `qrcode.min.js` (23.8 KB) a POSIX ZIP builder bez závislostí.
**Verified:** `npm.cmd run build:ext` vytvořil čisté ZIPy (18 991 B, 8 souborů, dopředná lomítka); `npm.cmd test` 14/14 pass (včetně 0 výskytů zakázaných řetězců); lokální smoke test `scripts/dev-server.mjs` vrátil HTTP 200 na všech routách (`/`, `/planovac/`, `/rozsireni/`, `/navod/`, `/soukromi/`, `/downloads/isrozpis-rozsireni.zip`, `/api/tampon-stats`, `/data/purchases.json`, `/assets/js/qrcode.min.js`) a korektní `POST /api/verify-donation`.
**Next:** Po potvrzení uživatele pushnout na nové GitHub repo, založit Cloudflare Pages + KV, vložit `TAMPON_ACCOUNT` a `FIO_API_TOKEN`, napojit `isrozpis.cz` a odeslat balíček do Chrome Web Store.
**Status:** Done
