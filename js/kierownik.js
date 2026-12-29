import { API_URL } from './config.js?v=d631e91a';
import { STATUSY, uzgodnij, krokiKapitana, krokTeraz, zrobione, esc, suma, postep, procent, odmiana, dataPl } from './wspolne.js?v=d631e91a';

const $ = id => document.getElementById(id);
const PRIORYTETY = ['Wysoki', 'Średni', 'Niski'];
const ADRES = /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/;
let dane = null, widok = 'tablica', kapitan = '', wybrane = new Set(), sort = { pole: 'kolejnosc', kier: 1 }, zajete = 0;

// ---------------------------------------------------------------- połączenie z arkuszem

const magazyn = {
  czytaj: k => sessionStorage.getItem(k) ?? localStorage.getItem(k),
  zapisz: (k, v, trwale) => (trwale ? localStorage : sessionStorage).setItem(k, v),
  usun: k => { sessionStorage.removeItem(k); localStorage.removeItem(k); }
};
const adres = () => API_URL || magazyn.czytaj('erc.adres') || '';

async function zapytaj(tresc, klucz = magazyn.czytaj('erc.klucz')) {
  let r;
  try {
    // text/plain nie wywołuje zapytania wstępnego, którego Apps Script nie obsługuje
    r = await fetch(adres(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...tresc, klucz }), signal: AbortSignal.timeout(45000) });
    r = await r.json();
  } catch { throw Object.assign(new Error(navigator.onLine ? 'Skrypt arkusza nie odpowiada. Sprawdź, czy we wdrożeniu Apps Script pole „Kto ma dostęp” ma wartość „Każdy”.' : 'Brak połączenia z internetem.'), { kod: 'SIEC' }); }
  if (!r.ok) throw Object.assign(new Error(r.blad), { kod: r.kod });
  return uzgodnij(r);
}

async function wykonaj(tresc, komunikat) {
  zajete++; document.body.classList.add('zapis');
  try { dane = await zapytaj(tresc); if (komunikat) powiadom(komunikat); return true; }
  catch (b) {
    if (b.kod === 'KLUCZ') { wyloguj(b.message); return false; }
    powiadom(b.message, true);
    if (tresc.akcja !== 'dane') try { dane = await zapytaj({ akcja: 'dane' }); } catch { /* zostają poprzednie dane */ }
    return false;
  } finally { zajete--; if (!zajete) document.body.classList.remove('zapis'); if (dane && !$('panel').hidden) rysuj(); }
}
const zmien = (ids, pola, komunikat, wersja) => wykonaj({ akcja: 'zmien', ids, pola, wersja }, komunikat);

function powiadom(t, zle) {
  const d = document.createElement('div'); d.textContent = t; if (zle) d.className = 'zle';
  $('powiadomienia').append(d); setTimeout(() => d.remove(), zle ? 8000 : 3500);
}

// ---------------------------------------------------------------- logowanie

function pokazLogowanie(blad = '') {
  $('panel').hidden = true; $('logowanie').hidden = false; $('poleAdres').hidden = !!API_URL;
  const f = $('formLogowania'); f.adres.value = adres(); f.adres.required = !API_URL; f.klucz.value = ''; f.querySelector('.blad').textContent = blad;
}
function wyloguj(blad) { magazyn.usun('erc.klucz'); dane = null; if ($('okno').open) $('okno').close(); pokazLogowanie(blad); }
$('formLogowania').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, p = f.querySelector('button'), b = f.querySelector('.blad'); b.textContent = '';
  if (!API_URL) { const a = f.adres.value.trim(); if (!ADRES.test(a)) { b.textContent = 'Adres powinien zaczynać się od https://script.google.com/macros/s/ i kończyć na /exec.'; return; } magazyn.zapisz('erc.adres', a, true); }
  p.disabled = true; p.textContent = 'Łączenie…';
  try { const k = f.klucz.value.trim(); dane = await zapytaj({ akcja: 'dane' }, k); magazyn.usun('erc.klucz'); magazyn.zapisz('erc.klucz', k, f.pamietaj.checked); otworz(); }
  catch (x) { b.textContent = x.message; }
  p.disabled = false; p.textContent = 'Otwórz panel';
});
$('wyloguj').onclick = () => wyloguj();
function otworz() { $('logowanie').hidden = true; $('panel').hidden = false; rysuj(); }

// ---------------------------------------------------------------- dane pomocnicze

