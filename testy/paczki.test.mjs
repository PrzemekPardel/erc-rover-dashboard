import test from 'node:test';
import assert from 'node:assert/strict';
import { stanPaczek } from '../js/wspolne.js';

const z = (nazwa, status) => ({ nazwa, status });

test('stan paczki wynika z pary zadań', () => {
  const stan = (k, m) => stanPaczek([z('Paczka B: skompletowanie (wahacz lewy)', k), z('Paczka B: montaż (wahacz lewy)', m)])[0].stan;
  assert.equal(stan('Backlog', 'Backlog'), 'czeka');
  assert.equal(stan('W toku', 'Backlog'), 'trwa');
  assert.equal(stan('Gotowe', 'Backlog'), 'pelna');
  assert.equal(stan('Gotowe', 'Do sprawdzenia'), 'trwa');
  assert.equal(stan('Gotowe', 'Gotowe'), 'zlozona');
});

test('paczka bez montażu i zadania spoza paczek', () => {
  const l = stanPaczek([z('Paczka X: zamówienie i skompletowanie zapasów warsztatu', 'Gotowe'), z('Paczka A: pierwsze koło na próbę', 'Gotowe'), z('Pudełka, etykiety i obieg paczek', 'W toku')]);
  assert.deepEqual(l, [{ litera: 'X', stan: 'pelna' }]);
});
