import test from 'node:test';
import assert from 'node:assert/strict';
import { atividades, conferirEscolha } from './atividades.mjs';

test('cada desafio identifica fontes fictícias, contexto, escolha, justificativa e critérios', () => {
  assert.equal(atividades.length, 5);
  assert.equal(new Set(atividades.map((item) => item.id)).size, atividades.length);
  for (const item of atividades) {
    assert.equal(item.faixa, '11–14');
    assert.ok(item.contexto && item.pergunta && item.justificativa && item.limites);
    assert.ok(item.fontes.length >= 1);
    assert.ok(item.fontes.every((fonte) => /fictíci|simulad/i.test(fonte.origem) && fonte.texto));
    assert.ok(item.opcoes.length >= 3);
    assert.equal(new Set(item.opcoes.map((opcao) => opcao.id)).size, item.opcoes.length);
    assert.equal(item.opcoes.filter((opcao) => opcao.id === item.respostaEstruturada).length, 1);
    assert.ok(item.rubrica.length >= 3);
  }
});

test('somente a escolha fechada é conferida; a justificativa exige revisão humana', () => {
  for (const item of atividades) {
    for (const opcao of item.opcoes) {
      const resultado = conferirEscolha(item.id, opcao.id);
      assert.equal(
        resultado.escolha,
        opcao.id === item.respostaEstruturada
          ? 'corresponde ao gabarito provisório'
          : 'não corresponde ao gabarito provisório',
      );
      assert.equal(resultado.justificativa, 'não avaliada');
      assert.equal(resultado.avaliacaoFinal, 'pendente de revisão');
    }
  }
});

test('entradas desconhecidas ou incompletas permanecem inconclusivas, sem nota', () => {
  for (const [id, escolha] of [
    ['ausente', 'a'],
    ['dados-biblioteca', 'não existe'],
    ['dados-biblioteca', null],
    ['', ''],
    [null, 'b'],
  ]) {
    assert.deepEqual(conferirEscolha(id, escolha), {
      escolha: 'inconclusiva',
      justificativa: 'não avaliada',
      avaliacaoFinal: 'pendente de revisão',
    });
  }
});

test('texto aberto não é analisado, retornado ou convertido em acerto', () => {
  const textoSintetico = 'Uma justificativa sintética que precisa de interpretação humana.';
  const semTexto = conferirEscolha('dados-biblioteca', 'b');
  const comTexto = conferirEscolha('dados-biblioteca', 'b', textoSintetico);
  assert.deepEqual(comTexto, semTexto);
  assert.equal(JSON.stringify(comTexto).includes(textoSintetico), false);
  assert.equal(comTexto.avaliacaoFinal, 'pendente de revisão');
});

test('a tabela sintética não confunde empréstimos com pessoas nem inventa causalidade', () => {
  const item = atividades.find((atividade) => atividade.id === 'dados-biblioteca');
  assert.match(item.fontes[0].texto, /semana 2 = 15.*semana 4 = 15/);
  assert.match(item.opcoes.find((opcao) => opcao.id === item.respostaEstruturada).texto, /semanas 2 e 4/);
  assert.match(item.limites, /não informa número de pessoas/);
});
