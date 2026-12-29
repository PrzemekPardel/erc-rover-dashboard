/**
 * ExpANSe i trANSit: połączenie arkusza Kanban z dashboardami.
 *
 * doGet   zwraca dane publiczne, bez nazwisk, opisów i linków.
 * doPost  obsługuje panel kierownika. Wymaga klucza koordynatora nadanego
 *         w arkuszu: menu Kanban > Dodaj koordynatora.
 */
const KARTY = { zadania: 'Zadania', zespol: 'Zespół', etapy: 'Etapy', ustawienia: 'Ustawienia', dziennik: 'Dziennik', historia: 'Historia', kapitanowie: 'Kapitanowie' };
const STATUSY = ['Backlog', 'Do zrobienia', 'W toku', 'Do sprawdzenia', 'Gotowe'];
const PRIORYTETY = ['Wysoki', 'Średni', 'Niski'];
const POLA = {
  nazwa: 'Zadanie', status: 'Status', priorytet: 'Priorytet', wykonawca: 'Wykonawca', termin: 'Termin', podsystem: 'Podsystem',
  etap: 'Etap', punkty: 'Punkty', poprzedniki: 'Poprzedniki', opis: 'Opis', kryterium: 'Kryterium odbioru',
  kompetencje: 'Kompetencje', kolejnosc: 'Kolejność', uwagi: 'Uwagi', kapitan: 'Kapitan'
};
const USTAWIENIA = { limitWToku: 'Limit: W toku', limitSprawdzenie: 'Limit: Do sprawdzenia', limitOsoba: 'Limit na osobę', dataZawodow: 'Data zawodów', komunikat: 'Komunikat na dashboard' };

// ---------------------------------------------------------------- menu

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Kanban')
    .addItem('Dodaj koordynatora', 'dodajKoordynatora')
    .addItem('Cofnij dostęp koordynatora', 'usunKoordynatora')
    .addSeparator()
    .addItem('Włącz dzienny zapis postępu', 'wlaczDziennyZapis')
    .addToUi();
}

function dodajKoordynatora() {
  const ui = SpreadsheetApp.getUi();
  const odp = ui.prompt('Nowy koordynator', 'Imię i nazwisko osoby, która będzie zarządzać zadaniami:', ui.ButtonSet.OK_CANCEL);
  const osoba = odp.getResponseText().trim();
  if (odp.getSelectedButton() !== ui.Button.OK || !osoba) return;
  const klucz = nadajKlucz_(osoba);
  ui.alert('Klucz dostępu: ' + osoba, klucz + '\n\nSkopiuj klucz teraz. Nie da się go później odczytać, można tylko nadać nowy.', ui.ButtonSet.OK);
}

function usunKoordynatora() {
  const ui = SpreadsheetApp.getUi();
  const lista = koordynatorzy_();
  const osoby = Object.keys(lista).map(k => lista[k]);
  if (!osoby.length) { ui.alert('Nie nadano jeszcze żadnego klucza.'); return; }
  const odp = ui.prompt('Cofnij dostęp', 'Osoby z dostępem: ' + osoby.join(', ') + '\n\nWpisz imię i nazwisko:', ui.ButtonSet.OK_CANCEL);
  if (odp.getSelectedButton() !== ui.Button.OK) return;
  const osoba = odp.getResponseText().trim();
  const przed = Object.keys(lista).length;
  Object.keys(lista).forEach(k => { if (lista[k] === osoba) delete lista[k]; });
  zapiszKoordynatorow_(lista);
  ui.alert(Object.keys(lista).length < przed ? 'Dostęp cofnięty: ' + osoba : 'Nie znaleziono osoby: ' + osoba);
}

function wlaczDziennyZapis() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'zapiszHistorie').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('zapiszHistorie').timeBased().everyDays(1).atHour(23).create();
  zapiszHistorie();
  SpreadsheetApp.getUi().alert('Postęp będzie zapisywany codziennie około 23:00 w karcie Historia.');
}

