export const STATUSY = ['Backlog', 'Do zrobienia', 'W toku', 'Do sprawdzenia', 'Gotowe'];

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const suma = (lista, f) => lista.reduce((a, x) => a + f(x), 0);

/** Uzupełnia listę podsystemów, gdy zadania używają nazw spoza niej. */
export function uzgodnij(d) {
  const uzyte = [...new Set(d.zadania.map(z => z.podsystem))];
  if (uzyte.some(p => !d.podsystemy.includes(p))) d.podsystemy = uzyte;
  return d;
}

/** Punkty zadań według statusu oraz udziały w całości. */
export function postep(zadania) {
  const p = s => suma(zadania.filter(z => z.status === s), z => z.punkty);
  const razem = suma(zadania, z => z.punkty), gotowe = p('Gotowe'), wToku = p('W toku') + p('Do sprawdzenia');
  return { razem, gotowe, wToku, udzial: razem ? gotowe / razem : 0, udzialWToku: razem ? wToku / razem : 0, liczba: zadania.length };
}

export const procent = (x, m = 0) => (x * 100).toLocaleString('pl-PL', { minimumFractionDigits: m, maximumFractionDigits: m }) + '%';

export function odmiana(n, jeden, kilka, wiele) {
  if (n === 1) return jeden;
  const d = n % 10, s = n % 100;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
}

export function dataPl(iso, opcje = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!iso) return '';
  const [r, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(r, m - 1, d).toLocaleDateString('pl-PL', opcje);
}

/** Liczba dni od dziś do podanej daty (czas lokalny). */
export function dniDo(iso) {
  const [r, m, d] = iso.split('-').map(Number), t = new Date();
  return Math.round((Date.UTC(r, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
}

/**
 * Stan paczek z częściami odczytany z początku nazw zadań: „Paczka X: zamówienie…”, „druk 3D…”, „pozostałe elementy…”,
 * „skompletowanie…” i „montaż…”. Pudełko jest pełne, gdy gotowe są wszystkie zadania kompletowania, czyli druk i pozostałe elementy.
 */
export function stanPaczek(zadania) {
  const paczki = {};
  for (const z of zadania) {
    const m = /^Paczka ([A-Z]): (zamówienie|druk 3D|pozostałe elementy|skompletowanie|montaż)/.exec(z.nazwa); if (!m) continue;
    (paczki[m[1]] ??= {})[m[2]] = z.status;
  }
  return Object.entries(paczki).sort(([a], [b]) => a.localeCompare(b)).map(([litera, e]) => {
    const kompletowanie = ['druk 3D', 'pozostałe elementy', 'skompletowanie'].filter(k => k in e);
    const pelna = kompletowanie.length > 0 && kompletowanie.every(k => e[k] === 'Gotowe');
    const trwa = Object.values(e).some(s => s === 'W toku' || s === 'Do sprawdzenia');
    const zaczeta = Object.values(e).includes('Gotowe');
    return { litera, stan: e['montaż'] === 'Gotowe' ? 'zlozona' : trwa || (zaczeta && !pelna) ? 'trwa' : pelna ? 'pelna' : 'czeka' };
  });
}

/** Zadania kapitana ułożone według numeru kroku. */
export const krokiKapitana = (zadania, kapitan) => zadania.filter(z => z.kapitan === kapitan).sort((a, b) => a.krok - b.krok);
export const zrobione = z => z.status === 'Gotowe' || z.status === 'Do sprawdzenia';

/** Krok na teraz: pierwszy niewykonany, który na nic nie czeka. Gdy czekają wszystkie, pierwszy niewykonany. */
export function krokTeraz(kroki, czekaNa) {
  const otwarte = kroki.filter(z => !zrobione(z));
  return otwarte.find(z => !czekaNa(z).length) || otwarte[0] || null;
}
