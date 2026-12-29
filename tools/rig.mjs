// Check the Reaper pilot against the integration branch without loading a browser.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, copyFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const { values: options } = parseArgs({ options: {
  export: { type: 'boolean' },
  base: { type: 'string', default: 'HEAD' }
} });

function unpack(text) {
  const prefix = 'export const bestiary=';
  const body = text.trim();
  const start = body.indexOf(prefix);
  assert(start >= 0 && body.endsWith(';'), 'Unexpected bestiary.js format');
  return JSON.parse(body.slice(start + prefix.length, -1));
}

// Keep Blender away from the working scene. A failed export leaves the game intact.
function generate() {
  mkdirSync('work', { recursive: true });
  const dir = mkdtempSync(join(root, 'work', 'bestiary-'));
  const script = join(dir, 'bestiary.py');
  copyFileSync('bestiary.py', script);
  const windows = join(process.env.ProgramFiles || 'C:\\Program Files',
    'Blender Foundation', 'Blender 5.3', 'blender.exe');
  const mac = '/Applications/Blender.app/Contents/MacOS/Blender';
  const blender = process.env.BLENDER_BIN ||
    [windows, mac].find(path => existsSync(path)) || 'blender';
  console.log('Isolated export in', relative(root, dir));
  execFileSync(blender, ['--background', '--factory-startup', '--python-exit-code',
    '1', '--python', script], { stdio: 'inherit' });
  assert(existsSync(join(dir, 'Bestiary.blend')), 'Missing Blender scene');
  return join(dir, 'bestiary.js');
}

function validateMesh(data, joints, label, limit) {
  assert.equal(data.length, 5, label + ' requires five buffers');
  const [pos, rgb, uv, skin, indices] = data.map(value => {
    const bytes = Buffer.from(value, 'base64');
    assert(bytes.toString('base64') === value, label + ' invalid base64');
    return bytes;
  });
  const n = pos.length / 6, tris = indices.length / 6;
  assert(Number.isInteger(n) && n > 0 && n < 65536, label + ' vertex count ' + n);
  assert(Number.isInteger(tris) && tris > 0 && tris <= limit,
    label + ' has ' + tris + ' triangles, limit ' + limit);
  assert.equal(rgb.length, 3 * n, label + ' RGB length');
  assert.equal(uv.length, 4 * n, label + ' UV length');
  assert.equal(skin.length, 3 * n, label + ' skin length');
  let mixed = 0;
  for (let i = 0; i < n; ++i) {
    const [a, b, w] = [skin[3*i], skin[3*i+1], skin[3*i+2]];
    if (a >= joints || b >= joints || w > 128 || (w && a === b))
      throw Error(label + ' invalid influences at vertex ' + i);
    if (w) mixed++;
  }
  for (let i = 0; i < indices.length; i += 2) {
    if (indices.readUInt16LE(i) >= n) throw Error(label + ' index outside mesh at ' + i/2);
  }
  console.log(label.padEnd(16), n, 'vertices,', tris, 'triangles,', mixed, 'blended');
  return tris;
}

assert(/^[a-zA-Z0-9_][a-zA-Z0-9_./-]*$/.test(options.base), 'Use a branch or commit ID');
const ref = execFileSync('git', ['rev-parse', '--verify', options.base + '^{commit}'],
  { encoding: 'utf8' }).trim();
// Scope the expanded 3D-01 brief to the asset at 4b2b05f, including engine-only
// descendants. A new baseline must not inherit permission to edit Seer and Warden.
const baseBlob = execFileSync('git', ['rev-parse', '--verify', ref + ':bestiary.js'],
  { encoding: 'utf8' }).trim();
// The feedback round of 2026-12-28 asks for a graphics pass on every enemy that
// keeps today's designs, so it reopens both on the asset merged at c2dfd9e.
const reopened = new Set(['07e739715536a27c082746d53bc757b474fa8230',
  'e8ffc0782de02b1cec9a180e19c746a836e00d7e']);
const allowedChanges = new Set(reopened.has(baseBlob)
  ? ['reaper', 'seer', 'titan']
  : ['reaper']);
const before = unpack(execFileSync('git', ['cat-file', 'blob', baseBlob],
  { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
const current = readFileSync('bestiary.js', 'utf8');
const candidate = options.export ? generate() : 'bestiary.js';
const text = readFileSync(candidate, 'utf8');
const after = unpack(text);
assert.deepEqual(Object.keys(after).sort(), ['reaper', 'seer', 'titan']);
// The Warden was rebuilt on 2026-12-29 at the player's request: goat legs, one hand and a
// gun. Its hierarchy is new, so against an older asset it must match this list instead.
const rebuilt = ['hips', 'spine1', 'spine2', 'chest', 'heart', 'viscera', 'neck', 'skull', 'jaw'];
for (const s of ['-1', '1']) rebuilt.push('clav' + s, 'arm' + s, 'elbow' + s,
  ...(s === '1' ? ['hand1', 'claws1', 'tips1', 'thumb1', 'link1', 'link2'] : ['hand-1', 'barrel-1']),
  'thigh' + s, 'shin' + s, 'hock' + s, 'paw' + s);
const names = ['near', 'mid', 'far', 'emissive'];
const caps = [94600, 24300, 7500];
for (const [kind, count, hot] of [['reaper', 20, 2160], ['seer', 18, 3104], ['titan', 31, 2740]]) {
  const { bones, skins } = after[kind];
  assert.equal(bones.length, count, kind + ' bone count');
  const fresh = kind === 'titan' && before.titan.bones.length === 22;
  if (fresh) assert.deepEqual(bones.map(b => b[0]).sort(), [...rebuilt].sort(), 'Warden bones');
  else assert(isDeepStrictEqual(bones, before[kind].bones), kind + ' bind pose or hierarchy changed');
  const known = new Set();
  for (const [name, parent, ...xyz] of bones) {
    assert(name && !known.has(name) && (known.size ? known.has(parent) : parent === null),
      kind + ' invalid hierarchy at ' + name);
    assert(xyz.length === 3 && xyz.every(Number.isFinite), kind + ' invalid joint ' + name);
    known.add(name);
  }
  assert.equal(skins.length, 4, kind + ' surface count');
  const tris = skins.map((mesh, i) =>
    validateMesh(mesh, count, kind + '/' + names[i], caps[i] ?? hot));
  assert(tris[0] > tris[1] && tris[1] > tris[2], kind + ' LOD order');
  if (!allowedChanges.has(kind)) {
    assert(isDeepStrictEqual(after[kind], before[kind]), kind + ' changed outside the approved scope');
  }
}
console.log('Rig contract passed against', options.base, ref.slice(0, 8));
if (options.export) {
  assert(readFileSync('bestiary.js', 'utf8') === current, 'Export changed concurrently. Inspect before retrying.');
  if (text === current) console.log('Identical bestiary.js. No update needed.');
  else {
    copyFileSync(candidate, 'bestiary.js');
    console.log('Updated bestiary.js from the validated scene.');
  }
}
