import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const ZONES = [
  ["Лобная доля", "Планирование, решения, произвольные движения.", 0x4fd8ff],
  ["Теменная доля", "Осязание и ориентация в пространстве.", 0xb07cff],
  ["Височная доля", "Слух, понимание речи, участие в памяти.", 0x5dffb0],
  ["Затылочная доля", "Обработка зрения.", 0xffb35c],
];
const zoneOf = (p) =>
  p.z < -0.6 ? 3 : p.y < -0.15 && Math.abs(p.x) > 0.35 ? 2 : p.z > 0.25 ? 0 : 1;

export function createBrain({ parent, sphere, panel, camera }) {
  const root = new THREE.Group();
  root.visible = false;
  parent.add(root);
  const model = new THREE.Group();
  root.add(model);

  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  let mode = "pulse", zone = 0, speed = 1, power = 0, wasActive = false, born = 0, clock = 0, last = 0;
  let surface, links = [], synapses, pulses, pulseData = [], failed = false;
  const base = [], zones = [];

  new GLTFLoader().load("/brain.glb", (gltf) => {
    let source;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => o.isMesh && !source && (source = o));
    const geo = source.geometry.clone().applyMatrix4(source.matrixWorld);
    geo.center();
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new THREE.Vector3());
    const k = 2.5 / Math.max(size.x, size.y, size.z);
    geo.scale(k, k, k);

    // продольная борозда между полушариями
    const pos = geo.attributes.position;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      if (p.y > 0) pos.setY(i, p.y * (1 - 0.3 * Math.exp(-((p.x / 0.1) ** 2))));
      p.fromBufferAttribute(pos, i);
      base.push(Math.min(1.4, Math.max(0.25, (p.length() - 0.75) * 2.2)));
      zones.push(zoneOf(p));
    }
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    model.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...add, vertexColors: true, opacity: 0.12 })));
    surface = new THREE.Points(geo, new THREE.PointsMaterial({ ...add, vertexColors: true, size: 0.022, opacity: 0.7 }));
    model.add(surface);

    // нейросеть внутри мозга
    const nodes = Array.from({ length: 150 }, () =>
      new THREE.Vector3().fromBufferAttribute(pos, Math.floor(Math.random() * pos.count))
        .multiplyScalar(0.55 + Math.random() * 0.4));
    nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => a.distanceTo(b) < 0.42 && links.push([a, b])));
    links.sort(() => Math.random() - 0.5);
    synapses = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(links.flat()),
      new THREE.LineBasicMaterial({ ...add, color: 0x4fb4ff, opacity: 0.3 }));
    pulses = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 60 }, () => new THREE.Vector3())),
      new THREE.PointsMaterial({ ...add, color: 0xffffff, size: 0.09 }));
    pulses.frustumCulled = false;
    pulseData = Array.from({ length: 60 }, () => ({ link: Math.floor(Math.random() * links.length), t: Math.random() }));
    model.add(synapses, pulses);
    paint();
  }, undefined, (error) => {
    failed = true;
    console.error("Не удалось загрузить /brain.glb", error);
  });

  function paint() {
    if (!surface) return;
    const colors = surface.geometry.attributes.color;
    const c = new THREE.Color();
    for (let i = 0; i < colors.count; i++) {
      const on = mode === "zones" && zones[i] === zone;
      c.set(on ? ZONES[zone][2] : 0x2f8cff).multiplyScalar(base[i] * (mode === "zones" && !on ? 0.25 : on ? 1.3 : 1));
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
  }

  // экран с модельной волной
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 256;
  const x = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  screen.position.set(-2.35, 0.4, -0.3);
  screen.rotation.y = 0.4;
  root.add(screen);

  function draw(t) {
    x.clearRect(0, 0, 384, 256);
    x.fillStyle = "rgba(10,60,130,.45)";
    x.fillRect(0, 0, 384, 256);
    x.strokeStyle = "#55d0ff";
    x.lineWidth = 3;
    x.strokeRect(2, 2, 380, 252);
    x.fillStyle = "#cfe8ff";
    x.font = "22px sans-serif";
    x.fillText("Волны (имитация)", 18, 34);
    [80, 140, 200].forEach((y, j) => {
      x.beginPath();
      for (let n = 0; n <= 348; n += 4)
        x.lineTo(18 + n, y + Math.sin(n * 0.05 * (j + 1) + t * 5 * speed) * 14 * Math.sin(n * 0.017 + t + j));
      x.stroke();
    });
    tex.needsUpdate = true;
  }

  function mount() {
    const back = panel.querySelector("button");
    back.textContent = "← Назад";
    back.style.cssText = "float:right;background:none;border:1px solid #2aa8ff;border-radius:8px;color:#fff;padding:4px 10px;cursor:pointer";
    const box = document.createElement("div");
    box.style.cssText = "clear:both;margin-bottom:12px";
    const extra = document.createElement("div");
    const button = (to, text, onClick) => {
      const b = document.createElement("button");
      b.textContent = text;
      b.style.cssText = "margin:0 6px 6px 0;padding:6px 10px;border:1px solid #2aa8ff;border-radius:8px;color:#fff;background:transparent;cursor:pointer";
      b.onclick = () => {
        [...to.querySelectorAll(":scope > button")].forEach((o) => (o.style.background = "transparent"));
        b.style.background = "#1466c8";
        onClick();
      };
      to.appendChild(b);
      return b;
    };
    const pick = (id) => {
      mode = id;
      born = clock;
      extra.innerHTML = "";
      if (failed) extra.textContent = "Модель brain.glb не загрузилась.";
      else if (id === "pulse") {
        extra.innerHTML = `Скорость импульсов <input type="range" min="0.2" max="3" step="0.1" value="${speed}" style="width:100%">`;
        extra.querySelector("input").oninput = (e) => (speed = +e.target.value);
      } else if (id === "plastic") {
        extra.textContent = "Упрощённая модель: новые связи постепенно появляются, как при обучении.";
      } else {
        const list = document.createElement("div");
        const text = document.createElement("p");
        ZONES.forEach(([name, info], i) => {
          const b = button(list, name, () => {
            zone = i;
            text.textContent = info;
            paint();
          });
          if (i === zone) b.click();
        });
        extra.append(list, text);
      }
      paint();
    };
    const first = button(box, "Импульсы", () => pick("pulse"));
    button(box, "Зоны мозга", () => pick("zones"));
    button(box, "Пластичность", () => pick("plastic"));
    box.appendChild(extra);
    panel.querySelector("h2").after(box);
    first.click();
  }

  return {
    update(t, active) {
      clock = t;
      if (active && !wasActive) mount();
      wasActive = active;
      power += ((active ? 1 : 0) - power) * 0.06;
      root.visible = power > 0.02;
      sphere.visible = power < 0.15;
      if (!root.visible) return;
      root.scale.setScalar(power);
      model.rotation.y = 1.2 + Math.sin(t * 0.3) * 0.9;
      screen.visible = camera.aspect >= 1;

      if (synapses) {
        const grown = mode === "plastic" ? ((t - born) % 12) / 10 : 1;
        const count = Math.max(1, Math.floor(links.length * Math.min(1, grown)));
        synapses.geometry.setDrawRange(0, count * 2);
        synapses.material.opacity = mode === "plastic" ? 0.6 : mode === "zones" ? 0.12 : 0.3;
        const pos = pulses.geometry.attributes.position;
        const p = new THREE.Vector3();
        pulseData.forEach((d, i) => {
          d.t += 0.02 * speed;
          if (d.t > 1 || d.link >= count) {
            d.t = 0;
            d.link = Math.floor(Math.random() * count);
          }
          p.lerpVectors(links[d.link][0], links[d.link][1], d.t);
          pos.setXYZ(i, p.x, p.y, p.z);
        });
        pos.needsUpdate = true;
        pulses.visible = mode !== "zones";
      }
      if (t - last > 0.08) {
        last = t;
        draw(t);
      }
    },
  };
}
