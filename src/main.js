import * as THREE from "three";
import { CSS2DRenderer, CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

document.body.style.margin = "0";
document.body.style.overflow = "hidden";

// масштаб страницы на телефоне: строго по ширине экрана
let meta = document.querySelector('meta[name="viewport"]');
if (!meta) {
  meta = document.createElement("meta");
  meta.name = "viewport";
  document.head.appendChild(meta);
}
meta.content = "width=device-width, initial-scale=1, maximum-scale=1";

// размер реально видимой области
const viewW = () => window.visualViewport?.width ?? innerWidth;
const viewH = () => window.visualViewport?.height ?? innerHeight;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070d);

// фон лаборатории: файл public/lab.jpg
const bg = new THREE.TextureLoader().load("/lab.jpg", () => {
  scene.background = bg;
  resize();
});
bg.colorSpace = THREE.SRGBColorSpace;
scene.backgroundIntensity = 0.25; // приглушаем, чтобы фигуры читались

const camera = new THREE.PerspectiveCamera(60, viewW() / viewH(), 0.1, 100);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.domElement.style.display = "block";
renderer.domElement.style.touchAction = "none";
document.body.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = "absolute";
labelRenderer.domElement.style.top = "0";
labelRenderer.domElement.style.left = "0";
labelRenderer.domElement.style.pointerEvents = "none";
document.body.appendChild(labelRenderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.3));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(5, 5, 5);
scene.add(sun);

// отражения: тёмная «студия» с цветными световыми панелями
const studio = new THREE.Scene();
[
  [0xffffff, -5, 3, 3], [0x2a7bff, 6, 0, 2], [0x8a3cff, -4, -4, -3],
  [0x66ddff, 0, 6, -2], [0x1133aa, 0, -6, 3],
].forEach(([color, x, y, z]) => {
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 1.5),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
  );
  panel.position.set(x, y, z);
  panel.lookAt(0, 0, 0);
  studio.add(panel);
});
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studio, 0.02).texture;

// мягкое пятно света
const dot = document.createElement("canvas");
dot.width = dot.height = 128;
const ctx = dot.getContext("2d");
const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
grad.addColorStop(0, "rgba(255,255,255,1)");
grad.addColorStop(1, "rgba(255,255,255,0)");
ctx.fillStyle = grad;
ctx.fillRect(0, 0, 128, 128);
const dotTexture = new THREE.CanvasTexture(dot);

function glow(color, size, opacity) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: dotTexture, color, opacity, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sprite.scale.setScalar(size);
  return sprite;
}

function edges(geo, color, opacity = 1) {
  return new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity })
  );
}

const defs = [
  // стекло
  { geo: new THREE.SphereGeometry(1.1, 64, 64), color: 0x2f8cff, name: "НЕЙРО-\nНАУКА",
    mat: { color: 0x9fd4ff, metalness: 0, roughness: 0, clearcoat: 1,
      transparent: true, opacity: 0.13, depthWrite: false, envMapIntensity: 5 }, light: 0.05 },
  // кристаллический металл
  { geo: new THREE.IcosahedronGeometry(1.25, 0), color: 0x00c8d8, name: "ИСКУССТВЕННЫЙ\nИНТЕЛЛЕКТ",
    mat: { color: 0x7fc9d6, metalness: 1, roughness: 0.18, flatShading: true,
      iridescence: 1, envMapIntensity: 2.5 }, light: 0.03 },
  // полированный металл
  { geo: new THREE.TorusGeometry(1.05, 0.2, 48, 128), color: 0x8aa4c8, name: "РОБОТОТЕХНИКА",
    mat: { color: 0xc9d3e0, metalness: 1, roughness: 0.12, envMapIntensity: 2.2 }, light: 0 },
  // полупрозрачный кристалл
  { geo: new THREE.OctahedronGeometry(1.35).scale(0.78, 1.15, 0.78), color: 0x9b30ff, name: "ЧЕЛОВЕК 2.0",
    mat: { color: 0x9a55ff, metalness: 0.2, roughness: 0.02, flatShading: true, clearcoat: 1,
      transparent: true, opacity: 0.45, depthWrite: false, envMapIntensity: 3 }, light: 0.25 },
];

