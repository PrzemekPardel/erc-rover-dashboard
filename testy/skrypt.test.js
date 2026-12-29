// Uruchomienie: node --test testy/
const test = require('node:test'), assert = require('node:assert'), utworz = require('./atrapa.js');

const NAGL = ['ID', 'Zadanie', 'Status', 'Priorytet', 'Wykonawca', 'Termin', 'Podsystem', 'Etap', 'Punkty', 'Poprzedniki', 'Czeka na', 'Opis', 'Kryterium odbioru', 'Kompetencje', 'Zasób 1', 'Zasób 2', 'Zasób 3', 'Rozpoczęto', 'Zakończono', 'Kolejność', 'Uwagi', 'Kapitan', 'Krok'];
const wiersz = (id, nazwa, status, punkty, poprz, kol) => [id, nazwa, status, 'Średni', '', '', 'Kadłub', 'E1', punkty, poprz, '', 'opis poufny', 'kryterium', 'CAD', '=HYPERLINK("https://example.org/a";"Rysunek")', '', '', '', '', kol, '', 'Kapitan Kuźni', kol / 10];
const nowy = () => {
  const s = utworz({
    'Zadania': [NAGL, wiersz('KD-01', 'Pierwsze', 'Do zrobienia', 3, '', 10), wiersz('KD-02', 'Drugie', 'Backlog', 5, 'KD-01', 20), wiersz('KD-03', 'Trzecie', 'Backlog', 2, 'KD-02', 30)],
    'Zespół': [['Imię i nazwisko', 'Rola', 'Kompetencje'], ['Osoba Testowa', 'mechanika', 'CAD']],
    'Kapitanowie': [['Kapitan', 'Osoba', 'Zakres'], ['Kapitan Kuźni', '', 'mechanika'], ['Kapitan Skrzydeł', '', 'dron']],
    'Etapy': [['Etap', 'Nazwa', 'Planowany termin'], ['E1', 'Projekt', '']],
    'Ustawienia': [['Ustawienie', 'Wartość', 'Podsystemy', 'Skrót'], ['Limit: W toku', 12, 'Wszystkie', ''], ['Limit: Do sprawdzenia', 6, 'Kadłub', 'KD'], ['Limit na osobę', 2, 'Dron', 'DR'], ['Data zawodów', '', '', ''], ['Komunikat na dashboard', '', '', ''], ['', '', 'Próby', 'PR']],
    'Dziennik': [['Czas', 'Kto', 'ID', 'Pole', 'Było', 'Jest']],
    'Historia': [['Data', 'Punkty: wszystkie', 'Punkty: gotowe', 'Punkty: w toku', 'Punkty: do sprawdzenia', 'Postęp']]
  });
  s.k = s.klucz('Koordynator'); s.zmien = (ids, pola, wersja) => s.post({ klucz: s.k, akcja: 'zmien', ids, pola, wersja });
  s.zad = (d, id) => d.zadania.find(z => z.id === id); return s;
};

