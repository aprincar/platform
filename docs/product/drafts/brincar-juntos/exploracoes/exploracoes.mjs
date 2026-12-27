const colorResult = document.querySelector('#color-result');
const colorButtons = [...document.querySelectorAll('[data-color]')];
const storyResult = document.querySelector('#story-result');
const storyButtons = [...document.querySelectorAll('[data-story]')];

function choose(buttons, selected) {
  buttons.forEach((button) => button.setAttribute('aria-pressed', String(button === selected)));
}
colorButtons.forEach((button) =>
  button.addEventListener('click', () => {
    choose(colorButtons, button);
    colorResult.textContent = `Vocês escolheram ${button.dataset.color}. Que tal procurar algo parecido, se quiserem?`;
  }),
);
document.querySelector('#color-clear').addEventListener('click', () => {
  choose(colorButtons, null);
  colorResult.textContent = 'Escolha uma opção ou sigam de outro jeito.';
});
const endings = {
  passear: 'A folha e a nuvem passearam pelo jardim. O que vocês imaginam que viram?',
  descansar: 'A folha e a nuvem descansaram juntas. Como vocês imaginam esse lugar?',
};
storyButtons.forEach((button) =>
  button.addEventListener('click', () => {
    choose(storyButtons, button);
    storyResult.textContent = endings[button.dataset.story];
  }),
);
document.querySelector('#story-clear').addEventListener('click', () => {
  choose(storyButtons, null);
  storyResult.textContent = 'Vocês podem escolher, inventar outra ideia ou parar.';
});
const soundResult = document.querySelector('#sound-result');
const soundStart = soundResult.textContent;
const soundButtons = [...document.querySelectorAll('[data-sound]')];
const swap = document.querySelector('#sound-swap');
const proposals = {
  hands: [
    'Esfregue suas mãos devagar e faça uma pausa. O que muda quando elas param?',
    'Espere um gesto da criança. Se ela quiser, siga o movimento com suas mãos.',
  ],
  rain: [
    'Com os dedos de uma mão, faça gotas de chuva na outra palma. Experimente uma gota por vez.',
    'Convide a criança a mostrar a chuva do jeito dela. Vocês podem só olhar os dedos se mexendo.',
  ],
  quiet: [
    'Em silêncio, abra as mãos como uma flor e feche devagar. Faça uma pausa para observar.',
    'Deixe a criança escolher um gesto ou ficar só olhando. Se ela quiser, imite o gesto em silêncio.',
  ],
};
let selectedSound = null;
let childTurn = false;
function showSound(option, nextTurn = false) {
  selectedSound = option;
  childTurn = nextTurn;
  choose(soundButtons, option);
  swap.hidden = !option;
  swap.textContent = nextTurn ? 'Voltar à proposta' : 'Trocar a vez';
  soundResult.textContent = option ? proposals[option.dataset.sound][Number(nextTurn)] : soundStart;
}
soundButtons.forEach((button) => button.addEventListener('click', () => showSound(button)));
swap.addEventListener('click', () => showSound(selectedSound, !childTurn));
document.querySelector('#sound-clear').addEventListener('click', () => showSound(null));

// A restored page must not preserve an earlier choice.
window.addEventListener('pageshow', () => {
  document.querySelector('#color-clear').click();
  document.querySelector('#story-clear').click();
  showSound(null);
});
