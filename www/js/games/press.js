// Press, not click (DESIGN-v5 §2.7): a game target acts on pointerdown, so a shaky press still counts.
// The press is turned into one click on the button under the finger; the browser's own click that
// follows (detail > 0) is dropped. Keyboard and programmatic clicks (detail 0) pass as before.
export function pressable(root) {
  const down = (e) => {
    if (e.button > 0) return;
    const b = e.target.closest && e.target.closest('button');
    if (!b || !root.contains(b) || b.disabled) return;
    e.preventDefault();
    b.click();
  };
  const click = (e) => { if (e.detail > 0) { e.stopPropagation(); e.preventDefault(); } };
  root.addEventListener('pointerdown', down);
  root.addEventListener('click', click, true);
  return () => { root.removeEventListener('pointerdown', down); root.removeEventListener('click', click, true); };
}
