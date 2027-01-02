import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliar, variantes as situacoes } from './desafios.mjs';

function solucoes(tarefa) {
  const d = tarefa.dados;
  if (tarefa.tipo === 'percentual') {
    const parte = (d.total * d.percentual) / 100;
    return [
      { estrategia: 'centésimo', passos: { umPorCento: d.total / 100, parte }, resposta: parte },
      {
        estrategia: 'decomposição',
        passos: { dezPorCento: d.total / 10, cincoPorCento: d.total / 20, parte },
        resposta: parte,
      },
    ];
  }
  if (tarefa.tipo === 'proporcao') {
    const total = (d.itens / d.grupos) * d.alvo;
    return [
      { estrategia: 'valor-unitário', passos: { porModulo: d.itens / d.grupos, total }, resposta: total },
      {
        estrategia: 'produto-cruzado',
        passos: { produto: d.itens * d.alvo, divisor: d.grupos, total },
        resposta: total,
      },
    ];
  }
  if (tarefa.tipo === 'fracao') {
    const inicial = (100 * d.numerador) / d.denominador,
      resposta = inicial - d.corte;
    return [
      { estrategia: 'unidade', passos: { unidade: 100 / d.denominador, inicial }, resposta },
      { estrategia: 'centesimos', passos: { inicial, retirada: d.corte }, resposta },
    ];
  }
  if (tarefa.tipo === 'programa') {
    const ida = d.avanco * d.vezes,
      recuo = d.volta * d.vezes,
      deslocamento = ida - recuo,
      resposta = d.inicio + deslocamento;
    return [
      { estrategia: 'ciclo', passos: { saldo: d.avanco - d.volta, deslocamento }, resposta },
      { estrategia: 'movimentos', passos: { ida, recuo }, resposta },
    ];
  }
  if (tarefa.tipo === 'malha') {
    const { linhas: l, colunas: c } = d,
      compartilhadas = (l - 1) * c + (c - 1) * l,
      isoladas = 4 * l * c,
      resposta = isoladas - compartilhadas;
    return [
      { estrategia: 'linhas', passos: { horizontais: c * (l + 1), verticais: l * (c + 1) }, resposta },
      { estrategia: 'vizinhos', passos: { isoladas, compartilhadas }, resposta },
    ];
  }
  const valorX = (d.igualdade - d.termo) / d.coeficiente;
  return [
    {
      estrategia: 'operações-inversas',
      passos: { subtracao: d.igualdade - d.termo, valorX },
      resposta: valorX,
    },
    { estrategia: 'substituição', passos: { valorX, ladoEsquerdo: d.igualdade }, resposta: valorX },
  ];
}

test('há seis temas e três variantes para cada ano proposto e ids distintos', () => {
  assert.equal(situacoes.length, 72);
  assert.equal(new Set(situacoes.map((s) => s.id)).size, 72);
  for (const ano of [6, 7, 8, 9]) {
    const itens = situacoes.filter((s) => s.anoProposto === ano);
    assert.deepEqual(
      new Set(itens.map((s) => s.tipo)),
      new Set(['percentual', 'proporcao', 'algebra', 'fracao', 'programa', 'malha']),
    );
    assert.ok(itens.every((s) => s.revisao === 'pendente'));
  }
});

test('cada conjunto aceita duas estratégias construídas e verifica seus passos', () => {
  for (const tarefa of situacoes) {
    for (const tentativa of solucoes(tarefa)) {
      assert.equal(avaliar(tarefa.id, tentativa).resposta, true, `${tarefa.id} ${tentativa.estrategia}`);
      const campo = Object.keys(tentativa.passos)[0];
      const passoErrado = {
        ...tentativa,
        passos: { ...tentativa.passos, [campo]: tentativa.passos[campo] + 1 },
      };
      assert.deepEqual(avaliar(tarefa.id, passoErrado).etapa, 'processo', `${tarefa.id}: processo errado`);
      assert.deepEqual(
        avaliar(tarefa.id, { ...tentativa, resposta: tentativa.resposta + 1 }).etapa,
        'resultado',
        `${tarefa.id}: resultado errado`,
      );
    }
  }
});

test('erros e entradas fora do contrato nunca são aceitos', () => {
  for (const tarefa of situacoes) {
    const [base] = solucoes(tarefa);
    for (const resposta of [-1, 1.5, NaN, Infinity, '0', null, undefined, 1_000_001]) {
      assert.notEqual(avaliar(tarefa.id, { ...base, resposta }).resposta, true);
    }
    for (const passos of [null, [], {}, { ...base.passos, [Object.keys(base.passos)[0]]: -1 }]) {
      assert.notEqual(avaliar(tarefa.id, { ...base, passos }).resposta, true);
    }
  }
});

test('outras estratégias e dados incompletos são inconclusivos, não erro de aprendizagem', () => {
  for (const tarefa of situacoes) {
    assert.equal(avaliar(tarefa.id, { estrategia: 'explicação-livre' }).resposta, null);
    assert.equal(avaliar(tarefa.id, { estrategia: 'explicação-livre' }).etapa, 'inconclusiva');
    assert.equal(avaliar(tarefa.id, {}).resposta, null);
    assert.equal(avaliar(tarefa.id, null).resposta, null);
  }
  assert.equal(avaliar('inexistente', {}).etapa, 'indisponivel');
});

test('nenhuma avaliação altera datasets ou a tentativa fornecida', () => {
  const tarefa = situacoes[0];
  const tentativa = solucoes(tarefa)[0];
  const antes = JSON.stringify({ tarefa, tentativa });
  avaliar(tarefa.id, tentativa);
  assert.equal(JSON.stringify({ tarefa, tentativa }), antes);
  assert.ok(Object.isFrozen(tarefa) && Object.isFrozen(tarefa.dados));
});
