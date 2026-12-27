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

/** Stan paczek z częściami odczytany z zadań „Paczka X: zamówienie…”, „Paczka X: skompletowanie…” i „Paczka X: montaż…”. Paczki bez montażu kończą na stanie „pelna”. */
export function stanPaczek(zadania) {
  const paczki = {};
  for (const z of zadania) {
    const m = /^Paczka ([A-Z]): (zamówienie|skompletowanie|montaż)/.exec(z.nazwa); if (!m) continue;
    (paczki[m[1]] ??= {})[m[2]] = z.status;
  }
  const trwa = s => s === 'W toku' || s === 'Do sprawdzenia';
  return Object.entries(paczki).sort(([a], [b]) => a.localeCompare(b)).map(([litera, e]) => {
    const pelna = e.skompletowanie === 'Gotowe';
    // Po dostawie części, a przed skompletowaniem paczka nadal jest w toku.
    return { litera, stan: e['montaż'] === 'Gotowe' ? 'zlozona' : Object.values(e).some(trwa) || (e['zamówienie'] === 'Gotowe' && !pelna) ? 'trwa' : pelna ? 'pelna' : 'czeka' };
  });
}
