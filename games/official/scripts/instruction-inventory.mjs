import { games } from '../src/config/games.mjs';
import { instructionRecordingId } from './instruction-recordings.mjs';

const fruitLabel = count => count === 1 ? 'fruta' : 'frutas';
const basket = Array.from({length:5},(_,index)=>'Separe '+(index+1)+' '+fruitLabel(index+1)+' para o lanche.');
for (let change = 1; change <= 3; change++) {
  for (let start = 1; start + change <= 10; start++) basket.push(`Há ${start} ${fruitLabel(start)}. Coloque mais ${change}.`);
  for (let start = change + 1; start <= 10; start++) basket.push(`Há ${start} ${fruitLabel(start)}. Retire ${change}.`);
}
const lettersFor = slug => games.find(game=>game.slug===slug).answers;

// Editorial inventory of all currently emitted challenge strings, not a list
// of approved recordings. The runtime checks the exact text independently;
// any future wording absent from this inventory uses the local-voice fallback.
const prompts = {
  'counting-animals': ['Toque nos bichos. Quantos são?', 'Qual grupo tem mais bichos? Ou são iguais?', 'Qual grupo tem menos bichos? Ou são iguais?'],
  'fruit-basket': basket,
  'block-tower': Array.from({length:10},(_,index)=>`Toque ou arraste ${index+1} ${index===0?'bloco':'blocos'} para a torre`),
  'color-match': [...['Roxo','Vermelho','Amarelo','Verde','Azul'].map(color=>`Leve a peça até a cor ${color}`), 'Encontre a mesma forma'],
  'pattern-play': ['Qual peça continua o padrão?', 'Qual peça falta no padrão?', 'Escolha duas peças diferentes. Repita a dupla duas vezes.', 'Escolha três peças diferentes. Repita o trio duas vezes.'],
  'letter-hunt': [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(letter=>`Encontre a letra ${letter}`),
  'write-a': [...lettersFor('write-a').map(letter=>`Desenhe a letra ${letter}`), 'Desenhe como quiser.'],
  'paint-free': ['Crie do seu jeito — solte a imaginação!'],
  'memory-animals': ['Encontre todos os pares'],
  'space-shapes-3d': ['Encontre o cubo','Encontre a esfera','Encontre o cone','Encontre o cilindro'],
  'prewriting-trails': ['linha','subida','montanha','onda','curva','espiral'].map(key=>`Siga o caminho: ${key}`),
  'print-letters': lettersFor('print-letters').flatMap(letter=>[`Trace a letra de forma ${letter}`, `Copie a letra ${letter}`]),
  'cursive-letters': lettersFor('cursive-letters').map(letter=>`Acompanhe o movimento da cursiva: ${letter}`),
  'guided-painting': ['Escolha a tinta e pinte cada desenho pela pista de cor e símbolo', 'Escolha o símbolo igual ao da pista e marque o desenho'],
};

export function instructionReviewRows() {
  return games.flatMap(({slug}) => {
    if (!prompts[slug]?.length) throw new Error('Missing instruction inventory: '+slug);
    return [...new Set(prompts[slug])].map(text => {
      const id=instructionRecordingId(slug,text);
      return {id,slug,kind:'instruction',text,file:id+'.mp3',status:'pending',
        recordedBy:null,reviewedBy:null,reviewedAt:null,license:null,sha256:null};
    });
  });
}
