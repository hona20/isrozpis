# AGENTS.md — isrozpis.cz

## O projektu
**isrozpis.cz** — čistý, bezplatný studentský plánovač rozvrhu pro IS MUNI s doprovodným 100 % lokálním Chrome rozšířením (`v2.0.0`), živým **Tampon Counterem** napojeným na Fio API (obnova 1× za 30 min) a dvěma dobrovolnými QR kódy (tampony na fakultu + Charita Ostrava).

Projekt vznikl čistým oddělením od starého výzkumného repozitáře `Web pro pruzkum`. Nesmí obsahovat žádný legacy kód pro automatizaci, vzdálený reload, obcházení licencí ani paywall výzkumu.

## Struktura
- `public/` — kompletní statický web pro Cloudflare Pages (`/`, `/planovac/`, `/rozsireni/`, `/navod/`, `/soukromi/`, `/assets/`, `/data/`, `/nakupy/`, `/downloads/`)
- `extension/` — čisté, neobfuskované Chrome rozšíření MV3 (`manifest.json`, `content.js`, `parser.js`, `popup.html`, `popup.js`, `icons/`)
- `functions/api/` — Cloudflare Pages Functions (`_fio.js`, `tampon-stats.js`, `verify-donation.js`)
- `chrome-web-store/` — připravený listing (`LISTING.md`), promo banner a pracovní ZIP pro odeslání
- `scripts/` — `build-extension.mjs` (POSIX ZIP bez závislostí), `dev-server.mjs` (lokální náhled)
- `tests/` — `node --test tests/*.test.mjs` (parser, SPAYD QR, Fio caching/rate-limit, hygiene scan)

## Jak spustit a ověřit
- Sestavit ZIP balíčky rozšíření: `npm run build:ext`
- Spustit všechny testy: `npm test`
- Lokální náhled webu: `npm run dev` (otevře `http://127.0.0.1:8788/`, pro ukázkový QR kód přidej `?demo=1`)

## Jak přidat nový nákup tamponů (+ fotku)
1. Ulož fotku do `public/nakupy/` (např. `nakup-01.jpg`).
2. Přidej položku do `public/data/purchases.json` (formát viz `public/data/purchases.example.json`: `date`, `title`, `amountCzk`, `packs`, `photo`, `note`).
3. Commitni a pushni — po redeployi se counter posune do další 1 000 Kč a fotka se zobrazí v galerii „Jak se nakupovalo“.

## Nasazení na Cloudflare Pages (připraveno)
1. V Cloudflare Dashboardu vytvoř **KV Namespace** (např. `isrozpis-tampon-kv`) a vlož jeho ID do `wrangler.jsonc`.
2. Vytvoř **Cloudflare Pages** projekt napojený na GitHub repo (`pages_build_output_dir`: `public`, bez build kroku).
3. Nastav bindings/env proměnné:
   - KV binding: `TAMPON_KV`
   - Env var: `TAMPON_ACCOUNT` (číslo nového Fio účtu na tampony, např. `123456789/2010`)
   - Env var: `FIO_START_DATE` (datum založení účtu `YYYY-MM-DD`)
   - **Secret:** `FIO_API_TOKEN` (read-only token „Sledování účtu“ z Fio banky — nikdy neukládat do gitu!)
4. Připoj doménu `isrozpis.cz` (DNS zóna v Cloudflare → HTTPS automaticky).
5. Volitelně doplň do `public/assets/js/config.js` položku `TAMPON_ACCOUNT_FALLBACK` a po schválení v Chrome Web Store položku `CWS_URL`.

## Co nedělat
- Nikdy nevracet do rozšíření background service worker, skryté dokumenty pro WebSocket, auto-reload ani čtení UČO.
- Nikdy neobfuskovat Chrome rozšíření (porušuje pravidla Chrome Web Store).
- Nikdy neukládat `FIO_API_TOKEN` ani jiná tajemství do repozitáře nebo frontendu.
- Nepřekračovat obnovování Tampon Counteru častěji než 1× za 30 min (a Fio rate-limit min. 45 s mezi jakýmikoli voláními).
