import * as THREE from 'three';
import { gsap } from 'gsap';

// Persistent 3D Soundstage behind accessible HTML:
// 1. Volumetric liquid-aurora GLSL backdrop shader
// 2. Morphing multi-hue particle universe
// 3. Scene-specific sculptures (3D grooved vinyl vault, kinetic monoliths, pulse rings)
const TAU = Math.PI * 2;
const noop = () => {};
const fallback = () => ({ setScene: noop, setPaused: noop, setReducedMotion: noop, seekEnd: noop, destroy: noop });

function seedFor(data = {}) {
  const text = JSON.stringify([
    data.year,
    data.minutes,
    data.genre,
    data.artists?.map((a) => [a.rank, a.name]),
    data.tracks?.map((t) => [t.rank, t.name]),
  ]);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

function randomFrom(seed) {
  return () => {
    seed += 0x6D2B79F5;
    let n = seed;
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

const SCENES = {
  opening: {
    eye: [0.0, 0.25, 11.4],
    look: [0, 0, 0],
    primary: '#d5f950',
    secondary: '#f0f1e9',
    accent: '#9d6bff',
    rings: 1.05,
    scale: 1.0,
    rotate: [0.18, -0.45, -0.15],
    ringOpacity: 0.24,
    beamOpacity: 0.06,
    auroraStrength: 0.85,
    signalStrength: 1.0,
    barsStrength: 0.18,
    vaultStrength: 0.0,
  },
  time: {
    eye: [1.2, 0.85, 13.0],
    look: [0, 0, 0],
    primary: '#d5f950',
    secondary: '#ff9851',
    accent: '#f0f1e9',
    rings: 1.38,
    scale: 1.05,
    rotate: [0.55, 0.95, -0.22],
    ringOpacity: 0.34,
    beamOpacity: 0.065,
    auroraStrength: 0.78,
    signalStrength: 0.3,
    barsStrength: 0.0,
    vaultStrength: 0.0,
  },
  artists: {
    eye: [-0.35, 0.55, 14.8],
    look: [0, 0.05, 0],
    primary: '#d5f950',
    secondary: '#9d6bff',
    accent: '#ff8b3d',
    rings: 1.72,
    scale: 1.1,
    rotate: [1.18, 0.14, -0.42],
    ringOpacity: 0.18,
    beamOpacity: 0.06,
    auroraStrength: 0.72,
    signalStrength: 0.0,
    barsStrength: 0.0,
    vaultStrength: 0.0,
  },
  tracks: {
    eye: [0.45, 0.85, 14.4],
    look: [0.6, -0.25, 0],
    primary: '#ff8b3d',
    secondary: '#d5f950',
    accent: '#9d6bff',
    rings: 0.85,
    scale: 1.05,
    rotate: [1.42, 0.08, 0.18],
    ringOpacity: 0.15,
    beamOpacity: 0.06,
    auroraStrength: 0.75,
    signalStrength: 0.0,
    barsStrength: 0.0,
    vaultStrength: 1.0,
  },
  genre: {
    eye: [-0.4, 0.15, 12.6],
    look: [0, 0, 0],
    primary: '#d5f950',
    secondary: '#9d6bff',
    accent: '#ff8b3d',
    rings: 1.55,
    scale: 1.12,
    rotate: [0.22, -0.35, 1.45],
    ringOpacity: 0.26,
    beamOpacity: 0.08,
    auroraStrength: 0.95,
    signalStrength: 0.42,
    barsStrength: 1.0,
    vaultStrength: 0.0,
  },
  identity: {
    eye: [0.35, 0.25, 13.0],
    look: [0.85, 0, 0],
    primary: '#d5f950',
    secondary: '#ff8b3d',
    accent: '#9d6bff',
    rings: 1.2,
    scale: 1.12,
    rotate: [0.58, 0.78, 0.25],
    ringOpacity: 0.28,
    beamOpacity: 0.075,
    auroraStrength: 0.9,
    signalStrength: 0.65,
    barsStrength: 0.42,
    vaultStrength: 0.0,
  },
  final: {
    eye: [0.1, 0.45, 14.2],
    look: [0, 0, 0],
    primary: '#d5f950',
    secondary: '#f0f1e9',
    accent: '#ff8b3d',
    rings: 1.26,
    scale: 1.04,
    rotate: [0.48, 0.52, 0.28],
    ringOpacity: 0.22,
    beamOpacity: 0.07,
    auroraStrength: 0.85,
    signalStrength: 0.3,
    barsStrength: 0.25,
    vaultStrength: 0.35,
  },
};

function formation(id, count, data) {
  const seed = seedFor(data);
  const rand = randomFrom(seed);
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const angle = t * TAU;
    const scatter = rand();
    let x, y, z;
    if (id === 'opening') {
      const radius = 1.2 + Math.pow(scatter, 0.52) * 5.2;
      const theta = angle * 17;
      x = Math.cos(theta) * radius;
      y = Math.sin(theta) * radius * 0.76;
      z = (rand() - 0.5) * 3.2;
    } else if (id === 'time') {
      const turns = Math.min(24, Math.max(5, Math.floor((data.minutes || 1440) / 1440)));
      const theta = t * TAU * turns;
      const radius = 1.7 + scatter * 0.55;
      x = (t - 0.5) * 12.8;
      y = Math.cos(theta) * radius;
      z = Math.sin(theta) * radius;
    } else if (id === 'artists') {
      const artistCount = Math.max(1, Math.min(5, data.artists?.length || 1));
      const index = i % artistCount;
      const orbitAngle = (index / artistCount) * TAU + 0.4;
      const orbit = index === 0 ? 0 : 3.7;
      const radius = (index === 0 ? 2.5 : 1.4) + scatter * 0.25;
      x = Math.cos(angle * 7) * radius + Math.sin(orbitAngle) * orbit;
      y = Math.sin(angle * 7) * radius + Math.cos(orbitAngle) * orbit * 0.55;
      z = Math.sin(angle * 3) * 0.45 - index * 0.45;
    } else if (id === 'tracks') {
      const trackCount = Math.max(1, Math.min(5, data.tracks?.length || 1));
      const index = i % trackCount;
      const perimeter = (t * trackCount * 7) % 1;
      const side = Math.floor(perimeter * 4);
      const part = (perimeter * 4) % 1;
      const a = side === 0 ? part : side === 1 ? 1 : side === 2 ? 1 - part : 0;
      const b = side === 0 ? 0 : side === 1 ? part : side === 2 ? 1 : 1 - part;
      x = (a - 0.5) * 3.8 + (index - (trackCount - 1) / 2) * 1.9 + 1.0;
      y = (b - 0.5) * 3.8 - 0.2;
      z = -Math.abs(index - 2) * 2.1 + (scatter - 0.5) * 0.16;
    } else if (id === 'genre') {
      x = (t - 0.5) * 13.6;
      const frequency = Math.sin(t * TAU * 14) * (0.65 + Math.sin(t * Math.PI) * 2.8);
      y = frequency * (0.35 + scatter * 0.85);
      z = (rand() - 0.5) * 2.2;
    } else if (id === 'identity') {
      const p = 2 + (seed % 3);
      const q = 3 + ((seed >> 3) % 4);
      const layer = i % 2 === 0 ? 1 : 0.62;
      const r = (2.75 + Math.cos(angle * q) * 0.92) * layer;
      x = Math.cos(angle * p) * r + 2.45;
      y = Math.sin(angle * p) * r;
      z = Math.sin(angle * q) * 1.95 + (scatter - 0.5) * 0.28;
    } else {
      const theta = t * TAU * 19;
      const radius = 2.9 + Math.sin(theta * 0.35) * 0.95 + scatter * 0.2;
      x = Math.cos(theta) * radius;
      y = Math.sin(theta) * radius * 1.12;
      z = Math.sin(t * TAU * 5) * 0.85;
    }
    if (i % 10 === 0) {
      x = (rand() - 0.5) * 22;
      y = (rand() - 0.5) * 14;
      z = (rand() - 0.5) * 12 - 2;
    }
    out.set([x, y, z], i * 3);
  }
  return out;
}

export function createStage(canvas, { reducedMotion = false } = {}) {
  if (!canvas) return fallback();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  } catch {
    canvas.hidden = true;
    canvas.dataset.fallback = 'true';
    return fallback();
  }
  canvas.setAttribute('aria-hidden', 'true');
  let mobile = window.innerWidth < 700;
  const count = mobile ? 950 : 1850;
  let disposed = false;
  let paused = false;
  let hidden = document.hidden;
  let frame = 0;
  let elapsed = 0;
  let previousTime = 0;
  let timeline = null;
  let currentId = 'opening';
  let intro = true;
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 90);
  camera.position.set(0, 0.4, 15);
  const look = new THREE.Vector3();
  const baseEye = new THREE.Vector3(0, 0.4, 15);
  const world = new THREE.Group();
  scene.add(world);
  const ambient = new THREE.Group();
  const sculpture = new THREE.Group();
  world.add(ambient);
  ambient.add(sculpture);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Dynamic 3D lighting for physical crystal & metallic meshes
  const ambLight = new THREE.AmbientLight('#ffffff', 0.45);
  const keyLight = new THREE.PointLight('#d5f950', 38, 42);
  keyLight.position.set(6, 5, 8);
  const fillLight = new THREE.PointLight('#9d6bff', 32, 42);
  fillLight.position.set(-7, -3, 6);
  const rimLight = new THREE.PointLight('#ff8b3d', 26, 36);
  rimLight.position.set(0, 6, -6);
  scene.add(ambLight, keyLight, fillLight, rimLight);

  // 0. Volumetric Liquid Aurora Backdrop Shader
  const auroraGeo = new THREE.PlaneGeometry(54, 30, 1, 1);
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0.85 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPrimary: { value: new THREE.Color('#d5f950') },
      uSecondary: { value: new THREE.Color('#9d6bff') },
      uAccent: { value: new THREE.Color('#ff8b3d') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uStrength;
      uniform vec2 uPointer;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec3 uAccent;
      varying vec2 vUv;
      void main() {
        vec2 uv = vUv - 0.5 - uPointer * 0.04;
        float r = length(uv * vec2(1.45, 1.0));
        float wave1 = sin(uv.x * 5.2 + uTime * 0.42 + cos(uv.y * 3.8 - uTime * 0.32));
        float wave2 = cos(uv.y * 4.6 - uTime * 0.36 + sin(uv.x * 4.1 + uTime * 0.25));
        float ribbonA = exp(-abs(uv.y * 2.2 - wave1 * 0.26) * 4.2) * (1.0 - smoothstep(0.25, 0.78, r));
        float ribbonB = exp(-abs(uv.y * 2.2 + wave2 * 0.28 + 0.14) * 4.6) * (1.0 - smoothstep(0.2, 0.76, r));
        float halo = exp(-r * 3.4) * 0.55;
        vec3 col = uPrimary * (ribbonA * 0.22 + halo * 0.14) + uSecondary * (ribbonB * 0.26) + uAccent * (ribbonA * ribbonB * 0.28);
        float alpha = clamp((ribbonA * 0.34 + ribbonB * 0.32 + halo * 0.22) * uStrength, 0.0, 0.58);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
  auroraMesh.position.set(0, 0, -14);
  world.add(auroraMesh);

  // 1. Multi-hue morphing particle field
  const first = formation('opening', count, {});
  const pointsGeometry = new THREE.BufferGeometry();
  pointsGeometry.setAttribute('position', new THREE.BufferAttribute(first.slice(), 3));
  pointsGeometry.setAttribute('aFrom', new THREE.BufferAttribute(first.slice(), 3));
  pointsGeometry.setAttribute('aTarget', new THREE.BufferAttribute(first.slice(), 3));
  const random = randomFrom(8332);
  const sizes = Float32Array.from({ length: count }, () => 0.7 + random() * 1.9);
  const tones = Float32Array.from({ length: count }, () => random());
  pointsGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  pointsGeometry.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));
  const pointsMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMorph: { value: 1 },
      uTime: { value: 0 },
      uOpacity: { value: 0.75 },
      uPrimary: { value: new THREE.Color('#d5f950') },
      uSecondary: { value: new THREE.Color('#f0f1e9') },
      uAccent: { value: new THREE.Color('#9d6bff') },
      uDpr: { value: 1 },
    },
    vertexShader: `
      attribute vec3 aFrom;
      attribute vec3 aTarget;
      attribute float aSize;
      attribute float aTone;
      uniform float uMorph;
      uniform float uTime;
      uniform float uDpr;
      varying float vDepth;
      varying float vTone;
      void main() {
        float progress = smoothstep(0.0, 1.0, uMorph);
        vec3 p = mix(aFrom, aTarget, progress);
        float arc = sin(progress * 3.14159265);
        p.z += sin(aSize * 7.0 + p.x) * arc * 3.4;
        p.y += cos(aSize * 4.0 + aTone * 6.0) * arc * 1.45;
        p.y += sin(uTime * 0.48 + p.x * 0.7) * 0.06;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        vDepth = clamp(1.42 + mvPosition.z * 0.045, 0.16, 1.0);
        vTone = aTone;
        gl_PointSize = clamp(aSize * uDpr * 22.0 / max(1.0, -mvPosition.z), 0.75, 5.8 * uDpr);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec3 uAccent;
      uniform float uOpacity;
      varying float vDepth;
      varying float vTone;
      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        float alpha = (1.0 - smoothstep(0.08, 0.5, dist)) * uOpacity * vDepth;
        if (alpha < 0.02) discard;
        vec3 col = vTone < 0.65 ? uPrimary : (vTone < 0.85 ? uSecondary : uAccent);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const points = new THREE.Points(pointsGeometry, pointsMaterial);
  points.frustumCulled = false;
  sculpture.add(points);

  // 2. Central luminous signal beacon + concentric pulse rings
  const signalState = { strength: 1.0 };
  const coreGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0)]);
  const coreMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color('#d5f950') },
      uOpacity: { value: 0.9 },
      uSize: { value: 58.0 },
    },
    vertexShader: `uniform float uSize; void main() { gl_PointSize = uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; void main() { float d = length(gl_PointCoord - vec2(0.5)); float glow = pow(max(0.0, 1.0 - d * 2.0), 2.4); gl_FragColor = vec4(uColor, glow * uOpacity); }`,
  });
  const coreBeacon = new THREE.Points(coreGeometry, coreMaterial);
  ambient.add(coreBeacon);

  const signalGroup = new THREE.Group();
  const signalRings = [];
  const signalUnitGeo = new THREE.RingGeometry(0.96, 1.0, 72);
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#d5f950',
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(signalUnitGeo, mat);
    signalRings.push({ mesh, mat, phase: i / 6 });
    signalGroup.add(mesh);
  }
  ambient.add(signalGroup);

  // 4. Multi-axis orbital frequency rings
  const ringGroup = new THREE.Group();
  const ringMaterial = new THREE.LineBasicMaterial({ color: '#d5f950', transparent: true, opacity: 0.22, depthWrite: false });
  const rings = [];
  for (let j = 0; j < 14; j++) {
    const vertices = [];
    for (let k = 0; k < 128; k++) {
      const a = (k / 128) * TAU;
      const r = 1.85 + j * 0.16;
      vertices.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, (j - 6.5) * 0.28));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(vertices);
    const ring = new THREE.LineLoop(geometry, ringMaterial);
    ring.rotation.x = (j % 3) * 0.14;
    rings.push(ring);
    ringGroup.add(ring);
  }
  ambient.add(ringGroup);

  // 5. Lit Crystal Equalizer Monolith Bars (Genre & Identity)
  const barsState = { strength: 0 };
  const barsGroup = new THREE.Group();
  const barCount = 34;
  const barGeometry = new THREE.BoxGeometry(0.18, 1, 0.18);
  const barMaterial = new THREE.MeshStandardMaterial({
    color: '#d5f950',
    emissive: '#9d6bff',
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.6,
    transparent: true,
    opacity: 0.45,
  });
  const bars = [];
  for (let i = 0; i < barCount; i++) {
    const bar = new THREE.Mesh(barGeometry, barMaterial);
    const norm = i / (barCount - 1) - 0.5;
    bar.position.set(norm * 13.5, 0, -2.6 - Math.abs(norm) * 2.2);
    bars.push(bar);
    barsGroup.add(bar);
  }
  barsGroup.visible = false;
  ambient.add(barsGroup);

  // 6. 3D Grooved Vinyl Records & Glass Sleeve Prisms (Scene 04 Tracks Vault)
  const vaultState = { strength: 0 };
  const vaultGroup = new THREE.Group();
  const discGeo = new THREE.CylinderGeometry(1.45, 1.45, 0.05, 48);
  const discMat = new THREE.MeshStandardMaterial({
    color: '#11160f',
    emissive: '#ff8b3d',
    emissiveIntensity: 0.18,
    roughness: 0.22,
    metalness: 0.85,
    transparent: true,
    opacity: 0.72,
  });
  const grooveGeo = new THREE.RingGeometry(0.45, 1.38, 48);
  const grooveMat = new THREE.MeshBasicMaterial({
    color: '#d5f950',
    wireframe: true,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
  });
  const vaultDiscs = [];
  [
    [1.6, -0.1, -2.2, -0.22, 1.1],
    [-1.4, 1.3, -4.0, 0.35, 0.78],
    [4.0, 1.2, -4.2, -0.4, 0.78],
    [-1.2, -1.5, -4.0, 0.3, 0.74],
    [4.1, -1.4, -4.2, -0.35, 0.74],
  ].forEach(([x, y, z, ry, sc]) => {
    const holder = new THREE.Group();
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.rotation.x = Math.PI / 2;
    const groove = new THREE.Mesh(grooveGeo, grooveMat);
    groove.position.z = 0.04;
    holder.add(disc, groove);
    holder.position.set(x, y, z);
    holder.rotation.y = ry;
    holder.scale.setScalar(sc);
    vaultDiscs.push(holder);
    vaultGroup.add(holder);
  });
  vaultGroup.visible = false;
  ambient.add(vaultGroup);

  // 7. Volumetric spotlights
  const beamGeometry = new THREE.ConeGeometry(4.4, 19, 32, 1, true);
  const beamMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color('#d5f950') }, uOpacity: { value: 0.06 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
      void main() { float a = pow(sin(vUv.y * 3.14159265), 1.8) * pow(abs(sin(vUv.x * 6.2831853)), 2.5); gl_FragColor = vec4(uColor, a * uOpacity); }`,
  });
  const beams = new THREE.Group();
  [-1, 0, 1].forEach((side) => {
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.position.set(side * 5.2, 1.8, -4.5);
    beam.rotation.z = side * 0.34;
    beams.add(beam);
  });
  world.add(beams);

  function updateDynamicSculptures(t) {
    auroraMat.uniforms.uTime.value = t;
    auroraMat.uniforms.uPointer.value.set(pointer.x, pointer.y);

    const sigStr = signalState.strength;
    signalGroup.visible = sigStr > 0.01;
    coreBeacon.visible = sigStr > 0.01;
    if (signalGroup.visible) {
      coreMaterial.uniforms.uOpacity.value = 0.88 * sigStr * (0.8 + Math.sin(t * 2.4) * 0.2);
      coreMaterial.uniforms.uSize.value = (mobile ? 42 : 60) * (0.9 + Math.sin(t * 2.4) * 0.15);
      for (const r of signalRings) {
        const p = (t * 0.24 + r.phase) % 1;
        const s = 0.3 + p * 6.5;
        r.mesh.scale.set(s, s, 1);
        r.mat.opacity = Math.sin(p * Math.PI) * 0.36 * sigStr;
      }
    }

    const barStr = barsState.strength;
    barsGroup.visible = barStr > 0.01;
    if (barsGroup.visible) {
      barMaterial.opacity = 0.45 * barStr;
      for (let i = 0; i < bars.length; i++) {
        const h = (0.7 + Math.abs(Math.sin(t * 3.4 + i * 0.42)) * 4.0 + Math.abs(Math.cos(t * 2.1 - i * 0.25)) * 1.9) * barStr;
        bars[i].scale.y = Math.max(0.05, h);
      }
    }

    const vStr = vaultState.strength;
    vaultGroup.visible = vStr > 0.01;
    if (vaultGroup.visible) {
      discMat.opacity = 0.72 * vStr;
      grooveMat.opacity = 0.22 * vStr;
      vaultDiscs.forEach((d, idx) => {
        d.rotation.z = t * (idx % 2 ? 0.35 : -0.35);
      });
    }
  }

  function draw() {
    if (disposed) return;
    if (!reducedMotion && !paused) {
      pointer.x += (pointer.targetX - pointer.x) * 0.06;
      pointer.y += (pointer.targetY - pointer.y) * 0.06;
      camera.position.set(baseEye.x + pointer.x * 0.55, baseEye.y + pointer.y * 0.34, baseEye.z);
    } else {
      camera.position.copy(baseEye);
    }
    camera.lookAt(look);
    renderer.render(scene, camera);
  }

  function tick(time) {
    frame = 0;
    if (disposed || paused || reducedMotion || hidden) return;
    const delta = previousTime ? Math.min((time - previousTime) / 1000, 0.05) : 0;
    previousTime = time;
    elapsed += delta;
    pointsMaterial.uniforms.uTime.value = elapsed;
    ambient.rotation.y = Math.sin(elapsed * 0.11) * 0.085;
    ambient.rotation.x = Math.sin(elapsed * 0.08) * 0.035;
    updateDynamicSculptures(elapsed);
    draw();
    frame = requestAnimationFrame(tick);
  }

  function syncPlayback() {
    const active = !disposed && !paused && !reducedMotion && !hidden;
    if (active) {
      timeline?.resume();
      if (!frame) {
        previousTime = 0;
        frame = requestAnimationFrame(tick);
      }
    } else {
      timeline?.pause();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
      draw();
    }
  }

  function resize() {
    if (disposed) return;
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, bounds.width || window.innerWidth);
    const height = Math.max(1, bounds.height || window.innerHeight);
    mobile = width < 700;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.7);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    pointsMaterial.uniforms.uDpr.value = pixelRatio;
    camera.aspect = width / height;
    camera.fov = mobile ? 56 : 45;
    camera.updateProjectionMatrix();
    world.scale.set(mobile ? 0.72 : 1, mobile ? 0.94 : 1, 1);
    draw();
  }

  function setScene(id, data = {}, { immediate = false } = {}) {
    if (disposed) return;
    currentId = SCENES[id] ? id : 'opening';
    const config = SCENES[currentId];
    timeline?.kill();

    const from = pointsGeometry.attributes.aFrom.array;
    const oldTarget = pointsGeometry.attributes.aTarget.array;
    const rawProgress = pointsMaterial.uniforms.uMorph.value;
    const progress = rawProgress * rawProgress * (3 - 2 * rawProgress);
    for (let i = 0; i < from.length; i++) from[i] += (oldTarget[i] - from[i]) * progress;
    pointsGeometry.attributes.aFrom.needsUpdate = true;
    pointsGeometry.attributes.aTarget.array.set(formation(currentId, count, data));
    pointsGeometry.attributes.aTarget.needsUpdate = true;
    pointsMaterial.uniforms.uMorph.value = 0;

    const cPrimary = new THREE.Color(config.primary);
    const cSecondary = new THREE.Color(config.secondary);
    const cAccent = new THREE.Color(config.accent);

    timeline = gsap.timeline({ paused: true });
    const duration = currentId === 'opening' ? 3.8 : currentId === 'identity' ? 2.8 : 2.2;

    timeline
      .to(pointsMaterial.uniforms.uMorph, { value: 1, duration, ease: 'power2.inOut' }, 0)
      .to(baseEye, { x: config.eye[0], y: config.eye[1], z: config.eye[2], duration: duration + 0.9, ease: 'power2.inOut' }, 0)
      .to(look, { x: config.look[0], y: config.look[1], z: config.look[2], duration, ease: 'power2.inOut' }, 0)
      .to(sculpture.rotation, { x: config.rotate[0] * 0.2, y: config.rotate[1] * 0.25, z: config.rotate[2] * 0.2, duration, ease: 'power2.inOut' }, 0)
      .to(sculpture.scale, { x: config.scale, y: config.scale, z: config.scale, duration, ease: 'power2.inOut' }, 0)
      .to(ringGroup.rotation, { x: config.rotate[0], y: config.rotate[1], z: config.rotate[2], duration: duration + 0.4, ease: 'power2.inOut' }, 0)
      .to(ringGroup.scale, { x: config.rings, y: config.rings, z: config.rings, duration, ease: 'power2.inOut' }, 0)
      .to(ringMaterial, { opacity: config.ringOpacity, duration: 1.4 }, 0)
      .to(beamMaterial.uniforms.uOpacity, { value: config.beamOpacity, duration: 1.6 }, 0)
      .to(auroraMat.uniforms.uStrength, { value: config.auroraStrength, duration: 1.5 }, 0)
      .to(pointsMaterial.uniforms.uOpacity, { value: 0.74, duration: 1.4 }, 0)
      .to(pointsMaterial.uniforms.uPrimary.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.5 }, 0)
      .to(pointsMaterial.uniforms.uSecondary.value, { r: cSecondary.r, g: cSecondary.g, b: cSecondary.b, duration: 1.5 }, 0)
      .to(pointsMaterial.uniforms.uAccent.value, { r: cAccent.r, g: cAccent.g, b: cAccent.b, duration: 1.5 }, 0)
      .to(auroraMat.uniforms.uPrimary.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.5 }, 0)
      .to(auroraMat.uniforms.uSecondary.value, { r: cAccent.r, g: cAccent.g, b: cAccent.b, duration: 1.5 }, 0)
      .to(auroraMat.uniforms.uAccent.value, { r: cSecondary.r, g: cSecondary.g, b: cSecondary.b, duration: 1.5 }, 0)
      .to(ringMaterial.color, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.5 }, 0)
      .to(beamMaterial.uniforms.uColor.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.5 }, 0)
      .to(barMaterial.color, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.4 }, 0)
      .to(barMaterial.emissive, { r: cAccent.r, g: cAccent.g, b: cAccent.b, duration: 1.4 }, 0)
      .to(signalState, { strength: config.signalStrength, duration: 1.2, onUpdate: () => updateDynamicSculptures(elapsed) }, 0)
      .to(barsState, { strength: config.barsStrength, duration: 1.2, onUpdate: () => updateDynamicSculptures(elapsed) }, 0)
      .to(vaultState, { strength: config.vaultStrength, duration: 1.2, onUpdate: () => updateDynamicSculptures(elapsed) }, 0);

    if (currentId === 'opening' && intro) {
      intro = false;
      sculpture.scale.setScalar(0.02);
      ringGroup.scale.setScalar(0.02);
      pointsMaterial.uniforms.uOpacity.value = 0;
      timeline.fromTo(pointsMaterial.uniforms.uOpacity, { value: 0 }, { value: 0.74, duration: 2.2, ease: 'power2.in' }, 0.25);
      timeline.fromTo(sculpture.scale, { x: 0.02, y: 0.02, z: 0.02 }, { x: 1, y: 1, z: 1, duration: 3.6, ease: 'power3.inOut' }, 0);
      timeline.fromTo(ringGroup.scale, { x: 0.02, y: 0.02, z: 0.02 }, { x: 1, y: 1, z: 1, duration: 3.4, ease: 'power2.out' }, 0.25);
    }

    if (immediate || reducedMotion || paused) {
      timeline.progress(1).pause();
      updateDynamicSculptures(elapsed || 1.2);
      draw();
    }
    syncPlayback();
  }

  function pointerMoved(event) {
    if (reducedMotion || paused) return;
    pointer.targetX = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    pointer.targetY = -(event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  }

  function visibilityChanged() {
    hidden = document.hidden;
    syncPlayback();
  }

  function contextLost(event) {
    event.preventDefault();
    paused = true;
    canvas.hidden = true;
    canvas.dataset.fallback = 'true';
    syncPlayback();
  }

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', pointerMoved, { passive: true });
  document.addEventListener('visibilitychange', visibilityChanged);
  canvas.addEventListener('webglcontextlost', contextLost);
  resize();

  return {
    setScene,
    setPaused(value) {
      paused = Boolean(value);
      syncPlayback();
    },
    setReducedMotion(value) {
      reducedMotion = Boolean(value);
      if (reducedMotion) {
        timeline?.progress(1).pause();
        ambient.rotation.set(0, 0, 0);
        updateDynamicSculptures(1.2);
      }
      syncPlayback();
    },
    seekEnd() {
      timeline?.progress(1);
      updateDynamicSculptures(elapsed || 1.2);
      draw();
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      timeline?.kill();
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', pointerMoved);
      document.removeEventListener('visibilitychange', visibilityChanged);
      canvas.removeEventListener('webglcontextlost', contextLost);
      auroraGeo.dispose();
      auroraMat.dispose();
      pointsGeometry.dispose();
      pointsMaterial.dispose();
      coreGeometry.dispose();
      coreMaterial.dispose();
      signalUnitGeo.dispose();
      signalRings.forEach((r) => r.mat.dispose());
      rings.forEach((ring) => ring.geometry.dispose());
      ringMaterial.dispose();
      barGeometry.dispose();
      barMaterial.dispose();
      discGeo.dispose();
      discMat.dispose();
      grooveGeo.dispose();
      grooveMat.dispose();
      beamGeometry.dispose();
      beamMaterial.dispose();
      renderer.dispose();
    },
  };
}
