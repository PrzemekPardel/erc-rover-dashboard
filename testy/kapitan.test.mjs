import test from 'node:test';
import assert from 'node:assert';
import { krokiKapitana, krokTeraz } from '../js/wspolne.js';

const z = (id, krok, status, poprzedniki = [], kapitan = 'A') => ({ id, krok, status, poprzedniki, kapitan });
const teraz = l => { const czeka = x => x.poprzedniki.filter(p => l.find(y => y.id === p).status !== 'Gotowe'); return krokTeraz(krokiKapitana(l, 'A'), czeka)?.id; };

test('krok na teraz to pierwszy niewykonany krok kapitana, który na nic nie czeka', () => {
  assert.equal(teraz([z('c', 3, 'Backlog'), z('a', 1, 'Gotowe'), z('b', 2, 'Backlog'), z('x', 1, 'Backlog', [], 'B')]), 'b');
  assert.equal(teraz([z('a', 1, 'Do sprawdzenia'), z('b', 2, 'Backlog', ['a']), z('c', 3, 'Backlog')]), 'c');
  assert.equal(teraz([z('a', 1, 'Do sprawdzenia'), z('b', 2, 'Backlog', ['a'])]), 'b');
  assert.equal(teraz([z('a', 1, 'Gotowe')]), undefined);
});
