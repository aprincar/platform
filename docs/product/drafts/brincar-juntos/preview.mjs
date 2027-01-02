// A preview is ephemeral and never sends or stores observation state.
window.addEventListener('pageshow', () => {
  document.querySelectorAll('.observation input').forEach((input) => {
    input.checked = false;
  });
});
