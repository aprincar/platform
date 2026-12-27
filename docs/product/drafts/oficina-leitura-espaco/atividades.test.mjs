import test from 'node:test';
import assert from 'node:assert/strict';
import {
  historia,
  localizar,
  producaoAberta,
  verificarPlanificacao,
  verificarTrajeto,
} from './atividades.mjs';

test('texto original contém informações localizáveis e alternativas não aceitam valores arbitrários', () => {
  assert.match(historia.texto, /caderno azul está na biblioteca/);
  assert.equal(localizar('objeto', 'biblioteca').estado, 'correto');
  assert.equal(localizar('dia', 'sexta-feira').estado, 'correto');
  assert.equal(localizar('objeto', 'jardim').estado, 'rever');
  assert.equal(localizar('objeto', 'frase qualquer').estado, 'inconclusivo');
  assert.equal(localizar('desconhecida', 'biblioteca').estado, 'inconclusivo');
});

test('produção aberta não recebe nota automática nem retorna conteúdo enviado', () => {
  const texto = 'Eu escolheria um caminho diferente';
  const avaliacao = producaoAberta(texto);
  assert.equal(avaliacao.estado, 'inconclusivo');
  assert.ok(!JSON.stringify(avaliacao).includes(texto));
});

test('trajetos distintos passam pelo jardim e chegam à biblioteca; não basta destino', () => {
  assert.equal(verificarTrajeto(['leste', 'norte', 'norte', 'norte', 'leste', 'leste']).estado, 'correto');
  assert.equal(verificarTrajeto(['norte', 'leste', 'leste', 'leste', 'norte', 'norte']).estado, 'correto');
  assert.equal(verificarTrajeto(['leste', 'leste', 'leste', 'norte', 'norte', 'norte']).estado, 'rever');
  assert.equal(verificarTrajeto(['norte', 'norte']).estado, 'rever');
  assert.equal(verificarTrajeto(['oeste']).estado, 'rever');
  assert.equal(verificarTrajeto(['teletransporte']).estado, 'inconclusivo');
  assert.equal(verificarTrajeto([]).estado, 'inconclusivo');
});

// Enumera formas livres de seis quadrados, identificando rotações e reflexões.
function assinatura(celulas) {
  const variantes = [];
  for (let troca = 0; troca < 2; troca++)
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const pontos = celulas.map(([x, y]) => (troca ? [sx * y, sy * x] : [sx * x, sy * y]));
        const minX = Math.min(...pontos.map((p) => p[0])),
          minY = Math.min(...pontos.map((p) => p[1]));
        variantes.push(
          pontos
            .map(([x, y]) => [x - minX, y - minY])
            .sort((a, b) => a[0] - b[0] || a[1] - b[1])
            .map((p) => p.join(','))
            .join(';'),
        );
      }
  return variantes.sort()[0];
}
function formasLivres() {
  let formas = new Map([['0,0', [[0, 0]]]]);
  for (let tamanho = 2; tamanho <= 6; tamanho++) {
    const novas = new Map();
    for (const pontos of formas.values())
      for (const [x, y] of pontos)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const novo = [x + dx, y + dy];
          if (pontos.some((p) => p[0] === novo[0] && p[1] === novo[1])) continue;
          const candidato = [...pontos, novo];
          novas.set(assinatura(candidato), candidato);
        }
    formas = novas;
  }
  return [...formas.values()];
}

test('classifica planificações de cubo com rotações e reflexões, sem depender de posição', () => {
  const formas = formasLivres();
  assert.equal(formas.length, 35);
  // Há 11 planificações livres do cubo entre os 35 hexominós livres.
  const aceitas = formas.filter((forma) => verificarPlanificacao(forma).estado === 'correto');
  assert.equal(aceitas.length, 11);
  for (const forma of aceitas) {
    assert.equal(verificarPlanificacao(forma.map(([x, y]) => [20 - y, 10 + x])).estado, 'correto');
    assert.equal(verificarPlanificacao(forma.map(([x, y]) => [-x, y])).estado, 'correto');
  }
});

test('rejeita malhas desconectadas ou sobrepostas e trata dados incompletos como inconclusivos', () => {
  assert.equal(
    verificarPlanificacao([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [5, 0],
    ]).estado,
    'rever',
  );
  assert.equal(
    verificarPlanificacao([
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ]).estado,
    'rever',
  );
  assert.equal(
    verificarPlanificacao([
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [50, 50],
    ]).estado,
    'rever',
  );
  assert.equal(
    verificarPlanificacao([
      [0, 0],
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
    ]).estado,
    'inconclusivo',
  );
  assert.equal(
    verificarPlanificacao([
      [0, 0],
      [1, 0],
    ]).estado,
    'inconclusivo',
  );
  assert.equal(
    verificarPlanificacao([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [NaN, 0],
    ]).estado,
    'inconclusivo',
  );
});