const dustCount = 260;
const dustPos = new Float32Array(dustCount * 3);
for (let n = 0; n < dustCount; n++) {
  dustPos.set([(Math.random() - 0.5) * 22, (Math.random() - 0.5) * 14, -Math.random() * 6 + 1], n * 3);
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({
  color: 0x5fc8ff, size: 0.09, map: dotTexture, transparent: true,
  blending: THREE.AdditiveBlending, depthWrite: false,
})));
const look = new THREE.Vector2(); // куда «смотрит» игрок

const groups = []; // группа = фигура + подпись
const meshes = defs.map((d, i) => {
  const mesh = new THREE.Mesh(
    d.geo,
    new THREE.MeshPhysicalMaterial({ ...d.mat, emissive: d.color, emissiveIntensity: d.light })
  );

  if (i === 0) {
    // светящееся ядро и нейронные связи
    mesh.add(glow(0x3fa0ff, 0.9, 1));
    const nodes = Array.from({ length: 26 }, () =>
      new THREE.Vector3().randomDirection().multiplyScalar(0.35 + Math.random() * 0.55));
    const links = [];
    nodes.forEach((a, n) => {
      links.push(a, new THREE.Vector3()); // связь с ядром через одну
      if (n % 2) links.splice(-2);
      nodes.slice(n + 1).forEach((b) => a.distanceTo(b) < 0.65 && links.push(a, b));
    });
    mesh.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(links),
      new THREE.LineBasicMaterial({ color: 0x4fb4ff, transparent: true, opacity: 0.6 })
    ));
    mesh.add(new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(nodes),
      new THREE.PointsMaterial(additive({ color: 0xbfe8ff, size: 0.16, map: dotTexture }))
    ));
  }
  if (i === 1) {
    // светящиеся рёбра и цифровые узлы-кубики
    mesh.add(edges(d.geo, 0x8ffcff));
    const cube = new THREE.BoxGeometry(0.07, 0.07, 0.07);
    const cubeMat = new THREE.MeshBasicMaterial({ color: 0xbfffff });
    const v = d.geo.attributes.position;
    const seen = new Set();
    for (let n = 0; n < v.count; n++) {
      const pos = new THREE.Vector3().fromBufferAttribute(v, n);
      const key = pos.toArray().map((c) => c.toFixed(2)).join();
      if (seen.has(key)) continue;
      seen.add(key);
      const node = new THREE.Mesh(cube, cubeMat);
      node.position.copy(pos);
      mesh.add(node);
    }
  }
  if (i === 2) {
    // сегменты, болты и внутренняя шестерня
    const steel = new THREE.MeshStandardMaterial({ color: 0x3a4658, metalness: 1, roughness: 0.35 });
    const lamp = new THREE.MeshBasicMaterial({ color: 0x55d0ff });
    const gear = new THREE.Group();
    gear.add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 16, 64), steel));
    for (let n = 0; n < 16; n++) {
      const a = (n / 16) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.12), steel);
      tooth.position.set(Math.cos(a) * 0.73, Math.sin(a) * 0.73, 0);
      tooth.rotation.z = a;
      gear.add(tooth);
      if (n % 2) continue;
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.24, 0.5), steel);
      block.position.set(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0);
      block.rotation.z = a;
      const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), lamp);
      bolt.position.z = 0.27;
      block.add(bolt);
      mesh.add(block);
    }
    mesh.add(gear);
    mesh.userData.gear = gear;
  }
  if (i === 3) {
    // рёбра, внутреннее ядро и расходящиеся импульсы
    mesh.add(edges(d.geo, 0xd9a0ff, 0.7));
    mesh.add(glow(0xc040ff, 1.1, 0.9));
    mesh.userData.pulses = [0, 1, 2].map(() => {
      const shell = edges(d.geo, 0xff7cf5);
      mesh.add(shell);
      return shell;
    });
  }

  const div = document.createElement("div");
  div.textContent = d.name;
  div.translate = false;
  div.style.cssText =
    "color:#cfe8ff;font:600 13px sans-serif;letter-spacing:1px;white-space:pre;text-align:center;line-height:1.4;text-shadow:0 0 4px #000,0 0 10px #4fc3f7";
  const label = new CSS2DObject(div);
  label.position.set(0, -2.45, 0); // под своей фигурой

  const group = new THREE.Group();
  const halo = glow(d.color, 3.5, 0.1);
  halo.position.z = -1.5;
  const shade = glow(0x000008, 5, 0.85);
  shade.material.blending = THREE.NormalBlending;
  shade.position.z = -1.8;
  const base = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 0.92, 64, 1, 0, Math.PI * 1.7),
    new THREE.MeshBasicMaterial({ color: d.color, transparent: true, side: THREE.DoubleSide })
  );
  base.rotation.x = -Math.PI / 2 + 0.25;
  base.position.y = -1.6;
  group.userData.base = base;
  group.add(mesh, label, shade, halo, base);
  group.userData.baseY = 0;
  scene.add(group);
  groups.push(group);
  return mesh;
});

