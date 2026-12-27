import assert from 'node:assert/strict';
import test from 'node:test';
import { variantes, avaliar } from './desafios.mjs';

test('three distinct datasets for every topic and year, all pending', () => {
  assert.equal(variantes.length, 72);
  assert.equal(new Set(variantes.map((x) => x.id)).size, 72);
  for (const year of [6, 7, 8, 9]) {
    for (const topic of ['percentual', 'proporcao', 'algebra', 'fracao', 'programa', 'malha']) {
      const tasks = variantes.filter((t) => t.tipo === topic && t.anoProposto === year);
      assert.equal(tasks.length, 3);
      assert.equal(new Set(tasks.map((t) => t.enunciado)).size, 3);
      assert(tasks.every((t) => t.revisao === 'pendente' && Object.isFrozen(t.dados)));
    }
  }
});
test('unplugged loop, centimetres and grid edges verified independently', () => {
  for (const t of variantes) {
    const d = t.dados;
    let resposta, estrategia, passos;
    if (t.tipo === 'programa') {
      let pos = d.inicio;
      for (let i = 0; i < d.vezes; i++) {
        pos += d.avanco;
        pos -= d.volta;
      }
      resposta = pos;
      estrategia = 'ciclo';
      passos = { saldo: d.avanco - d.volta, deslocamento: pos - d.inicio };
    } else if (t.tipo === 'malha') {
      const arestas = new Set();
      for (let x = 0; x < d.colunas; x++)
        for (let y = 0; y < d.linhas; y++) {
          for (const n of [0, 1]) {
            arestas.add('h' + x + ',' + (y + n));
            arestas.add('v' + (x + n) + ',' + y);
          }
        }
      resposta = arestas.size;
      estrategia = 'vizinhos';
      passos = { isoladas: 4 * d.colunas * d.linhas, compartilhadas: 4 * d.colunas * d.linhas - resposta };
    } else if (t.tipo === 'fracao') {
      const corte = Number(d.decimal.replace(',', '.'));
      resposta = Math.round((d.numerador / d.denominador - corte) * 100);
      estrategia = 'unidade';
      passos = { unidade: 100 / d.denominador, inicial: resposta + d.corte };
    } else continue;
    assert.equal(avaliar(t.id, { estrategia, passos, resposta }).resposta, true, t.id);
    for (const key of Object.keys(passos)) {
      assert.equal(
        avaliar(t.id, { estrategia, passos: { ...passos, [key]: passos[key] + 1 }, resposta }).etapa,
        'processo',
      );
      assert.equal(
        avaliar(t.id, { estrategia, passos: { ...passos, [key]: null }, resposta }).resposta,
        null,
      );
    }
  }
});
