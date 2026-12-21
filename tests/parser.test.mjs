import test from 'node:test';
import assert from 'node:assert/strict';
import '../extension/parser.js';

const { parseScheduleSnapshot, parseLine, extractInstructor } = globalThis.RozpisParser;

test('parseLine handles regular, odd and even weeks', () => {
    const a = parseLine('každé pondělí 10:00–11:40 P21, doc. Novák');
    assert.deepEqual(a, { day: 'Po', block: 2, week: 'both', room: 'P21' });

    const b = parseLine('každé liché úterý 14:00-15:40 [U34]');
    assert.equal(b.day, 'Ut');
    assert.equal(b.block, 4);
    assert.equal(b.week, 'odd');
    assert.equal(b.room, 'U34');

    const c = parseLine('každou sudou středu 8:00–9:40 K201');
    assert.equal(c.day, 'St');
    assert.equal(c.block, 1);
    assert.equal(c.week, 'even');
    assert.equal(c.room, 'K201');
});

test('parseScheduleSnapshot parses glued seminar lines and cleans [i]', () => {
    const res = parseScheduleSnapshot({
        title: 'MP803Z Občanské právo [i] - Informace o předmětu',
        h1: 'MP803Z Občanské právo',
        text: `
Kód předmětu: MP803Z
Rozvrh
každé pondělí 10:00–11:40 P1, prof. Fiala
Rozvrh seminárních/paralelních skupin:
MP803Z/01: každé úterý 12:00–13:40 S1, E. ŠmakalováMP803Z/02: každou sudou středu 14:00–15:40 S2, J. Novotný
Předpoklady
žádné
`
    });

    assert.equal(res.success, true);
    assert.equal(res.subject.id, 'MP803Z');
    assert.equal(res.subject.name, 'Občanské právo');
    assert.equal(res.subject.lectures.length, 1);
    assert.equal(res.subject.seminars.length, 2);
    assert.equal(res.subject.seminars[0].group, 'MP803Z/01');
    assert.equal(res.subject.seminars[1].group, 'MP803Z/02');
    assert.equal(res.subject.seminars[1].week, 'even');
    assert.equal(res.subject.seminars[1].day, 'St');
});

test('parseScheduleSnapshot fails cleanly on non-course pages', () => {
    const res = parseScheduleSnapshot({
        title: 'Úvodní stránka IS MUNI',
        h1: 'Vítejte',
        text: 'Tady žádný rozvrh není.'
    });
    assert.equal(res.success, false);
    assert.ok(res.error);
});

test('parseScheduleSnapshot handles glued lowercase-k codes (MP810Zk) and skips sidebar Rozvrh menu', () => {
    const res = parseScheduleSnapshot({
        title: 'PrF:MP810Zk Lidská práva a soudnictví - Informace o předmětu',
        h1: 'PrF:MP810Zk Lidská práva a soudnictví - Informace o předmětu',
        text: `Moje aplikace
Pošta
Kalendář
Rozvrh
Stream 140
Katalog
MP810Zk Lidská práva a soudnictví
Rozvrh
Po 23. 2. až Pá 22. 5. Čt 14:00–15:40 140
Rozvrh seminárních/paralelních skupin:
MP810Zk/01: Po 2. 3. až Pá 22. 5. každé liché pondělí 8:00–9:40 160, L. KřičkováMP810Zk/02: Po 2. 3. až Pá 22. 5. každé sudé pondělí 8:00–9:40 160, V. ŠimíčekMP810Zk/03: Po 2. 3. až Pá 22. 5. každou sudou středu 14:00–15:40 042, A. KrálováMP810Zk/22: Rozvrh nebyl do ISu vložen. V. Šimíček
Omezení zápisu do předmětu`
    });

    assert.equal(res.success, true);
    assert.equal(res.subject.id, 'MP810Zk');
    assert.equal(res.subject.name, 'Lidská práva a soudnictví');
    assert.equal(res.subject.lectures.length, 1);
    assert.equal(res.subject.lectures[0].day, 'Ct');
    assert.equal(res.subject.lectures[0].block, 4);
    assert.equal(res.subject.lectures[0].room, '140');
    assert.equal(res.subject.seminars.length, 3);
    assert.deepEqual(
        res.subject.seminars.map((s) => [s.group, s.day, s.block, s.week, s.room, s.instructor]),
        [
            ['MP810Zk/01', 'Po', 1, 'odd', '160', 'L. Křičková'],
            ['MP810Zk/02', 'Po', 1, 'even', '160', 'V. Šimíček'],
            ['MP810Zk/03', 'St', 4, 'even', '042', 'A. Králová']
        ]
    );
});

test('extractInstructor handles hyphenated names, double initials, [i], glued codes and multiple instructors', () => {
    assert.equal(
        extractInstructor('MP810Zk/01: Po 2. 3. až Pá 22. 5. každé liché pondělí 8:00–9:40 160, L. Křičková'),
        'L. Křičková'
    );
    assert.equal(
        extractInstructor('MP810Zk/02: každou středu 10:00–11:40 025, A. Nováková-Svobodová [i]'),
        'A. Nováková-Svobodová'
    );
    assert.equal(
        extractInstructor('MP810Zk/03: každé úterý 12:00–13:40 214, M. J. NovákMP810Zk/04: Po'),
        'M. J. Novák'
    );
    assert.equal(
        extractInstructor('MP810Zk/05: každý čtvrtek 14:00–15:40 160, L. Křičková, T. Boková'),
        'L. Křičková, T. Boková'
    );
});

test('parseLine checks odd/even parity only before time so surnames Sudová/Lichý stay both weeks', () => {
    assert.equal(parseLine('každé pondělí 10:00–11:40 160, J. Sudová').week, 'both');
    assert.equal(parseLine('každý čtvrtek 12:00–13:40 258, M. Lichý').week, 'both');
    assert.equal(parseLine('každé sudé pondělí 10:00–11:40 160, M. Lichý').week, 'even');
    assert.equal(parseLine('každé liché úterý 14:00–15:40 258, J. Sudová').week, 'odd');
});

test('parseScheduleSnapshot does not split lines on numeric ratios like 12/03', () => {
    const res = parseScheduleSnapshot({
        title: 'MP900Z Testovací předmět - Informace o předmětu',
        h1: 'MP900Z Testovací předmět',
        text: `MP900Z Testovací předmět
Rozvrh
každé pondělí 10:00–11:40 140
Rozvrh seminárních/paralelních skupin:
MP900Z/01: každé úterý 12:00–13:40 120 12/03, J. Novák
Omezení`
    });
    assert.equal(res.success, true);
    assert.equal(res.subject.seminars.length, 1);
    assert.equal(res.subject.seminars[0].instructor, 'J. Novák');
});
