import * as L from './imageLogic.js';
import assert from 'node:assert/strict';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('ok', m); };

// targetSize
ok(L.targetSize(4000, 3000, { mode: 'width', width: 1000 }).join() === '1000,750', 'width keeps ratio');
ok(L.targetSize(4000, 3000, { mode: 'fit', width: 1000, height: 1000 }).join() === '1000,750', 'fit inside box');
ok(L.targetSize(400, 300, { mode: 'width', width: 1000 }).join() === '400,300', 'noEnlarge keeps small images');
ok(L.targetSize(400, 300, { mode: 'width', width: 1000, noEnlarge: false }).join() === '1000,750', 'enlarge when allowed');
ok(L.targetSize(400, 300, { mode: 'exact', width: 600, height: 600 }).join() === '600,600', 'exact ignores ratio');
ok(L.targetSize(1000, 500, { mode: 'percent', percent: 50 }).join() === '500,250', 'percent');
ok(L.targetSize(1000, 500, { mode: 'keep' }).join() === '1000,500', 'keep');
ok(L.targetSize(10, 1, { mode: 'width', width: 1 }).every(v => v >= 1), 'never zero');

// outName
const used = new Set();
ok(L.outName('a.JPG', 'webp', used) === 'a.webp', 'rename ext');
ok(L.outName('a.png', 'webp', used) === 'a-2.webp', 'dedupe 2');
ok(L.outName('A.gif', 'webp', used) === 'A-3.webp', 'dedupe is case-insensitive');
ok(L.outName('we/ird:na*me.png', 'jpg', new Set()) === 'we_ird_na_me.jpg', 'unsafe chars');

// fitToSize: size = 1000 * q bytes
const enc = async q => ({ size: Math.round(q * 1000) });
let r = await L.fitToSize(enc, 5000); ok(r.ok && r.blob.size === 950, 'already small keeps top quality');
r = await L.fitToSize(enc, 500); ok(r.ok && r.blob.size <= 500 && r.blob.size > 480, 'binary search lands just under limit: ' + r.blob.size);
r = await L.fitToSize(enc, 10); ok(!r.ok, 'reports when limit unreachable');

// resample: flat colour stays flat, size correct
const flat = new Uint8ClampedArray(4 * 4 * 4); for (let i = 0; i < 16; i++) flat.set([200, 100, 50, 255], i * 4);
let up = await L.resampleRGBA(flat, 4, 4, 12, 12);
ok(up.length === 12 * 12 * 4, 'upscale output size');
ok(up.every((v, i) => (i % 4 === 0 ? v === 200 : i % 4 === 1 ? v === 100 : i % 4 === 2 ? v === 50 : v === 255)), 'flat colour preserved exactly');
let dn = await L.resampleRGBA(up, 12, 12, 3, 3); ok(dn.length === 36 && dn[0] === 200, 'downscale works');

// edge: black|white step upscaled 4x stays within 0..255 and is monotonic through the edge (no wild ringing > 8%)
const step = new Uint8ClampedArray(8 * 1 * 4); for (let x = 0; x < 8; x++) step.set(x < 4 ? [0, 0, 0, 255] : [255, 255, 255, 255], x * 4);
up = await L.resampleRGBA(step, 8, 1, 32, 1);
ok(up[0] === 0 && up[31 * 4] === 255, 'step ends preserved');
ok(up[14 * 4] < 128 && up[17 * 4] > 128, 'edge sits at the centre');

// alpha: transparent pixels must not bleed their (black) colour into a red opaque neighbour
const al = new Uint8ClampedArray(2 * 1 * 4); al.set([255, 0, 0, 255], 0); al.set([0, 0, 0, 0], 4);
up = await L.resampleRGBA(al, 2, 1, 8, 1);
ok(up.every((v, i) => i % 4 !== 0 || up[i + 3] === 0 || v >= 250), 'no dark fringe at transparent edge');
ok(up[3] === 255 && up[31] === 0, 'alpha ramps from opaque to clear');

// unsharp increases edge contrast, leaves flat areas alone
const px = new Uint8ClampedArray(9 * 1 * 4); for (let x = 0; x < 9; x++) px.set(x < 4 ? [100, 100, 100, 255] : [160, 160, 160, 255], x * 4);
const before = [...px]; L.unsharp(px, 9, 1, 1, 1);
ok(px[3 * 4] < before[3 * 4] && px[4 * 4] > before[4 * 4], 'unsharp steepens the edge');
ok(px[0] === 100 && px[8 * 4] === 160, 'flat areas untouched');
ok(px[3] === 255, 'alpha untouched');

// upscaleCheck
ok(L.upscaleCheck(1000, 1000, 4) === '', '1MP x4 ok');
ok(L.upscaleCheck(4000, 4000, 4) !== '', '16MP x4 refused');

