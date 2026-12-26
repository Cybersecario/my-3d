import * as THREE from "three";
import { CSS2DRenderer, CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";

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

scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(5, 5, 5);
scene.add(sun);

const defs = [
  { geo: new THREE.SphereGeometry(1, 32, 32), color: 0x4fc3f7, name: "НЕЙРО-\nНАУКА" },
  { geo: new THREE.IcosahedronGeometry(1.2), color: 0x00e5cc, name: "ИСКУССТВЕННЫЙ\nИНТЕЛЛЕКТ" },
  { geo: new THREE.TorusGeometry(0.9, 0.35, 24, 64), color: 0xffb300, name: "РОБОТОТЕХНИКА" },
  { geo: new THREE.OctahedronGeometry(1.3), color: 0xb388ff, name: "ЧЕЛОВЕК 2.0" },
];

const groups = []; // группа = фигура + подпись
const meshes = defs.map((d, i) => {
  const mesh = new THREE.Mesh(
    d.geo,
    new THREE.MeshStandardMaterial({
      color: d.color,
      metalness: 0.6,
      roughness: 0.3,
      flatShading: i === 1 || i === 3,
    })
  );

  const div = document.createElement("div");
  div.textContent = d.name;
  div.translate = false;
  div.style.cssText =
    "color:#cfe8ff;font:600 13px sans-serif;letter-spacing:1px;white-space:pre;text-align:center;line-height:1.4;text-shadow:0 0 8px #4fc3f7";
  const label = new CSS2DObject(div);
  label.position.set(0, -2, 0); // под своей фигурой

  const group = new THREE.Group();
  group.add(mesh, label);
  group.userData.baseY = 0;
  scene.add(group);
  groups.push(group);
  return mesh;
});

function resize() {
  const grid = viewW() < viewH(); // вертикальный экран

  groups.forEach((g, i) => {
    g.position.x = grid ? (i % 2 ? 1.7 : -1.7) : (i - 1.5) * 3.2;
    g.userData.baseY = grid ? (i < 2 ? 2.4 : -1.8) : 0.3;
  });

  camera.aspect = viewW() / viewH();
  const halfW = grid ? 3.4 : 6.6;
  const halfH = grid ? 4.6 : 2.8;
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.z = Math.max(halfH / tan, halfW / (tan * camera.aspect));
  camera.updateProjectionMatrix();

  renderer.setSize(viewW(), viewH());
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
  updatePointer(e);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(meshes)[0];
  if (hit) hit.object.userData.spin = 0.25;
});

function animate() {
  const t = performance.now() / 1000;

  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(meshes)[0];
  const hovered = hit ? hit.object : null;
  document.body.style.cursor = hovered ? "pointer" : "default";

  meshes.forEach((m, i) => {
    const isHover = m === hovered;
    const spin = m.userData.spin || 0;

    m.rotation.x += 0.004;
    m.rotation.y += 0.008 + spin + (isHover ? 0.02 : 0);
    m.userData.spin = spin * 0.95;

    const s = m.scale.x + ((isHover ? 1.25 : 1) - m.scale.x) * 0.1;
    m.scale.setScalar(s);

    m.material.emissive.set(defs[i].color);
    m.material.emissiveIntensity +=
      ((isHover ? 0.5 : 0) - m.material.emissiveIntensity) * 0.1;

    // движется вся группа, поэтому подпись идёт вместе с фигурой
    groups[i].position.y = groups[i].userData.baseY + Math.sin(t + i) * 0.2;
  });

  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();
