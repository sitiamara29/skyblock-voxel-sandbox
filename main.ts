// Isle Invent entry point (Node 22, standard library only, no network).
//
// Copies game/ and screenshots/ from beside this file into MAKEFUN_OUTPUT_DIR (default /output) and
// writes dossier.json there: the summary the judge reads. The vendored make.fun library builds a
// different dossier (its own source-listing format, with its own text and image caps), so this
// entry writes the short summary below directly.
//
//   MAKEFUN_OUTPUT_DIR=out1 node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const dossier = {
  name: 'Isle Invent',
  tagline: 'A floating sky-island voxel sandbox with a coin machine twist',
  description:
    'Isle Invent drops you on a procedurally generated floating island built from five block types: grass, dirt, ' +
    'stone, wood and leaves, with a spring-fed pool you can swim in. Break any block with a click and place the ' +
    'selected one with a right-click. Place a coin machine block and click it to send a ring of golden cubes ' +
    'orbiting the island for thirty seconds. The twist is the coin machine itself, a block you build and switch on, ' +
    'while the spring-fed pool slows your fall so you can swim out of the water and back onto the grass. ' +
    'A torch in the seventh hotbar slot plants a slim wooden post topped by a small glowing flame cube, ' +
    'and its warm light brightens the nearby block faces, fading with distance from the flame. ' +
    'Everything is drawn in plain WebGL2 with no libraries.',
  files: [{ path: 'game/index.html', purpose: 'the game page' }],
  controls: ['WASD move', 'mouse look', 'click break', 'right-click place', '1-5 select block'],
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}
writeFileSync(join(out, 'dossier.json'), JSON.stringify(dossier, null, 2) + '\n');

console.log(`Isle Invent: copied game/ and screenshots/ to ${out} and wrote ${join(out, 'dossier.json')}`);
