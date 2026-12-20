// RozpIS v2.0 — lokální popup (žádné API volání, žádný reload ostatních tabů).

document.addEventListener('DOMContentLoaded', () => {
    const PLANNER_URL = 'https://isrozpis.cz/planovac/';
    const MATCH_PATTERNS = [
        'isrozpis.cz/planovac',
        'localhost:8788/planovac',
        '127.0.0.1:8788/planovac'
    ];

    const scanBtn = document.getElementById('scanBtn');
    const openPlannerBtn = document.getElementById('openPlannerBtn');
    const copyJsonBtn = document.getElementById('copyJsonBtn');
    const statusEl = document.getElementById('status');
    const subjectsEl = document.getElementById('subjects');

    let scannedSubject = null;
    let scannedKeyHash = null;

    scanPage();

    scanBtn.addEventListener('click', () => {
        scanPage();
    });

    openPlannerBtn.addEventListener('click', () => {
        if (!scannedSubject) return;
        const payload = { subjects: [scannedSubject] };
        if (scannedKeyHash) payload.keyHash = scannedKeyHash;
        const encoded = encodeURIComponent(JSON.stringify(payload));
        const fullUrl = `${PLANNER_URL}#import=${encoded}`;

        chrome.tabs.query({}, (tabs) => {
            const matchedTabs = (tabs || []).filter((t) =>
                t.url && MATCH_PATTERNS.some((part) => t.url.toLowerCase().includes(part))
            );

            if (matchedTabs.length > 0) {
                const mainTab = matchedTabs[0];
                chrome.tabs.update(mainTab.id, { active: true, url: fullUrl });
                chrome.windows.update(mainTab.windowId, { focused: true });
            } else {
                chrome.tabs.create({ url: fullUrl });
            }
        });
    });

    copyJsonBtn.addEventListener('click', () => {
        if (!scannedSubject) return;
        const json = JSON.stringify({ subjects: [scannedSubject] }, null, 2);
        navigator.clipboard.writeText(json).then(() => {
            setStatus('success', 'JSON zkopírován do schránky.');
        }).catch(() => {
            setStatus('error', 'Nepodařilo se zkopírovat do schránky.');
        });
    });

    function setButtonsEnabled(enabled) {
        openPlannerBtn.disabled = !enabled;
        copyJsonBtn.disabled = !enabled;
    }

    function setStatus(type, message) {
        statusEl.className = `status-pill ${type}`;
        statusEl.innerHTML = '';
        const dot = document.createElement('div');
        dot.className = 'dot';
        const text = document.createElement('span');
        text.textContent = message;
        statusEl.appendChild(dot);
        statusEl.appendChild(text);
    }

    function showHint(message) {
        subjectsEl.innerHTML = '';
        const box = document.createElement('div');
        box.className = 'hint-card';
        box.textContent = message;
        subjectsEl.appendChild(box);
    }

    function displayResult(subject) {
        subjectsEl.innerHTML = '';

        const card = document.createElement('div');
        card.className = 'subject-card';

        const codeEl = document.createElement('div');
        codeEl.className = 'subject-code';
        codeEl.textContent = subject.id;

        const nameEl = document.createElement('div');
        nameEl.className = 'subject-name';
        nameEl.textContent = subject.name;

        const statsEl = document.createElement('div');
        statsEl.className = 'subject-stats';

        const lecBadge = document.createElement('div');
        lecBadge.className = 'stat-badge';
        lecBadge.textContent = `Přednášky: ${subject.lectures?.length || 0}`;

        const semBadge = document.createElement('div');
        semBadge.className = 'stat-badge';
        semBadge.textContent = `Semináře: ${subject.seminars?.length || 0}`;

        statsEl.appendChild(lecBadge);
        statsEl.appendChild(semBadge);
        card.appendChild(codeEl);
        card.appendChild(nameEl);
        card.appendChild(statsEl);
        subjectsEl.appendChild(card);
    }

    function scanPage() {
        scannedSubject = null;
        scannedKeyHash = null;
        setButtonsEnabled(false);
        setStatus('warning', 'Čtu otevřenou stránku…');
        subjectsEl.innerHTML = '';

        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const activeTab = tabs && tabs[0];
            if (!activeTab?.id) {
                setStatus('error', 'Nepodařilo se najít aktivní panel.');
                return;
            }

            if (activeTab.url && !activeTab.url.includes('is.muni.cz')) {
                setStatus('warning', 'Otevři stránku předmětu v IS MUNI');
                showHint('Jdi na is.muni.cz do sekce „Informace o předmětu“ a znovu klikni na ikonu RozpIS.');
                return;
            }

            chrome.tabs.sendMessage(activeTab.id, { action: 'scanPage' }, (response) => {
                if (chrome.runtime.lastError) {
                    setStatus('error', 'Obnov prosím stránku v IS (F5) a zkus to znovu.');
                    showHint('Rozšíření se k již otevřeným panelům připojí až po jejich obnovení.');
                    return;
                }

                if (!response || !response.success || !response.raw) {
                    setStatus('error', response?.error || 'Stránku se nepodařilo přečíst.');
                    return;
                }

                const parsed = globalThis.RozpisParser.parseScheduleSnapshot(response.raw);
                if (parsed && parsed.success && parsed.subject) {
                    scannedSubject = parsed.subject;
                    scannedKeyHash = response.keyHash || null;
                    displayResult(parsed.subject);
                    setButtonsEnabled(true);
                    setStatus('success', 'Předmět načten lokálně — připraveno!');
                } else {
                    setStatus('warning', 'Na této stránce nejsou data rozvrhu');
                    showHint(parsed?.error || 'Otevři v IS MUNI stránku „Informace o předmětu“.');
                }
            });
        });
    }
});
