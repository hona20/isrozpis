// RozpIS v2.0 — lokální čteč stránky předmětu v IS MUNI.
// Surové UČO NIKDY neopouští tento skript — ihned v prohlížeči se převede na
// jednosměrný SHA-256 klíč (jen pro odemčení volitelného Růžového tématu).

async function computeKeyHashFromPage() {
    let uco = '';
    // 1. Preferuj přihlášeného uživatele v horní liště IS MUNI (aby se na veřejném katalogu nikdy nevzalo UČO vyučujícího)
    const stickyUserLink = document.querySelector('#sticky_panel a[href*="/auth/osoba/"], .jmeno_small[href*="/auth/osoba/"]');
    if (stickyUserLink) {
        const href = stickyUserLink.getAttribute('href') || '';
        const m = href.match(/\/auth\/osoba\/(\d{4,7})/);
        if (m) uco = m[1];
    }

    if (!uco) {
        const userEl = document.querySelector('#prihlasen, #is-hlavicka-user, .is-user, .prihlasen, #is-hlavicka, .user-badge');
        const searchContext = (userEl ? userEl.innerText + ' ' : '') + (document.title || '');
        const ucoMatch = searchContext.match(/(?:učo|uco)\s*:?\s*(\d{4,7})/i);
        if (ucoMatch) {
            uco = ucoMatch[1];
        }
    }

    if (!uco) {
        const osobaLinks = Array.from(document.querySelectorAll('a[href*="/auth/osoba/"]'));
        const labeledLink = osobaLinks.find((el) => /(?:učo|uco)\s*:?\s*\d{4,7}/i.test(el.textContent || ''));
        if (labeledLink) {
            const m = (labeledLink.getAttribute('href') || '').match(/\/auth\/osoba\/(\d{4,7})/);
            if (m) uco = m[1];
        }
    }

    if (!uco) {
        const bodyMatch = (document.body?.innerText || '').match(/(?:učo|uco)\s*:?\s*(\d{4,7})/i);
        if (bodyMatch) uco = bodyMatch[1];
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