// ===== СЛОИ ПРОСТРАНСТВА (дальний слой: картинка с окнами) =====
function additive(extra) {
  return { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...extra };
}

// средний план: работающие экраны
const screens = [[-0.84, 0.55], [0.84, 0.55], [-0.46, 0.5], [0.46, 0.5]].map(([x, y], n) => {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 160;
  const tex = new THREE.CanvasTexture(cv);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.6),
    new THREE.MeshBasicMaterial(additive({ map: tex, opacity: 0.35 }))
  );
  mesh.rotation.y = -x * 0.5; // экраны развёрнуты к центру
  scene.add(mesh);
  return { mesh, g: cv.getContext("2d"), tex, x, y, n };
});

function drawScreen({ g, tex, n }, t) {
  g.clearRect(0, 0, 256, 160);
  g.strokeStyle = g.fillStyle = "#4fc3ff";
  g.lineWidth = 2;
  g.strokeRect(2, 2, 252, 156);
  g.fillRect(12, 12, 70 + n * 12, 5);
  if (n > 1) {
    const at = (k) => [30 + (k % 4) * 65, 55 + Math.floor(k / 4) * 70 + 12 * Math.sin(t + k)];
    for (let k = 0; k < 8; k++) {
      g.beginPath();
      g.moveTo(...at(k));
      g.lineTo(...at((k + 3) % 8));
      g.stroke();
      g.fillRect(at(k)[0] - 4, at(k)[1] - 4, 8, 8);
    }
  } else if (n % 2) {
    for (let k = 0; k < 14; k++) {
      const h = 25 + 60 * Math.abs(Math.sin(t + k * 0.7 + n));
      g.fillRect(14 + k * 17, 148 - h, 9, h);
    }
  } else {
    g.beginPath();
    for (let x = 12; x < 244; x += 4) {
      g.lineTo(x, 90 + Math.sin(x * 0.05 + t * 2) * 28 * Math.sin(x * 0.013 + t));
    }
    g.stroke();
  }
  tex.needsUpdate = true;
}

// средний план: вертикальные конструкции
const pillars = [-0.66, -0.34, 0.34, 0.66].map((x) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.04, 1),
    new THREE.MeshBasicMaterial(additive({ color: 0x1a5fb4, opacity: 0.35 }))
  );
  scene.add(mesh);
  return { mesh, x };
});

// источники света: кольцевой светильник и лучи вниз
const lamp = new THREE.Mesh(
  new THREE.TorusGeometry(3, 0.04, 8, 96),
  new THREE.MeshBasicMaterial({ color: 0x2a6f9e })
);
lamp.rotation.x = Math.PI / 2 - 0.18;
const beams = [-0.5, 0, 0.5].map((x) => {
  const sprite = glow(0x2a8cff, 1, 0.12);
  scene.add(sprite);
  return { sprite, x };
});
const floorLight = glow(0x0a5cff, 1, 0.3);
scene.add(lamp, floorLight);

