const gallery = document.querySelector('.gallery');
const screenshot = gallery.querySelector('img');
const caption = gallery.querySelector('span');
const slides = [
  ['eruption', caption.textContent, screenshot.alt],
  ['skyreach', 'The floating islands of Skyreach', 'Two wizards between the grassy cliffs of Skyreach'],
  ['campfire', 'Campfire restores health', 'A wizard healing near a fire in the Observatory']
];
let current = 0;
gallery.querySelectorAll('button').forEach((button, index) => {
  button.addEventListener('click', () => {
    current = (current + (index ? 1 : -1) + slides.length) % slides.length;
    const [name, label, alt] = slides[current];
    screenshot.src = '/site/' + name + '.webp';
    screenshot.alt = alt;
    caption.textContent = label;
  });
});
gallery.classList.add('interactive');

// Keep every description readable when scripts are disabled.
function selector(group) {
  const buttons = group.querySelectorAll('button');
  function select(active) {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', button === active);
      document.getElementById(button.getAttribute('aria-controls')).hidden = button !== active;
    }
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      select(button);
      // On short screens the spell description can be below the fold.
      if (group.classList.contains('choices')) {
        document.getElementById(button.getAttribute('aria-controls')).scrollIntoView({block: 'nearest'});
      }
    });
  }
  select(buttons[0]);
  group.hidden = false;
}
selector(document.querySelector('.shelf'));
document.querySelectorAll('.choices').forEach(selector);