const zad = id => dane.zadania.find(z => z.id === id);
const czekaNa = z => z.poprzedniki.filter(p => { const x = zad(p); return x && x.status !== 'Gotowe'; });
const dzis = () => { const t = new Date(); return new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const poTerminie = z => z.termin && z.termin < dzis() && z.status !== 'Gotowe';
const opcje = (lista, w, pusty) => (pusty !== undefined ? `<option value="">${esc(pusty)}</option>` : '') + lista.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}"${v === w ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
const osoby = z => { const l = dane.zespol.map(o => o.nazwa); return z?.wykonawca && !l.includes(z.wykonawca) ? [...l, z.wykonawca] : l; };
const kapitanowie = () => dane.kapitanowie || []; // starsza wersja skryptu nie zwraca ról
const SEKCJE = { 'Kapitan Kuźni': 'Kuźnia', 'Kapitan Iskry': 'Iskra', 'Kapitan Autopilota': 'Autopilot', 'Kapitan Skrzydeł': 'Skrzydła', 'Kapitan Odkryć': 'Odkrycia', 'Kapitan Rozgłosu': 'Rozgłos' };
const krotko = n => SEKCJE[n] || n;
const wToku = o => dane.zadania.filter(z => z.wykonawca === o && z.status === 'W toku').length;

function filtruj() {
  const q = $('szukaj').value.trim().toLowerCase(), p = $('fPodsystem').value, e = $('fEtap').value, o = $('fOsoba').value, k = $('fKapitan').value, g = $('fGotowe').checked;
  return dane.zadania.filter(z => (!q || `${z.id} ${z.nazwa} ${z.opis} ${z.kompetencje}`.toLowerCase().includes(q)) && (!p || z.podsystem === p) && (!e || z.etap === e)
    && (!k || z.kapitan === k) && (!o || (o === '-' ? !z.wykonawca : z.wykonawca === o)) && (!g || (z.status !== 'Gotowe' && !czekaNa(z).length)));
}

// ---------------------------------------------------------------- widoki

