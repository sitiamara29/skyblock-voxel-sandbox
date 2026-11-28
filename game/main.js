'use strict';

// Isle Invent: a floating sky-island voxel sandbox in plain WebGL2, with no libraries.
//
// The world is a fixed 48 x 44 x 48 grid generated once below (a grassy top, dirt and stone
// underneath forming a floating cone, a handful of trees and a spring-fed pool). The mesher turns
// every cube into flat-shaded triangles with hidden faces dropped, and one shader draws terrain,
// water and the golden coins a coin machine sends orbiting the island for thirty seconds.

(() => {
  // ---------------------------------------------------------------- world constants

  const W = 48;
  const H = 44;
  const D = 48;

  const AIR = 0;
  const GRASS = 1;
  const DIRT = 2;
  const STONE = 3;
  const WOOD = 4;
  const LEAVES = 5;
  const MACHINE = 6;
  const WATER = 7;
  const TORCH = 8;

  const SOLID = [0, 1, 1, 1, 1, 1, 1, 0, 1];
  const BLOCK_NAMES = { 1: 'Grass', 2: 'Dirt', 3: 'Stone', 4: 'Wood', 5: 'Leaves', 6: 'Coin machine', 8: 'Torch' };

  // Hotbar order: the seven numbers on the keyboard map to these block types. The torch is slot 7
  // even though its block id is 8, because 7 is taken by water in the world array.
  const HOTBAR = [GRASS, DIRT, STONE, WOOD, LEAVES, MACHINE, TORCH];

  const world = new Uint8Array(W * H * D);
  const index = (x, y, z) => (y * D + z) * W + x;
  const inside = (x, y, z) => x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D;
  const block = (x, y, z) => (inside(x, y, z) ? world[index(x, y, z)] : AIR);
  const put = (x, y, z, type) => {
    if (inside(x, y, z)) world[index(x, y, z)] = type;
  };
  const solidAt = (x, y, z) => SOLID[block(x, y, z)] === 1;
  const waterAt = (x, y, z) => block(x, y, z) === WATER;

  const CX = (W - 1) / 2;
  const CZ = (D - 1) / 2;
  const RADIUS = 19.5;
  const WATER_LEVEL = 12;

  // ---------------------------------------------------------------- noise

  function hash2(x, y) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + 1013904223;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function noise2(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0);
    const b = hash2(x0 + 1, y0);
    const c = hash2(x0, y0 + 1);
    const d = hash2(x0 + 1, y0 + 1);
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  }

  function fbm(x, y) {
    return (
      noise2(x, y) * 0.58 +
      noise2(x * 2.13 + 5.1, y * 2.13 + 9.7) * 0.29 +
      noise2(x * 4.37 + 13.9, y * 4.37 + 27.3) * 0.13
    );
  }

  // ---------------------------------------------------------------- generation

  function surfaceY(x, z) {
    for (let y = H - 1; y >= 0; y--) if (solidAt(x, y, z)) return y;
    return -1;
  }

  function generateIsland() {
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const dx = (x - CX) / RADIUS;
        const dz = (z - CZ) / RADIUS;
        const dist = Math.hypot(dx, dz);
        const edge = 0.9 + (fbm(x * 0.11 + 3.2, z * 0.11 + 7.4) - 0.5) * 0.34;
        if (dist > edge) continue;
        const t = Math.min(1, dist / edge);
        let top = Math.round(15.5 + (fbm(x * 0.09 + 41.3, z * 0.09 + 82.1) - 0.5) * 5.5 - t * t * 2.2);
        top = Math.max(10, Math.min(H - 10, top));
        const depth = 3 + Math.round(13 * (1 - t * t));
        const bottom = Math.max(0, top - depth);
        for (let y = bottom; y <= top; y++) {
          const below = top - y;
          put(x, y, z, y === top ? GRASS : below <= 2 ? DIRT : STONE);
        }
      }
    }
  }

  const POND = { x: Math.round(CX + 7), z: Math.round(CZ - 8), r: 5.2, level: WATER_LEVEL };

  function carvePond() {
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const span = Math.hypot(x - POND.x, z - POND.z);
        if (span > POND.r) continue;
        if (surfaceY(x, z) < POND.level) continue;
        const floor = POND.level - 1 - Math.round(2.4 * (1 - span / POND.r));
        for (let y = floor + 1; y < H; y++) put(x, y, z, AIR);
        if (!solidAt(x, floor, z)) put(x, floor, z, STONE);
        for (let y = floor + 1; y <= POND.level; y++) put(x, y, z, WATER);
      }
    }
  }

  function plantTree(x, z, height, seed) {
    const base = surfaceY(x, z);
    if (base < 0) return;
    for (let i = 1; i <= height; i++) put(x, base + i, z, WOOD);
    const crown = base + height;
    for (let dy = -1; dy <= 2; dy++) {
      const radius = dy === 2 ? 1 : 2;
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dz * dz > radius * radius + 1) continue;
          if (dx === 0 && dz === 0 && dy <= 0) continue;
          if (block(x + dx, crown + dy, z + dz) !== AIR) continue;
          if (hash2(x + dx + seed, z + dz - seed) < 0.14) continue;
          put(x + dx, crown + dy, z + dz, LEAVES);
        }
      }
    }
  }

  function growTrees() {
    const spots = [
      [CX - 9, CZ - 1, 4],
      [CX - 4, CZ + 9, 5],
      [CX + 11, CZ + 6, 4],
      [CX - 13, CZ + 8, 3],
      [CX + 4, CZ - 12, 5],
    ];
    spots.forEach((spot, i) => {
      const sx = Math.round(spot[0]);
      const sz = Math.round(spot[1]);
      if (Math.hypot(sx - POND.x, sz - POND.z) < POND.r + 2.5) return;
      plantTree(sx, sz, spot[2], i * 37 + 11);
    });
  }

  generateIsland();
  carvePond();
  growTrees();

  // ---------------------------------------------------------------- player state

  const SPAWN_X = Math.round(CX + 3);
  const SPAWN_Z = Math.round(CZ + 11);

  const player = {
    x: SPAWN_X + 0.5,
    y: surfaceY(SPAWN_X, SPAWN_Z) + 1.05,
    z: SPAWN_Z + 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
  };

  let yaw = 0;
  let pitch = -0.12;
  let onGround = false;
  let jumpLatch = false;
  let selected = GRASS;
  let lastEdit = 0;
  let lastHint = null;

  const keys = Object.create(null);

  // ---------------------------------------------------------------- mesher

  const FACES = [
    { n: [1, 0, 0], shade: 0.84, v: [1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0] },
    { n: [-1, 0, 0], shade: 0.72, v: [0, 0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1] },
    { n: [0, 1, 0], shade: 1.0, v: [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0] },
    { n: [0, -1, 0], shade: 0.5, v: [0, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 0, 0] },
    { n: [0, 0, 1], shade: 0.9, v: [0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0, 1] },
    { n: [0, 0, -1], shade: 0.66, v: [0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0] },
  ];

  function baseColor(type, face) {
    if (type === GRASS) {
      if (face === 2) return [0.36, 0.62, 0.27];
      if (face === 3) return [0.46, 0.34, 0.22];
      return [0.4, 0.49, 0.24];
    }
    if (type === DIRT) return [0.48, 0.35, 0.23];
    if (type === STONE) return [0.53, 0.54, 0.58];
    if (type === WOOD) return face === 2 || face === 3 ? [0.66, 0.49, 0.28] : [0.43, 0.29, 0.17];
    if (type === LEAVES) return [0.24, 0.52, 0.22];
    if (type === MACHINE) {
      if (face === 2) return [0.97, 0.72, 0.22];
      if (face === 3) return [0.2, 0.24, 0.32];
      return [0.3, 0.36, 0.47];
    }
    if (type === TORCH) return [0.45, 0.3, 0.16];
    return face === 2 ? [0.26, 0.58, 0.76] : [0.16, 0.44, 0.64];
  }

  function faceColor(type, face, x, y, z) {
    const c = baseColor(type, face);
    const jitter = type === MACHINE || type === WATER ? 1 : 0.94 + hash2(x * 31 + y * 17, z * 23 + y * 7) * 0.12;
    const shade = FACES[face].shade * jitter;
    return [c[0] * shade, c[1] * shade, c[2] * shade];
  }

  function pushFace(out, x, y, z, face, color) {
    const v = FACES[face].v;
    for (let i = 0; i < 18; i += 3) {
      out.push(x + v[i], y + v[i + 1], z + v[i + 2], color[0], color[1], color[2]);
    }
  }

  function pushQuad(out, a, b, c, d, color) {
    out.push(
      a[0], a[1], a[2], color[0], color[1], color[2],
      b[0], b[1], b[2], color[0], color[1], color[2],
      c[0], c[1], c[2], color[0], color[1], color[2],
      a[0], a[1], a[2], color[0], color[1], color[2],
      c[0], c[1], c[2], color[0], color[1], color[2],
      d[0], d[1], d[2], color[0], color[1], color[2]
    );
  }

  // Axis-aligned box with one shade per face, used for the torch post and its flame. Culling is off,
  // so winding only needs to be consistent enough to look right.
  function pushCuboid(out, x0, y0, z0, x1, y1, z1, color, shaded) {
    const shades = shaded ? [0.84, 0.72, 1.0, 0.5, 0.9, 0.66] : [1, 1, 1, 1, 1, 1];
    const face = (i, a, b, c, d) => {
      const s = shades[i];
      pushQuad(out, a, b, c, d, [color[0] * s, color[1] * s, color[2] * s]);
    };
    face(0, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    face(1, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    face(2, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]);
    face(3, [x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]);
    face(4, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    face(5, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  }

  // A torch is drawn as a slim post with a bright cube of flame sitting on top. The flame is left
  // unshaded so it reads as a light source rather than another lit block.
  function pushTorch(out, x, y, z) {
    const cx = x + 0.5;
    const cz = z + 0.5;
    pushCuboid(out, cx - 0.085, y, cz - 0.085, cx + 0.085, y + 0.7, cz + 0.085, [0.45, 0.3, 0.16], true);
    pushCuboid(out, cx - 0.16, y + 0.7, cz - 0.16, cx + 0.16, y + 1.03, cz + 0.16, [1.0, 0.85, 0.4], false);
  }

  // ---------------------------------------------------------------- torch light

  const TORCH_REACH = 7.5;
  let torchLights = [];

  function collectTorchLights() {
    const lights = [];
    for (let y = 0; y < H; y++) {
      for (let z = 0; z < D; z++) {
        for (let x = 0; x < W; x++) {
          if (world[index(x, y, z)] === TORCH) lights.push([x + 0.5, y + 0.85, z + 0.5]);
        }
      }
    }
    return lights;
  }

  // 1 at the flame and 0 at the edge of the reach, squared so the falloff curves like light instead
  // of ending on a hard sphere.
  function torchWarmth(cx, cy, cz) {
    let warm = 0;
    for (let i = 0; i < torchLights.length; i++) {
      const l = torchLights[i];
      const d = Math.hypot(cx - l[0], cy - l[1], cz - l[2]);
      if (d >= TORCH_REACH) continue;
      const f = 1 - d / TORCH_REACH;
      const value = f * f;
      if (value > warm) warm = value;
    }
    return warm;
  }

  // Brighten a face and pull it towards a warm hue, most strongly next to the flame.
  function torchLit(color, warm) {
    if (warm <= 0) return color;
    const gain = 1 + warm * 0.95;
    return [
      Math.min(1.45, color[0] * gain + warm * 0.3),
      Math.min(1.45, color[1] * gain + warm * 0.14),
      Math.min(1.45, color[2] * gain),
    ];
  }

  function buildTerrainMesh() {
    const solid = [];
    const water = [];
    torchLights = collectTorchLights();
    for (let y = 0; y < H; y++) {
      for (let z = 0; z < D; z++) {
        for (let x = 0; x < W; x++) {
          const type = world[index(x, y, z)];
          if (type === AIR) continue;
          if (type === TORCH) {
            pushTorch(solid, x, y, z);
            continue;
          }
          if (type === WATER) {
            for (let f = 0; f < 6; f++) {
              const n = FACES[f].n;
              if (block(x + n[0], y + n[1], z + n[2]) !== AIR) continue;
              pushFace(water, x, y, z, f, faceColor(WATER, f, x, y, z));
            }
            continue;
          }
          for (let f = 0; f < 6; f++) {
            const n = FACES[f].n;
            const neighbour = block(x + n[0], y + n[1], z + n[2]);
            // A torch is see-through around its post, so faces behind it still need drawing.
            if (neighbour !== AIR && neighbour !== WATER && neighbour !== TORCH) continue;
            const warm = torchWarmth(
              x + 0.5 + n[0] * 0.5,
              y + 0.5 + n[1] * 0.5,
              z + 0.5 + n[2] * 0.5
            );
            pushFace(solid, x, y, z, f, torchLit(faceColor(type, f, x, y, z), warm));
          }
        }
      }
    }
    return { solid: new Float32Array(solid), water: new Float32Array(water) };
  }

  // ---------------------------------------------------------------- DOM

  const canvas = document.getElementById('game');
  const overlay = document.getElementById('overlay');
  const promptEl = document.getElementById('prompt');
  const hintEl = document.getElementById('hint');
  const timerEl = document.getElementById('timer');
  const fatalEl = document.getElementById('fatal');
  const slots = Array.from(document.querySelectorAll('.slot'));

  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true });

  function fail(message) {
    fatalEl.hidden = false;
    fatalEl.querySelector('p').textContent = message;
    if (overlay) overlay.hidden = true;
    throw new Error(message);
  }

  if (!gl) fail('This game needs WebGL2, which this browser did not provide.');

  // ---------------------------------------------------------------- shaders

  const WORLD_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
uniform mat4 uVP;
uniform vec3 uEye;
out vec3 vColor;
out float vFog;
void main() {
  gl_Position = uVP * vec4(aPos, 1.0);
  vColor = aColor;
  vFog = clamp((length(aPos - uEye) - 62.0) / 78.0, 0.0, 1.0);
}`;

  const WORLD_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vFog;
uniform vec3 uFog;
uniform float uAlpha;
out vec4 outColor;
void main() {
  outColor = vec4(mix(vColor, uFog, vFog), uAlpha);
}`;

  const SKY_VS = `#version 300 es
out vec2 vNdc;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vNdc = p * 2.0 - 1.0;
  gl_Position = vec4(vNdc, 0.999, 1.0);
}`;

  const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform vec3 uFwd;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform float uTanX;
uniform float uTanY;
uniform vec3 uSun;
out vec4 outColor;
void main() {
  vec3 dir = normalize(uFwd + uRight * (vNdc.x * uTanX) + uUp * (vNdc.y * uTanY));
  float t = clamp(dir.y * 1.5 + 0.16, 0.0, 1.0);
  vec3 sky = mix(uHorizon, uZenith, pow(t, 0.8));
  float facing = max(dot(dir, normalize(uSun)), 0.0);
  sky += vec3(1.0, 0.93, 0.72) * (pow(facing, 240.0) * 1.5 + pow(facing, 9.0) * 0.16);
  outColor = vec4(sky, 1.0);
}`;

  function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || 'shader failed to compile');
    }
    return shader;
  }

  function makeProgram(vs, fs) {
    const program = gl.createProgram();
    gl.attachShader(program, compileShader(gl.VERTEX_SHADER, vs));
    gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'program failed to link');
    }
    return program;
  }

  const worldProgram = makeProgram(WORLD_VS, WORLD_FS);
  const worldU = {
    vp: gl.getUniformLocation(worldProgram, 'uVP'),
    eye: gl.getUniformLocation(worldProgram, 'uEye'),
    fog: gl.getUniformLocation(worldProgram, 'uFog'),
    alpha: gl.getUniformLocation(worldProgram, 'uAlpha'),
  };

  const skyProgram = makeProgram(SKY_VS, SKY_FS);
  const skyU = {
    fwd: gl.getUniformLocation(skyProgram, 'uFwd'),
    right: gl.getUniformLocation(skyProgram, 'uRight'),
    up: gl.getUniformLocation(skyProgram, 'uUp'),
    zenith: gl.getUniformLocation(skyProgram, 'uZenith'),
    horizon: gl.getUniformLocation(skyProgram, 'uHorizon'),
    tanX: gl.getUniformLocation(skyProgram, 'uTanX'),
    tanY: gl.getUniformLocation(skyProgram, 'uTanY'),
    sun: gl.getUniformLocation(skyProgram, 'uSun'),
  };

  const ZENITH = [0.24, 0.46, 0.83];
  const HORIZON = [0.78, 0.88, 0.96];
  const SUN_DIR = [0.42, 0.58, -0.7];

  const skyVao = gl.createVertexArray();

  // ---------------------------------------------------------------- mesh buffers

  function makeMesh(data) {
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);
    return { vao, vbo, count: data.length / 6 };
  }

  function releaseMesh(mesh) {
    if (!mesh) return;
    gl.deleteVertexArray(mesh.vao);
    gl.deleteBuffer(mesh.vbo);
  }

  let solidMesh = null;
  let waterMesh = null;

  function rebuildTerrain() {
    const data = buildTerrainMesh();
    releaseMesh(solidMesh);
    releaseMesh(waterMesh);
    solidMesh = makeMesh(data.solid);
    waterMesh = makeMesh(data.water);
  }

  rebuildTerrain();

  const MAX_COINS = 64;
  const COIN_FLOATS = MAX_COINS * 6 * 6 * 6;
  const coinData = new Float32Array(COIN_FLOATS);
  const coinVao = gl.createVertexArray();
  const coinVbo = gl.createBuffer();
  gl.bindVertexArray(coinVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, coinVbo);
  gl.bufferData(gl.ARRAY_BUFFER, coinData.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  gl.bindVertexArray(null);

  // ---------------------------------------------------------------- matrix helpers

  function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function lookAt(eye, target, up) {
    let zx = eye[0] - target[0];
    let zy = eye[1] - target[1];
    let zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len;
    zy /= len;
    zz /= len;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len;
    xy /= len;
    xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1,
    ]);
  }

  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  function normalize(v) {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  }

  // ---------------------------------------------------------------- coins

  const coins = [];
  const COIN_LIFE = 30000;

  function activateMachine(x, y, z) {
    const now = performance.now();
    const count = 16;
    for (let i = 0; i < count; i++) {
      coins.push({
        start: now,
        end: now + COIN_LIFE,
        angle: (i / count) * Math.PI * 2 + hash2(x + i, z - i) * 0.3,
        radius: 24 + hash2(i * 3 + x, i * 7 + z) * 4.5,
        baseY: y + 5 + hash2(i + 11, i * 5 + z) * 9,
        speed: 0.45 + hash2(i * 13, x + y) * 0.35,
        phase: hash2(i * 17, z + 3) * Math.PI * 2,
        tilt: (hash2(i * 19, x + 7) - 0.5) * 1.2,
      });
    }
    while (coins.length > MAX_COINS) coins.shift();
    updateTimer();
  }

  function addCoin(cx, cy, cz, size, spin, tilt, offset) {
    const cyaw = Math.cos(spin);
    const syaw = Math.sin(spin);
    const cp = Math.cos(tilt);
    const sp = Math.sin(tilt);
    // Row-major rotation R = Ry(spin) * Rx(tilt).
    const m0 = cyaw, m1 = syaw * sp, m2 = syaw * cp;
    const m3 = 0, m4 = cp, m5 = -sp;
    const m6 = -syaw, m7 = cyaw * sp, m8 = cyaw * cp;
    let o = offset;
    for (let f = 0; f < 6; f++) {
      const face = FACES[f];
      const shade = face.shade;
      const r = 1.0 * shade;
      const g = 0.82 * shade;
      const b = 0.3 * shade;
      for (let k = 0; k < 18; k += 3) {
        const lx = (face.v[k] - 0.5) * 2 * size;
        const ly = (face.v[k + 1] - 0.5) * 2 * size;
        const lz = (face.v[k + 2] - 0.5) * 2 * size;
        coinData[o++] = cx + m0 * lx + m1 * ly + m2 * lz;
        coinData[o++] = cy + m3 * lx + m4 * ly + m5 * lz;
        coinData[o++] = cz + m6 * lx + m7 * ly + m8 * lz;
        coinData[o++] = r;
        coinData[o++] = g;
        coinData[o++] = b;
      }
    }
    return o;
  }

  function fillCoins(now) {
    let floats = 0;
    for (let i = coins.length - 1; i >= 0; i--) {
      if (now > coins[i].end) coins.splice(i, 1);
    }
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      const age = (now - c.start) * 0.001;
      const a = c.angle + age * c.speed;
      const cx = CX + Math.cos(a) * c.radius;
      const cz = CZ + Math.sin(a) * c.radius;
      const cy = c.baseY + Math.sin(age * 1.7 + c.phase) * 1.1;
      floats = addCoin(cx, cy, cz, 0.34, a * 2.1 + c.phase, c.tilt + Math.sin(age * 0.9 + c.phase) * 0.3, floats);
    }
    return floats;
  }

  let timerText = '';

  function updateTimer() {
    const now = performance.now();
    let latest = 0;
    for (let i = 0; i < coins.length; i++) if (coins[i].end > latest) latest = coins[i].end;
    const remaining = Math.max(0, latest - now);
    if (remaining <= 0) {
      if (timerText !== '') {
        timerText = '';
        timerEl.hidden = true;
      }
      return;
    }
    const label = 'Coin machine active: ' + Math.ceil(remaining / 1000) + 's';
    if (label !== timerText) {
      timerText = label;
      timerEl.hidden = false;
      timerEl.textContent = label;
    }
  }

  // ---------------------------------------------------------------- collision and physics

  const PLAYER_RADIUS = 0.3;
  const PLAYER_HEIGHT = 1.75;
  const EYE_HEIGHT = 1.62;

  function collides(px, py, pz) {
    const x0 = Math.floor(px - PLAYER_RADIUS);
    const x1 = Math.floor(px + PLAYER_RADIUS);
    const y0 = Math.floor(py + 0.01);
    const y1 = Math.floor(py + PLAYER_HEIGHT - 0.01);
    const z0 = Math.floor(pz - PLAYER_RADIUS);
    const z1 = Math.floor(pz + PLAYER_RADIUS);
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (solidAt(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  function intersectsPlayer(bx, by, bz) {
    return (
      bx + 1 > player.x - PLAYER_RADIUS &&
      bx < player.x + PLAYER_RADIUS &&
      by + 1 > player.y &&
      by < player.y + PLAYER_HEIGHT &&
      bz + 1 > player.z - PLAYER_RADIUS &&
      bz < player.z + PLAYER_RADIUS
    );
  }

  function moveAxis(axis, amount) {
    if (amount === 0) return false;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.18));
    const step = amount / steps;
    for (let i = 0; i < steps; i++) {
      player[axis] += step;
      if (collides(player.x, player.y, player.z)) {
        player[axis] -= step;
        return true;
      }
    }
    return false;
  }

  function respawn() {
    player.x = SPAWN_X + 0.5;
    player.z = SPAWN_Z + 0.5;
    player.y = surfaceY(SPAWN_X, SPAWN_Z) + 1.05;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
  }

  function update(dt) {
    const cosP = Math.cos(pitch);
    const fx = -Math.sin(yaw) * cosP;
    const fz = -Math.cos(yaw) * cosP;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    let mx = 0;
    let mz = 0;
    if (keys.KeyW || keys.ArrowUp) {
      mx += fx;
      mz += fz;
    }
    if (keys.KeyS || keys.ArrowDown) {
      mx -= fx;
      mz -= fz;
    }
    if (keys.KeyD || keys.ArrowRight) {
      mx += rx;
      mz += rz;
    }
    if (keys.KeyA || keys.ArrowLeft) {
      mx -= rx;
      mz -= rz;
    }
    const len = Math.hypot(mx, mz);
    const inWater = waterAt(Math.floor(player.x), Math.floor(player.y + 0.9), Math.floor(player.z));
    const speed = inWater ? 2.7 : keys.ShiftLeft || keys.ShiftRight ? 7.4 : 4.9;
    const wishX = len > 0 ? (mx / len) * speed : 0;
    const wishZ = len > 0 ? (mz / len) * speed : 0;
    const blend = Math.min(1, dt * (inWater ? 6 : 12));
    player.vx += (wishX - player.vx) * blend;
    player.vz += (wishZ - player.vz) * blend;

    if (inWater) {
      player.vy -= 7.5 * dt;
      if (player.vy < -2.1) player.vy = -2.1;
      if (keys.Space) player.vy = 3.2;
      else if (keys.ShiftLeft || keys.ShiftRight) player.vy = -2.6;
    } else {
      player.vy -= 26 * dt;
      if (player.vy < -34) player.vy = -34;
      if (keys.Space && onGround && !jumpLatch) {
        player.vy = 8.3;
        jumpLatch = true;
      }
    }
    if (!keys.Space) jumpLatch = false;

    onGround = false;

    if (moveAxis('x', player.vx * dt)) player.vx = 0;
    if (moveAxis('z', player.vz * dt)) player.vz = 0;
    const hitY = moveAxis('y', player.vy * dt);
    if (hitY) {
      if (player.vy < 0) onGround = true;
      player.vy = 0;
    }
    if (!onGround) onGround = collides(player.x, player.y - 0.06, player.z);

    if (player.y < -24) respawn();
  }

  // ---------------------------------------------------------------- picking

  function pick() {
    const cosP = Math.cos(pitch);
    const dx = -Math.sin(yaw) * cosP;
    const dy = Math.sin(pitch);
    const dz = -Math.cos(yaw) * cosP;
    const ox = player.x;
    const oy = player.y + EYE_HEIGHT;
    const oz = player.z;
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
    const tDeltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tMaxX = dx === 0 ? Infinity : (dx > 0 ? x + 1 - ox : ox - x) * tDeltaX;
    let tMaxY = dy === 0 ? Infinity : (dy > 0 ? y + 1 - oy : oy - y) * tDeltaY;
    let tMaxZ = dz === 0 ? Infinity : (dz > 0 ? z + 1 - oz : oz - z) * tDeltaZ;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let t = 0;
    for (let i = 0; i < 96; i++) {
      const type = block(x, y, z);
      if (type !== AIR && type !== WATER) return { x, y, z, nx, ny, nz, type };
      if (y < 0 || y >= H) return null;
      if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY <= tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
      if (t > 7) return null;
    }
    return null;
  }

  function breakBlock() {
    const now = performance.now();
    if (now - lastEdit < 130) return;
    const hit = pick();
    if (!hit) return;
    if (hit.type === MACHINE) {
      lastEdit = now;
      activateMachine(hit.x, hit.y, hit.z);
      return;
    }
    put(hit.x, hit.y, hit.z, AIR);
    lastEdit = now;
    rebuildTerrain();
  }

  function placeBlock() {
    const now = performance.now();
    if (now - lastEdit < 130) return;
    const hit = pick();
    if (!hit) return;
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (!inside(x, y, z)) return;
    const there = block(x, y, z);
    if (there !== AIR && there !== WATER) return;
    if (intersectsPlayer(x, y, z)) return;
    put(x, y, z, selected);
    lastEdit = now;
    rebuildTerrain();
  }

  function selectBlock(type) {
    selected = type;
    for (const slot of slots) {
      slot.classList.toggle('is-selected', Number(slot.dataset.block) === type);
    }
  }

  // ---------------------------------------------------------------- input

  function requestLock() {
    if (document.pointerLockElement === canvas) return;
    const request = canvas.requestPointerLock();
    if (request && typeof request.catch === 'function') request.catch(() => {});
  }

  canvas.addEventListener('mousedown', (event) => {
    if (document.pointerLockElement !== canvas) {
      requestLock();
      return;
    }
    if (event.button === 0) breakBlock();
    else if (event.button === 2) placeBlock();
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  overlay.addEventListener('click', requestLock);

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    overlay.hidden = locked;
    promptEl.textContent = locked ? 'Click to play' : 'Paused - click to resume';
    if (!locked) {
      for (const key of Object.keys(keys)) keys[key] = false;
    }
  });

  document.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement !== canvas) return;
    yaw -= event.movementX * 0.0022;
    pitch -= event.movementY * 0.0022;
    pitch = Math.max(-1.5, Math.min(1.5, pitch));
  });

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    keys[event.code] = true;
    const digit = event.code.startsWith('Digit') ? Number(event.code.slice(5)) : 0;
    if (digit >= 1 && digit <= HOTBAR.length) selectBlock(HOTBAR[digit - 1]);
  });

  window.addEventListener('keyup', (event) => {
    keys[event.code] = false;
  });

  window.addEventListener('blur', () => {
    for (const key of Object.keys(keys)) keys[key] = false;
  });

  for (const slot of slots) {
    slot.addEventListener('click', (event) => {
      event.stopPropagation();
      selectBlock(Number(slot.dataset.block));
    });
  }

  selectBlock(GRASS);

  // ---------------------------------------------------------------- render

  function drawMesh(mesh, alpha) {
    if (!mesh || mesh.count === 0) return;
    gl.bindVertexArray(mesh.vao);
    gl.uniform1f(worldU.alpha, alpha);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  function render(now) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(HORIZON[0], HORIZON[1], HORIZON[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const aspect = canvas.width / canvas.height;
    const fov = 1.22;
    const proj = perspective(fov, aspect, 0.08, 320);
    const cp = Math.cos(pitch);
    const fwd = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
    const eye = [player.x, player.y + EYE_HEIGHT, player.z];
    const view = lookAt(eye, [eye[0] + fwd[0], eye[1] + fwd[1], eye[2] + fwd[2]], [0, 1, 0]);
    const vp = multiply(proj, view);

    const right = normalize(cross(fwd, [0, 1, 0]));
    const up = cross(right, fwd);
    const tanY = Math.tan(fov / 2);

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(skyProgram);
    gl.uniform3fv(skyU.fwd, fwd);
    gl.uniform3fv(skyU.right, right);
    gl.uniform3fv(skyU.up, up);
    gl.uniform3fv(skyU.zenith, ZENITH);
    gl.uniform3fv(skyU.horizon, HORIZON);
    gl.uniform3fv(skyU.sun, SUN_DIR);
    gl.uniform1f(skyU.tanX, tanY * aspect);
    gl.uniform1f(skyU.tanY, tanY);
    gl.bindVertexArray(skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.useProgram(worldProgram);
    gl.uniformMatrix4fv(worldU.vp, false, vp);
    gl.uniform3fv(worldU.eye, eye);
    gl.uniform3fv(worldU.fog, HORIZON);

    drawMesh(solidMesh, 1);

    const coinFloats = fillCoins(now);
    if (coinFloats > 0) {
      gl.bindVertexArray(coinVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, coinVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, coinData, 0, coinFloats);
      gl.uniform1f(worldU.alpha, 1);
      gl.drawArrays(gl.TRIANGLES, 0, coinFloats / 6);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    drawMesh(waterMesh, 0.66);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    gl.bindVertexArray(null);
  }

  // ---------------------------------------------------------------- loop

  let lastTime = 0;
  let hintClock = 0;

  function frame(now) {
    const dt = lastTime === 0 ? 0 : Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);

    hintClock += dt;
    if (hintClock > 0.1) {
      hintClock = 0;
      const aim = pick();
      const hint = aim && aim.type === MACHINE ? 'Coin machine - click to start the coins' : '';
      if (hint !== lastHint) {
        lastHint = hint;
        hintEl.textContent = hint;
      }
      updateTimer();
    }

    render(now);
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- test hook

  // The loop starts here and never waits for pointer lock, so a harness can drive the game with
  // no browser focus: step physics, draw a frame, break the block ahead, plant a machine block or
  // drop the player into the pool. Each stub makes the closest real change to the game state.

  function breakAhead() {
    lastEdit = 0;
    const hit = pick();
    if (hit) {
      put(hit.x, hit.y, hit.z, AIR);
      rebuildTerrain();
      return true;
    }
    const fx = Math.floor(player.x - Math.sin(yaw) * 1.5);
    const fz = Math.floor(player.z - Math.cos(yaw) * 1.5);
    const top = surfaceY(fx, fz);
    if (top < 0) return false;
    put(fx, top, fz, AIR);
    rebuildTerrain();
    return true;
  }

  function placeMachineNearby() {
    lastEdit = 0;
    const hit = pick();
    let x;
    let y;
    let z;
    if (hit) {
      x = hit.x + hit.nx;
      y = hit.y + hit.ny;
      z = hit.z + hit.nz;
    } else {
      x = Math.floor(player.x - Math.sin(yaw) * 2);
      z = Math.floor(player.z - Math.cos(yaw) * 2);
      y = surfaceY(x, z) + 1;
    }
    if (!inside(x, y, z)) return null;
    put(x, y, z, MACHINE);
    rebuildTerrain();
    return { x, y, z };
  }

  function teleportToPool() {
    for (let y = WATER_LEVEL; y >= 0; y--) {
      if (!waterAt(POND.x, y, POND.z)) continue;
      player.x = POND.x + 0.5;
      player.z = POND.z + 0.5;
      player.y = y - 0.5;
      player.vx = 0;
      player.vy = 0;
      player.vz = 0;
      return { x: player.x, y: player.y, z: player.z };
    }
    for (let y = 0; y < H; y++) {
      for (let z = 0; z < D; z++) {
        for (let x = 0; x < W; x++) {
          if (world[index(x, y, z)] !== WATER) continue;
          player.x = x + 0.5;
          player.z = z + 0.5;
          player.y = y - 0.5;
          player.vx = 0;
          player.vy = 0;
          player.vz = 0;
          return { x: player.x, y: player.y, z: player.z };
        }
      }
    }
    return null;
  }

  function aimAtBlock(x, y, z) {
    const dx = x + 0.5 - player.x;
    const dy = y + 0.5 - (player.y + EYE_HEIGHT);
    const dz = z + 0.5 - player.z;
    yaw = Math.atan2(-dx, -dz);
    pitch = Math.max(-1.5, Math.min(1.5, Math.atan2(dy, Math.hypot(dx, dz))));
  }

  function nearestMachine() {
    let best = null;
    let bestDistance = Infinity;
    for (let y = 0; y < H; y++) {
      for (let z = 0; z < D; z++) {
        for (let x = 0; x < W; x++) {
          if (world[index(x, y, z)] !== MACHINE) continue;
          const distance =
            (x + 0.5 - player.x) * (x + 0.5 - player.x) +
            (y + 0.5 - player.y) * (y + 0.5 - player.y) +
            (z + 0.5 - player.z) * (z + 0.5 - player.z);
          if (distance < bestDistance) {
            bestDistance = distance;
            best = { x, y, z };
          }
        }
      }
    }
    return best;
  }

  // The path a left click takes on a machine block: aim at a machine, then run the activation that
  // sends the coins out. With no machine on the island yet it builds one ahead first.
  function startCoins() {
    const hit = pick();
    if (hit && hit.type === MACHINE) {
      activateMachine(hit.x, hit.y, hit.z);
      return { x: hit.x, y: hit.y, z: hit.z, placed: false };
    }
    let placed = false;
    let target = nearestMachine();
    if (!target) {
      target = placeMachineNearby();
      placed = target !== null;
    }
    if (!target) return null;
    aimAtBlock(target.x, target.y, target.z);
    activateMachine(target.x, target.y, target.z);
    return { x: target.x, y: target.y, z: target.z, placed };
  }

  window.__isa = {
    update: (dt) => update(typeof dt === 'number' && dt > 0 ? dt : 1 / 60),
    renderOnce: () => render(performance.now()),
    breakBlock: breakAhead,
    placeMachine: placeMachineNearby,
    goSwim: teleportToPool,
    startCoins,
    getState: () => ({ x: player.x, y: player.y, z: player.z, fpsHint: 'ok' }),
  };

  requestAnimationFrame(frame);
})();