// ближний план: световые линии с бегущими импульсами
const lines = [0.93, 0.8, -0.82, -0.94].map((y, n) => {
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 0.012),
    new THREE.MeshBasicMaterial(additive({ color: 0x2a8cff, opacity: 0.35 }))
  );
  scene.add(line);
  return { line, y };
});

// расставляем слои по размеру экрана: x и y от -1 до 1
function layoutLayers() {
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const size = (z) => {
    const h = (camera.position.z - z) * tan;
    return [h * camera.aspect, h];
  };
  const narrow = camera.aspect < 1;
  let [w, h] = size(-4);
  screens.forEach((o) => {
    o.mesh.position.set(o.x * w, o.y * h * (narrow ? 1.6 : 1), -4);
    o.mesh.scale.setScalar(Math.min(1, camera.aspect));
  });
  pillars.forEach((o) => {
    o.mesh.position.set(o.x * w, 0, -5);
    o.mesh.scale.y = h * 2;
  });
  lamp.position.set(0, h * 0.82, -4);
  lamp.scale.setScalar(Math.min(1, w / 5));
  beams.forEach((o) => {
    o.sprite.position.set(o.x * w, h * 0.2, -4.5);
    o.sprite.scale.set(w * 0.35, h * 1.8, 1);
  });
  floorLight.position.set(0, -h * 0.85, -3);
  floorLight.scale.set(w * 1.8, h * 0.5, 1);
  [w, h] = size(2);
  lines.forEach((o) => {
    o.line.position.set(0, o.y * h, 2);
    o.line.scale.x = w * 2;
  });
}

let frame = 0;
function animateLayers(t) {
  if (frame++ % 6 === 0) screens.forEach((o) => drawScreen(o, t));
  lamp.rotation.z = t * 0.1;
  beams.forEach((o, n) => (o.sprite.material.opacity = 0.09 + 0.04 * Math.sin(t * 0.7 + n * 2)));
}

// общее неоновое свечение
const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(viewW(), viewH()), 0.45, 0.5, 0.35));
composer.addPass(new OutputPass());

function resize() {
  const grid = viewW() < viewH(); // вертикальный экран

  groups.forEach((g, i) => {
    g.position.x = grid ? (i % 2 ? 1.7 : -1.7) : (i - 1.5) * 3.2;
    g.userData.baseY = grid ? (i < 2 ? 2.8 : -2.1) : 0.35;
  });

  camera.aspect = viewW() / viewH();
  const halfW = grid ? 3.4 : 7.6;
  const halfH = grid ? 5.3 : 3;
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.z = Math.max(halfH / tan, halfW / (tan * camera.aspect));
  camera.updateProjectionMatrix();
  camera.userData.z = camera.position.z;

  // фон заполняет экран без искажений
  if (bg.image) {
    const k = camera.aspect / (bg.image.width / bg.image.height);
    bg.repeat.set(Math.min(k, 1), Math.min(1 / k, 1));
    bg.offset.set((1 - bg.repeat.x) / 2, (1 - bg.repeat.y) / 2);
  }

  layoutLayers();

  renderer.setSize(viewW(), viewH());
  composer.setSize(viewW(), viewH());
  labelRenderer.setSize(viewW(), viewH());
}
resize();
addEventListener("resize", resize);
window.visualViewport?.addEventListener("resize", resize);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-10, -10);

function updatePointer(e) {
  pointer.x = (e.clientX / viewW()) * 2 - 1;
  pointer.y = -(e.clientY / viewH()) * 2 + 1;
}

// после касания пальцем подсветка снимается
function releaseTouch(e) {
  if (e.pointerType !== "mouse") pointer.set(-10, -10);
}

addEventListener("pointermove", updatePointer);
addEventListener("pointerup", releaseTouch);
addEventListener("pointercancel", releaseTouch);

addEventListener("pointerdown", (e) => {
  if (e.target !== renderer.domElement) return; // нажатие внутри панели
  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(meshes, false)[0];
  if (hit) hit.object.userData.spin = 0.25;
});

