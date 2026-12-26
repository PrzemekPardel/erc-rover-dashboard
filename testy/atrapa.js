// Atrapa usług Google Apps Script. Uruchamia skrypt/Kod.gs w Node na danych z pamięci.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

module.exports = function utworz(karty) {
  const formula = v => typeof v === 'string' && v.startsWith('=');
  const pokaz = v => { const m = formula(v) && /^=\s*HYPERLINK\("(?:[^"]|"")*"\s*[;,]\s*"((?:[^"]|"")*)"\)/i.exec(v); return m ? m[1].replace(/""/g, '"') : formula(v) ? '#N/D' : v; };
  const arkusz = (nazwa, w) => {
    const a = {
      getName: () => nazwa,
      getDataRange: () => a.getRange(1, 1, w.length, w[0].length),
      appendRow: r => w.push(r.concat(Array(Math.max(0, w[0].length - r.length)).fill(''))),
      getRange(r, k, n = 1, m = 1) {
        const kazda = f => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => f(r - 1 + i, k - 1 + j)));
        if (r < 1 || k < 1) throw new Error('Zakres poza arkuszem');
        const ustaw = (i, j, v) => { while (w.length <= i) w.push(Array(w[0].length).fill('')); w[i][j] = typeof v === 'string' && v[0] === "'" ? v.slice(1) : v; };
        return {
          getValues: () => kazda((i, j) => pokaz(w[i]?.[j] ?? '')), getFormulas: () => kazda((i, j) => formula(w[i]?.[j]) ? w[i][j] : ''),
          setValue: v => ustaw(r - 1, k - 1, v), setFormula: v => ustaw(r - 1, k - 1, v), setValues: t => kazda((i, j) => ustaw(i, j, t[i - r + 1][j - k + 1])),
          setNumberFormat() {}, copyTo() {}, getSheet: () => a, getColumn: () => k, getLastColumn: () => k + m - 1, getRow: () => r, getLastRow: () => r + n - 1, getNumRows: () => n
        };
      }
    };
    return a;
  };
  const listy = Object.fromEntries(Object.entries(karty).map(([n, w]) => [n, arkusz(n, w)])), wlasnosci = {}, pamiec = {};
  const dwa = n => String(n).padStart(2, '0');
  const srodowisko = {
    console, Date,
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => listy[n] || null, getSpreadsheetTimeZone: () => 'Europe/Warsaw' }), flush() {}, CopyPasteType: { PASTE_FORMAT: 1 } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => wlasnosci[k] ?? null, setProperty: (k, v) => { wlasnosci[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => pamiec[k] ?? null, put: (k, v) => { pamiec[k] = v; }, remove: k => { delete pamiec[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, getUuid: () => crypto.randomUUID(),
      computeDigest: (a, t) => [...crypto.createHash('sha256').update(t, 'utf8').digest()].map(b => (b > 127 ? b - 256 : b)),
      formatDate: (d, s, f) => f.replace('yyyy', d.getFullYear()).replace('MM', dwa(d.getMonth() + 1)).replace('dd', dwa(d.getDate())).replace('HH', dwa(d.getHours())).replace('mm', dwa(d.getMinutes())).replace('ss', dwa(d.getSeconds())),
      parseDate: t => new Date(t + 'T00:00:00')
    },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => ({ tekst: t }) }) }
  };
  vm.createContext(srodowisko);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../skrypt/Kod.gs'), 'utf8'), srodowisko);
  return {
    karty, listy, srodowisko,
    get: () => JSON.parse(srodowisko.doGet().tekst),
    post: t => JSON.parse(srodowisko.doPost({ postData: { contents: JSON.stringify(t) } }).tekst),
    klucz: osoba => srodowisko.nadajKlucz_(osoba)
  };
};