test('dane publiczne nie zawierają opisów, osób ani linków', () => {
  const s = nowy(); s.zmien(['KD-01'], { wykonawca: 'Osoba Testowa' });
  const t = JSON.stringify(s.get()); for (const x of ['poufny', 'Osoba Testowa', 'example.org', 'Koordynator', 'zespol']) assert.ok(!t.includes(x), x);
});
test('bez poprawnego klucza nie ma dostępu', () => {
  const s = nowy(); for (const klucz of [undefined, '', 'abc', 'constructor', '__proto__']) assert.equal(s.post({ klucz, akcja: 'dane' }).kod, 'KLUCZ');
  const stary = s.k; s.klucz('Koordynator'); assert.equal(s.post({ klucz: stary, akcja: 'dane' }).kod, 'KLUCZ');
});
test('zmiana statusu wpisuje daty, dziennik i historię', () => {
  const s = nowy(); let d = s.zmien(['KD-01'], { status: 'Gotowe', wykonawca: 'Osoba Testowa' }); const z = s.zad(d, 'KD-01');
  assert.equal(z.status, 'Gotowe'); assert.ok(z.rozpoczeto && z.zakonczono); assert.equal(s.karty['Dziennik'].length, 3); assert.equal(s.karty['Dziennik'][1][1], 'Koordynator');
  assert.deepEqual(d.historia.map(h => [h.wszystkie, h.gotowe]), [[10, 3]]);
  d = s.zmien(['KD-01'], { status: 'W toku' }); assert.equal(s.zad(d, 'KD-01').zakonczono, ''); assert.equal(d.historia.length, 1);
});
test('zmiana zbiorcza', () => { const s = nowy(), d = s.zmien(['KD-02', 'KD-03'], { status: 'Do zrobienia', priorytet: 'Wysoki' }); assert.equal(d.zadania.filter(z => z.status === 'Do zrobienia' && z.priorytet === 'Wysoki').length, 2); });
test('nieaktualna wersja jest odrzucana', () => {
  const s = nowy(), w = s.zad(s.post({ klucz: s.k, akcja: 'dane' }), 'KD-01').wersja; assert.ok(s.zmien(['KD-01'], { punkty: 4 }, w).ok);
  assert.equal(s.zmien(['KD-01'], { punkty: 8 }, w).kod, 'KONFLIKT'); assert.equal(s.karty['Zadania'][1][8], 4);
});
test('błędne wartości nie zmieniają arkusza', () => {
  const s = nowy(), przed = JSON.stringify(s.karty['Zadania']);
  for (const p of [{ status: 'Inny' }, { wykonawca: 'Nieznany' }, { termin: '1.02.2027' }, { punkty: -1 }, { poprzedniki: ['XX-99'] }, { nazwa: ' ' }, { obce: 1 }, { status: 'Gotowe', zasoby: [{ nazwa: 'x', url: 'javascript:1' }] }]) assert.equal(s.zmien(['KD-01'], p).ok, false, JSON.stringify(p));
  assert.equal(s.zmien(['KD-01'], { poprzedniki: ['KD-03'] }).ok, false); assert.equal(s.zmien(['KD-01', 'KD-99'], { status: 'Gotowe' }).ok, false);
  assert.equal(JSON.stringify(s.karty['Zadania']), przed);
});
test('tekst nie staje się formułą, zasoby zapisują się jako linki', () => {
  const s = nowy(), d = s.zmien(['KD-01'], { uwagi: '=IMPORTXML("a")', zasoby: [{ nazwa: 'Karta "A"', url: 'https://example.org/b' }] });
  assert.equal(s.srodowisko.tekst_('=A1'), "'=A1"); assert.deepEqual(s.zad(d, 'KD-01').zasoby, [{ url: 'https://example.org/b', nazwa: 'Karta "A"' }]);
});
test('dodawanie zadania, osoby i ustawień', () => {
  const s = nowy(); let d = s.post({ klucz: s.k, akcja: 'dodaj', pola: { nazwa: 'Czwarte', podsystem: 'Kadłub', etap: 'E1', poprzedniki: ['KD-03'] } });
  assert.equal(d.nowe, 'KD-04'); assert.equal(s.zad(d, 'KD-04').kolejnosc, 40);
  d = s.post({ klucz: s.k, akcja: 'dodajOsobe', nazwa: 'Druga Osoba', rola: 'elektronika' }); assert.equal(d.zespol.length, 2);
  assert.equal(s.post({ klucz: s.k, akcja: 'dodajOsobe', nazwa: 'Druga Osoba' }).ok, false);
  d = s.post({ klucz: s.k, akcja: 'ustawienia', ustawienia: { komunikat: 'Spotkanie', limitOsoba: 3, dataZawodow: '2027-09-01' }, terminy: { E1: '2027-01-31' } });
  assert.deepEqual([d.ustawienia.komunikat, d.ustawienia.limitOsoba, d.ustawienia.dataZawodow, d.etapy[0].termin], ['Spotkanie', 3, '2027-09-01', '2027-01-31']); assert.equal(s.get().ustawienia.komunikat, 'Spotkanie');
});
test('podsystemy i skróty pochodzą z karty Ustawienia', () => {
  const s = nowy(); assert.deepEqual(s.get().podsystemy, ['Kadłub', 'Dron', 'Próby']);
  const d = s.post({ klucz: s.k, akcja: 'dodaj', pola: { nazwa: 'Lot', podsystem: 'Dron', etap: 'E1' } }); assert.equal(d.nowe, 'DR-01');
  assert.equal(s.zmien(['KD-01'], { podsystem: 'Próby' }).ok, true); assert.equal(s.zmien(['KD-01'], { podsystem: 'Wszystkie' }).ok, false);
});
test('ręczna zmiana statusu w arkuszu', () => {
  const s = nowy(); s.karty['Zadania'][1][2] = 'W toku'; s.srodowisko.onEdit({ range: s.listy['Zadania'].getRange(2, 3), oldValue: 'Do zrobienia' });
  assert.ok(s.karty['Zadania'][1][17] instanceof Date); assert.equal(s.karty['Dziennik'][1][3], 'Status');
});
test('kapitan zadania i przypięcie osoby do roli', () => {
  const s = nowy(); let d = s.post({ klucz: s.k, akcja: 'dodaj', pola: { nazwa: 'Czwarte', podsystem: 'Kadłub', etap: 'E1' } });
  assert.equal(s.zad(d, d.nowe).kapitan, 'Kapitan Kuźni'); assert.equal(s.zad(d, 'KD-02').krok, 2);
  d = s.zmien(['KD-01'], { kapitan: 'Kapitan Skrzydeł' }); assert.equal(s.zad(d, 'KD-01').kapitan, 'Kapitan Skrzydeł'); assert.equal(s.zmien(['KD-01'], { kapitan: 'Bosman' }).ok, false);
  const przypnij = (kapitan, osoba) => s.post({ klucz: s.k, akcja: 'kapitan', kapitan, osoba });
  assert.equal(przypnij('Kapitan Kuźni', 'Osoba Testowa').kapitanowie[0].osoba, 'Osoba Testowa'); assert.equal(przypnij('Kapitan Kuźni', 'Nieznana').ok, false); assert.equal(przypnij('Bosman', '').ok, false);
  assert.ok(!JSON.stringify(s.get()).includes('Osoba Testowa')); assert.equal(przypnij('Kapitan Kuźni', '').kapitanowie[0].osoba, '');
});
test('zmiana numeru kroku nie wywołuje konfliktu', () => {
  const s = nowy(), w = s.zad(s.post({ klucz: s.k, akcja: 'dane' }), 'KD-01').wersja; s.karty['Zadania'][1][22] = 9; assert.ok(s.zmien(['KD-01'], { punkty: 4 }, w).ok);
});
