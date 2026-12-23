# AGENTS.md — isrozpis.cz

## O projektu
**isrozpis.cz** — čistý, bezplatný studentský plánovač rozvrhu pro IS MUNI s doprovodným 100 % lokálním Chrome rozšířením (`v2.0.0`), živým **Tampon Counterem** napojeným na Fio API (obnova 1× za 30 min) a dvěma dobrovolnými QR kódy (tampony na fakultu + Charita Ostrava).

Projekt vznikl čistým oddělením od starého výzkumného repozitáře `Web pro pruzkum`. Nesmí obsahovat žádný legacy kód pro automatizaci, vzdálený reload, obcházení licencí ani paywall výzkumu.

## Struktura
- `public/` — kompletní statický web pro Cloudflare Pages (`/`, `/planovac/`, `/rozsireni/`, `/navod/`, `/soukromi/`, `/assets/`, `/data/`, `/nakupy/`)
- `extension/` — čisté, neobfuskované Chrome rozšíření MV3 (`manifest.json`, `content.js`, `parser.js`, `popup.html`, `popup.js`, `icons/`)
- `functions/api/` — Cloudflare Pages Functions (`_fio.js`, `tampon-stats.js`, `verify-donation.js`)
- `chrome-web-store/` — připravený listing (`LISTING.md`), promo banner a pracovní ZIP pro odeslání
- `scripts/` — `build-extension.mjs` (POSIX ZIP bez závislostí), `dev-server.mjs` (lokální náhled)
- `tests/` — `node --test tests/*.test.mjs` (parser, SPAYD QR, Fio caching/rate-limit, hygiene scan)

## Jak spustit a ověřit
- Sestavit ZIP rozšíření pro Chrome Web Store: `npm run build:ext` (testy ho potřebují)
- Spustit všechny testy: `npm test`
- Lokální náhled webu: `npm run dev` (otevře `http://127.0.0.1:8788/`, pro ukázkový QR kód přidej `?demo=1`)

## Jak přidat nový nákup tamponů (+ fotku)
1. Ulož fotku do `public/nakupy/` (např. `nakup-01.jpg`).
2. Přidej položku do `public/data/purchases.json` (formát viz `public/data/purchases.example.json`: `date`, `title`, `amountCzk`, `packs`, `photo`, `note`).
3. Commitni a pushni — po redeployi se counter posune do další 1 000 Kč a fotka se zobrazí v galerii „Jak se nakupovalo“.

## Nasazení na Cloudflare Pages (živé)
- **GitHub repo:** `https://github.com/hona20/isrozpis` (větev `main` → auto-deploy do Cloudflare Pages)
- **Cloudflare Pages projekt:** `isrozpis` (`https://isrozpis.pages.dev/`, `destination_dir`: `public`)
- **Custom domény:** `isrozpis.cz` a `www.isrozpis.cz` (zóna v Cloudflare ID `d9baa23295452684ffd34815190a42ad`, čeká na přepnutí NS u WEDOSu na `brett.ns.cloudflare.com` a `chan.ns.cloudflare.com`)
- **KV Namespace:** `isrozpis-tampon-kv` (binding `TAMPON_KV`, ID `71c545d7250d4ed38f12144d140d8e29`)
- **D1 Database (Oblíbenost seminářů, opt-in):** `isrozpis-popularity` (`eu`, binding `POPULARITY_DB`, ID `e94cf32c-57a1-457f-9f7b-ae5c3123dda5`, `ACADEMIC_YEAR=2026/2027`, secret `POPULARITY_SALT`)
- **Fio účet (tampony):** `2803688362/2010` (`FIO_START_DATE=2026-12-01`)
- **Tajný token `FIO_API_TOKEN` a `POPULARITY_SALT`:** uložené výhradně jako tajemství mimo git — nikdy nevypisovat ani necommitovat!
- Rozšíření se instaluje jen z Chrome Web Store (web žádný ZIP nenabízí). Novou verzi nahraj do obchodu z `chrome-web-store/isrozpis-chrome-web-store.zip`.

## Co nedělat
- Nikdy nevracet do rozšíření background service worker, skryté dokumenty pro WebSocket, auto-reload ani čtení UČO.
- Nikdy neobfuskovat Chrome rozšíření (porušuje pravidla Chrome Web Store).
- Nikdy neukládat `FIO_API_TOKEN` ani jiná tajemství do repozitáře nebo frontendu.
- Nepřekračovat obnovování Tampon Counteru častěji než 1× za 30 min (a Fio rate-limit min. 45 s mezi jakýmikoli voláními).
