import * as THREE from 'three';
import { gsap } from 'gsap';

// Persistent 3D Musical Soundstage behind accessible HTML (zero dot/point fields, zero wireframes):
// 1. Multi-layered Volumetric Silk Aurora GLSL backdrop shader
// 2. Smooth Glowing Concert Halo Arcs (soft shader rings)
// 3. Harmonic Stereo Acoustic Waveform Ribbons
// 4. Gradient-lit Studio Equalizer Spectrum Monoliths
// 5. Floating Frosted-Glass Iridescent Acoustic Panels
// 6. Volumetric Stage Spotlights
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

const SCENES = {
  opening: {
    eye: [0.0, 0.2, 11.6],
    look: [0, 0, 0],
    primary: '#d5f950',
    secondary: '#9d6bff',
    accent: '#ff8b3d',
    haloScale: 1.05,
    haloOpacity: 0.42,
    haloTilt: [0.22, -0.35, -0.15],
    beamOpacity: 0.065,
    auroraStrength: 1.0,
    signalStrength: 0.9,
    barsStrength: 0.25,
    waveStrength: 0.72,
    panelsStrength: 0.45,
    panelMode: 0.0,
  },
  time: {
    eye: [1.1, 0.8, 13.0],
    look: [0, 0, 0],
    primary: '#d5f950',
    secondary: '#ff8b3d',
    accent: '#9d6bff',
    haloScale: 1.35,
    haloOpacity: 0.55,
    haloTilt: [0.65, 0.75, -0.22],
    beamOpacity: 0.07,
    auroraStrength: 0.92,
    signalStrength: 0.4,
    barsStrength: 0.0,
    waveStrength: 0.85,
    panelsStrength: 0.65,
    panelMode: 1.0,
  },
  artists: {
    eye: [-0.35, 0.5, 14.4],
    look: [0, 0.05, 0],
    primary: '#d5f950',
    secondary: '#9d6bff',
    accent: '#ff8b3d',
    haloScale: 1.55,
    haloOpacity: 0.36,
    haloTilt: [1.1, 0.14, -0.35],
    beamOpacity: 0.068,
    auroraStrength: 0.88,
    signalStrength: 0.0,
    barsStrength: 0.0,
    waveStrength: 0.52,
    panelsStrength: 0.7,
    panelMode: 2.0,
  },
  tracks: {
    eye: [0.45, 0.75, 14.0],
    look: [0.55, -0.2, 0],
    primary: '#ff8b3d',
    secondary: '#d5f950',
    accent: '#9d6bff',
    haloScale: 0.95,
    haloOpacity: 0.32,
    haloTilt: [1.3, 0.12, 0.18],
    beamOpacity: 0.065,
    auroraStrength: 0.92,
    signalStrength: 0.0,
    barsStrength: 0.72,
    waveStrength: 1.0,
    panelsStrength: 0.8,
    panelMode: 3.0,
  },
  genre: {
    eye: [-0.35, 0.15, 12.6],
    look: [0, 0, 0],
    primary: '#d5f950',
    secondary: '#9d6bff',
    accent: '#ff8b3d',
    haloScale: 1.45,
    haloOpacity: 0.48,
    haloTilt: [0.25, -0.3, 0.65],
    beamOpacity: 0.085,
    auroraStrength: 1.05,
    signalStrength: 0.45,
    barsStrength: 1.0,
    waveStrength: 0.85,
    panelsStrength: 0.5,
    panelMode: 4.0,
  },
  identity: {
    eye: [0.35, 0.25, 13.0],
    look: [0.85, 0, 0],
    primary: '#d5f950',
    secondary: '#ff8b3d',
    accent: '#9d6bff',
    haloScale: 1.2,
    haloOpacity: 0.5,
    haloTilt: [0.5, 0.68, 0.22],
    beamOpacity: 0.08,
    auroraStrength: 1.0,
    signalStrength: 0.65,
    barsStrength: 0.48,
    waveStrength: 0.82,
    panelsStrength: 0.65,
    panelMode: 5.0,
  },
  final: {
    eye: [0.1, 0.45, 14.0],
    look: [0, 0, 0],
    primary: '#d5f950',
    secondary: '#ff8b3d',
    accent: '#9d6bff',
    haloScale: 1.28,
    haloOpacity: 0.42,
    haloTilt: [0.45, 0.48, 0.25],
    beamOpacity: 0.075,
    auroraStrength: 0.95,
    signalStrength: 0.35,
    barsStrength: 0.38,
    waveStrength: 0.78,
    panelsStrength: 0.75,
    panelMode: 6.0,
  },
};

