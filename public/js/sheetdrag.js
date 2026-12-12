// Arrastar uma janela de baixo (.sh > div) para baixo fecha a janela, como tocar fora dela.
// Vale do topo da janela ou de qualquer ponto quando o conteúdo já está no topo (senão o gesto só rola).
// Soltar perto (menos de DIST px e devagar) devolve a janela ao lugar.
export const DIST = 120, SPEED = 0.6; // px; px/ms

/** Decide o fim do gesto: fechar ou voltar. */
export const shouldClose = (dy, ms) => dy > DIST || (dy > 24 && dy / Math.max(1, ms) > SPEED);

export function enableSheetDrag(doc, close) {
  let d = null;
  const reset = p => { p.style.transition = 'transform .2s ease'; p.style.transform = ''; setTimeout(() => { p.style.transition = ''; }, 220); };
  doc.addEventListener('touchstart', e => {
    const p = e.target.closest && e.target.closest('.sh>div');
    if (!p || e.touches.length !== 1 || e.target.closest('input,textarea,select,[data-nodrag]')) { d = null; return; }
    const t = e.touches[0];
    d = { p, x: t.clientX, y: t.clientY, t0: Date.now(), dy: 0, on: false, top: p.scrollTop <= 0 };
  }, { passive: true });
  doc.addEventListener('touchmove', e => {
    if (!d) return;
    const t = e.touches[0], dy = t.clientY - d.y, dx = t.clientX - d.x;
    if (!d.on) {
      // Só vira arrasto se começar para baixo, na vertical, com o conteúdo no topo
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (!d.top || dy <= 0 || Math.abs(dx) > dy) { d = null; return; }
      d.on = true; d.p.style.transition = 'none';
    }
    d.dy = Math.max(0, t.clientY - d.y);
    d.p.style.transform = `translateY(${d.dy}px)`;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = () => {
    if (!d) return;
    const { p, dy, t0, on } = d; d = null;
    if (!on) return;
    if (shouldClose(dy, Date.now() - t0)) {
      p.style.transition = 'transform .18s ease-in'; p.style.transform = 'translateY(110%)';
      // Se a janela não fechar (ex.: exclusão em andamento), volta ao lugar
      setTimeout(() => { if (p.isConnected) close(p.parentElement); setTimeout(() => { if (p.isConnected) reset(p); }, 50); }, 170);
    } else reset(p);
  };
  doc.addEventListener('touchend', end);
  doc.addEventListener('touchcancel', end);
}