function rysuj() {
  const p = postep(dane.zadania), s = $('widok').scrollTop, kol = [...document.querySelectorAll('.kolumna ol')].map(o => o.scrollTop);
  $('podsumowanie').textContent = `Postęp ${procent(p.udzial, 1)}, ${dane.zadania.filter(z => z.status === 'Gotowe').length} z ${p.liczba} zadań`;
  $('wyloguj').textContent = 'Wyloguj: ' + dane.kto;
  for (const [id, l, t] of [['fPodsystem', dane.podsystemy, 'Wszystkie podsystemy'], ['fEtap', dane.etapy.map(e => [e.id, e.id + ' ' + e.nazwa]), 'Wszystkie etapy'], ['fKapitan', kapitanowie().map(k => k.nazwa), 'Wszyscy kapitanowie'], ['fOsoba', [['-', 'Bez wykonawcy'], ...osoby()], 'Wszyscy wykonawcy']]) $(id).innerHTML = opcje(l, $(id).value, t);
  document.querySelectorAll('nav button').forEach(b => b.dataset.widok === widok ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('filtry').hidden = widok === 'ustawienia' || widok === 'kapitanowie'; $('fKapitan').hidden = !kapitanowie().length;
  $('wyczysc').hidden = !($('szukaj').value || $('fPodsystem').value || $('fEtap').value || $('fKapitan').value || $('fOsoba').value || $('fGotowe').checked);
  ({ kapitanowie: rysujKapitanow, tablica: rysujTablice, backlog: rysujBacklog, zespol: rysujZespol, ustawienia: rysujUstawienia })[widok]();
  $('widok').scrollTop = s; document.querySelectorAll('.kolumna ol').forEach((o, i) => { o.scrollTop = kol[i] || 0; });
}

function kartaHtml(z) {
  const c = czekaNa(z), stany = [];
  if (z.termin && z.status !== 'Gotowe') stany.push(`<div class="stan${poTerminie(z) ? ' zly' : ''}">${poTerminie(z) ? 'Po terminie: ' : 'Termin: '}${dataPl(z.termin, { day: 'numeric', month: 'short' })}</div>`);
  if (c.length && z.status !== 'Gotowe') stany.push(`<div class="stan">Czeka na ${c.join(', ')}</div>`);
  return `<li class="zadanie" draggable="true" data-id="${esc(z.id)}"><div class="gora"><b>${esc(z.id)}</b><span>${z.kapitan ? `${esc(krotko(z.kapitan))}, krok ${z.krok}` : esc(z.podsystem)}</span><span${z.priorytet === 'Wysoki' ? ' class="wysoki"' : ''}>${z.priorytet === 'Wysoki' ? 'pilne, ' : ''}${z.punkty} pkt</span></div>
    <button class="nazwa" data-otworz="${esc(z.id)}">${esc(z.nazwa)}</button><select class="${z.wykonawca ? '' : 'brak'}" data-wykonawca="${esc(z.id)}" aria-label="Wykonawca zadania ${esc(z.id)}">${opcje(osoby(z), z.wykonawca, 'Przydziel wykonawcę')}</select>${stany.join('')}</li>`;
}
function rysujTablice() {
  const l = filtruj().sort((a, b) => a.kolejnosc - b.kolejnosc), lim = { 'W toku': dane.ustawienia.limitWToku, 'Do sprawdzenia': dane.ustawienia.limitSprawdzenie };
  $('widok').innerHTML = `<div class="tablica">${STATUSY.map(s => {
    const k = l.filter(z => z.status === s), n = dane.zadania.filter(z => z.status === s).length, m = lim[s];
    return `<section class="kolumna${m && n > m ? ' ponad' : ''}" data-status="${s}"><h2>${s}<span>${m ? `${n}, limit ${m}` : k.length}</span></h2><ol>${k.map(kartaHtml).join('') || '<li class="pusto">Brak zadań</li>'}</ol></section>`;
  }).join('')}</div>`;
}

const KOLUMNY = [['id', 'ID'], ['nazwa', 'Zadanie'], ['status', 'Status'], ['priorytet', 'Priorytet'], ['wykonawca', 'Wykonawca'], ['etap', 'Etap'], ['punkty', 'Punkty'], ['kolejnosc', 'Kolejność'], ['czeka', 'Czeka na']];
function rysujBacklog() {
  const w = z => ({ status: STATUSY.indexOf(z.status), priorytet: PRIORYTETY.indexOf(z.priorytet), czeka: czekaNa(z).length })[sort.pole] ?? z[sort.pole];
  const l = filtruj().filter(z => z.status !== 'Gotowe').sort((a, b) => { const x = w(a), y = w(b); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'pl')) * sort.kier || a.kolejnosc - b.kolejnosc; });
  const wid = new Set(l.map(z => z.id)); wybrane = new Set([...wybrane].filter(i => wid.has(i)));
  $('widok').innerHTML = `<table><thead><tr><th><input type="checkbox" id="wszystkie" aria-label="Zaznacz wszystkie"${l.length && wybrane.size === l.length ? ' checked' : ''}></th>${KOLUMNY.map(([k, n]) => `<th class="${k === 'punkty' || k === 'kolejnosc' ? 'l' : ''}" aria-sort="${sort.pole === k ? (sort.kier > 0 ? 'ascending' : 'descending') : 'none'}"><button data-sort="${k}">${n}${sort.pole === k ? (sort.kier > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}</tr></thead>
    <tbody>${l.map(z => `<tr class="${wybrane.has(z.id) ? 'wybrane' : ''}"><td><input type="checkbox" data-wybierz="${esc(z.id)}" aria-label="Zaznacz ${esc(z.id)}"${wybrane.has(z.id) ? ' checked' : ''}></td><td>${esc(z.id)}</td><td><button class="link" data-otworz="${esc(z.id)}">${esc(z.nazwa)}</button><div class="cichy">${z.kapitan ? `${esc(z.kapitan)}, krok ${z.krok}` : esc(z.podsystem)}</div></td>
      <td><select data-status-zadania="${esc(z.id)}" aria-label="Status ${esc(z.id)}">${opcje(STATUSY, z.status)}</select></td><td${z.priorytet === 'Wysoki' ? ' class="wysoki"' : ''}>${esc(z.priorytet)}</td><td><select data-wykonawca="${esc(z.id)}" aria-label="Wykonawca ${esc(z.id)}">${opcje(osoby(z), z.wykonawca, 'brak')}</select></td>
      <td>${esc(z.etap)}</td><td class="l">${z.punkty}</td><td class="l">${z.kolejnosc}</td><td>${czekaNa(z).join(', ')}</td></tr>`).join('') || '<tr><td colspan="10" class="pusto">Żadne zadanie nie spełnia warunków. Wyczyść filtry, aby zobaczyć cały backlog.</td></tr>'}</tbody></table>
    ${wybrane.size ? `<form id="zbiorcze"><b>Zaznaczono: ${wybrane.size}</b><select name="status" aria-label="Nowy status">${opcje(STATUSY, '', 'Status bez zmian')}</select><select name="wykonawca" aria-label="Nowy wykonawca">${opcje([['-', 'Usuń wykonawcę'], ...osoby()], '', 'Wykonawca bez zmian')}</select><select name="priorytet" aria-label="Nowy priorytet">${opcje(PRIORYTETY, '', 'Priorytet bez zmian')}</select><button class="glowny">Zastosuj</button><button type="button" id="odznacz">Odznacz</button></form>` : ''}`;
}

// Rozmowa z kapitanem: krok na teraz, dwa następne i cała droga w kolejności
function rysujKapitanow() {
  const role = kapitanowie();
  if (!role.length) { $('widok').innerHTML = '<p class="pusto">Aby zobaczyć kapitanów, wdróż w arkuszu nową wersję skryptu: Rozszerzenia, Apps Script, Wdróż, Zarządzaj wdrożeniami, Edytuj, Nowa wersja.</p>'; return; }
  const r = role.find(x => x.nazwa === kapitan) || role[0]; kapitan = r.nazwa;
  const l = krokiKapitana(dane.zadania, r.nazwa), teraz = krokTeraz(l, czekaNa), dalej = teraz ? l.filter(z => z.krok > teraz.krok && !zrobione(z)).slice(0, 2) : [], n = l.filter(z => z.status === 'Gotowe').length;
  const czeka = z => { const c = czekaNa(z); return c.length && z.status !== 'Gotowe' ? `<p class="czeka">Najpierw: ${c.map(p => { const x = zad(p); return `${esc(x.nazwa)} (${x.kapitan === r.nazwa ? `krok ${x.krok}` : esc(x.kapitan || p)})`; }).join('; ')}</p>` : ''; };
  const czas = z => `około ${z.punkty * 4} godz. pracy` + (z.termin ? `, termin ${dataPl(z.termin, { day: 'numeric', month: 'long' })}` : '');
  $('widok').innerHTML = `<div class="role">${role.map(x => { const k = krokiKapitana(dane.zadania, x.nazwa); return `<button data-kapitan="${esc(x.nazwa)}"${x.nazwa === r.nazwa ? ' aria-current="true"' : ''}><b>${esc(x.nazwa)}</b><span>${x.osoba ? esc(x.osoba) : 'szukamy osoby'}</span><span>${k.filter(z => z.status === 'Gotowe').length} z ${k.length}</span></button>`; }).join('')}</div>
  <section class="kapitan"><div class="opisRoli"><div><h2>${esc(r.nazwa)}</h2><p>${esc(r.zakres)}</p></div><label>Osoba<select data-osoba-kapitana="${esc(r.nazwa)}">${opcje(osoby(r.osoba && { wykonawca: r.osoba }), r.osoba, 'jeszcze nieprzypisana')}</select></label></div>
  ${teraz ? `<article class="teraz"><p class="nr">${n ? 'Krok na teraz' : 'Pierwszy krok'}: ${teraz.krok} z ${l.length}</p><h3>${esc(teraz.nazwa)}</h3>${czeka(teraz)}<p>${esc(teraz.opis)}</p>${teraz.kryterium ? `<p><b>Gotowe, gdy:</b> ${esc(teraz.kryterium)}</p>` : ''}
    <p class="cichy">${esc(teraz.id)}, ${esc(teraz.status)}, ${czas(teraz)}${teraz.wykonawca ? `, wykonuje ${esc(teraz.wykonawca)}` : ''}</p><p class="linki">${teraz.zasoby.filter(z => /^https?:\/\//.test(z.url)).map(z => `<a href="${esc(z.url)}" target="_blank" rel="noopener noreferrer">${esc(z.nazwa)}</a>`).join('')}<button data-otworz="${esc(teraz.id)}">Otwórz zadanie</button></p></article>`
    : `<article class="teraz"><h3>${l.length ? 'Wszystkie kroki są zrobione albo czekają na sprawdzenie' : 'Ta rola nie ma jeszcze zadań'}</h3></article>`}
  ${dalej.length ? `<h3 class="dalejTytul">Potem</h3><div class="dalej">${dalej.map(z => `<article><p class="nr">Krok ${z.krok}</p><h3><button class="link" data-otworz="${esc(z.id)}">${esc(z.nazwa)}</button></h3>${czeka(z)}<p class="cichy">${czas(z)}</p></article>`).join('')}</div>` : ''}
  <h3 class="dalejTytul">Cała droga</h3><ol class="droga">${l.map((z, i) => `${i && l[i - 1].etap === z.etap ? '' : `<li class="etap">${esc(z.etap)} ${esc(dane.etapy.find(e => e.id === z.etap)?.nazwa || '')}</li>`}<li class="${z.status === 'Gotowe' ? 'zrobiony' : z === teraz ? 'biezacy' : ''}"><span class="numer">${z.krok}</span><button class="link" data-otworz="${esc(z.id)}">${esc(z.nazwa)}</button><span class="cichy">${esc(z.status)}</span></li>`).join('')}</ol></section>`;
}

function rysujZespol() {
  const l = filtruj(), nieprz = l.filter(z => !z.wykonawca && z.status === 'Do zrobienia');
  const lista = (t, max = 12) => t.length ? `<ul>${t.slice(0, max).map(z => `<li><button data-otworz="${esc(z.id)}"><b>${esc(z.id)}</b> ${esc(z.nazwa)}</button> <span class="cichy">${esc(z.status)}, ${z.punkty} pkt</span></li>`).join('')}${t.length > max ? `<li class="cichy">oraz ${t.length - max} więcej</li>` : ''}</ul>` : '<p class="cichy">Brak otwartych zadań.</p>';
  $('widok').innerHTML = `<div class="osoby">${dane.zespol.map(o => {
    const t = l.filter(z => z.wykonawca === o.nazwa && z.status !== 'Gotowe').sort((a, b) => STATUSY.indexOf(b.status) - STATUSY.indexOf(a.status)), n = wToku(o.nazwa), lim = dane.ustawienia.limitOsoba, g = dane.zadania.filter(z => z.wykonawca === o.nazwa && z.status === 'Gotowe').length;
    return `<article class="osoba"><h2>${esc(o.nazwa)}</h2><p class="cichy">${esc([o.rola, o.kompetencje].filter(Boolean).join(', '))}</p><p${lim && n > lim ? ' class="blad"' : ''}>W toku: ${n}${lim ? `, limit ${lim}` : ''}. Otwarte punkty: ${suma(t, z => z.punkty)}. Ukończone zadania: ${g}.</p>${lista(t)}</article>`;
  }).join('')}<article class="osoba"><h2>Do przydzielenia</h2><p class="cichy">Zadania „Do zrobienia” bez wykonawcy</p>${lista(nieprz)}</article></div>
  <form class="formularz" id="nowaOsoba"><h2>Dodaj osobę</h2><div class="siatka"><label>Imię i nazwisko<input name="nazwa" required maxlength="80"></label><label>Rola<input name="rola" maxlength="80" placeholder="np. elektronika"></label><label>Kompetencje<input name="kompetencje" maxlength="200" placeholder="np. KiCad, lutowanie"></label></div><div><button class="glowny">Dodaj do zespołu</button></div></form>`;
}

function rysujUstawienia() {
  const u = dane.ustawienia;
  $('widok').innerHTML = `<form id="formUstawien" style="padding-top:18px">
    <div class="formularz"><h2>Ekran publiczny</h2><label>Komunikat<input name="komunikat" maxlength="140" value="${esc(u.komunikat)}" placeholder="np. Spotkanie koła w środę o 17:00"></label><label>Data rozpoczęcia zawodów<input name="dataZawodow" type="date" value="${esc(u.dataZawodow)}"></label></div>
    <div class="formularz"><h2>Limity pracy w toku</h2><div class="siatka"><label>W toku<input name="limitWToku" type="number" min="0" max="999" value="${u.limitWToku}"></label><label>Do sprawdzenia<input name="limitSprawdzenie" type="number" min="0" max="999" value="${u.limitSprawdzenie}"></label><label>Na jedną osobę<input name="limitOsoba" type="number" min="0" max="999" value="${u.limitOsoba}"></label></div><p class="cichy">Wartość 0 wyłącza limit.</p></div>
    <div class="formularz"><h2>Planowane terminy etapów</h2><div class="siatka">${dane.etapy.map(e => `<label>${esc(e.id)} ${esc(e.nazwa)}<input type="date" data-etap="${esc(e.id)}" value="${esc(e.termin)}"></label>`).join('')}</div></div>
    <button class="glowny">Zapisz ustawienia</button></form>`;
}

// ---------------------------------------------------------------- okno zadania

function otworzZadanie(id) {
  const z = id ? zad(id) : { id: '', nazwa: '', status: 'Backlog', priorytet: 'Średni', wykonawca: '', termin: '', podsystem: $('fPodsystem').value || dane.podsystemy[0], etap: $('fEtap').value || dane.etapy[0].id, punkty: 1, poprzedniki: [], opis: '', kryterium: '', kompetencje: '', zasoby: [], uwagi: '' };
  if (!z) return;
  const c = czekaNa(z), nast = id ? dane.zadania.filter(x => x.poprzedniki.includes(id)).map(x => x.id) : [], zas = [0, 1, 2].map(i => z.zasoby[i] || { nazwa: '', url: '' });
  $('okno').innerHTML = `<form data-id="${esc(z.id)}" data-wersja="${esc(z.wersja || '')}"><div class="naglowek"><h2 id="oknoTytul">${id ? esc(z.id) + ' ' + esc(z.nazwa) : 'Nowe zadanie'}</h2><button type="button" data-zamknij>Zamknij</button></div><div class="tresc">
    ${c.length && z.status !== 'Gotowe' ? `<p>Czeka na: ${c.map(p => `${esc(p)} ${esc(zad(p).nazwa)}`).join('; ')}</p>` : ''}
    <label>Nazwa<input name="nazwa" required maxlength="200" value="${esc(z.nazwa)}"></label>
    <div class="siatka"><label>Status<select name="status">${opcje(STATUSY, z.status)}</select></label><label>Wykonawca<select name="wykonawca">${opcje(osoby(z), z.wykonawca, 'brak')}</select></label>${kapitanowie().length ? `<label>Kapitan<select name="kapitan">${opcje(kapitanowie().map(k => k.nazwa), z.kapitan || '', id ? 'brak' : 'według podsystemu')}</select></label>` : ''}<label>Termin<input name="termin" type="date" value="${esc(z.termin)}"></label><label>Priorytet<select name="priorytet">${opcje(PRIORYTETY, z.priorytet)}</select></label><label>Podsystem<select name="podsystem">${opcje(dane.podsystemy, z.podsystem)}</select></label><label>Etap<select name="etap">${opcje(dane.etapy.map(e => [e.id, e.id + ' ' + e.nazwa]), z.etap)}</select></label></div>
    <label>Opis<textarea name="opis" rows="5" maxlength="2000">${esc(z.opis)}</textarea></label><label>Kryterium odbioru<textarea name="kryterium" maxlength="2000">${esc(z.kryterium)}</textarea></label>
    <div class="siatka"><label>Punkty<input name="punkty" type="number" min="0" max="100" step="0.5" value="${z.punkty}"></label><label>Kompetencje<input name="kompetencje" value="${esc(z.kompetencje)}"></label></div>
    <label>Poprzedniki<input name="poprzedniki" value="${esc(z.poprzedniki.join(', '))}" placeholder="np. OR-02, EL-04"></label>${nast.length ? `<p class="cichy">Na to zadanie czekają: ${nast.join(', ')}</p>` : ''}
    <fieldset><legend>Zasoby</legend>${zas.map((r, i) => `<div class="zasob"><input data-zn="${i}" value="${esc(r.nazwa)}" placeholder="Nazwa" aria-label="Nazwa zasobu ${i + 1}"><input data-zu="${i}" type="url" value="${esc(r.url)}" placeholder="https://" aria-label="Adres zasobu ${i + 1}">${/^https?:\/\//.test(r.url) ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Otwórz</a>` : '<span></span>'}</div>`).join('')}</fieldset>
    <label>Uwagi<textarea name="uwagi" maxlength="2000">${esc(z.uwagi)}</textarea></label>
    </div><div class="stopka"><p class="blad" role="alert"></p><button class="glowny">${id ? 'Zapisz zmiany' : 'Dodaj zadanie'}</button></div></form>`;
  otwarte = polaFormularza($('okno').querySelector('form'));
  $('okno').showModal();
}
const polaFormularza = f => {
  const o = {}; for (const n of ['nazwa', 'status', 'wykonawca', 'termin', 'priorytet', 'podsystem', 'etap', 'opis', 'kryterium', 'kompetencje', 'uwagi']) o[n] = f.elements[n].value.trim();
  if (f.elements.kapitan) o.kapitan = f.elements.kapitan.value;
  o.punkty = Number(f.elements.punkty.value); o.poprzedniki = f.elements.poprzedniki.value.toUpperCase().split(/[\s,;]+/).filter(Boolean);
  o.zasoby = [0, 1, 2].map(i => ({ nazwa: f.querySelector(`[data-zn="${i}"]`).value.trim(), url: f.querySelector(`[data-zu="${i}"]`).value.trim() })).filter(r => r.url); return o;
};
// porównanie ze stanem z chwili otwarcia: zmiany wprowadzone w tym czasie przez inne osoby zostają zachowane
let otwarte = null;
const zmienione = f => { const n = polaFormularza(f), o = {}; for (const k in n) if (JSON.stringify(n[k]) !== JSON.stringify(otwarte[k])) o[k] = n[k]; return o; };
$('okno').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, id = f.dataset.id, p = f.querySelector('.glowny'), pola = id ? zmienione(f) : polaFormularza(f);
  if (!Object.keys(pola).length) { $('okno').close(); return; }
  const zle = (pola.poprzedniki || []).filter(x => !zad(x)); if (zle.length) { f.querySelector('.blad').textContent = 'Nie ma zadania ' + zle.join(', '); return; }
  p.disabled = true; f.querySelector('.blad').textContent = '';
  const ok = await (id ? zmien([id], pola, `Zapisano ${id}`, f.dataset.wersja) : wykonaj({ akcja: 'dodaj', pola }, 'Dodano zadanie'));
  p.disabled = false; if (ok) $('okno').close(); else if (dane) { f.querySelector('.blad').textContent = 'Nie zapisano. Zapisz ponownie, aby nanieść swoje zmiany na aktualną wersję.'; const z = id && zad(id); if (z) f.dataset.wersja = z.wersja; }
});
$('okno').addEventListener('click', e => { if (e.target.closest('[data-zamknij]')) $('okno').close(); });

