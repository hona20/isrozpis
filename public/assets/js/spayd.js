// SPAYD (Český QR platební kód) — 100 % client-side, kompatibilní s browserem i Node.js.
(function (global) {
    'use strict';

    function czechAccountToIban(accountStr) {
        if (!accountStr || typeof accountStr !== 'string') return null;
        const cleaned = accountStr.replace(/\s+/g, '').trim();
        const parts = cleaned.split('/');
        if (parts.length !== 2) return null;

        const bankCode = parts[1].padStart(4, '0');
        if (!/^\d{4}$/.test(bankCode)) return null;

        let prefix = '000000';
        let account = parts[0];
        if (account.includes('-')) {
            const accParts = account.split('-');
            if (accParts.length !== 2) return null;
            prefix = accParts[0].padStart(6, '0');
            account = accParts[1].padStart(10, '0');
        } else {
            account = account.padStart(10, '0');
        }

        if (!/^\d{6}$/.test(prefix) || !/^\d{10}$/.test(account)) return null;

        const bban = bankCode + prefix + account;
        const numericStr = bban + '123500'; // CZ = 1235 + 00
        const remainder = BigInt(numericStr) % 97n;
        const checkDigits = String(98n - remainder).padStart(2, '0');
        return 'CZ' + checkDigits + bban;
    }

    function buildSpaydString({ accountNumber, amount, variableSymbol, message = 'isrozpis.cz' }) {
        const iban = czechAccountToIban(accountNumber);
        if (!iban) {
            throw new Error('Neplatné číslo účtu pro SPAYD QR kód.');
        }
        let spayd = `SPD*1.0*ACC:${iban}`;

        const numAmount = amount != null && amount !== '' ? Number(amount) : NaN;
        if (Number.isFinite(numAmount) && numAmount > 0) {
            spayd += `*AM:${numAmount.toFixed(2)}*CC:CZK`;
        } else {
            spayd += `*CC:CZK`;
        }

        if (variableSymbol) {
            const cleanVs = String(variableSymbol).replace(/\D/g, '').slice(0, 10);
            if (cleanVs) {
                spayd += `*X-VS:${cleanVs}`;
            }
        }

        if (message) {
            const cleanMsg = String(message)
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^A-Za-z0-9 .,\-_:/]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 60);
            if (cleanMsg) {
                spayd += `*MSG:${cleanMsg}`;
            }
        }

        spayd += '*';
        return spayd;
    }

    async function renderSpaydQrToDataUrl(params) {
        const qrLib = global.QRCode;
        if (!qrLib || typeof qrLib.toDataURL !== 'function') {
            throw new Error('Knihovna QRCode není načtená.');
        }
        const spayd = buildSpaydString(params);
        const dataUrl = await qrLib.toDataURL(spayd, {
            margin: 1,
            width: 240,
            errorCorrectionLevel: 'M',
            color: {
                dark: '#1b2426',
                light: '#ffffff'
            }
        });
        return { spayd, dataUrl };
    }

    const api = { czechAccountToIban, buildSpaydString, renderSpaydQrToDataUrl };
    global.RozpisSpayd = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
