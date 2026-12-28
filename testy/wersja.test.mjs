import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('znaczniki wersji plików są aktualne (node narzedzia/wersja.mjs)', () => {
  const w = spawnSync(process.execPath, [fileURLToPath(new URL('../narzedzia/wersja.mjs', import.meta.url)), '--sprawdz'], { encoding: 'utf8' });
  assert.equal(w.status, 0, w.stderr);
});
