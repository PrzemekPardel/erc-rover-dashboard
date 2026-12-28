// Dopisuje do adresów stylów, skryptów, logo i modelu znacznik ?v= zależny od ich treści,
// dzięki czemu przeglądarka nie łączy nowej strony ze starymi plikami z pamięci podręcznej.
// Uruchomić przed każdą publikacją: node narzedzia/wersja.mjs   (--sprawdz tylko kontroluje)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const kat = new URL('../', import.meta.url), tekst = f => readFileSync(new URL(f, kat), 'utf8');
const pliki = (d, r) => readdirSync(new URL(d + '/', kat)).filter(f => r.test(f)).sort().map(f => `${d}/${f}`);
const STRONY = ['index.html', 'kierownik/index.html', ...pliki('js', /\.js$/)];
const ADRES = /(["'](?:\.\.?\/)*(?:(?:css|js|grafika|model)\/)?[\w-]+\.(?:css|js|svg|png|glb|json))(?:\?v=\w+)?(?=["'])/g;
const POMIN = /favicon|dane\/|vendor\//;

const skrot = createHash('sha256');
for (const f of [...pliki('css', /\.css$/), ...pliki('js', /\.js$/), ...pliki('grafika', /\.(svg|png)$/), ...pliki('model', /\.(glb|json)$/)])
  skrot.update(/\.(glb|png)$/.test(f) ? readFileSync(new URL(f, kat)) : tekst(f).replace(/\?v=\w+/g, ''));
const v = skrot.digest('hex').slice(0, 8);

let nieaktualne = 0;
for (const f of STRONY) {
  const stary = tekst(f), nowy = stary.replace(ADRES, (calosc, adres) => POMIN.test(adres) ? calosc : `${adres}?v=${v}`);
  if (nowy === stary) continue;
  nieaktualne++;
  if (process.argv.includes('--sprawdz')) console.error('Nieaktualny znacznik wersji:', f); else writeFileSync(new URL(f, kat), nowy);
}
if (process.argv.includes('--sprawdz')) process.exitCode = nieaktualne ? 1 : 0; else console.log(`Wersja ${v}, zmienione pliki: ${nieaktualne}`);
