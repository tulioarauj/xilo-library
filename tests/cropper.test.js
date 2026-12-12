import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampOffset, coverScale, sourceRect, zoomAround } from '../public/js/cropper.js';

test('zoom 1 cobre a moldura com o lado menor da foto', () => {
  assert.equal(coverScale(1000, 500, 250), 0.5);
  assert.equal(coverScale(400, 800, 200), 0.5);
});

test('a foto nunca deixa espaço vazio na moldura', () => {
  // foto 1000x500 em escala 0.5 = 500x250, moldura 250
  assert.deepEqual(clampOffset(10, 10, 1000, 500, 0.5, 250), { x: 0, y: 0 });
  assert.deepEqual(clampOffset(-400, -50, 1000, 500, 0.5, 250), { x: -250, y: 0 });
  assert.deepEqual(clampOffset(-100, 0, 1000, 500, 0.5, 250), { x: -100, y: 0 });
});

test('zoom mantém parado o ponto sob o dedo', () => {
  const p = zoomAround(-100, -50, 0.5, 1, 125, 125);
  // ponto da imagem sob (125,125): antes (125+100)/0.5 = 450; depois (125 - p.x)/1 = 450
  assert.equal((125 - p.x) / 1, 450);
  assert.equal((125 - p.y) / 1, (125 + 50) / 0.5);
});

test('recorte: a parte da foto original que está na moldura', () => {
  assert.deepEqual(sourceRect(-250, 0, 0.5, 250), { sx: 500, sy: 0, size: 500 });
  assert.deepEqual(sourceRect(-100, -40, 2, 200), { sx: 50, sy: 20, size: 100 });
});
