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
// A restored page must not preserve an earlier choice.
window.addEventListener('pageshow', () => {
  document.querySelector('#color-clear').click();
  document.querySelector('#story-clear').click();
});
