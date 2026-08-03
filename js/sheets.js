const backdrop = document.getElementById('sheet-backdrop');
const openSheets = new Set();

export function openSheet(el) {
  closeAllSheets();
  el.hidden = false;
  el.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => el.classList.add('is-open'));
  backdrop.hidden = false;
  requestAnimationFrame(() => backdrop.classList.add('is-visible'));
  openSheets.add(el);
}

export function closeSheet(el) {
  el.classList.remove('is-open');
  el.setAttribute('aria-hidden', 'true');
  openSheets.delete(el);
  if (openSheets.size === 0) {
    backdrop.classList.remove('is-visible');
    setTimeout(() => {
      if (openSheets.size === 0) backdrop.hidden = true;
    }, 220);
  }
}

export function closeAllSheets() {
  [...openSheets].forEach(closeSheet);
}

backdrop.addEventListener('click', closeAllSheets);

document.getElementById('detail-sheet-close-btn')?.addEventListener('click', closeAllSheets);
