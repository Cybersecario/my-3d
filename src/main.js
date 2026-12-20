import * as THREE from "three"; import { CSS2DRenderer, CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";

document.body.style.margin = "0";
document.body.style.overflow = "hidden";

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070d);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.domElement.style.display = "block";
document.body.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.top = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
document.body.appendChild(labelRenderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(5, 5, 5);
scene.add(sun);

const defs = [
  { geo: new THREE.SphereGeometry(1, 32, 32), color: 0x4fc3f7 },
  { geo: new THREE.IcosahedronGeometry(1.2), color: 0x00e5cc },
  {geo: new THREE.TorusGeometry(0.9, 0.35, 24, 64), color: 0xffb300 },
  {geo: new THREE.OctahedronGeometry(1.3), color: 0xb388ff },
];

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
  mesh.position.x = (i - 1.5) * 3.2;
  scene.add(mesh);
  return mesh;
});

const names = ['NEURO-\nSCIENCE', 'ARTIFICIAL\nINTELLIGENCE', 'ROBOTICS', 'HUMAN 2.0'];
meshes.forEach((m, i) => {
  const div = document.createElement('div');
  div.textContent = names[i];
  div.style.cssText =
    'color:#cfe8ff;font:600 13px sans-serif;letter-spacing:2px;white-space:pre;text-align:center;line-height:1.4;text-shadow:0 0 8px #4fc3f7';
  const label = new CSS2DObject(div);
  label.position.set(m.position.x, -2.3, 0);
  scene.add(label);
});

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.position.z = camera.aspect < 1 ? 16 : 9;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  labelRenderer.setSize(innerWidth, innerHeight);
}
resize();
addEventListener("resize", resize);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-10, -10);

function updatePointer(e) {
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / innerHeight) * 2 + 1;
}

addEventListener('pointermove', updatePointer);

addEventListener('pointerdown', (e) => {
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
  document.body.style.cursor = hovered ? 'pointer' : 'default';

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

    m.position.y = Math.sin(t + i) * 0.25;
  });

  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();