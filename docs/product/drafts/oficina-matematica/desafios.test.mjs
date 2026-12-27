import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliar, situacoes } from './desafios.mjs';

const casos = [
  [
    'feira-colecoes',
    { estrategia: 'multiplicar', passos: { grupos: 28 }, resposta: 31 },
    { estrategia: 'somar-grupos', passos: { parcelas: [4, 4, 4, 4, 4, 4, 4] }, resposta: 31 },
  ],
  [
    'reparticao-equipes',
    { estrategia: 'distribuir', passos: { equipes: [9, 9, 9, 9] }, resposta: 9 },
    { estrategia: 'multiplicar', passos: { porEquipe: 9, total: 36 }, resposta: 9 },
  ],
  [
    'reta-fracao',
    {
      estrategia: 'equivalencia',
      passos: { numerador: 6, denominador: 8 },
      resposta: { numerador: 9, denominador: 12 },
    },
    { estrategia: 'decimal', passos: { centimos: 75 }, resposta: '0,75' },
  ],
  [
    'sequencia-constante',
    { estrategia: 'passo', passos: { diferenca: 4 }, resposta: 21 },
    { estrategia: 'saltos', passos: { saltos: [4, 4, 4] }, resposta: 21 },
  ],
  [
    'igualdade-parcelas',
    { estrategia: 'decompor', passos: { gruposRestantes: 2, valorDosGrupos: 12 }, resposta: 12 },
    { estrategia: 'diferenca', passos: { total: 42, parte: 30 }, resposta: 12 },
  ],
];

test('cada situação propõe duas estratégias verificáveis', () => {
  assert.equal(situacoes.length, casos.length);
  for (const [id, a, b] of casos) {
    assert.equal(avaliar(id, a).resposta, true, id + ' primeira estratégia');
    assert.equal(avaliar(id, b).resposta, true, id + ' segunda estratégia');
  }
});

test('resposta correta não encobre processo incorreto', () => {
  assert.equal(
    avaliar('feira-colecoes', { estrategia: 'multiplicar', passos: { grupos: 29 }, resposta: 31 }).etapa,
    'processo',
  );
  assert.equal(
    avaliar('reparticao-equipes', {
      estrategia: 'distribuir',
      passos: { equipes: [9, 9, 8, 10] },
      resposta: 9,
    }).etapa,
    'processo',
  );
  assert.equal(
    avaliar('reta-fracao', {
      estrategia: 'equivalencia',
      passos: { numerador: 1, denominador: 4 },
      resposta: { numerador: 3, denominador: 4 },
    }).etapa,
    'processo',
  );
  assert.equal(
    avaliar('sequencia-constante', { estrategia: 'saltos', passos: { saltos: [4, 4, 5] }, resposta: 21 })
      .etapa,
    'processo',
  );
  assert.equal(
    avaliar('igualdade-parcelas', {
      estrategia: 'decompor',
      passos: { gruposRestantes: 3, valorDosGrupos: 12 },
      resposta: 12,
    }).etapa,
    'processo',
  );
});

test('processo correto não encobre resposta incorreta', () => {
  for (const [id, correto] of casos) {
    const incorreto = { ...correto, resposta: id === 'reta-fracao' ? { numerador: 1, denominador: 2 } : 0 };
    assert.equal(avaliar(id, incorreto).etapa, 'resultado', id);
  }
});

test('valores negativos, incompletos e dados inesperados não aprovam', () => {
  assert.equal(
    avaliar('feira-colecoes', { estrategia: 'multiplicar', passos: { grupos: -28 }, resposta: 31 }).etapa,
    'entrada',
  );
  assert.equal(
    avaliar('reparticao-equipes', { estrategia: 'distribuir', passos: { equipes: [9, 9, 9] }, resposta: 9 })
      .etapa,
    'entrada',
  );
  assert.equal(
    avaliar('reta-fracao', {
      estrategia: 'equivalencia',
      passos: { numerador: 3, denominador: 0 },
      resposta: { numerador: 3, denominador: 4 },
    }).etapa,
    'processo',
  );
  assert.equal(
    avaliar('reta-fracao', { estrategia: 'decimal', passos: { centimos: 75 }, resposta: '0,7501' }).etapa,
    'resultado',
  );
  assert.equal(avaliar('sequencia-constante', null).resposta, null);
  assert.equal(
    avaliar('reta-fracao', { estrategia: 'decimal', passos: { centimos: 75 }, resposta: '0,7500000' })
      .resposta,
    null,
  );
  assert.equal(
    avaliar('sequencia-constante', { estrategia: 'nao-modelada', passos: {}, resposta: 21 }).etapa,
    'inconclusiva',
  );
  assert.equal(
    avaliar('reta-fracao', { estrategia: 'decimal', passos: { centimos: 75 }, resposta: '0,7500' }).resposta,
    true,
  );
  assert.equal(avaliar('inexistente', { passos: {}, resposta: 0 }).etapa, 'indisponivel');
});

test('frações positivas pequenas são aceitas exatamente quando equivalem a três quartos', () => {
  for (let denominador = 1; denominador <= 40; denominador++) {
    for (let numerador = 0; numerador <= 40; numerador++) {
      const tentativa = {
        estrategia: 'equivalencia',
        passos: { numerador: 3, denominador: 4 },
        resposta: { numerador, denominador },
      };
      assert.equal(avaliar('reta-fracao', tentativa).resposta, numerador * 4 === denominador * 3);
    }
  }
});

test('listas sem etapas ou com uma posição ausente não aprovam o resultado isolado', () => {
  for (const [id, estrategia, campo, tamanho, valor, resposta] of [
    ['feira-colecoes', 'somar-grupos', 'parcelas', 7, 4, 31],
    ['reparticao-equipes', 'distribuir', 'equipes', 4, 9, 9],
    ['sequencia-constante', 'saltos', 'saltos', 3, 4, 21],
  ]) {
    const parcial = Array(tamanho).fill(valor);
    delete parcial[1];
    for (const lista of [new Array(tamanho), parcial]) {
      const retorno = avaliar(id, { estrategia, passos: { [campo]: lista }, resposta });
      assert.equal(retorno.etapa, 'entrada', id);
      assert.equal(retorno.resposta, null, id);
    }
  }
});
