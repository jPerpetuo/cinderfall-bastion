// Reference decoder and sampler for motion.js. No dependencies, not linked into the game.
// The integration can port it to fiends.js. animation/check.mjs runs on this code.
const raw = text => { const b = Buffer.from(text, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

export function decode(character, bytes = raw) {
  const { bones, rate, unit } = character;
  const names = bones.map(b => b[0]), parent = bones.map(b => names.indexOf(b[1]));
  const rest = bones.map(b => b.slice(2).map(v => v / 1000)), row = bones.length * 4 + 4;
  const clips = {};
  for (const [name, c] of Object.entries(character.clips)) {
    const data = new Int16Array(bytes(c.data));
    if (data.length !== c.frames * row) throw Error('Clip size ' + name);
    clips[name] = { ...c, data, travel: c.travel ? new Int16Array(bytes(c.travel)) : null };
  }
  // Eight bytes per vertex: four bone indices, then four weights that add up to 255.
  return { names, parent, rest, row, rate, unit, clips, skins: character.skins.map(s => new Uint8Array(bytes(s))) };
}

// Position in the clip, in frames. Gait cycles come from distance, actions from the time since they started.
export const frameOfAction = (set, clip, seconds) => (clip.lead + seconds) * set.rate;
export const frameOfStride = (clip, distance) => distance / clip.distance * clip.frames;

// Local rotations (x, y, z, w per bone), pelvis relative to the root in metres, and the glow factor.
export function sample(set, clip, frame, out = { q: new Float32Array(set.names.length * 4), hips: [0, 0, 0], glow: 1 }) {
  const n = clip.frames, k = set.names.length * 4;
  const f = clip.loop ? ((frame % n) + n) % n : Math.min(n - 1, Math.max(0, frame));
  const i = Math.floor(f), u = f - i, a = i * set.row, b = (clip.loop ? (i + 1) % n : Math.min(n - 1, i + 1)) * set.row, d = clip.data;
  for (let j = 0; j < k; j += 4) {
    let dot = 0, len = 0;
    for (let c = 0; c < 4; c++) dot += d[a + j + c] * d[b + j + c];
    const s = dot < 0 ? -u : u;
    for (let c = 0; c < 4; c++) { const v = d[a + j + c] * (1 - u) + d[b + j + c] * s; out.q[j + c] = v; len += v * v; }
    len = 1 / Math.sqrt(len);
    for (let c = 0; c < 4; c++) out.q[j + c] *= len;
  }
  for (let c = 0; c < 3; c++) out.hips[c] = (d[a + k + c] * (1 - u) + d[b + k + c] * u) * set.unit;
  out.glow = (d[a + k + 3] * (1 - u) + d[b + k + 3] * u) * set.unit;
  return out;
}

// World rotation and position per bone in root space. The same walk a THREE.Bone hierarchy performs.
export function pose(set, s) {
  const Q = [], P = [];
  set.names.forEach((_, b) => {
    const p = set.parent[b], l = s.q.subarray(4 * b, 4 * b + 4);
    if (p < 0) { Q.push([...l]); P.push([...s.hips]); return; }
    const q = Q[p], d = turn(q, set.rest[b].map((v, c) => v - set.rest[p][c]));
    P.push(d.map((v, c) => v + P[p][c]));
    Q.push([q[3] * l[0] + q[0] * l[3] + q[1] * l[2] - q[2] * l[1], q[3] * l[1] - q[0] * l[2] + q[1] * l[3] + q[2] * l[0],
      q[3] * l[2] + q[0] * l[1] - q[1] * l[0] + q[2] * l[3], q[3] * l[3] - q[0] * l[0] - q[1] * l[1] - q[2] * l[2]]);
  });
  return { Q, P };
}

export function turn([x, y, z, w], [a, b, c]) {
  const i = 2 * (y * c - z * b), j = 2 * (z * a - x * c), k = 2 * (x * b - y * a);
  return [a + w * i + y * k - z * j, b + w * j + z * i - x * k, c + w * k + x * j - y * i];
}