export function createStage(canvas, { reducedMotion = false } = {}) {
  if (!canvas) return fallback();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    canvas.hidden = true;
    canvas.dataset.fallback = 'true';
    return fallback();
  }
  canvas.setAttribute('aria-hidden', 'true');
  let mobile = window.innerWidth < 700;
  let disposed = false;
  let paused = false;
  let hidden = document.hidden;
  let frame = 0;
  let elapsed = 0;
  let previousTime = 0;
  let timeline = null;
  let currentId = 'opening';
  let currentSeed = 0;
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
  world.add(ambient);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // 1. Volumetric Flowing Liquid Silk & Plasma Backdrop Shader
  const auroraGeo = new THREE.PlaneGeometry(56, 32, 1, 1);
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 1.0 },
      uSeed: { value: 0.0 },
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
      uniform float uSeed;
      uniform vec2 uPointer;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec3 uAccent;
      varying vec2 vUv;
      void main() {
        vec2 uv = vUv - 0.5 - uPointer * 0.05;
        float dist = length(uv * vec2(1.4, 1.0));
        float fold1 = sin(uv.x * 4.8 + uTime * 0.45 + cos(uv.y * 3.6 - uTime * 0.34) + uSeed);
        float fold2 = cos(uv.y * 4.2 - uTime * 0.38 + sin(uv.x * 5.4 + uTime * 0.28) - uSeed * 0.7);
        float fold3 = sin((uv.x + uv.y) * 6.0 + uTime * 0.52);

        float silkA = exp(-abs(uv.y * 2.1 - fold1 * 0.28) * 3.8) * (1.0 - smoothstep(0.22, 0.82, dist));
        float silkB = exp(-abs(uv.y * 2.0 + fold2 * 0.3 + 0.1) * 4.2) * (1.0 - smoothstep(0.2, 0.8, dist));
        float ridge = exp(-abs(uv.y * 2.8 - fold3 * 0.16) * 9.0) * (1.0 - smoothstep(0.18, 0.75, dist));
        float coreGlow = exp(-dist * 3.1) * 0.48;

        vec3 col = uPrimary * (silkA * 0.26 + ridge * 0.18 + coreGlow * 0.18)
                 + uSecondary * (silkB * 0.32 + coreGlow * 0.12)
                 + uAccent * (silkA * silkB * 0.35 + ridge * 0.12);
        float alpha = clamp((silkA * 0.36 + silkB * 0.34 + ridge * 0.24 + coreGlow * 0.22) * uStrength, 0.0, 0.65);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
  auroraMesh.position.set(0, 0, -14);
  world.add(auroraMesh);

  // 2. Soft Luminous Expanding Acoustic Pulse Halos (Smooth Gaussian shader rings — zero dots)
  const signalState = { strength: 0.9 };
  const signalGroup = new THREE.Group();
  const signalRings = [];
  const signalUnitGeo = new THREE.RingGeometry(0.76, 1.0, 96);
  for (let i = 0; i < 5; i++) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color('#d5f950') },
        uOpacity: { value: 0.32 },
      },
      vertexShader: `varying vec2 vPos; void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vPos;
        void main() {
          float r = length(vPos);
          float band = exp(-pow((r - 0.89) * 18.0, 2.0));
          gl_FragColor = vec4(uColor, band * uOpacity);
        }
      `,
    });
    const mesh = new THREE.Mesh(signalUnitGeo, mat);
    signalRings.push({ mesh, mat, phase: i / 5 });
    signalGroup.add(mesh);
  }
  ambient.add(signalGroup);

  // 3. Smooth Soft-Shader Concert Halo Arcs (replaces harsh 1px wire loops & dots)
  const haloState = { opacity: 0.42 };
  const haloGroup = new THREE.Group();
  const haloArcs = [];
  const haloGeo = new THREE.RingGeometry(0.84, 1.0, 96);
  for (let j = 0; j < 6; j++) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color('#d5f950') },
        uAccent: { value: new THREE.Color('#9d6bff') },
        uOpacity: { value: 0.42 },
        uPhase: { value: j * 1.1 },
        uTime: { value: 0 },
      },
      vertexShader: `varying vec2 vPos; void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uAccent;
        uniform float uOpacity;
        uniform float uPhase;
        uniform float uTime;
        varying vec2 vPos;
        void main() {
          float r = length(vPos);
          float ang = atan(vPos.y, vPos.x);
          float arc = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(ang * 2.0 + uPhase + uTime * 0.45), 1.8);
          float soft = exp(-pow((r - 0.92) * 20.0, 2.0));
          vec3 col = mix(uColor, uAccent, 0.5 + 0.5 * sin(ang + uPhase));
          gl_FragColor = vec4(col, soft * arc * uOpacity * 0.36);
        }
      `,
    });
    const arc = new THREE.Mesh(haloGeo, mat);
    const scale = 2.4 + j * 0.62;
    arc.scale.setScalar(scale);
    arc.position.z = (j - 2.5) * 0.6;
    arc.rotation.x = (j % 3) * 0.18 - 0.16;
    haloArcs.push({ mesh: arc, mat, baseScale: scale });
    haloGroup.add(arc);
  }
  ambient.add(haloGroup);

  // 4. Harmonic Stereo Acoustic Waveform Ribbons (Fluid glowing music phrases)
  const waveState = { strength: 0.72 };
  const waveGroup = new THREE.Group();
  const waveRibbonGeo = new THREE.PlaneGeometry(20, 0.24, 110, 1);
  const waveMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0.72 },
      uPrimary: { value: new THREE.Color('#ff8b3d') },
      uSecondary: { value: new THREE.Color('#d5f950') },
      uAccent: { value: new THREE.Color('#9d6bff') },
    },
    vertexShader: `
      uniform float uTime;
      attribute float aBand;
      varying vec2 vUv;
      varying float vBand;
      varying float vCrest;
      void main() {
        vUv = uv;
        vBand = aBand;
        vec3 p = position;
        float normX = p.x * 0.1;
        float envelope = exp(-normX * normX * 1.25);
        float w1 = sin(p.x * (0.58 + aBand * 0.2) - uTime * (1.25 + aBand * 0.24) + aBand * 2.2);
        float w2 = cos(p.x * (1.25 - aBand * 0.14) + uTime * 0.85 + aBand * 3.1);
        float waveY = (w1 * 0.95 + w2 * 0.44) * envelope;
        p.y += waveY;
        p.z += cos(p.x * 0.4 + uTime * 0.7 + aBand) * 0.5;
        vCrest = abs(waveY);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uStrength;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec3 uAccent;
      varying vec2 vUv;
      varying float vBand;
      varying float vCrest;
      void main() {
        float core = exp(-abs(vUv.y - 0.5) * 6.5);
        float edgeFade = pow(sin(vUv.x * 3.14159265), 1.4);
        vec3 col = mix(uPrimary, uAccent, vBand);
        col = mix(col, uSecondary, clamp(vCrest * 0.65, 0.0, 1.0));
        float alpha = core * edgeFade * (0.24 + vCrest * 0.38) * uStrength;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const waveRibbons = [];
  for (let i = 0; i < 9; i++) {
    const g = waveRibbonGeo.clone();
    const bandArr = new Float32Array(g.attributes.position.count).fill(i / 8);
    g.setAttribute('aBand', new THREE.BufferAttribute(bandArr, 1));
    const ribbon = new THREE.Mesh(g, waveMaterial);
    ribbon.position.set(0, (i - 4) * 0.48, -2.2 - (i % 3) * 0.75);
    ribbon.rotation.z = (i - 4) * 0.025;
    waveRibbons.push(ribbon);
    waveGroup.add(ribbon);
  }
  ambient.add(waveGroup);

  // 5. Gradient-Lit Studio Equalizer Spectrum Columns (Soft luminous peak fades — zero flat blocks)
  const barsState = { strength: 0.25 };
  const barsGroup = new THREE.Group();
  const barCount = 36;
  const barGeometry = new THREE.PlaneGeometry(0.22, 1.0, 1, 1);
  const barMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uStrength: { value: 0.25 },
      uPrimary: { value: new THREE.Color('#d5f950') },
      uAccent: { value: new THREE.Color('#9d6bff') },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uStrength;
      uniform vec3 uPrimary;
      uniform vec3 uAccent;
      varying vec2 vUv;
      void main() {
        float capX = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        float vertical = pow(sin(vUv.y * 3.14159265), 1.35);
        vec3 col = mix(uAccent, uPrimary, abs(vUv.y - 0.5) * 2.0);
        float alpha = capX * vertical * 0.36 * uStrength;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const bars = [];
  for (let i = 0; i < barCount; i++) {
    const bar = new THREE.Mesh(barGeometry, barMaterial);
    const norm = i / (barCount - 1) - 0.5;
    bar.position.set(norm * 14.5, 0, -3.2 - Math.abs(norm) * 2.4);
    bars.push(bar);
    barsGroup.add(bar);
  }
  barsGroup.visible = false;
  ambient.add(barsGroup);

  // 6. Floating Translucent Iridescent Acoustic Glass Panels (Clean geometric depth without wireframe or dots)
  const panelsState = { strength: 0.45, mode: 0 };
  const panelsGroup = new THREE.Group();
  const panelGeo = new THREE.PlaneGeometry(2.5, 2.5, 1, 1);
  const panelMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uStrength: { value: 0.45 },
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color('#d5f950') },
      uSecondary: { value: new THREE.Color('#9d6bff') },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uStrength;
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      varying vec2 vUv;
      void main() {
        vec2 c = abs(vUv - 0.5) * 2.0;
        float roundDist = length(max(c - 0.88, 0.0));
        if (roundDist > 0.12) discard;
        float edge = smoothstep(0.76, 0.98, max(c.x, c.y));
        float sheen = exp(-pow((vUv.x + vUv.y - 1.0 - sin(uTime * 0.5) * 0.25) * 3.5, 2.0)) * 0.28;
        vec3 col = mix(uSecondary, uPrimary, vUv.y);
        float alpha = (0.045 + edge * 0.18 + sheen) * uStrength;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const panels = [];
  [
    [-4.8, 1.4, -4.6, 0.32, 1.0],
    [4.6, -1.1, -4.2, -0.34, 1.15],
    [-2.6, -1.9, -5.6, 0.22, 0.85],
    [2.8, 1.9, -5.2, -0.26, 0.92],
    [0.2, 0.1, -6.2, 0.08, 1.25],
  ].forEach(([bx, by, bz, ry, sc], idx) => {
    const mesh = new THREE.Mesh(panelGeo, panelMat);
    mesh.position.set(bx, by, bz);
    mesh.rotation.y = ry;
    mesh.scale.setScalar(sc);
    mesh.userData = { bx, by, bz, ry, idx };
    panels.push(mesh);
    panelsGroup.add(mesh);
  });
  ambient.add(panelsGroup);

  // 7. Volumetric Stage Spotlights
  const beamGeometry = new THREE.ConeGeometry(4.6, 20, 32, 1, true);
  const beamMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color('#d5f950') }, uOpacity: { value: 0.065 } },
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

    // Expanding sound pulse halos
    const sigStr = signalState.strength;
    signalGroup.visible = sigStr > 0.01;
    if (signalGroup.visible) {
      for (const r of signalRings) {
        const p = (t * 0.22 + r.phase) % 1;
        const s = 0.4 + p * 6.4;
        r.mesh.scale.set(s, s, 1);
        r.mat.uniforms.uOpacity.value = Math.sin(p * Math.PI) * 0.36 * sigStr;
      }
    }

    // Soft concert halo arcs
    for (const h of haloArcs) {
      h.mat.uniforms.uTime.value = t;
      h.mat.uniforms.uOpacity.value = haloState.opacity;
      h.mesh.rotation.z = Math.sin(t * 0.18 + h.baseScale) * 0.12;
    }

    // Equalizer spectrum columns
    const barStr = barsState.strength;
    barsGroup.visible = barStr > 0.01;
    if (barsGroup.visible) {
      barMaterial.uniforms.uStrength.value = barStr;
      for (let i = 0; i < bars.length; i++) {
        const h = (0.85 + Math.abs(Math.sin(t * 3.1 + i * 0.38)) * 4.2 + Math.abs(Math.cos(t * 1.9 - i * 0.24)) * 2.1) * barStr;
        bars[i].scale.y = Math.max(0.05, h);
      }
    }

    // Stereo waveform ribbons
    const wStr = waveState.strength;
    waveGroup.visible = wStr > 0.01;
    if (waveGroup.visible) {
      waveMaterial.uniforms.uTime.value = t;
      waveMaterial.uniforms.uStrength.value = wStr;
    }

    // Translucent acoustic glass panels
    const pStr = panelsState.strength;
    panelsGroup.visible = pStr > 0.01;
    if (panelsGroup.visible) {
      panelMat.uniforms.uStrength.value = pStr;
      panelMat.uniforms.uTime.value = t;
      for (const p of panels) {
        const { bx, by, ry, idx } = p.userData;
        p.position.x = bx + Math.sin(t * 0.32 + idx * 1.1) * 0.28;
        p.position.y = by + Math.cos(t * 0.38 + idx * 1.3) * 0.22;
        p.rotation.y = ry + Math.sin(t * 0.25 + idx) * 0.08;
      }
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
    ambient.rotation.y = Math.sin(elapsed * 0.1) * 0.07;
    ambient.rotation.x = Math.sin(elapsed * 0.07) * 0.03;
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
    currentSeed = (seedFor(data) % 97) * 0.1;
    timeline?.kill();

    const cPrimary = new THREE.Color(config.primary);
    const cSecondary = new THREE.Color(config.secondary);
    const cAccent = new THREE.Color(config.accent);

    timeline = gsap.timeline({ paused: true });
    const duration = currentId === 'opening' ? 3.4 : currentId === 'identity' ? 2.6 : 2.1;

    timeline
      .to(auroraMat.uniforms.uSeed, { value: currentSeed, duration: 1.8, ease: 'sine.inOut' }, 0)
      .to(baseEye, { x: config.eye[0], y: config.eye[1], z: config.eye[2], duration: duration + 0.8, ease: 'power2.inOut' }, 0)
      .to(look, { x: config.look[0], y: config.look[1], z: config.look[2], duration, ease: 'power2.inOut' }, 0)
      .to(haloGroup.rotation, { x: config.haloTilt[0], y: config.haloTilt[1], z: config.haloTilt[2], duration: duration + 0.4, ease: 'power2.inOut' }, 0)
      .to(haloGroup.scale, { x: config.haloScale, y: config.haloScale, z: config.haloScale, duration, ease: 'power2.inOut' }, 0)
      .to(haloState, { opacity: config.haloOpacity, duration: 1.4 }, 0)
      .to(beamMaterial.uniforms.uOpacity, { value: config.beamOpacity, duration: 1.5 }, 0)
      .to(auroraMat.uniforms.uStrength, { value: config.auroraStrength, duration: 1.5 }, 0)
      .to(auroraMat.uniforms.uPrimary.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.5 }, 0)
      .to(auroraMat.uniforms.uSecondary.value, { r: cSecondary.r, g: cSecondary.g, b: cSecondary.b, duration: 1.5 }, 0)
      .to(auroraMat.uniforms.uAccent.value, { r: cAccent.r, g: cAccent.g, b: cAccent.b, duration: 1.5 }, 0)
      .to(beamMaterial.uniforms.uColor.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.5 }, 0)
      .to(barMaterial.uniforms.uPrimary.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.4 }, 0)
      .to(barMaterial.uniforms.uAccent.value, { r: cSecondary.r, g: cSecondary.g, b: cSecondary.b, duration: 1.4 }, 0)
      .to(panelMat.uniforms.uPrimary.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.4 }, 0)
      .to(panelMat.uniforms.uSecondary.value, { r: cSecondary.r, g: cSecondary.g, b: cSecondary.b, duration: 1.4 }, 0)
      .to(waveMaterial.uniforms.uPrimary.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.5 }, 0)
      .to(waveMaterial.uniforms.uSecondary.value, { r: cSecondary.r, g: cSecondary.g, b: cSecondary.b, duration: 1.5 }, 0)
      .to(waveMaterial.uniforms.uAccent.value, { r: cAccent.r, g: cAccent.g, b: cAccent.b, duration: 1.5 }, 0)
      .to(signalState, { strength: config.signalStrength, duration: 1.2, onUpdate: () => updateDynamicSculptures(elapsed) }, 0)
      .to(barsState, { strength: config.barsStrength, duration: 1.2, onUpdate: () => updateDynamicSculptures(elapsed) }, 0)
      .to(waveState, { strength: config.waveStrength, duration: 1.2, onUpdate: () => updateDynamicSculptures(elapsed) }, 0)
      .to(panelsState, { strength: config.panelsStrength, duration: 1.2, onUpdate: () => updateDynamicSculptures(elapsed) }, 0);

    for (const r of signalRings) {
      timeline.to(r.mat.uniforms.uColor.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.4 }, 0);
    }
    for (const h of haloArcs) {
      timeline.to(h.mat.uniforms.uColor.value, { r: cPrimary.r, g: cPrimary.g, b: cPrimary.b, duration: 1.4 }, 0);
      timeline.to(h.mat.uniforms.uAccent.value, { r: cSecondary.r, g: cSecondary.g, b: cSecondary.b, duration: 1.4 }, 0);
    }

    if (currentId === 'opening' && intro) {
      intro = false;
      haloGroup.scale.setScalar(0.05);
      timeline.fromTo(haloGroup.scale, { x: 0.05, y: 0.05, z: 0.05 }, { x: config.haloScale, y: config.haloScale, z: config.haloScale, duration: 3.2, ease: 'power2.out' }, 0.15);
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
      signalUnitGeo.dispose();
      signalRings.forEach((r) => r.mat.dispose());
      haloGeo.dispose();
      haloArcs.forEach((h) => h.mat.dispose());
      barGeometry.dispose();
      barMaterial.dispose();
      panelGeo.dispose();
      panelMat.dispose();
      waveRibbonGeo.dispose();
      waveRibbons.forEach((r) => r.geometry.dispose());
      waveMaterial.dispose();
      beamGeometry.dispose();
      beamMaterial.dispose();
      renderer.dispose();
    },
  };
}
