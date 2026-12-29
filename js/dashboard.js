import { API_URL } from './config.js?v=d631e91a';
import { esc, uzgodnij, postep, stanPaczek, procent, odmiana, dataPl, dniDo } from './wspolne.js?v=d631e91a';

const NAZWY = { Dron: 'Dron trANSit' };      // nazwa wyświetlana zamiast nazwy podsystemu z arkusza
const nazwa = p => NAZWY[p] || p;
const $ = id => document.getElementById(id);
const param = new URLSearchParams(location.search);
const ruch = param.get('ruch') === '1' || !matchMedia('(prefers-reduced-motion:reduce)').matches;
const pionowy = matchMedia('(max-width:900px),(max-aspect-ratio:1/1)');
const ODSWIEZANIE = 60000, UJECIE = 10000, STRONA = 12000;
let dane = null, scena = null;

// ---------------------------------------------------------------- dane

async function pobierz(url) {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const d = await r.json(); if (!d.ok) throw new Error(d.blad); return uzgodnij(d);
}
async function odswiez() {
  try { dane = await pobierz(API_URL || 'dane/stan.json'); }
  catch (b) {
    console.warn('Nie udało się pobrać danych:', b);
    if (!dane) try { dane = await pobierz('dane/stan.json'); } catch { $('zrodlo').textContent = 'Brak połączenia z danymi, ponawiam próbę.'; return; }
  }
  rysuj();
}

// ---------------------------------------------------------------- widok

const pasek = p => `<i class="gotowe" style="width:${p.udzial * 100}%"></i><i class="wtoku" style="width:${p.udzialWToku * 100}%"></i>`;
function ustawPasek(el, p) {
  if (!el.children.length) el.innerHTML = '<i class="gotowe"></i><i class="wtoku"></i>';
  requestAnimationFrame(() => { el.children[0].style.width = p.udzial * 100 + '%'; el.children[1].style.width = p.udzialWToku * 100 + '%'; });
}

function rysuj() {
  const z = dane.zadania, p = postep(z), gotowe = z.filter(x => x.status === 'Gotowe').length;
  $('procent').textContent = procent(p.udzial, p.udzial > 0 && p.udzial < .1 ? 1 : 0);
  ustawPasek($('pasekGlowny'), p);
  $('liczby').textContent = `Ukończono ${gotowe} z ${z.length} zadań, ${z.filter(x => x.status === 'W toku').length} w toku, ${z.filter(x => x.status === 'Do sprawdzenia').length} do sprawdzenia`;
  const u = dane.ustawienia || {}, dni = u.dataZawodow ? dniDo(u.dataZawodow) : -1;
  $('odliczanie').hidden = dni < 0;
  if (dni >= 0) $('odliczanie').textContent = dni === 0 ? 'Zawody ERC zaczynają się dzisiaj' : `${dni} ${odmiana(dni, 'dzień', 'dni', 'dni')} do European Rover Challenge`;
  $('komunikat').hidden = !u.komunikat; $('komunikat').textContent = u.komunikat || '';

  const stan = {};
  $('podsystemy').innerHTML = dane.podsystemy.map(n => {
    const s = stan[n] = postep(z.filter(x => x.podsystem === n));
    return `<li data-p="${esc(n)}"><span>${esc(nazwa(n))}</span><div class="pasek">${pasek(s)}</div><b>${procent(s.udzial)}</b></li>`;
  }).join('');
  $('etapy').firstElementChild.innerHTML = dane.etapy.map(e => {
    const s = postep(z.filter(x => x.etap === e.id));
    return `<li><span class="n">${esc(e.nazwa)}</span><div class="pasek">${pasek(s)}</div><span class="d">${procent(s.udzial)}${e.termin ? ', do ' + dataPl(e.termin, { day: 'numeric', month: 'numeric', year: 'numeric' }) : ''}</span></li>`;
  }).join('');
  const czas = new Date(dane.czas);
  $('zrodlo').textContent = 'Stan z ' + czas.toLocaleString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  scena?.ustawPostep(stan); strona(0); podpisz();
}