// ---------------------------------------------------------------- klucze

function koordynatorzy_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty('koordynatorzy') || '{}'); }
function zapiszKoordynatorow_(o) { PropertiesService.getScriptProperties().setProperty('koordynatorzy', JSON.stringify(o)); }
function skrot_(tekst) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(tekst), Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function nadajKlucz_(osoba) {
  const klucz = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const lista = koordynatorzy_();
  Object.keys(lista).forEach(k => { if (lista[k] === osoba) delete lista[k]; });
  lista[skrot_(klucz)] = osoba;
  zapiszKoordynatorow_(lista);
  return klucz;
}

// ---------------------------------------------------------------- odczyt

function arkusz_(nazwa) {
  const a = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nazwa);
  if (!a) throw new Error('Brak karty ' + nazwa);
  return a;
}
function strefa_() { return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); }
function data_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, strefa_(), 'yyyy-MM-dd');
  const m = /^\d{4}-\d{2}-\d{2}/.exec(String(v || ''));
  return m ? m[0] : '';
}
function dzis_() { return Utilities.parseDate(Utilities.formatDate(new Date(), strefa_(), 'yyyy-MM-dd'), strefa_(), 'yyyy-MM-dd'); }

/** Zwraca wiersze karty jako obiekty; klucze to nagłówki kolumn. */
function tabela_(nazwa) {
  const a = arkusz_(nazwa), zakres = a.getDataRange(), w = zakres.getValues(), nagl = w[0].map(String);
  const f = nazwa === KARTY.zadania ? zakres.getFormulas() : null;
  const wiersze = [];
  for (let i = 1; i < w.length; i++) {
    if (w[i][0] === '') continue;
    const o = { _wiersz: i + 1, _formuly: f ? f[i] : null };
    nagl.forEach((n, k) => { if (n) o[n] = w[i][k]; });
    wiersze.push(o);
  }
  return { arkusz: a, nagl: nagl, wiersze: wiersze };
}