const sections = [
  ["Neuroscience: исследование мозга", [
    ["Нейропластичность", "Способность мозга перестраивать связи под влиянием опыта."],
    ["Нейронные сети и синапсы", "Как нейроны передают сигналы друг другу."],
    ["Когнитивные функции и память", "Внимание, обучение, хранение и извлечение информации."],
    ["Сознание и метапознание", "Осознанный опыт и умение оценивать собственное мышление."],
    ["Интерфейсы мозг-компьютер", "Управление устройствами по сигналам мозга."]]],
  ["Artificial Intelligence", [
    ["Machine Learning и Deep Learning", "Модели, которые учатся на данных."],
    ["LLM и Transformer", "Языковые модели на механизме внимания."],
    ["AI-агенты и мультиагентные системы", "Программы, которые планируют и действуют, в том числе вместе."],
    ["RAG, память и инструменты", "Поиск по источникам, хранение контекста, вызов внешних функций."],
    ["Augmented AI Agents", "Агенты с расширенными памятью и инструментами."]]],
  ["Robotics", [
    ["Механика и кинематика", "Как устроены и движутся звенья робота."],
    ["Сенсоры и управление", "Измерения и обратная связь."],
    ["Компьютерное зрение", "Распознавание объектов по изображению."],
    ["ROS 2", "Открытый набор инструментов для программ роботов."],
    ["Автономные системы", "Роботы, которые сами выбирают действия."]]],
  ["Human 2.0", [
    ["Нейроинтерфейсы", "Прямая связь нервной системы и техники."],
    ["Бионические протезы", "Протезы, управляемые сигналами тела."],
    ["Генетические технологии", "Чтение и редактирование генома."],
    ["Трансгуманизм и долголетие", "Идеи расширения возможностей и продления жизни."],
    ["Человеко-машинная интеграция", "Техника как продолжение человека."]]],
];

const panel = document.createElement("div");
panel.translate = false;
panel.style.cssText =
  "position:fixed;right:12px;bottom:12px;width:min(380px,calc(100% - 56px));max-height:75%;overflow:auto;display:none;z-index:2;padding:16px;border:1px solid #2aa8ff;border-radius:12px;background:rgba(4,10,30,.92);color:#cfe8ff;font:14px/1.5 sans-serif;box-shadow:0 0 24px #0a5cff88";
document.body.appendChild(panel);

let selected = -1;
addEventListener("resize", () => placePanel());

function placePanel() {
  const bottom = viewW() < viewH();
  Object.assign(panel.style, {
    boxSizing: "border-box",
    left: bottom ? "0" : "auto",
    right: bottom ? "0" : "12px",
    top: bottom ? "auto" : "12px",
    bottom: bottom ? "0" : "12px",
    width: bottom ? "auto" : "min(340px, 42%)",
    maxHeight: bottom ? "48%" : "none",
  });
}

function closeSection() {
  selected = -1;
  panel.style.display = "none";
}
addEventListener("keydown", (e) => e.key === "Escape" && closeSection());

function openSection(i) {
  selected = i;
  tip.style.display = "none";
  placePanel();
  const [title, topics] = sections[i];
  panel.innerHTML =
    `<button style="float:right;background:none;border:0;color:#fff;font-size:24px">×</button>
     <h2 style="font-size:17px;margin:4px 40px 12px 0">${title}</h2>` +
    topics.map(([name, text]) =>
      `<details style="border-top:1px solid #1c4d80;padding:8px 0"><summary>${name}</summary><p style="margin:6px 0 0;color:#8fc4ff">${text}</p></details>`
    ).join("");
  panel.querySelector("button").onclick = closeSection;
  panel.style.display = "block";
  panel.scrollTop = 0;
}

renderer.domElement.addEventListener("click", (e) => {
  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(meshes, false)[0];
  if (hit) openSection(meshes.indexOf(hit.object));
  else closeSection();
  if (e.pointerType !== "mouse") pointer.set(-10, -10);
});