// ---------------------------------------------------------------- zdarzenia

function przenies(id, status, pola = {}) {
  const z = zad(id), n = dane.zadania.filter(x => x.status === status && x.id !== id).length + 1, u = dane.ustawienia, lim = status === 'W toku' ? u.limitWToku : status === 'Do sprawdzenia' ? u.limitSprawdzenie : 0;
  if (z.status !== status) {
    if (lim && n > lim) powiadom(`Przekroczony limit kolumny „${status}”: ${n} z ${lim}`, true);
    if (status === 'W toku' && z.wykonawca && u.limitOsoba && wToku(z.wykonawca) + 1 > u.limitOsoba) powiadom(`${z.wykonawca} przekracza limit zadań w toku`, true);
    if (status === 'W toku' && czekaNa(z).length) powiadom(`${id} czeka jeszcze na ${czekaNa(z).join(', ')}`, true);
    pola.status = status;
  }
  if (!Object.keys(pola).length) return;
  Object.assign(z, pola); rysuj(); zmien([id], pola, pola.status ? `${id}: ${status}` : `Zmieniono kolejność ${id}`);
}

document.querySelectorAll('nav button').forEach(b => { b.onclick = () => { widok = b.dataset.widok; rysuj(); $('widok').scrollTop = 0; }; });
for (const id of ['fPodsystem', 'fEtap', 'fKapitan', 'fOsoba', 'fGotowe']) $(id).addEventListener('change', rysuj);
$('szukaj').addEventListener('input', rysuj);
$('wyczysc').onclick = () => { $('szukaj').value = ''; for (const id of ['fPodsystem', 'fEtap', 'fKapitan', 'fOsoba']) $(id).value = ''; $('fGotowe').checked = false; rysuj(); };
$('odswiez').onclick = () => wykonaj({ akcja: 'dane' }, 'Wczytano aktualne dane');
$('nowe').onclick = () => otworzZadanie('');

