// Shared number pad (DESIGN-v4 §6.3): digits 0–9 in a 3 × 4 grid with Delete and OK. Keys are at
// least 64 × 48 px at 320 px wide. A physical keyboard works too (digits, Backspace, Enter).
const DEL = '<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5h11v14H9l-6-7z"/><path d="M12 9l5 6M17 9l-5 6"/></svg>';

export function renderNumpad(el, { onDigit, onDelete, onOk }) {
  el.classList.add('numpad');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
  el.innerHTML = keys.map((k) => (k === 'del' ? `<button type="button" class="np-key np-del" data-k="del" aria-label="Delete">${DEL}</button>`
    : k === 'ok' ? '<button type="button" class="np-key np-ok" data-k="ok">OK</button>'
      : `<button type="button" class="np-key" data-k="${k}">${k}</button>`)).join('');
  const press = (k, btn) => {
    if (k === 'del') onDelete();
    else if (k === 'ok') onOk(btn || el.querySelector('.np-ok'));
    else onDigit(k);
  };
  el.onclick = (e) => { const b = e.target.closest('.np-key'); if (b) press(b.dataset.k, b); };
  const onKey = (e) => {
    if (!el.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
    else if (e.key === 'Enter') press('ok');
    else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', onKey);
}
