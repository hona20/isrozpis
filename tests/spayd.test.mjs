import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/js/spayd.js';

const { czechAccountToIban, buildSpaydString } = globalThis.RozpisSpayd;

test('czechAccountToIban converts Charita Ostrava account properly', () => {
    const iban = czechAccountToIban('19-6352520277/0100');
    assert.match(iban, /^CZ\d{2}01000000196352520277$/);
    const rearranged = iban.slice(4) + iban.slice(0, 4);
    const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
    assert.equal(BigInt(numeric) % 97n, 1n);
});

test('czechAccountToIban handles accounts without prefix and rejects invalid input', () => {
    const iban = czechAccountToIban('3206214083/0800');
    assert.match(iban, /^CZ\d{2}08000000003206214083$/);
    assert.equal(czechAccountToIban('invalid'), null);
});

test('buildSpaydString formats amount, VS and strips diacritics', () => {
    const spayd = buildSpaydString({
        accountNumber: '19-6352520277/0100',
        amount: 100,
        variableSymbol: '77123456',
        message: 'Příspěvek – tampony na fakultu!'
    });
    assert.match(spayd, /^SPD\*1\.0\*ACC:CZ\d{2}01000000196352520277\*AM:100\.00\*CC:CZK\*X-VS:77123456\*MSG:Prispevek tampony na fakultu\*$/);
});

test('buildSpaydString omits AM when amount is null', () => {
    const spayd = buildSpaydString({
        accountNumber: '19-6352520277/0100',
        amount: null,
        message: 'Dar'
    });
    assert.ok(!spayd.includes('*AM:'));
    assert.ok(spayd.includes('*CC:CZK*'));
});
