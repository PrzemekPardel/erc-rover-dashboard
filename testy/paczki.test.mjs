import test from 'node:test';
import assert from 'node:assert/strict';
import { stanPaczek } from '../js/wspolne.js';

const z = (nazwa, status) => ({ nazwa, status });

test('stan paczki wynika z zamówienia, skompletowania i montażu', () => {
  const stan = (zam, k, m) => stanPaczek([z('Paczka B: zamówienie części (wahacz lewy)', zam), z('Paczka B: skompletowanie (wahacz lewy)', k), z('Paczka B: montaż (wahacz lewy)', m)])[0].stan;
  assert.equal(stan('Backlog', 'Backlog', 'Backlog'), 'czeka');
  assert.equal(stan('W toku', 'Backlog', 'Backlog'), 'trwa');
  assert.equal(stan('Gotowe', 'Backlog', 'Backlog'), 'trwa');
  assert.equal(stan('Gotowe', 'W toku', 'Backlog'), 'trwa');
  assert.equal(stan('Gotowe', 'Gotowe', 'Backlog'), 'pelna');
  assert.equal(stan('Gotowe', 'Gotowe', 'Do sprawdzenia'), 'trwa');
  assert.equal(stan('Gotowe', 'Gotowe', 'Gotowe'), 'zlozona');
});

test('druk 3D i pozostałe elementy razem dają pełne pudełko', () => {
  const stan = (druk, reszta, m = 'Backlog') => stanPaczek([z('Paczka B: druk 3D (wahacz lewy)', druk), z('Paczka B: pozostałe elementy (wahacz lewy)', reszta), z('Paczka B: montaż (wahacz lewy)', m)])[0].stan;
  assert.equal(stan('Backlog', 'Backlog'), 'czeka');
  assert.equal(stan('W toku', 'Backlog'), 'trwa');
  assert.equal(stan('Gotowe', 'Backlog'), 'trwa');
  assert.equal(stan('Backlog', 'Gotowe'), 'trwa');
  assert.equal(stan('Gotowe', 'Gotowe'), 'pelna');
  assert.equal(stan('Gotowe', 'Gotowe', 'Gotowe'), 'zlozona');
});

test('paczka bez montażu i zadania spoza paczek', () => {
  const l = stanPaczek([z('Paczka X: zamówienie części (surowce i zapas)', 'Gotowe'), z('Paczka X: skompletowanie (zapasy warsztatu)', 'Gotowe'), z('Paczka A: pierwsze koło, druk 3D', 'Gotowe'), z('Pudełka, etykiety i obieg paczek', 'W toku')]);
  assert.deepEqual(l, [{ litera: 'X', stan: 'pelna' }]);
});
