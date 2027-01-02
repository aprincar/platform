import test from 'node:test';
import assert from 'node:assert/strict';
import {
  historia,
  leituras,
  opcoesEmOrdem,
  percorrer,
  instrucoes,
  facesOpostas,
  ladoDaMalha,
  localizar,
  producaoAberta,
  verificarPlanificacao,
  verificarTrajeto,
} from './atividades.mjs';
import { bilhetes, seguirBilhete } from './situacoes.mjs';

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

test('a leitura alterna textos originais, pistas e a posição das respostas', () => {
  assert.equal(leituras[0], historia);
  assert.ok(leituras.length >= 2);
  const ids = new Set();
  for (const leitura of leituras) {
    assert.ok(leitura.justificativa.includes('?'));
    for (const pergunta of leitura.perguntas) {
      assert.equal(ids.has(pergunta.id), false);
      ids.add(pergunta.id);
      const opcoes = [...pergunta.opcoes];
      const acertos = opcoes.filter((valor) => localizar(pergunta.id, valor).estado === 'correto');
      assert.equal(acertos.length, 1);
      assert.ok(leitura.texto.includes(acertos[0]));
      const posicoes = new Set();
      for (let i = 0; i < opcoes.length; i++) {
        const ordem = opcoesEmOrdem(pergunta, i);
        posicoes.add(ordem.indexOf(acertos[0]));
        assert.deepEqual([...ordem].sort(), [...opcoes].sort());
      }
      assert.equal(posicoes.size, opcoes.length);
      assert.deepEqual(pergunta.opcoes, opcoes);
    }
  }
});

test('o percurso conserva visitas, indica o passo impossível e não atravessa barreiras', () => {
  const inicio = percorrer([]);
  assert.deepEqual(inicio.caminho, [[0, 3]]);
  const erro = percorrer(['norte', 'norte', 'leste']);
  assert.deepEqual(erro.caminho, [
    [0, 3],
    [0, 2],
  ]);
  assert.equal(erro.erro, 2);
  assert.match(erro.mensagem, /bloqueado/);
  assert.equal(instrucoes(['norte', 'norte']), null);
  const passos = ['leste', 'norte', 'sul', 'leste', 'leste', 'norte', 'norte', 'norte'];
  assert.equal(percorrer(passos).visitouParada, true);
  assert.deepEqual(instrucoes(passos), [
    'Vá 1 casa para o leste.',
    'Vá 1 casa para o norte.',
    'Vá 1 casa para o sul.',
    'Vá 2 casas para o leste.',
    'Vá 3 casas para o norte.',
  ]);
  assert.equal(instrucoes(passos.slice(0, -1)), null);
  assert.equal(percorrer(['oeste']).erro, 1);
  assert.match(percorrer(['norte', 'leste']).mensagem, /biblioteca/);
  for (const malformado of [new Array(2), [['norte']], [null], Array(33).fill('sul')])
    assert.equal(verificarTrajeto(malformado).estado, 'inconclusivo');
});

test('as onze malhas cabem em cinco por cinco e dão três pares de faces opostas', () => {
  assert.equal(ladoDaMalha, 5);
  let validas = 0;
  for (const pontos of formasLivres()) {
    const pares = facesOpostas(pontos);
    if (verificarPlanificacao(pontos).estado !== 'correto') {
      assert.deepEqual(pares, []);
      continue;
    }
    validas++;
    assert.equal(pares.length, 3);
    assert.deepEqual(pares.flat().sort(), [0, 1, 2, 3, 4, 5]);
    for (const [a, b] of pares) {
      const [x, y] = pontos[a];
      const [u, v] = pontos[b];
      assert.ok(Math.abs(x - u) + Math.abs(y - v) >= 2);
    }
    for (const eixo of [0, 1]) {
      const valores = pontos.map((p) => p[eixo]);
      assert.ok(Math.max(...valores) - Math.min(...valores) < ladoDaMalha);
    }
    assert.deepEqual(facesOpostas(pontos.map(([x, y]) => [10 - y, 20 + x])), pares);
  }
  assert.equal(validas, 11);
  const cruz = [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [1, 2],
    [1, 3],
  ];
  assert.deepEqual(facesOpostas(cruz), [
    [0, 4],
    [1, 3],
    [2, 5],
  ]);
  assert.equal(verificarPlanificacao(Array(6)).estado, 'inconclusivo');
  assert.equal(verificarPlanificacao([...cruz.slice(0, 5), Array(2)]).estado, 'inconclusivo');
});

test('andar além do fim do bilhete é dito assim, sem mandar reler uma parte que não existe', () => {
  for (const bilhete of bilhetes) {
    assert.equal(seguirBilhete(bilhete, bilhete.passos).certo, true);
    const resposta = seguirBilhete(bilhete, [...bilhete.passos, 'norte']);
    assert.equal(resposta.certo, false);
    assert.match(resposta.mensagem, /já acabou/);
  }
});
