// RozpIS v2.0 — čistý lokální čteč stránky předmětu v IS MUNI.
// Nečte UČO ani žádné osobní údaje a neposílá nic na žádný server.

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request && request.action === 'scanPage') {
        try {
            const rawData = {
                title: document.title || '',
                h1: document.querySelector('h1')?.innerText || '',
                text: document.body?.innerText || ''
            };
            sendResponse({ success: true, raw: rawData });
        } catch (err) {
            sendResponse({ success: false, error: err?.message || 'Nepodařilo se přečíst stránku.' });
        }
    }
    return true;
});
