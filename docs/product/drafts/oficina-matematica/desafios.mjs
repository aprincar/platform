// Conteúdo e avaliador em rascunho. Só chegam ao catálogo com parecer ligado ao hash do pacote.
export const situacoes = Object.freeze([
  Object.freeze({
    id: 'feira-colecoes',
    eixo: 'problemas',
    enunciado:
      'Na exposição da escola há 7 cestas com 4 cartões de plantas em cada uma e mais 3 cartões separados. Quantos cartões há ao todo?',
  }),
  Object.freeze({
    id: 'reparticao-equipes',
    eixo: 'agrupamentos',
    enunciado: 'Distribua igualmente 36 marcadores entre 4 equipes. Quantos marcadores cada equipe recebe?',
  }),
  Object.freeze({
    id: 'reta-fracao',
    eixo: 'fracoes-decimais',
    enunciado:
      'Uma marca está em três quartos de uma fita de um metro. Represente essa posição com uma fração equivalente ou um decimal.',
  }),
  Object.freeze({
    id: 'sequencia-constante',
    eixo: 'sequencias',
    enunciado: 'Continue a sequência 5, 9, 13, 17, ... Qual é o próximo número?',
  }),
  Object.freeze({
    id: 'igualdade-parcelas',
    eixo: 'igualdade',
    enunciado: 'Complete a igualdade: 6 × 7 = 6 × 5 + __.',
  }),
]);

const inteiro = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 10000;
// Array.every ignora lacunas. Cada posição precisa ter uma quantidade informada.
function listaCompleta(valores, quantidade) {
  if (!Array.isArray(valores) || valores.length !== quantidade) return false;
  for (let i = 0; i < quantidade; i++) {
    if (!Object.hasOwn(valores, i) || !inteiro(valores[i])) return false;
  }
  return true;
}

const resultado = (etapa, resposta, dica) => ({ etapa, resposta, dica });
const ok = () => resultado('concluida', true, 'A estratégia e o resultado combinam.');
const malformado = () => resultado('entrada', null, 'Preencha os campos com números inteiros não negativos.');
const processo = (dica) => resultado('processo', false, dica);
const naoSuportado = (dica) => resultado('inconclusiva', null, dica);
const finalIncorreto = (dica) => resultado('resultado', false, dica);

// A fração é preservada como inteiros; não compara aproximações binárias.
function fracao(n, d) {
  return inteiro(n) && inteiro(d) && d > 0 && n * 4 === d * 3;
}

/**
 * Cada alternativa descreve uma estratégia construída, não uma resposta de múltipla escolha.
 * Campos desconhecidos não têm efeito; não interpreta texto arbitrário como código.
 */
export function avaliar(id, tentativa) {
  if (!tentativa || typeof tentativa !== 'object' || Array.isArray(tentativa)) return malformado();
  const { estrategia: s, passos: p, resposta: r } = tentativa;
  if (!p || typeof p !== 'object' || Array.isArray(p)) return malformado();
  switch (id) {
    case 'feira-colecoes': {
      if (!inteiro(r)) return malformado();
      if (s === 'multiplicar') {
        if (!inteiro(p.grupos)) return malformado();
        if (p.grupos !== 28)
          return processo('Confira quantos cartões há nas sete cestas antes de juntar os três separados.');
      } else if (s === 'somar-grupos') {
        if (!listaCompleta(p.parcelas, 7)) return malformado();
        if (!p.parcelas.every((n) => n === 4))
          return processo('Cada uma das sete cestas tem quatro cartões.');
      } else return naoSuportado('Escolha uma das formas disponíveis para reunir os cartões das cestas.');
      return r === 31
        ? ok()
        : finalIncorreto('Depois de contar os cartões das cestas, junte os três separados.');
    }
    case 'reparticao-equipes': {
      if (!inteiro(r)) return malformado();
      if (s === 'distribuir') {
        if (!listaCompleta(p.equipes, 4)) return malformado();
        if (!p.equipes.every((n) => n === 9))
          return processo(
            'Confira se as quatro equipes têm a mesma quantidade e se os 36 marcadores foram distribuídos.',
          );
      } else if (s === 'multiplicar') {
        if (!inteiro(p.porEquipe) || !inteiro(p.total)) return malformado();
        if (p.porEquipe !== 9 || p.total !== 36)
          return processo('Confira a quantidade por equipe e o total formado pelas quatro equipes.');
      } else return naoSuportado('Escolha uma das formas disponíveis para conferir a distribuição.');
      return r === 9
        ? ok()
        : finalIncorreto('A resposta deve indicar quantos marcadores cada equipe recebeu.');
    }
    case 'reta-fracao': {
      if (s === 'equivalencia') {
        if (
          !inteiro(p.numerador) ||
          !inteiro(p.denominador) ||
          !inteiro(r?.numerador) ||
          !inteiro(r?.denominador)
        )
          return malformado();
        if (!fracao(p.numerador, p.denominador))
          return processo('Confira se a fração da etapa representa a mesma posição de três quartos.');
        return fracao(r.numerador, r.denominador)
          ? ok()
          : finalIncorreto('Confira se a resposta representa a mesma posição na fita.');
      }
      if (s === 'decimal') {
        // Representações decimais aceitas são explícitas: não converter strings arbitrárias.
        if (!inteiro(p.centimos) || typeof r !== 'string') return malformado();
        if (p.centimos !== 75)
          return processo('Divida cada quarto em 25 centésimos e confira os três quartos.');
        const decimal = /^0[.,](\d{1,6})$/.exec(r);
        if (!decimal)
          return naoSuportado('Use a forma decimal com até seis casas ou explique outra representação.');
        return Number(decimal[1]) * 4 === 3 * 10 ** decimal[1].length
          ? ok()
          : finalIncorreto('Escreva 75 centésimos em forma decimal.');
      }
      return naoSuportado('Escolha fração equivalente ou decimal.');
    }
    case 'sequencia-constante': {
      if (!inteiro(r)) return malformado();
      if (s === 'passo') {
        if (!inteiro(p.diferenca)) return malformado();
        if (p.diferenca !== 4)
          return processo('Compare números vizinhos para descobrir quanto foi acrescentado.');
      } else if (s === 'saltos') {
        if (!listaCompleta(p.saltos, 3)) return malformado();
        if (!p.saltos.every((n) => n === 4))
          return processo('Confira cada salto entre os números apresentados.');
      } else return naoSuportado('Escolha uma das formas disponíveis para explicar a sequência.');
      return r === 21 ? ok() : finalIncorreto('Aplique o mesmo salto ao último número, 17.');
    }
    case 'igualdade-parcelas': {
      if (!inteiro(r)) return malformado();
      if (s === 'decompor') {
        if (!inteiro(p.gruposRestantes) || !inteiro(p.valorDosGrupos)) return malformado();
        if (p.gruposRestantes !== 2 || p.valorDosGrupos !== 12)
          return processo('De sete grupos de seis, separe os cinco primeiros e confira os grupos restantes.');
      } else if (s === 'diferenca') {
        if (!inteiro(p.total) || !inteiro(p.parte)) return malformado();
        if (p.total !== 42 || p.parte !== 30) return processo('Confira os dois produtos, 6 × 7 e 6 × 5.');
      } else return naoSuportado('Escolha decompor os grupos ou calcular a diferença.');
      return r === 12 ? ok() : finalIncorreto('Qual quantidade completa 30 para chegar a 42?');
    }
    default:
      return resultado('indisponivel', null, 'Situação não encontrada.');
  }
}
