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

const shelf = document.querySelector('.shelf');
const books = shelf.querySelectorAll('button');
function choose(active) {
  for (const button of books) {
    button.setAttribute('aria-pressed', button === active);
    document.getElementById(button.getAttribute('aria-controls')).hidden = button !== active;
  }
}
for (const button of books) button.addEventListener('click', () => choose(button));
choose(books[0]);
shelf.hidden = false;