// платформы: волны и столб света при активации
const parts = groups.map((g, i) => {
  const materials = new Set();
  g.traverse((o) => o.material && materials.add(o.material));
  materials.delete(g.userData.base.material);
  meshes[i].userData.pulses?.forEach((p) => materials.delete(p.material));
  const list = [...materials].map((m) => {
    m.transparent = true;
    return [m, m.opacity];
  });
  const waves = [0, 0.5].map((offset) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 0.95, 64),
      new THREE.MeshBasicMaterial(additive({ color: defs[i].color, side: THREE.DoubleSide }))
    );
    ring.rotation.x = g.userData.base.rotation.x;
    ring.position.y = -1.6;
    ring.userData.offset = offset;
    g.add(ring);
    return ring;
  });
  const column = glow(defs[i].color, 1, 0);
  column.scale.set(2, 4, 1);
  column.position.set(0, -0.4, -0.8);
  g.add(column);
  const label = g.children.find((o) => o.isCSS2DObject).element;
  return { list, waves, column, label, power: 0, dim: 1 };
});

// координатная сетка на полу
const floorGrid = new THREE.GridHelper(40, 40, 0x2a8cff, 0x2a8cff);
floorGrid.material.transparent = true;
floorGrid.material.opacity = 0.16;
floorGrid.material.depthWrite = false;
floorGrid.scale.z = 0.35;
scene.add(floorGrid);

// огни транспорта за окнами
const traffic = Array.from({ length: 14 }, (_, n) => {
  const light = glow(n % 3 ? 0x4fc3ff : 0xc060ff, 1, 0.7);
  light.scale.set(0.7, 0.07, 1);
  scene.add(light);
  return light;
});

// короткая подсказка при наведении
const tip = document.createElement("div");
tip.translate = false;
tip.style.cssText =
  "position:fixed;display:none;pointer-events:none;z-index:3;max-width:220px;padding:8px 10px;border:1px solid #2aa8ff;border-radius:8px;background:rgba(4,10,30,.9);color:#cfe8ff;font:13px/1.4 sans-serif";
document.body.appendChild(tip);
const hints = [
  "Мозг, память, сознание",
  "Обучение машин и AI-агенты",
  "Механика, сенсоры, управление",
  "Интеграция человека и техники",
];
renderer.domElement.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(meshes, false)[0];
  const i = hit ? meshes.indexOf(hit.object) : -1;
  if (i < 0 || selected >= 0) return void (tip.style.display = "none");
  tip.innerHTML = `<b>${sections[i][0].split(":")[0]}</b><br>${hints[i]}`;
  tip.style.display = "block";
  tip.style.left = Math.min(e.clientX + 14, viewW() - 240) + "px";
  tip.style.top = e.clientY + 14 + "px";
});

const eye = new THREE.Vector3(0, 0, camera.userData.z);
const aim = new THREE.Vector3();

