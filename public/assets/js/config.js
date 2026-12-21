// Centrální konfigurace webu isrozpis.cz
(function (global) {
    'use strict';

    global.ISROZPIS_CONFIG = {
        SITE_URL: 'https://isrozpis.cz',
        PLANNER_PATH: '/planovac/',
        // Po natočení stačí vložit odkaz na video (YouTube, Vimeo apod.).
        VIDEO_URL: '',
        // Po schválení v Chrome Web Store stačí vložit URL (např. https://chromewebstore.google.com/detail/...)
        CWS_URL: '',
        EXTENSION_ZIP_URL: '/downloads/isrozpis-rozsireni.zip',
        EXTENSION_VERSION: '2.0.0',

        // Samostatný účet jen na tampony (dedikovaný pro isrozpis.cz).
        TAMPON_ACCOUNT_FALLBACK: '2803688362/2010',

        CHARITA_OSTRAVA: {
            name: 'Charita Ostrava',
            accountNumber: '19-6352520277/0100',
            // VS 11163 = Hospic sv. Lukáše (Charita Ostrava)
            variableSymbol: '11163',
            bank: 'Komerční banka Ostrava',
            url: 'https://ostrava.charita.cz',
            defaultMessage: 'Dar - isrozpis.cz'
        },

        GOAL_STEP_CZK: 1000,
        THEME_UNLOCK_MIN_CZK: 100,
        REFRESH_INTERVAL_MINUTES: 30,
        STATS_ENDPOINT: '/api/tampon-stats',
        VERIFY_ENDPOINT: '/api/verify-donation',
        PURCHASES_URL: '/data/purchases.json',
        CONTACT_EMAIL: 'jan.zubik@isrozpis.cz'
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
