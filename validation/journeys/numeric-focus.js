// Called only after feedback has been reported for a structured form.
export function keepNumericErrorFocusVisible(form, feedback) {
  const active = document.activeElement;
  if (!feedback || !form?.contains(active)) return;
  const bounds = active.getBoundingClientRect();
  if (bounds.top >= 0 && bounds.bottom <= window.innerHeight) return;
  feedback.classList.add('numeric-feedback');
  feedback.tabIndex = -1;
  feedback.focus({ preventScroll: true });
  feedback.scrollIntoView({ block: 'start' });
}
