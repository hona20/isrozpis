// RozpIS v2.0 — lokální čteč stránky předmětu v IS MUNI.
// Surové UČO NIKDY neopouští tento skript — ihned v prohlížeči se převede na
// jednosměrný SHA-256 klíč (jen pro odemčení volitelného Růžového tématu).

async function computeKeyHashFromPage() {
    let uco = '';
    const userEl = document.querySelector('#prihlasen, #is-hlavicka-user, .is-user, .prihlasen, #is-hlavicka, .user-badge');
    const searchContext = (userEl ? userEl.innerText + ' ' : '') + (document.title || '');
    const ucoMatch = searchContext.match(/(?:učo|uco)\s*:?\s*(\d{4,7})/i);
    if (ucoMatch) {
        uco = ucoMatch[1];
    } else {
        const linkEl = document.querySelector('a[href*="/auth/osoba/"]');
        const href = linkEl ? linkEl.getAttribute('href') || '' : '';
        const linkMatch = href.match(/\/auth\/osoba\/(\d{4,7})/);
        if (linkMatch) {
            uco = linkMatch[1];
        } else {
            const bodyMatch = (document.body?.innerText || '').match(/(?:učo|uco)\s*:?\s*(\d{4,7})/i);
            if (bodyMatch) uco = bodyMatch[1];
        }
    }

    const norm = String(uco || '').replace(/\D/g, '').replace(/^0+/, '');
    if (!norm || norm.length < 4 || !globalThis.crypto?.subtle) return null;

    const bytes = new TextEncoder().encode(`isrozpis-pink-key:${norm}`);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request && request.action === 'scanPage') {
        (async () => {
            try {
                const rawData = {
                    title: document.title || '',
                    h1: document.querySelector('h1')?.innerText || '',
                    text: document.body?.innerText || ''
                };
                let keyHash = null;
                try {
                    keyHash = await computeKeyHashFromPage();
                } catch {
                    keyHash = null;
                }
                sendResponse({ success: true, raw: rawData, keyHash });
            } catch (err) {
                sendResponse({ success: false, error: err?.message || 'Nepodařilo se přečíst stránku.' });
            }
        })();
        return true;
    }
    return false;
});
