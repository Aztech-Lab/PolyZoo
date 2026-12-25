/* Bundles the game: `npm install` once, then `npm run build`. Writes dist/index.html, dist/play.js and ../static/town.js.
   three.js is compiled from its sources with the parts this game never uses cut out (VR, reflections, morphing,
   physical materials ...), and its shaders are minified. Nothing is loaded from other sites. */
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const watchSizes = process.argv.includes('--sizes');
const STUBS = {
  'renderers/webxr/WebXRManager.js': `import { EventDispatcher } from '../../core/EventDispatcher.js';
    export class WebXRManager extends EventDispatcher { constructor(){ super(); this.enabled=this.isPresenting=false; this.cameraAutoUpdate=true; }
    getCamera(){return null} hasDepthSensing(){return false} getEnvironmentBlendMode(){return null} setAnimationLoop(){} dispose(){} }`,
  'renderers/webgl/WebGLEnvironments.js': 'export function WebGLEnvironments(){ return { get: () => null, dispose(){} }; }',
  'renderers/webgl/WebGLCubeUVMaps.js': 'export function WebGLCubeUVMaps(){ return { get: () => null, dispose(){} }; }',
  'renderers/webgl/WebGLOutput.js': 'export class WebGLOutput {}',
  'extras/BackgroundBlurGenerator.js': 'export class BackgroundBlurGenerator {}',
  'renderers/webgl/WebGLMorphtargets.js': 'export function WebGLMorphtargets(){ return { update(){} }; }',
};
const EMPTY_SHADER = new RegExp('ShaderLib/(background|backgroundCube|cube|distance|equirect|linedashed|meshbasic|meshmatcap|meshnormal|meshphong|meshphysical|meshtoon|points|shadow|sprite|vsm)\\.glsl\\.js$'
  + '|ShaderChunk/(alphahash|aomap|bumpmap|clearcoat|displacementmap|emissivemap|envmap|fog|gradientmap|iridescence|lightmap|lightprobes|lights_phong|lights_physical|lights_toon|logdepthbuf|map_particle|metalnessmap|morph|normalmap|roughnessmap|skin|tonemapping|transmission|batching|clipping_planes|dithering)[a-z_]*\\.glsl\\.js$');
const cut = { name: 'cut', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: join(here, 'node_modules/three/src/Three.js'), sideEffects: false }));
  b.onLoad({ filter: /three\/src\/.*\.js$/ }, ({ path }) => {
    const name = path.split('three/src/')[1]; let s = readFileSync(path, 'utf8');
    if (STUBS[name]) s = STUBS[name];
    else if (/\.glsl\.js$/.test(name)) {
      if (EMPTY_SHADER.test(name)) s = s.replace(/`[^`]*`/g, '""');
      else s = s.replace(/`([^`]*)`/g, (_, g) => `\`${g.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/\/\/.*$/, '').trim()).filter(Boolean).map((l) => (l[0] === '#' ? l : l.replace(/\s*([=+\-*/,;(){}<>])\s*/g, '$1'))).join('\n')}\n\``);
    }
    return { contents: s, loader: 'js' };
  });
} };
const bundle = (entry, outfile) => build({ entryPoints: [join(here, entry)], outfile: join(here, outfile), bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'none', plugins: [cut], metafile: true, banner: { js: '/* PolyZoo paper town. Includes three.js, copyright 2010-2026 three.js authors, MIT License (full text: play/three-LICENSE.txt). */' }, define: { __THREE_DEVTOOLS__: 'undefined' } });
// the story page, and the same town as the board of the main page (web/static/town.js, loaded when a game opens)
const [out] = await Promise.all([bundle('src/main.js', 'dist/play.js'), bundle('src/stage.js', '../static/town.js')]);
const css = readFileSync(join(here, 'src/style.css'), 'utf8').replace(/\n/g, '');
const html = readFileSync(join(here, 'src/index.html'), 'utf8').replace('/*CSS*/', () => css);
writeFileSync(join(here, 'dist/index.html'), html);
writeFileSync(join(here, 'dist/three-LICENSE.txt'), readFileSync(join(here, 'node_modules/three/LICENSE')));
const kb = (f) => `${f}: ${(readFileSync(join(here, 'dist', f)).length / 1000).toFixed(0)} KB, ${(gzipSync(readFileSync(join(here, 'dist', f)), { level: 9 }).length / 1000).toFixed(0)} KB compressed`;
['index.html', 'play.js', 'ds_r3.json', '../../static/town.js'].forEach((f) => console.log(kb(f)));
if (watchSizes) console.log(Object.entries(Object.values(out.metafile.outputs)[0].inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput).slice(0, 40).map(([k, v]) => `${v.bytesInOutput} ${k.replace(/.*three\/src\//, '')}`).join('\n'));
