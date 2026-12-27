import assert from 'node:assert/strict';
import test from 'node:test';
import { variantes } from '../../docs/product/drafts/laboratorio-matematica-logica/desafios.mjs';
import { transferFor } from './transfer.mjs';

test('each proposed grade has six ungraded supports and transfers tied to all three data sets', () => {
  assert.equal(variantes.length, 72);
  const guides = variantes.map(transferFor);
  for (const field of ['support', 'discuss'])
    assert.equal(new Set(guides.map((guide) => guide[field])).size, 24);
  assert.equal(new Set(guides.map((guide) => guide.prompt)).size, 72);
  for (const task of variantes) {
    const { support, prompt, discuss } = transferFor(task);
    assert.deepEqual(Object.keys(transferFor(task)), ['support', 'prompt', 'discuss']);
    assert.ok(support && prompt && discuss && !/undefined|null|NaN/.test(prompt));
    const { tipo, anoProposto, dados: d } = task;
    const expected = {
      percentual: [anoProposto === 8 ? (d.total * d.percentual) / 100 : d.total],
      proporcao: [d.grupos, d.itens],
      algebra: [d.coeficiente, d.termo, d.igualdade],
      fracao: [d.numerador + '/' + d.denominador, anoProposto === 6 ? d.corte : d.decimal],
      programa: [d.inicio, d.avanco, d.volta, d.vezes],
      malha: [d.linhas, d.colunas],
    };
    for (const value of expected[tipo])
      assert.ok(prompt.includes(String(value)), task.id + ' missing ' + value);
    const peers = variantes.filter((item) => item.tipo === tipo && item.anoProposto === anoProposto);
    assert.equal(peers.length, 3);
    assert.ok(
      peers.every((item) => transferFor(item).support === support && transferFor(item).discuss === discuss),
    );
  }
});