function link_(formula, wartosc) {
  const m = /^=\s*HYPERLINK\(\s*"((?:[^"]|"")*)"\s*[;,]\s*"((?:[^"]|"")*)"\s*\)/i.exec(formula || '');
  if (m) return { url: m[1].replace(/""/g, '"'), nazwa: m[2].replace(/""/g, '"') };
  return /^https?:\/\//.test(String(wartosc)) ? { url: String(wartosc), nazwa: String(wartosc) } : null;
}

/** Podsystemy i skróty identyfikatorów z karty Ustawienia (kolumny Podsystemy i Skrót). */
function skroty_() {
  const w = arkusz_(KARTY.ustawienia).getDataRange().getValues(), nagl = w[0].map(String), p = nagl.indexOf('Podsystemy'), k = nagl.indexOf('Skrót'), o = {};
  if (p < 0 || k < 0) throw new Error('Brak kolumn Podsystemy i Skrót w karcie Ustawienia');
  w.slice(1).forEach(r => { if (r[p] !== '' && r[k] !== '') o[String(r[p])] = String(r[k]); });
  return o;
}

function zadanie_(w, nagl) {
  const z = {
    id: String(w['ID']), nazwa: String(w['Zadanie']), status: STATUSY.indexOf(w['Status']) < 0 ? 'Backlog' : w['Status'],
    priorytet: String(w['Priorytet'] || 'Średni'), wykonawca: String(w['Wykonawca'] || ''), termin: data_(w['Termin']),
    podsystem: String(w['Podsystem']), etap: String(w['Etap']), punkty: Number(w['Punkty']) || 0,
    poprzedniki: String(w['Poprzedniki'] || '').split(/[\s,;]+/).filter(String),
    opis: String(w['Opis'] || ''), kryterium: String(w['Kryterium odbioru'] || ''), kompetencje: String(w['Kompetencje'] || ''),
    zasoby: [1, 2, 3].map(n => { const k = nagl.indexOf('Zasób ' + n); return k < 0 ? null : link_(w._formuly[k], w['Zasób ' + n]); }).filter(Boolean),
    rozpoczeto: data_(w['Rozpoczęto']), zakonczono: data_(w['Zakończono']), kolejnosc: Number(w['Kolejność']) || 0, uwagi: String(w['Uwagi'] || ''),
    kapitan: String(w['Kapitan'] || '')
  };
  z.wersja = skrot_(JSON.stringify(z)).slice(0, 16);
  z.krok = Number(w['Krok']) || 0; // liczony w arkuszu, zmienia się także po edycji innych zadań, więc nie wchodzi do wersji
  return z;
}

function ustawienia_() {
  const o = {}, t = tabela_(KARTY.ustawienia).wiersze;
  Object.keys(USTAWIENIA).forEach(k => {
    const w = t.filter(x => x['Ustawienie'] === USTAWIENIA[k])[0], v = w ? w['Wartość'] : '';
    o[k] = k === 'dataZawodow' ? data_(v) : k === 'komunikat' ? String(v || '') : Number(v) || 0;
  });
  return o;
}

/** Role kapitanów z karty Kapitanowie: nazwa, zakres i przypięta osoba. */
function kapitanowie_() {
  return tabela_(KARTY.kapitanowie).wiersze.map(w => ({ nazwa: String(w['Kapitan']), osoba: String(w['Osoba'] || ''), zakres: String(w['Zakres'] || '') }));
}

function dane_(publiczne) {
  const t = tabela_(KARTY.zadania), u = ustawienia_();
  const zadania = t.wiersze.map(w => zadanie_(w, t.nagl));
  const etapy = tabela_(KARTY.etapy).wiersze.map(w => ({ id: String(w['Etap']), nazwa: String(w['Nazwa']), termin: data_(w['Planowany termin']) }));
  const historia = tabela_(KARTY.historia).wiersze.map(w => ({ data: data_(w['Data']), wszystkie: Number(w['Punkty: wszystkie']) || 0, gotowe: Number(w['Punkty: gotowe']) || 0 }));
  const wynik = { ok: true, czas: new Date().toISOString(), podsystemy: Object.keys(skroty_()), etapy: etapy, historia: historia };
  if (publiczne) {
    wynik.ustawienia = { dataZawodow: u.dataZawodow, komunikat: u.komunikat };
    wynik.zadania = zadania.map(z => ({ id: z.id, nazwa: z.nazwa, status: z.status, podsystem: z.podsystem, etap: z.etap, punkty: z.punkty, kolejnosc: z.kolejnosc, zakonczono: z.zakonczono }));
  } else {
    wynik.ustawienia = u;
    wynik.zadania = zadania;
    wynik.zespol = tabela_(KARTY.zespol).wiersze.map(w => ({ nazwa: String(w['Imię i nazwisko']), rola: String(w['Rola'] || ''), kompetencje: String(w['Kompetencje'] || '') }));
    wynik.kapitanowie = kapitanowie_();
  }
  return wynik;
}

// ---------------------------------------------------------------- zapis

function tekst_(v, max) {
  const s = String(v === null || v === undefined ? '' : v).trim().slice(0, max || 2000);
  return /^[=+\-@']/.test(s) ? "'" + s : s;
}
function dataZapis_(v) {
  if (!v) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Nieprawidłowa data: ' + v);
  return Utilities.parseDate(v, strefa_(), 'yyyy-MM-dd');
}
function zListy_(v, lista, opis) { if (lista.indexOf(v) < 0) throw new Error('Nieprawidłowa wartość, ' + opis + ': ' + v); return v; }

/** Sprawdza wartość pola i zwraca postać do zapisania w komórce. */
function wartosc_(pole, v, kontekst) {
  switch (pole) {
    case 'status': return zListy_(v, STATUSY, 'status');
    case 'priorytet': return zListy_(v, PRIORYTETY, 'priorytet');
    case 'podsystem': return zListy_(v, Object.keys(kontekst.skroty), 'podsystem');
    case 'etap': return zListy_(v, kontekst.etapy, 'etap');
    case 'wykonawca': return v ? zListy_(v, kontekst.osoby, 'wykonawca') : '';
    case 'kapitan': return v ? zListy_(v, kontekst.kapitanowie, 'kapitan') : '';
    case 'termin': return dataZapis_(v);
    case 'punkty': case 'kolejnosc': {
      const n = Number(v);
      if (!isFinite(n) || (pole === 'punkty' && (n < 0 || n > 100))) throw new Error('Nieprawidłowa liczba: ' + v);
      return n;
    }
    case 'poprzedniki': {
      const p = (Array.isArray(v) ? v : String(v).split(/[\s,;]+/)).filter(String);
      p.forEach(x => zListy_(x, kontekst.ids, 'poprzednik'));
      return p.join(', ');
    }
    case 'nazwa': if (!String(v || '').trim()) throw new Error('Zadanie musi mieć nazwę'); return tekst_(v, 200);
    default: return tekst_(v);
  }
}

function sprawdzCykl_(id, poprzedniki, mapa) {
  const stos = poprzedniki.slice(), byly = {};
  while (stos.length) {
    const x = stos.pop();
    if (x === id) throw new Error('Zależność tworzy pętlę: ' + id);
    if (byly[x]) continue;
    byly[x] = true;
    (mapa[x] || []).forEach(p => stos.push(p));
  }
}

function dziennik_(kto, id, pole, bylo, jest) {
  arkusz_(KARTY.dziennik).appendRow([Utilities.formatDate(new Date(), strefa_(), 'yyyy-MM-dd HH:mm:ss'), tekst_(kto), id, pole, tekst_(bylo), tekst_(jest)]);
}

function datyStatusu_(t, wiersz, w, status) {
  const kol = n => t.nagl.indexOf(n) + 1, dzis = dzis_();
  if (['W toku', 'Do sprawdzenia', 'Gotowe'].indexOf(status) >= 0 && !w['Rozpoczęto']) t.arkusz.getRange(wiersz, kol('Rozpoczęto')).setValue(dzis);
  if (status === 'Gotowe') { if (!w['Zakończono']) t.arkusz.getRange(wiersz, kol('Zakończono')).setValue(dzis); }
  else if (w['Zakończono']) t.arkusz.getRange(wiersz, kol('Zakończono')).setValue('');
}

function zasobyFormuly_(zasoby) {
  const l = (zasoby || []).slice(0, 3).map(z => {
    const url = String(z.url || '').trim();
    if (!/^https?:\/\/[^\s"]+$/.test(url)) throw new Error('Nieprawidłowy adres zasobu: ' + url);
    const nazwa = String(z.nazwa || url).trim().slice(0, 120).replace(/"/g, '""');
    return '=HYPERLINK("' + url + '";"' + nazwa + '")';
  });
  while (l.length < 3) l.push('');
  return l;
}

function kontekst_(t) {
  const mapa = {};
  t.wiersze.forEach(w => { mapa[String(w['ID'])] = String(w['Poprzedniki'] || '').split(/[\s,;]+/).filter(String); });
  return {
    ids: Object.keys(mapa), mapa: mapa, skroty: skroty_(),
    etapy: tabela_(KARTY.etapy).wiersze.map(w => String(w['Etap'])),
    osoby: tabela_(KARTY.zespol).wiersze.map(w => String(w['Imię i nazwisko'])),
    kapitanowie: kapitanowie_().map(x => x.nazwa)
  };
}

/** Zmienia wskazane pola w jednym lub wielu zadaniach. */
function zmien_(kto, dane) {
  const t = tabela_(KARTY.zadania), k = kontekst_(t), pola = dane.pola || {}, ids = dane.ids || [];
  const zapis = {};
  Object.keys(pola).forEach(p => { if (POLA[p]) zapis[p] = wartosc_(p, pola[p], k); else if (p !== 'zasoby') throw new Error('Nieznane pole: ' + p); });
  const formuly = pola.zasoby ? zasobyFormuly_(pola.zasoby) : null;
  const wiersze = ids.map(id => {
    const w = t.wiersze.filter(x => String(x['ID']) === id)[0];
    if (!w) throw new Error('Nie ma zadania ' + id);
    if (dane.wersja && ids.length === 1 && zadanie_(w, t.nagl).wersja !== dane.wersja) throw new Error('KONFLIKT');
    if ('poprzedniki' in zapis) sprawdzCykl_(id, zapis.poprzedniki.split(', ').filter(String), k.mapa);
    return w;
  });
  wiersze.forEach(w => {
    Object.keys(zapis).forEach(p => {
      const n = POLA[p], stare = w[n] instanceof Date ? data_(w[n]) : String(w[n]), nowe = zapis[p] instanceof Date ? data_(zapis[p]) : String(zapis[p]);
      if (stare === nowe) return;
      t.arkusz.getRange(w._wiersz, t.nagl.indexOf(n) + 1).setValue(zapis[p]);
      if (p !== 'kolejnosc') dziennik_(kto, String(w['ID']), n, stare, nowe);
      if (p === 'status') datyStatusu_(t, w._wiersz, w, zapis[p]);
    });
    if (formuly) formuly.forEach((f, i) => {
      const kom = t.arkusz.getRange(w._wiersz, t.nagl.indexOf('Zasób ' + (i + 1)) + 1);
      if (f) kom.setFormula(f); else kom.setValue('');
    });
  });
}

/** Kapitan, który ma najwięcej zadań w danym podsystemie. */
function kapitanPodsystemu_(t, podsystem) {
  const n = {};
  t.wiersze.forEach(w => { const k = String(w['Kapitan'] || ''); if (k && String(w['Podsystem']) === podsystem) n[k] = (n[k] || 0) + 1; });
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
}

function dodaj_(kto, dane) {
  const t = tabela_(KARTY.zadania), k = kontekst_(t), pola = Object.assign({ status: 'Backlog', priorytet: 'Średni', punkty: 1 }, dane.pola);
  ['nazwa', 'podsystem', 'etap'].forEach(p => { if (!pola[p]) throw new Error('Brak pola: ' + POLA[p]); });
  const skrot = k.skroty[zListy_(pola.podsystem, Object.keys(k.skroty), 'podsystem')];
  const nr = k.ids.filter(i => i.indexOf(skrot + '-') === 0).reduce((m, i) => Math.max(m, Number(i.slice(skrot.length + 1)) || 0), 0) + 1;
  const id = skrot + '-' + ('0' + nr).slice(-2);
  if (!pola.kapitan) pola.kapitan = kapitanPodsystemu_(t, pola.podsystem);
  if (!('kolejnosc' in pola)) pola.kolejnosc = t.wiersze.reduce((m, w) => Math.max(m, Number(w['Kolejność']) || 0), 0) + 10;
  const zapis = {};
  Object.keys(pola).forEach(p => { if (POLA[p]) zapis[p] = wartosc_(p, pola[p], k); });
  const formuly = zasobyFormuly_(pola.zasoby);
  const ostatni = t.wiersze.length ? t.wiersze[t.wiersze.length - 1]._wiersz : 1, wiersz = ostatni + 1;
  if (ostatni > 1) t.arkusz.getRange(ostatni, 1, 1, t.nagl.length).copyTo(t.arkusz.getRange(wiersz, 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  t.arkusz.getRange(wiersz, 1).setValue(id);
  Object.keys(zapis).forEach(p => t.arkusz.getRange(wiersz, t.nagl.indexOf(POLA[p]) + 1).setValue(zapis[p]));
  formuly.forEach((f, i) => { if (f) t.arkusz.getRange(wiersz, t.nagl.indexOf('Zasób ' + (i + 1)) + 1).setFormula(f); });
  datyStatusu_(t, wiersz, {}, zapis.status);
  dziennik_(kto, id, 'Zadanie', '', 'dodane: ' + pola.nazwa);
  return id;
}

function dodajOsobe_(kto, dane) {
  const nazwa = tekst_(dane.nazwa, 80);
  if (!nazwa) throw new Error('Podaj imię i nazwisko');
  const t = tabela_(KARTY.zespol);
  if (t.wiersze.some(w => String(w['Imię i nazwisko']) === nazwa)) throw new Error('Ta osoba jest już na liście');
  const wiersz = t.wiersze.length ? t.wiersze[t.wiersze.length - 1]._wiersz + 1 : 2;
  t.arkusz.getRange(wiersz, 1, 1, 3).setValues([[nazwa, tekst_(dane.rola, 80), tekst_(dane.kompetencje, 200)]]);
  dziennik_(kto, '', 'Zespół', '', nazwa);
}

/** Przypina osobę z karty Zespół do roli kapitana albo usuwa przypięcie, gdy osoba jest pusta. */
function przypnijKapitana_(kto, dane) {
  const t = tabela_(KARTY.kapitanowie), w = t.wiersze.filter(x => String(x['Kapitan']) === dane.kapitan)[0], osoba = String(dane.osoba || '');
  if (!w) throw new Error('Nie ma roli: ' + dane.kapitan);
  if (osoba) zListy_(osoba, tabela_(KARTY.zespol).wiersze.map(x => String(x['Imię i nazwisko'])), 'osoba');
  if (String(w['Osoba'] || '') === osoba) return;
  t.arkusz.getRange(w._wiersz, t.nagl.indexOf('Osoba') + 1).setValue(osoba);
  dziennik_(kto, '', dane.kapitan, w['Osoba'], osoba);
}

function zmienUstawienia_(kto, dane) {
  const t = tabela_(KARTY.ustawienia);
  Object.keys(dane.ustawienia || {}).forEach(k => {
    if (!USTAWIENIA[k]) throw new Error('Nieznane ustawienie: ' + k);
    const w = t.wiersze.filter(x => x['Ustawienie'] === USTAWIENIA[k])[0], v = dane.ustawienia[k];
    if (!w) throw new Error('Brak ustawienia w arkuszu: ' + USTAWIENIA[k]);
    let z;
    if (k === 'dataZawodow') z = dataZapis_(v);
    else if (k === 'komunikat') z = tekst_(v, 140);
    else { z = Number(v); if (!(z >= 0 && z <= 999)) throw new Error('Nieprawidłowy limit: ' + v); }
    t.arkusz.getRange(w._wiersz, 2).setValue(z);
  });
  const e = tabela_(KARTY.etapy);
  Object.keys(dane.terminy || {}).forEach(id => {
    const w = e.wiersze.filter(x => String(x['Etap']) === id)[0];
    if (!w) throw new Error('Nie ma etapu ' + id);
    e.arkusz.getRange(w._wiersz, e.nagl.indexOf('Planowany termin') + 1).setValue(dataZapis_(dane.terminy[id]));
  });
  dziennik_(kto, '', 'Ustawienia', '', 'zmienione');
}

/** Dopisuje lub aktualizuje dzisiejszy wiersz w karcie Historia. */
function zapiszHistorie() {
  SpreadsheetApp.flush();
  const suma = {};
  tabela_(KARTY.zadania).wiersze.forEach(w => { suma[w['Status']] = (suma[w['Status']] || 0) + (Number(w['Punkty']) || 0); });
  const razem = Object.keys(suma).reduce((a, s) => a + suma[s], 0), t = tabela_(KARTY.historia), dzis = dzis_();
  const jest = t.wiersze.filter(w => data_(w['Data']) === data_(dzis))[0];
  const wiersz = jest ? jest._wiersz : (t.wiersze.length ? t.wiersze[t.wiersze.length - 1]._wiersz : 1) + 1;
  const gotowe = suma['Gotowe'] || 0;
  t.arkusz.getRange(wiersz, 1, 1, 6).setValues([[dzis, razem, gotowe, suma['W toku'] || 0, suma['Do sprawdzenia'] || 0, razem ? gotowe / razem : 0]]);
  t.arkusz.getRange(wiersz, 1).setNumberFormat('yyyy-mm-dd');
  t.arkusz.getRange(wiersz, 6).setNumberFormat('0.0%');
  CacheService.getScriptCache().remove('publiczne');
}

// ---------------------------------------------------------------- zmiany ręczne w arkuszu

function onEdit(e) {
  const zakres = e.range, a = zakres.getSheet();
  if (a.getName() !== KARTY.zadania) return;
  const t = tabela_(KARTY.zadania), kol = t.nagl.indexOf('Status') + 1;
  if (zakres.getColumn() > kol || zakres.getLastColumn() < kol) return;
  const kto = (e.user && e.user.getEmail && e.user.getEmail()) || 'zmiana w arkuszu';
  t.wiersze.filter(w => w._wiersz >= zakres.getRow() && w._wiersz <= zakres.getLastRow()).forEach(w => {
    datyStatusu_(t, w._wiersz, w, w['Status']);
    dziennik_(kto, String(w['ID']), 'Status', zakres.getNumRows() === 1 ? e.oldValue || '' : '', w['Status']);
  });
}

// ---------------------------------------------------------------- HTTP

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet() {
  try {
    const pamiec = CacheService.getScriptCache(), gotowe = pamiec.get('publiczne');
    if (gotowe) return ContentService.createTextOutput(gotowe).setMimeType(ContentService.MimeType.JSON);
    const tekst = JSON.stringify(dane_(true));
    if (tekst.length < 90000) pamiec.put('publiczne', tekst, 30);
    return ContentService.createTextOutput(tekst).setMimeType(ContentService.MimeType.JSON);
  } catch (b) { return json_({ ok: false, blad: String(b.message || b) }); }
}

function doPost(e) {
  let blokada = null;
  try {
    const dane = JSON.parse(e.postData.contents);
    const kto = koordynatorzy_()[skrot_(dane.klucz || '')];
    if (!kto) return json_({ ok: false, kod: 'KLUCZ', blad: 'Nieprawidłowy klucz dostępu' });
    let nowe = null;
    if (dane.akcja !== 'dane') {
      blokada = LockService.getScriptLock();
      if (!blokada.tryLock(15000)) return json_({ ok: false, blad: 'Arkusz jest zajęty, spróbuj ponownie' });
      if (dane.akcja === 'zmien') zmien_(kto, dane);
      else if (dane.akcja === 'dodaj') nowe = dodaj_(kto, dane);
      else if (dane.akcja === 'dodajOsobe') dodajOsobe_(kto, dane);
      else if (dane.akcja === 'kapitan') przypnijKapitana_(kto, dane);
      else if (dane.akcja === 'ustawienia') zmienUstawienia_(kto, dane);
      else return json_({ ok: false, blad: 'Nieznana operacja' });
      zapiszHistorie();
      SpreadsheetApp.flush();
    }
    const wynik = dane_(false);
    wynik.kto = kto;
    if (nowe) wynik.nowe = nowe;
    return json_(wynik);
  } catch (b) {
    const t = String(b.message || b);
    return json_({ ok: false, kod: t === 'KONFLIKT' ? 'KONFLIKT' : 'BLAD', blad: t === 'KONFLIKT' ? 'Ktoś zmienił to zadanie w międzyczasie. Wczytano aktualną wersję.' : t });
  } finally { if (blokada) blokada.releaseLock(); }
}