$('widok').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.otworz) otworzZadanie(t.dataset.otworz);
  else if (t.dataset.kapitan) { kapitan = t.dataset.kapitan; rysuj(); $('widok').scrollTop = 0; }
  else if (t.dataset.sort) { sort = { pole: t.dataset.sort, kier: sort.pole === t.dataset.sort ? -sort.kier : 1 }; rysuj(); }
  else if (t.id === 'odznacz') { wybrane.clear(); rysuj(); }
});
$('widok').addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.wykonawca) { const z = zad(d.wykonawca); z.wykonawca = t.value; zmien([z.id], { wykonawca: t.value }, t.value ? `${z.id}: ${t.value}` : `${z.id}: usunięto wykonawcę`); }
  else if (d.osobaKapitana) wykonaj({ akcja: 'kapitan', kapitan: d.osobaKapitana, osoba: t.value }, t.value ? `${d.osobaKapitana}: ${t.value}` : `${d.osobaKapitana}: usunięto osobę`);
  else if (d.statusZadania) przenies(d.statusZadania, t.value);
  else if (d.wybierz) { t.checked ? wybrane.add(d.wybierz) : wybrane.delete(d.wybierz); rysuj(); }
  else if (t.id === 'wszystkie') { wybrane = t.checked ? new Set([...document.querySelectorAll('[data-wybierz]')].map(x => x.dataset.wybierz)) : new Set(); rysuj(); }
});
$('widok').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'zbiorcze') {
    const pola = {}; if (f.status.value) pola.status = f.status.value; if (f.priorytet.value) pola.priorytet = f.priorytet.value; if (f.wykonawca.value) pola.wykonawca = f.wykonawca.value === '-' ? '' : f.wykonawca.value;
    if (!Object.keys(pola).length) return powiadom('Wybierz, co zmienić w zaznaczonych zadaniach', true);
    const n = wybrane.size; if (await zmien([...wybrane], pola, `Zmieniono ${n} ${odmiana(n, 'zadanie', 'zadania', 'zadań')}`)) { wybrane.clear(); rysuj(); }
  } else if (f.id === 'nowaOsoba') wykonaj({ akcja: 'dodajOsobe', nazwa: f.nazwa.value.trim(), rola: f.rola.value.trim(), kompetencje: f.kompetencje.value.trim() }, 'Dodano osobę');
  else if (f.id === 'formUstawien') {
    const u = {}, terminy = {}; for (const k of ['komunikat', 'dataZawodow', 'limitWToku', 'limitSprawdzenie', 'limitOsoba']) { const v = f.elements[k].type === 'number' ? Number(f.elements[k].value) : f.elements[k].value.trim(); if (v !== dane.ustawienia[k]) u[k] = v; }
    f.querySelectorAll('[data-etap]').forEach(x => { if (x.value !== dane.etapy.find(y => y.id === x.dataset.etap).termin) terminy[x.dataset.etap] = x.value; });
    if (Object.keys(u).length || Object.keys(terminy).length) wykonaj({ akcja: 'ustawienia', ustawienia: u, terminy }, 'Zapisano ustawienia'); else powiadom('Brak zmian do zapisania');
  }
});

