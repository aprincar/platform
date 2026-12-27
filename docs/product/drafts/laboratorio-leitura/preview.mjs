import { atividades, conferirEscolha, mostrarEmprestimos } from './atividades.mjs';

const $ = (id) => document.getElementById(id);
const seletor = $('atividade');
const formulario = $('formulario');
const feedback = $('feedback');
const nomes = {
  'comparar-relatos': 'Duas consultas sobre o pátio',
  'afirmacao-opiniao': 'Fato e opinião',
  'convite-publico': 'Um convite para o jardim',
  'hipotese-investigacao': 'Investigando uma mancha',
  'dados-biblioteca': 'Dados da biblioteca',
};
for (const atividade of atividades) {
  const option = document.createElement('option');
  option.value = atividade.id;
  option.textContent = nomes[atividade.id];
  seletor.append(option);
}
function render() {
  const atividade = atividades.find((item) => item.id === seletor.value);
  if (!atividade) return;
  $('tipo').textContent = atividade.tipo;
  $('titulo').textContent = nomes[atividade.id];
  $('contexto').textContent = atividade.contexto;
  $('pergunta').textContent = atividade.pergunta;
  $('justificativa').textContent = atividade.justificativa;
  $('limites').textContent = `Limites da situação: ${atividade.limites}`;
  feedback.textContent = '';
  $('fontes').replaceChildren();
  for (const fonte of atividade.fontes) {
    const card = document.createElement('article');
    card.className = 'source';
    const titulo = document.createElement('h3');
    titulo.textContent = fonte.origem;
    const texto = document.createElement('p');
    texto.textContent = fonte.texto;
    card.append(titulo, texto);
    mostrarEmprestimos(fonte, card);
    $('fontes').append(card);
  }
  $('opcoes').replaceChildren();
  const opcoes = [...atividade.opcoes];
  for (let i = opcoes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [opcoes[i], opcoes[j]] = [opcoes[j], opcoes[i]];
  }
  for (const opcao of opcoes) {
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'escolha';
    input.value = opcao.id;
    const texto = document.createElement('span');
    texto.textContent = opcao.texto;
    label.append(input, texto);
    $('opcoes').append(label);
  }
  $('rubrica').replaceChildren();
  for (const criterio of atividade.rubrica) {
    const item = document.createElement('li');
    item.textContent = criterio;
    $('rubrica').append(item);
  }
}
seletor.addEventListener('change', render);
formulario.addEventListener('change', () => {
  feedback.textContent = '';
});
formulario.addEventListener('submit', (event) => {
  event.preventDefault();
  const escolha = new FormData(formulario).get('escolha');
  const resultado = conferirEscolha(seletor.value, escolha);
  if (resultado.escolha === 'inconclusiva') {
    feedback.textContent = 'Escolha uma alternativa para conferir, ou continue pensando sem escolher.';
  } else if (resultado.escolha === 'corresponde ao gabarito provisório') {
    feedback.textContent =
      'Sua escolha corresponde ao gabarito provisório. A explicação e a avaliação final continuam pendentes de revisão humana.';
  } else {
    feedback.textContent =
      'Sua escolha ainda não corresponde ao gabarito provisório. Releia as fontes e considere os limites; você pode tentar outra vez.';
  }
});
render();
