let toastTimer = null;

export function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.style.opacity = '0';
  }, 2200);
}

export function populateSelect(el, list) {
  el.innerHTML = list.map(o => `<option value="${o.id}">${o.name}</option>`).join('');
}