function animateStage(t, hovered) {
  parts.forEach((p, i) => {
    const goal = selected === i ? 1 : meshes[i] === hovered ? 0.5 : 0;
    p.power += (goal - p.power) * 0.08;
    p.dim += ((selected < 0 || selected === i ? 1 : 0.2) - p.dim) * 0.08;
    p.list.forEach(([m, opacity]) => (m.opacity = opacity * p.dim));
    p.label.style.opacity = p.dim;
    groups[i].userData.base.material.opacity *= p.dim;
    meshes[i].userData.pulses?.forEach((s) => (s.material.opacity *= p.dim));
    p.waves.forEach((ring) => {
      const phase = (t * 0.7 + ring.userData.offset) % 1;
      ring.scale.setScalar(1 + phase * 0.8);
      ring.material.opacity = (1 - phase) * p.power;
    });
    p.column.material.opacity = 0.35 * p.power;
  });

  traffic.forEach((light, n) => {
    const k = (t * (0.02 + (n % 4) * 0.008) + n * 0.173) % 1;
    const half = (camera.userData.z + 8) * 0.6 * camera.aspect;
    light.position.set((n % 2 ? k : 1 - k) * half * 2 - half, ((n * 7) % 11) * 0.45 - 1.5, -8);
  });
  floorGrid.position.set(0, -camera.userData.z * 0.62, -4);

  // камера: общий вид или приближение к выбранной фигуре
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const goalEye = new THREE.Vector3(look.x * 0.6, look.y * 0.35, camera.userData.z);
  const goalAim = new THREE.Vector3();
  if (selected >= 0) {
    const g = groups[selected];
    const portrait = camera.aspect < 1;
    const share = portrait ? 0 : panel.offsetWidth / viewW(); // часть экрана под панелью
    const d = portrait
      ? Math.max(4.8 / tan, 1.8 / (tan * camera.aspect))
      : Math.max(3 / tan, 1.8 / (tan * camera.aspect * (1 - share)));
    const x = g.position.x + d * tan * camera.aspect * share;
    const y = g.userData.baseY - 0.5 - (portrait ? d * tan * 0.5 : 0);
    goalAim.set(x, y, 0);
    goalEye.set(x + look.x * 0.2, y + look.y * 0.1, d);
  }
  eye.lerp(goalEye, 0.06);
  aim.lerp(goalAim, 0.06);
  camera.position.copy(eye);
  camera.lookAt(aim);
}

function animate() {
  const t = performance.now() / 1000;

  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(meshes, false)[0];
  const hovered = hit ? hit.object : null;
  document.body.style.cursor = hovered ? "pointer" : "default";

  meshes.forEach((m, i) => {
    const isHover = m === hovered;
    const spin = m.userData.spin || 0;

    if (i < 2) m.rotation.x += 0.004;
    if (i === 2) {
      // тор покачивается лицом к зрителю, шестерня крутится
      m.rotation.y = Math.sin(t * 0.6) * 0.6;
      m.rotation.z += 0.003 + spin;
      m.userData.gear.rotation.z -= 0.015 + spin;
    } else {
      m.rotation.y += 0.008 + spin + (isHover ? 0.02 : 0);
    }
    m.userData.pulses?.forEach((shell, k) => {
      const phase = (t * 0.4 + k / 3) % 1;
      shell.scale.setScalar(0.15 + phase * 0.8);
      shell.material.opacity = 1 - phase;
    });
    m.userData.spin = spin * 0.95;

    const s = m.scale.x + ((isHover ? 1.25 : 1) - m.scale.x) * 0.1;
    m.scale.setScalar(s);

    m.material.emissiveIntensity +=
      (defs[i].light + (isHover ? 0.06 : 0) - m.material.emissiveIntensity) * 0.1;

    // движется вся группа, поэтому подпись идёт вместе с фигурой
    groups[i].position.y = groups[i].userData.baseY + Math.sin(t + i) * 0.2;
  });

  // частицы поднимаются вверх
  for (let n = 0; n < dustCount; n++) {
    let y = dustPos[n * 3 + 1] + 0.004 + (n % 5) * 0.001;
    dustPos[n * 3 + 1] = y > 7 ? -7 : y;
  }
  dustGeo.attributes.position.needsUpdate = true;

  groups.forEach((g, i) => {
    g.userData.base.rotation.z = t * (i % 2 ? -0.7 : 0.7);
    g.userData.base.material.opacity = 0.55 + Math.sin(t * 2 + i) * 0.3;
  });

  // камера слегка следует за мышью или пальцем, фон «дышит»
  const active = pointer.x > -5;
  look.x += ((active ? pointer.x : Math.sin(t * 0.3) * 0.5) - look.x) * 0.03;
  look.y += ((active ? pointer.y : Math.cos(t * 0.23) * 0.3) - look.y) * 0.03;
  animateStage(t, hovered);
  if (bg.image) {
    bg.offset.x = (1 - bg.repeat.x) / 2 + look.x * 0.012;
    bg.offset.y = (1 - bg.repeat.y) / 2 + look.y * 0.008;
  }

  animateLayers(t);
  composer.render();
  labelRenderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();