// przeciąganie kart; bez myszy status zmienia się w oknie zadania lub w backlogu
let ciagniete = null;
const oczysc = () => document.querySelectorAll('.cel,.przed').forEach(x => x.classList.remove('cel', 'przed'));
$('widok').addEventListener('dragstart', e => { const k = e.target.closest?.('.zadanie'); if (!k) return; ciagniete = k.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ciagniete); k.classList.add('ciagniete'); });
$('widok').addEventListener('dragend', () => { ciagniete = null; oczysc(); document.querySelector('.ciagniete')?.classList.remove('ciagniete'); });
$('widok').addEventListener('dragover', e => { const k = e.target.closest('.kolumna'); if (!k || !ciagniete) return; e.preventDefault(); oczysc(); k.classList.add('cel'); const z = e.target.closest('.zadanie'); if (z && z.dataset.id !== ciagniete) z.classList.add('przed'); });
$('widok').addEventListener('drop', e => {
  const k = e.target.closest('.kolumna'); if (!k || !ciagniete) return; e.preventDefault();
  const id = ciagniete, s = k.dataset.status, nad = e.target.closest('.zadanie')?.dataset.id, l = dane.zadania.filter(z => z.status === s && z.id !== id).sort((a, b) => a.kolejnosc - b.kolejnosc), pola = {};
  ciagniete = null; oczysc(); if (nad === id) return;
  if (nad) { const i = l.findIndex(z => z.id === nad), g = l[i - 1]; pola.kolejnosc = g ? (g.kolejnosc + l[i].kolejnosc) / 2 : l[i].kolejnosc - 10; }
  else if (zad(id).status === s && l.length) pola.kolejnosc = l.at(-1).kolejnosc + 10;
  przenies(id, s, pola);
});

// ciche odświeżanie, gdy nikt nie edytuje
setInterval(() => { if (dane && !zajete && !$('okno').open && !wybrane.size && widok !== 'ustawienia' && document.visibilityState === 'visible' && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) wykonaj({ akcja: 'dane' }); }, 90000);

(async () => {
  if (!magazyn.czytaj('erc.klucz') || !adres()) return pokazLogowanie();
  try { dane = await zapytaj({ akcja: 'dane' }); otworz(); } catch (b) { if (b.kod === 'KLUCZ') wyloguj(b.message); else pokazLogowanie(b.message); }
})();
