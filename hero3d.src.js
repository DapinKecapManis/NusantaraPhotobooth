// Hero 3D: lembaran koran miring mengikuti kursor/sentuhan. Fallback: CSS 3D.
import { WebGLRenderer, Scene, PerspectiveCamera, PlaneGeometry, Mesh, MeshStandardMaterial, MeshBasicMaterial, CanvasTexture, HemisphereLight, DirectionalLight, SRGBColorSpace } from 'three';

const source = document.getElementById('hero-preview-canvas');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

function cssTilt() {
  if (still) return;
  source.classList.add('hero-tilt');
  const move = (e) => {
    const r = source.getBoundingClientRect();
    source.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 8}deg`);
    source.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -6}deg`);
  };
  const reset = () => { source.style.removeProperty('--rx'); source.style.removeProperty('--ry'); };
  source.addEventListener('pointermove', move);
  source.addEventListener('pointerleave', reset);
}

function start() {
  const lowEnd = (navigator.deviceMemory || 8) < 4 || navigator.connection?.saveData;
  if (still || lowEnd) return cssTilt();
  let renderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch { return cssTilt(); }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));

  const wrap = document.createElement('div');
  wrap.className = 'hero-3d-wrap';
  source.before(wrap);
  wrap.append(source, renderer.domElement);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', source.getAttribute('aria-label'));

  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 3 / 4, 0.1, 20);
  camera.position.z = 8.8;

  const texture = new CanvasTexture(source);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;

  // Kertas kusut: lipatan tengah + gelombang halus
  const geometry = new PlaneGeometry(3, 4, 48, 64);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, Math.sin(x * 2.3 + y * 1.1) * 0.022 + Math.sin(y * 4.7 - x * 3.1) * 0.009
      - Math.exp(-y * y * 40) * 0.028 + Math.pow(Math.abs(x / 1.5), 6) * Math.pow(Math.abs(y / 2), 4) * 0.12);
  }
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({ map: texture, roughness: 0.94, metalness: 0 });
  const paper = new Mesh(geometry, material);
  scene.add(paper, new HemisphereLight(0xfffaf0, 0x8a7d6a, 2.1));
  const key = new DirectionalLight(0xfff1dc, 1.2);
  key.position.set(-3, 4, 5);
  scene.add(key);

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const g = shadowCanvas.getContext('2d');
  g.filter = 'blur(9px)';
  g.fillStyle = 'rgba(26,23,20,.3)';
  g.fillRect(16, 16, 96, 96);
  const shadowTexture = new CanvasTexture(shadowCanvas);
  const shadowGeometry = new PlaneGeometry(3.7, 4.9);
  const shadowMaterial = new MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });
  const shadow = new Mesh(shadowGeometry, shadowMaterial);
  shadow.position.set(0.08, -0.12, -0.35);
  scene.add(shadow);

  let tx = 0, ty = 0, raf = 0, visible = true, swing = 0;
  const render = () => {
    raf = 0;
    paper.rotation.y += (tx + swing - paper.rotation.y) * 0.09;
    paper.rotation.x += (ty - paper.rotation.x) * 0.09;
    swing *= 0.92;
    renderer.render(scene, camera);
    // berhenti menggambar saat sudah diam
    if (Math.abs(tx - paper.rotation.y) + Math.abs(ty - paper.rotation.x) + Math.abs(swing) > 0.0008) kick();
  };
  const kick = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(render); };

  const resize = () => {
    const { width, height } = wrap.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    kick();
  };
  const onMove = (e) => {
    const r = wrap.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width - 0.5) * 0.24;
    ty = ((e.clientY - r.top) / r.height - 0.5) * 0.16;
    kick();
  };
  const onLeave = () => { tx = ty = 0; kick(); };
  const onPaint = () => { texture.needsUpdate = true; swing = -0.16; kick(); };

  const ro = new ResizeObserver(resize);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) resize(); });
  ro.observe(wrap); io.observe(wrap);
  wrap.addEventListener('pointermove', onMove);
  wrap.addEventListener('pointerleave', onLeave);
  wrap.addEventListener('pointercancel', onLeave);
  window.addEventListener('hero:painted', onPaint);
  document.addEventListener('visibilitychange', kick);

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true; visible = false;
    cancelAnimationFrame(raf);
    ro.disconnect(); io.disconnect();
    window.removeEventListener('hero:painted', onPaint);
    document.removeEventListener('visibilitychange', kick);
    [geometry, material, texture, shadowGeometry, shadowMaterial, shadowTexture].forEach((o) => o.dispose());
    renderer.dispose();
    wrap.before(source);
    wrap.remove();
    cssTilt();
  }
  renderer.domElement.addEventListener('webglcontextlost', dispose);
  window.addEventListener('pagehide', (e) => { if (!e.persisted) dispose(); });
  resize();
}

if (source) (document.fonts?.ready || Promise.resolve()).then(() => setTimeout(start, 300));