// ---------------------------------------------------------------- lista zmieniana co kilkanaście sekund

let nrStrony = 0;
function strony() {
  const wg = s => dane.zadania.filter(z => z.status === s).sort((a, b) => a.kolejnosc - b.kolejnosc), w = [];
  const n = pionowy.matches ? 5 : 2;
  const dodaj = (tytul, l) => { for (let i = 0; i < Math.min(l.length, 3 * n); i += n) w.push({ tytul, zadania: l.slice(i, i + n) }); };
  dodaj('Teraz w toku', wg('W toku')); dodaj('Do sprawdzenia', wg('Do sprawdzenia')); dodaj('Najbliższe zadania', wg('Do zrobienia'));
  dodaj('Ostatnio ukończone', wg('Gotowe').sort((a, b) => b.zakonczono.localeCompare(a.zakonczono)).slice(0, n));
  const p = stanPaczek(dane.zadania); if (p.length) w.push({ tytul: 'Paczki z częściami', paczki: p });
  if (dane.historia.length > 2) w.push({ tytul: 'Postęp w czasie', wykres: dane.historia });
  return w;
}
const STANY_PACZEK = { czeka: 'czeka', trwa: 'w toku', pelna: 'skompletowana', zlozona: 'złożona' };
const paczki = l => `<ol class="paczki">${l.map(p => `<li class="${p.stan}" aria-label="Paczka ${p.litera}: ${STANY_PACZEK[p.stan]}">${p.litera}</li>`).join('')}</ol><p class="legenda">${['trwa', 'pelna', 'zlozona'].map(s => `<span><i class="k ${s}"></i>${STANY_PACZEK[s]}</span>`).join('')}</p>`;
function wykres(h) {
  const W = 420, H = 210, l = 40, d = 26, t0 = Date.parse(h[0].data), t1 = Date.parse(h.at(-1).data) || t0 + 1, y = v => 10 + (H - d - 10) * (1 - v), x = t => l + (W - l - 12) * (t - t0) / Math.max(1, t1 - t0);
  const pkt = h.map(p => [x(Date.parse(p.data)), p.wszystkie ? p.gotowe / p.wszystkie : 0]), maks = Math.max(...pkt.map(p => p[1])), g = [.1, .25, .5, 1].find(v => v >= maks), k = pkt.at(-1);
  const linie = [0, .5, 1].map(v => `<path d="M${l} ${y(v)}H${W - 12}" stroke="rgba(255,255,255,.16)"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${procent(v * g, g < .2 && v === .5 ? 0 : 0)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Postęp w czasie, obecnie ${procent(k[1], 1)}">${linie}<path d="M${pkt.map(p => p[0].toFixed(1) + ' ' + y(p[1] / g).toFixed(1)).join('L')}" fill="none" stroke="#ff6a3a" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${k[0]}" cy="${y(k[1] / g)}" r="5" fill="#ff6a3a"/><text x="${l}" y="${H - 6}">${dataPl(h[0].data, { day: 'numeric', month: 'short' })}</text><text x="${W - 12}" y="${H - 6}" text-anchor="end">${dataPl(h.at(-1).data, { day: 'numeric', month: 'short' })}</text></svg>`;
}
function strona(krok = 1) {
  if (!dane) return;
  const s = strony(); if (!s.length) { $('lista').hidden = true; return; }
  nrStrony = (nrStrony + krok) % s.length; const a = s[nrStrony];
  const wstaw = () => {
    $('listaTytul').textContent = a.tytul;
    $('listaTresc').innerHTML = a.wykres ? wykres(a.wykres) : a.paczki ? paczki(a.paczki) : '<ul>' + a.zadania.map(z => `<li>${esc(z.nazwa)}<span>${esc(nazwa(z.podsystem))}${z.status === 'Gotowe' && z.zakonczono ? ', ' + dataPl(z.zakonczono, { day: 'numeric', month: 'long' }) : ''}</span></li>`).join('') + '</ul>';
    // pozycje, które nie mieszczą się w całości, nie są pokazywane
    if (!pionowy.matches) { const dol = $('lista').getBoundingClientRect().bottom - 8; $('listaTresc').querySelectorAll('ul li').forEach(li => { if (li.getBoundingClientRect().bottom > dol) li.hidden = true; }); }
    $('lista').classList.remove('zmiana');
  };
  if (krok) { $('lista').classList.add('zmiana'); setTimeout(wstaw, 400); } else wstaw();
}

// ---------------------------------------------------------------- wizualizacja

let nrUjecia = 0, pokazany = null;
function podpisz() {
  document.querySelectorAll('#podsystemy li').forEach(li => li.classList.toggle('akt', li.dataset.p === pokazany));
  $('podpis').classList.toggle('jest', !!pokazany);
  if (pokazany) { $('podpisNazwa').textContent = nazwa(pokazany); $('podpisProcent').textContent = procent(postep(dane.zadania.filter(z => z.podsystem === pokazany)).udzial); }
}
function ujecie() {
  if (!scena || !dane) return;
  const plan = [null, ...scena.podsystemy]; nrUjecia = (nrUjecia + 1) % plan.length; pokazany = plan[nrUjecia]; scena.pokaz(pokazany); podpisz();
}
async function uruchomScene() {
  try {
    const { utworzScene } = await import('./scena.js?v=d631e91a');
    scena = await utworzScene($('scena'), { ruch });
    const kadr = () => pionowy.matches ? scena.przesun(0, .02) : scena.przesun(.06, .06);
    kadr(); pionowy.addEventListener('change', kadr);
    if (dane) rysuj();
    if (ruch) setInterval(ujecie, UJECIE);
    window.__scena = scena;
  } catch (b) { console.error('Wizualizacja 3D niedostępna:', b); $('scena').classList.add('zapas'); }
}

// Logotypy partnerów: zestaw powtórzony tyle razy, aby taśma przesuwała się bez przerwy na każdej szerokości
const PREDKOSC_LOGO = 45;      // px/s
function ulozLogotypy() {
  if (!ruch) return;
  const t = $('logotypy').firstElementChild, wzor = t.firstElementChild; t.classList.add('ruch');
  const w = wzor.offsetWidth; if (!w) return;
  const n = 2 * Math.ceil($('logotypy').clientWidth / w);
  while (t.children.length > n) t.lastElementChild.remove();
  while (t.children.length < n) { const k = wzor.cloneNode(true); k.setAttribute('aria-hidden', 'true'); k.querySelectorAll('img').forEach(o => { o.alt = ''; }); t.append(k); }
  t.style.setProperty('--czas', n / 2 * w / PREDKOSC_LOGO + 's');
}
const obserwator = new ResizeObserver(ulozLogotypy); obserwator.observe($('logotypy')); obserwator.observe($('logotypy').firstElementChild.firstElementChild);

function zegar() {
  const t = new Date();
  $('godzina').textContent = t.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
  $('dzien').textContent = t.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
}

// Ekran telewizora: blokada wygaszania i nocne wczytanie nowej wersji strony
async function nieWygaszaj() { try { if (document.visibilityState === 'visible') await navigator.wakeLock?.request('screen'); } catch { /* brak zgody przeglądarki */ } }
document.addEventListener('visibilitychange', nieWygaszaj);
const start = Date.now();
setInterval(() => { if (new Date().getHours() === 4 && Date.now() - start > 36e5 * 2) location.reload(); }, 6e5);

zegar(); setInterval(zegar, 5000); nieWygaszaj();
odswiez(); setInterval(odswiez, ODSWIEZANIE); setInterval(() => strona(1), STRONA);
uruchomScene();
