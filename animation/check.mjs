// Check motion.js against the shipped mesh: node animation/check.mjs
// Structure, weights and rotations, then every clip is skinned on the near, middle and far surfaces.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { decode, sample, pose, turn } from './player.mjs';

const read = name => {
  const text = readFileSync(new URL(`../${name}.js`, import.meta.url), 'utf8'), key = `export const ${name}=`;
  return JSON.parse(text.slice(text.indexOf(key) + key.length).trim().slice(0, -1));
};
const pack = read('bestiary'), clips = read('motion');
// Lowest point each clip may reach, in model metres. Claws and gun sink on purpose at an impact.
const floors = {
  reaper: { leap: -.45, death: -.12, sweep: -.06 },
  titan: { leap: -.22, death: -.15 }
};
const bodies = { reaper: 34, titan: 31 };
for (const kind of Object.keys(bodies)) check(kind, pack[kind], clips[kind], floors[kind], bodies[kind]);

function check(kind, body, character, floor, count) {
const set = decode({ ...character, skins: character.skins || [] });
const source = createHash('sha256').update(body.skins.map(s => s[0] + s[3] + s[4]).join('')).digest('hex').slice(0, 16);
assert.equal(character.source, source, 'motion.js belongs to another bestiary.js. Run python animation/export.py');
assert.equal(set.names.length, count); assert.equal(new Set(set.names).size, count);
set.parent.forEach((p, i) => assert(i ? p >= 0 && p < i : p === -1, 'Bone order ' + set.names[i]));
// Only the chest pivot moves. Every other shipped joint keeps its place.
for (const [name, , ...p] of body.bones) {
  const i = set.names.indexOf(name); assert(i >= 0, 'Missing bone ' + name);
  if (kind !== 'reaper' || name !== 'chest') assert(p.every((v, c) => Math.abs(v - 1000 * set.rest[i][c]) < .01), 'Moved pivot ' + name);
}
const meshes = body.skins.map((s, k) => {
  const b = Buffer.from(s[0], 'base64'), P = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), n = P.length / 3, W = set.skins[k] || spread(Buffer.from(s[3], 'base64'));
  assert.equal(W.length, 8 * n, 'Weights of surface ' + k); let four = 0;
  for (let i = 0; i < n; i++) {
    let sum = 0, used = 0;
    for (let c = 0; c < 4; c++) { sum += W[8 * i + 4 + c]; used += W[8 * i + 4 + c] > 0; assert(W[8 * i + c] < count); }
    assert.equal(sum, 255); four += used > 2;
  }
  return { P, W, n, four };
});
console.log(kind, 'vertices', meshes.map(m => m.n).join(' / '), '| with three or four bones', meshes.map(m => m.four).join(' / '));

console.log('clip'.padEnd(12), 'frames', ' lowest point near / middle / far (m)', '  fastest bone (degrees per frame)');
for (const [name, clip] of Object.entries(set.clips)) {
  const d = clip.data; let fast = 0, who = '';
  for (let f = 0; f < clip.frames; f++) for (let b = 0; b < count; b++) {
    const i = f * set.row + 4 * b; let len = 0, dot = 0;
    const j = (f + 1 < clip.frames ? f + 1 : clip.loop ? 0 : f) * set.row + 4 * b;
    for (let c = 0; c < 4; c++) { len += d[i + c] ** 2; dot += d[i + c] * d[j + c]; }
    assert(Math.abs(Math.sqrt(len) / 32767 - 1) < 1e-3, `Rotation ${name} ${f} ${set.names[b]}`);
    const a = 2 * Math.acos(Math.min(1, Math.abs(dot) / 32767 ** 2)) * 180 / Math.PI; if (a > fast) { fast = a; who = `${set.names[b]} at ${f}`; }
  }
  assert(fast < 60, `Jump in ${name}: ${fast.toFixed(0)} degrees, ${who}`);
  for (const [k, v] of Object.entries(clip.marks)) for (const t of [v].flat()) assert(t >= 0 && t <= clip.end + 1e-6, `Mark ${k} of ${name}`);
  const low = [9, 9, 9];
  for (let f = 0; f < clip.frames; f += 2) {
    const s = sample(set, clip, f), { Q, P } = pose(set, s);
    // Height row of each skin matrix. Only the height matters here.
    const H = Q.map((q, b) => { const x = turn(q, [1, 0, 0])[1], y = turn(q, [0, 1, 0])[1], z = turn(q, [0, 0, 1])[1], r = set.rest[b]; return [x, y, z, P[b][1] - x * r[0] - y * r[1] - z * r[2]]; });
    const lift = clip.travel ? clip.travel[2 * Math.min(f, clip.travel.length / 2 - 1)] / 2000 : 0;
    for (let k = 0; k < 3; k++) {
      const { P: v, W, n } = meshes[k];
      for (let i = 0; i < n; i++) {
        let y = 0;
        for (let c = 0; c < 4; c++) { const w = W[8 * i + 4 + c]; if (w) { const h = H[W[8 * i + c]]; y += w * (h[0] * v[3 * i] / 8000 + h[1] * v[3 * i + 1] / 8000 + h[2] * v[3 * i + 2] / 8000 + h[3]); } }
        y = y / 255 + lift; if (y < low[k]) low[k] = y;
      }
    }
  }
  console.log(name.padEnd(12), String(clip.frames).padStart(5), '  ', low.map(v => v.toFixed(3).padStart(7)).join(' '), '      ', fast.toFixed(0), who);
  assert(low.every(v => v > (floor[name] ?? -.05)), 'Below the floor: ' + name);
}
console.log(kind, 'motion.js matches bestiary.js', source);
}

// Two packed influences written in the four weight layout.
function spread(pairs) {
  const out = new Uint8Array(pairs.length / 3 * 8);
  for (let i = 0, j = 0; i < pairs.length; i += 3, j += 8) { out[j] = pairs[i]; out[j + 1] = pairs[i + 1]; out[j + 4] = 255 - pairs[i + 2]; out[j + 5] = pairs[i + 2]; }
  return out;
}
