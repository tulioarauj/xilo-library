// Ajustar a foto de perfil: a foto aparece atrás de um círculo; a pessoa arrasta para posicionar e ajusta o zoom
// (controle deslizante, pinça no celular, roda do mouse ou teclado). Só o que está dentro do círculo é salvo,
// em JPEG quadrado (o círculo é desenhado pelo app; o arquivo é quadrado).
// O mesmo componente existe no GagSplit (apps/web/src/lib/cropper.ts).

export const ZOOM_MAX = 4;

/** Posição da imagem (canto superior esquerdo, relativo à moldura) que não deixa sobrar espaço vazio na moldura. */
export function clampOffset(x, y, w, h, k, S) {
  const minX = S - w * k, minY = S - h * k;
  return { x: Math.min(0, Math.max(minX, x)), y: Math.min(0, Math.max(minY, y)) };
}

/** Escala que cobre a moldura com o lado menor da imagem (zoom 1). */
export const coverScale = (w, h, S) => S / Math.min(w, h);

/** Novo canto da imagem ao mudar a escala de k0 para k1 mantendo o ponto (cx, cy) da moldura parado. */
export function zoomAround(x, y, k0, k1, cx, cy) {
  return { x: cx - (cx - x) * (k1 / k0), y: cy - (cy - y) * (k1 / k0) };
}

/** Parte da imagem original que está na moldura. */
export function sourceRect(x, y, k, S) {
  return { sx: -x / k + 0, sy: -y / k + 0, size: S / k }; // + 0 troca -0 por 0
}

/**
 * Abre o ajuste para um arquivo de imagem. Devolve um JPEG quadrado (até `side` px) ou null se a pessoa cancelar.
 * Rejeita se a imagem não abrir.
 */
export function openCropper(file, { side = 512, labels = {} } = {}) {
  const L = { title: 'Ajustar foto', hint: 'Arraste para posicionar. Use o zoom para aproximar.', zoom: 'Zoom', cancel: 'Cancelar', use: 'Usar foto', frame: 'Foto: use as setas para mover e + ou - para o zoom', ...labels };
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const back = document.activeElement;
      const root = document.createElement('div');
      root.className = 'crop';
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.setAttribute('aria-label', L.title);
      root.innerHTML = `<div class="crop__box"><h2 class="crop__title"></h2><p class="crop__hint"></p>
        <div class="crop__frame" role="group" tabindex="0"><div class="crop__ring" aria-hidden="true"></div></div>
        <label class="crop__zoom"><span></span><input type="range" min="1" max="${ZOOM_MAX}" step="0.01" value="1"></label>
        <div class="crop__actions"><button type="button" class="crop__cancel"></button><button type="button" class="crop__use"></button></div></div>`;
      root.querySelector('.crop__title').textContent = L.title;
      root.querySelector('.crop__hint').textContent = L.hint;
      root.querySelector('.crop__zoom span').textContent = L.zoom;
      root.querySelector('.crop__cancel').textContent = L.cancel;
      root.querySelector('.crop__use').textContent = L.use;
      const frame = root.querySelector('.crop__frame'), range = root.querySelector('input'), ring = root.querySelector('.crop__ring');
      frame.setAttribute('aria-label', L.frame);
      img.alt = '';
      img.draggable = false;
      frame.insertBefore(img, ring);
      document.body.appendChild(root);

      let S = frame.clientWidth, base = coverScale(w, h, S), z = 1, k = base;
      let pos = clampOffset((S - w * k) / 2, (S - h * k) / 2, w, h, k, S);
      const draw = () => { img.style.width = w * k + 'px'; img.style.height = h * k + 'px'; img.style.transform = `translate(${pos.x}px, ${pos.y}px)`; };
      const setZoom = (nz, cx = S / 2, cy = S / 2) => {
        z = Math.min(ZOOM_MAX, Math.max(1, nz));
        const k1 = base * z;
        const p = zoomAround(pos.x, pos.y, k, k1, cx, cy);
        k = k1; pos = clampOffset(p.x, p.y, w, h, k, S); range.value = String(z); draw();
      };
      const move = (dx, dy) => { pos = clampOffset(pos.x + dx, pos.y + dy, w, h, k, S); draw(); };
      draw();

      // Arrastar (1 dedo ou mouse) e pinça (2 dedos)
      const pts = new Map(); let pinch = null;
      const local = e => { const r = frame.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      frame.addEventListener('pointerdown', e => { frame.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z }; } });
      frame.addEventListener('pointermove', e => {
        if (!pts.has(e.pointerId)) return;
        const prev = pts.get(e.pointerId), cur = local(e); pts.set(e.pointerId, cur);
        if (pts.size === 1) move(cur.x - prev.x, cur.y - prev.y);
        else if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); setZoom(pinch.z * d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2); }
      });
      const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; };
      frame.addEventListener('pointerup', up); frame.addEventListener('pointercancel', up);
      frame.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); setZoom(z * Math.exp(-e.deltaY / 500), p.x, p.y); }, { passive: false });
      range.addEventListener('input', () => setZoom(+range.value));
      frame.addEventListener('keydown', e => {
        const step = e.shiftKey ? 40 : 10;
        const m = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
        if (m) { e.preventDefault(); move(m[0], m[1]); }
        else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(z + 0.1); }
        else if (e.key === '-' || e.key === '_') { e.preventDefault(); setZoom(z - 0.1); }
      });
      // A moldura muda de tamanho se a tela girar: mantém o mesmo enquadramento
      const onResize = () => { const S1 = frame.clientWidth; if (!S1 || S1 === S) return; const f = S1 / S; S = S1; base = coverScale(w, h, S); k = base * z; pos = clampOffset(pos.x * f, pos.y * f, w, h, k, S); draw(); };
      addEventListener('resize', onResize);

      const close = result => {
        removeEventListener('resize', onResize); document.removeEventListener('keydown', onKey, true);
        root.remove(); URL.revokeObjectURL(url); if (back && back.focus) back.focus(); resolve(result);
      };
      const onKey = e => {
        if (e.key === 'Escape') { e.preventDefault(); close(null); }
        else if (e.key === 'Tab') { // foco preso no diálogo
          const f = [frame, range, ...root.querySelectorAll('button')]; const i = f.indexOf(document.activeElement);
          e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
        }
      };
      document.addEventListener('keydown', onKey, true);
      root.querySelector('.crop__cancel').onclick = () => close(null);
      root.querySelector('.crop__use').onclick = () => {
        const r = sourceRect(pos.x, pos.y, k, S), out = Math.min(side, Math.round(r.size));
        const c = document.createElement('canvas'); c.width = c.height = Math.max(1, out);
        c.getContext('2d').drawImage(img, r.sx, r.sy, r.size, r.size, 0, 0, c.width, c.height);
        c.toBlob(b => close(b), 'image/jpeg', 0.85);
      };
      frame.focus();
    };
    img.src = url;
  });
}
