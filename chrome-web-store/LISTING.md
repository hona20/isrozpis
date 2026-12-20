# Chrome Web Store Listing — RozpIS v2.0.0

## Základní údaje
- **Název:** `RozpIS – Plánovač rozvrhu IS MUNI`
- **Krátký popis (max 132 znaků):** `Načte přednášky a semináře ze stránky předmětu v IS MUNI jedním kliknutím do bezplatného plánovače isrozpis.cz. Vše běží lokálně.`
- **Kategorie:** Productivity / Education
- **Jazyk:** Czech (cs)
- **Webová stránka:** `https://isrozpis.cz`
- **Privacy Policy URL:** `https://isrozpis.cz/soukromi/`
- **Balíček k nahrání:** `chrome-web-store/isrozpis-chrome-web-store.zip`
- **Small promo tile (440×280):** `chrome-web-store/promo-tile-440x280.png`
- **Screenshoty (1280×800):**
  - `chrome-web-store/screenshot-1-home-1280x800.png`
  - `chrome-web-store/screenshot-2-planner-1280x800.png`

## Podrobný popis (CZ)
RozpIS je můj bezplatný nezávislý studentský nástroj (Jan Zubík), který ti pomůže poskládat si rozvrh na Masarykově univerzitě bez přepisování do Excelu.

**Jak to funguje:**
1. Otevři v IS MUNI stránku konkrétního předmětu (*Informace o předmětu*).
2. Klikni na ikonu rozšíření RozpIS.
3. Rozšíření lokálně přečte rozpis přednášek a seminárních skupin a jedním kliknutím je otevře v plánovači na **isrozpis.cz/planovac/**.

**Soukromí na prvním místě:**
- Rozšíření pracuje lokálně v tvém prohlížeči.
- **Neukládám ani nikam neposílám tvoje surové UČO, jméno ani přihlašovací údaje.** Pro volitelné Růžové téma se z UČO přímo v prohlížeči spočítá jen jednosměrný otisk.
- Rozšíření neobsahuje analytiku ani reklamy, nic samo nerefreshuje, nekliká ani neběží na pozadí.

*Upozornění: RozpIS je nezávislý studentský projekt (Jan Zubík). Není oficiální službou, součástí ani partnerem Masarykovy univerzity ani IS MUNI.*

## Detailed Description (EN — pro reviewery)
RozpIS is a free, independent student tool created by Jan Zubík that lets Masaryk University students import lecture and seminar timetables from an `is.muni.cz` course page into the free visual schedule planner at `https://isrozpis.cz/planovac/`.

All parsing happens locally in the browser. For an optional Pink supporter theme unlock, the content script computes a one-way SHA-256 hash of the student ID in the browser; the raw UČO never leaves the content script. The extension makes zero external network requests, has no background service worker, and does not perform any automation or auto-refreshing.

## Zdůvodnění oprávnění (Privacy Practices → Permissions)
- **Single purpose:** Reads lecture and seminar timetable data from the currently active `is.muni.cz` course information page when clicked by the user, and opens it in `https://isrozpis.cz/planovac/`.
- **`activeTab`:** Used only after the user clicks the extension icon to read the active `is.muni.cz` course page text for local schedule parsing.
- **`tabs`:** Used to locate an already open `isrozpis.cz/planovac/` tab (or open a new one) so imported courses are merged into the same planner tab instead of opening duplicates.
- **Host permission `*://is.muni.cz/*`:** Required to inject the minimal `content.js` reader script on IS MUNI course pages when triggered by the popup.
- **Remote code:** None. All JavaScript is bundled cleanly and unobfuscated inside the extension package.
- **Data collection:** None. Check "I do not collect or use user data".

## Checklist před odesláním v Developer Console
1. Otevřít https://chrome.google.com/webstore/devconsole
2. Ověřit, že je zaplacen jednorázový vývojářský poplatek (5 USD).
3. Nahrát `chrome-web-store/isrozpis-chrome-web-store.zip`.
4. Přidat oba screenshoty `1280×800` a `promo-tile-440x280.png`.
5. Vyplnit texty výše + Privacy Policy URL `https://isrozpis.cz/soukromi/`.
6. Po schválení vložit přidělenou CWS URL do `public/assets/js/config.js` → `CWS_URL`.
