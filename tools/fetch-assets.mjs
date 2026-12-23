// Downloads CC0 textures and models from Poly Haven and packs them for the web.
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const CACHE = '.cache/polyhaven', OUT = 'public/assets';
const TEXTURES = {
  church_bricks_02: '2k', dark_wooden_planks: '2k', rough_wood: '2k', painted_plaster_wall: '2k',
  leather_white: '1k', velour_velvet: '1k', gravel_stones: '1k', concrete_layers_02: '2k', rosewood_veneer1: '1k',
  fabric_leather_02: '1k',
};
const MODELS = ['GothicBed_01', 'GothicCabinet_01', 'ClassicNightstand_01', 'vintage_grandfather_clock_01',
  'lantern_chandelier_01', 'ornate_mirror_01', 'fancy_picture_frame_02', 'ClassicConsole_01', 'tea_set_01',
  'potted_plant_01', 'vintage_suitcase', 'alarm_clock_01', 'Rockingchair_01', 'desk_lamp_arm_01',];

const exists = p => access(p).then(() => true, () => false);
async function download(url, file) {
  if (await exists(file)) return file;
  await mkdir(path.dirname(file), { recursive: true });
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
  return file;
}
const files = async id => (await fetch(`https://api.polyhaven.com/files/${id}`)).json();

await mkdir(`${OUT}/tex`, { recursive: true });
await mkdir(`${OUT}/models`, { recursive: true });

await Promise.all(Object.entries(TEXTURES).map(async ([id, res]) => {
  const f = await files(id);
  for (const [key, name, quality] of [['Diffuse', 'diff', 82], ['nor_gl', 'nor', 88], ['arm', 'arm', 80]]) {
    const src = (f[key] ?? (key === 'Diffuse' ? f.diff_png : null))?.[res]?.jpg;
    if (!src) { console.warn('missing', id, key); continue; }
    const p = await download(src.url, `${CACHE}/${id}_${name}.jpg`);
    await sharp(p).webp({ quality }).toFile(`${OUT}/tex/${id}_${name}.webp`);
  }
  console.log('texture', id);
}));

// Scans carry far more triangles than a browser needs: the share of them to keep.
const LEAN = { potted_plant_01: 0.12, fancy_picture_frame_02: 0.15, tea_set_01: 0.35, lantern_chandelier_01: 0.4, desk_lamp_arm_01: 0.4 };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const id of MODELS) {
  const f = (await files(id)).gltf['1k'].gltf;
  const dir = `${CACHE}/${id}`;
  const main = await download(f.url, `${dir}/${id}.gltf`);
  await Promise.all(Object.entries(f.include).map(([p, v]) => {
    const target = path.normalize(path.join(dir, p));
    if (!target.startsWith(path.normalize(dir))) throw new Error(`unsafe path ${p}`);
    return download(v.url, target);
  }));
  const doc = await io.read(main);
  await doc.transform(dedup(), prune(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: LEAN[id] ?? 1, error: LEAN[id] ? 0.01 : 0 }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }));
  await io.write(`${OUT}/models/${id}.glb`, doc);
  console.log('model', id);
}