// performance sanity: 1MP -> 4MP lanczos should finish in reasonable time
const big = new Uint8ClampedArray(1000 * 1000 * 4).fill(128); const t = Date.now();
await L.resampleRGBA(big, 1000, 1000, 2000, 2000); ok(Date.now() - t < 15000, `1MP x2 took ${Date.now() - t} ms`);
console.log(`\n${n} checks passed`);

// ---- editor + eraser
{
  const mk = (r, g, b, n = 4) => { const a = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) a.set([r, g, b, 255], i * 4); return a; };
  const none = mk(100, 120, 140); L.adjustRGBA(none, L.NO_ADJ, L.FILTERS.none); ok(none[0] === 100 && none[1] === 120 && none[2] === 140, 'adjust with no change is identity');
  const br = mk(100, 100, 100); L.adjustRGBA(br, { brightness: 20 }); ok(br[0] === 151, 'brightness +20 adds 51');
  const bw = mk(200, 40, 90); L.adjustRGBA(bw, { saturation: -100 }); ok(bw[0] === bw[1] && bw[1] === bw[2], 'saturation -100 is grey');
  const ct = new Uint8ClampedArray([60, 60, 60, 255, 200, 200, 200, 255]); L.adjustRGBA(ct, { contrast: 50 }); ok(ct[0] < 60 && ct[4] > 200, 'contrast pushes darks down and lights up');
  const wm = mk(100, 100, 100); L.adjustRGBA(wm, { warmth: 50 }); ok(wm[0] > 100 && wm[2] < 100, 'warmth shifts red up, blue down');
  const sp = mk(80, 120, 200); L.adjustRGBA(sp, {}, L.FILTERS.sepia); ok(sp[0] > sp[1] && sp[1] > sp[2], 'sepia gives brown tones');
  const alp = new Uint8ClampedArray([10, 10, 10, 77]); L.adjustRGBA(alp, { brightness: 50 }); ok(alp[3] === 77, 'alpha untouched by adjust');

  // inpaint: flat colour with a hole
  const W = 40, H = 40, img = new Uint8ClampedArray(W * H * 4), mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) img.set([90, 160, 210, 255], i * 4);
  for (let y = 15; y < 25; y++) for (let x = 15; x < 25; x++) { mask[y * W + x] = 1; img.set([0, 0, 0, 255], (y * W + x) * 4); }
  const outside = new Uint8ClampedArray(img); const nFill = L.inpaint(img, W, H, mask);
  ok(nFill >= 100, 'inpaint reports filled pixels: ' + nFill);
  let maxd = 0; for (let y = 15; y < 25; y++) for (let x = 15; x < 25; x++) for (let c = 0; c < 3; c++) maxd = Math.max(maxd, Math.abs(img[(y * W + x) * 4 + c] - [90, 160, 210][c]));
  ok(maxd <= 2, 'hole in a flat area is filled with the same colour (max diff ' + maxd + ')');
  let far = true; for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if ((x < 12 || x > 27 || y < 12 || y > 27) && img[i * 4] !== outside[i * 4]) far = false; }
  ok(far, 'pixels away from the hole are unchanged');
  // gradient: hole interpolates smoothly (left-to-right ramp)
  const g = new Uint8ClampedArray(W * H * 4), gm = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.set([x * 6, x * 6, x * 6, 255], (y * W + x) * 4);
  for (let y = 15; y < 25; y++) for (let x = 15; x < 25; x++) { gm[y * W + x] = 1; g.set([255, 0, 0, 255], (y * W + x) * 4); }
  L.inpaint(g, W, H, gm);
  const mid = g[(20 * W + 20) * 4]; ok(Math.abs(mid - 120) < 25 && g[(20 * W + 20) * 4 + 1] === mid, 'gradient hole centre ≈ expected value ' + mid);
  ok(L.inpaint(new Uint8ClampedArray(W * H * 4), W, H, new Uint8Array(W * H).fill(1)) === 0, 'all-masked image: nothing to fill from, no crash');
  ok(L.inpaint(new Uint8ClampedArray(16), 2, 2, new Uint8Array(4)) === 0, 'empty mask does nothing');
  const t0 = Date.now(), BW = 1200, BH = 900, big = new Uint8ClampedArray(BW * BH * 4).fill(120), bm = new Uint8Array(BW * BH);
  for (let y = 300; y < 500; y++) for (let x = 400; x < 700; x++) bm[y * BW + x] = 1;
  L.inpaint(big, BW, BH, bm); ok(Date.now() - t0 < 8000, `60k-pixel hole in a 1.1MP photo took ${Date.now() - t0} ms`);
}
console.log(`\n${n} checks passed (incl. editor + eraser)`);
