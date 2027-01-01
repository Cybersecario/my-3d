import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const L1 = 1.15, L2 = 1.05, TOOL = 0.45, SHOULDER = -1.05;
const rad = THREE.MathUtils.degToRad;
const SIZE = 1.3; // размер роборуки: 1 = прежний

export function createRobot({ parent, torus, panel, camera }) {
  const root = new THREE.Group();
  root.visible = false;
  parent.add(root);

  const fill = new THREE.MeshBasicMaterial({ color: 0x2a9cff, transparent: true, opacity: 0.16,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const line = new THREE.LineBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.7 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xbfefff });

  // деталь-голограмма: полупрозрачное тело и светящийся каркас
  const holo = (geo, to, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, fill);
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 10), line));
    m.position.set(x, y, z);
    to.add(m);
    return m;
  };
  const joint = (to, y, r) => {
    const g = new THREE.Group();
    g.position.y = y;
    to.add(g);
    holo(new THREE.CylinderGeometry(r, r, 0.36, 20), g).rotation.x = Math.PI / 2;
    [-0.2, 0.2].forEach((z) => {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), lamp);
      d.position.z = z;
      g.add(d);
    });
    return g;
  };

  const oldBase = holo(new THREE.CylinderGeometry(0.62, 0.72, 0.18, 32), root, 0, -1.5);
  let yaw = new THREE.Group();
  root.add(yaw);
  holo(new THREE.CylinderGeometry(0.34, 0.42, 0.25, 24), yaw, 0, -1.28);
  let shoulder = joint(yaw, SHOULDER, 0.26);
  holo(new THREE.CylinderGeometry(0.14, 0.2, L1, 12, 5), shoulder, 0, L1 / 2);
  let elbow = joint(shoulder, L1, 0.2);
  holo(new THREE.CylinderGeometry(0.1, 0.15, L2, 12, 5), elbow, 0, L2 / 2);
  let wrist = joint(elbow, L2, 0.14);
  holo(new THREE.BoxGeometry(0.34, 0.14, 0.22), wrist, 0, 0.16);
  let fingers = [-1, 1].map((s) => holo(new THREE.BoxGeometry(0.06, 0.28, 0.14), wrist, s * 0.14, 0.36));
  const tip = new THREE.Object3D();
  tip.position.y = TOOL;
  wrist.add(tip);

  // луч сканера
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.4, 1, 24, 1, true).translate(0, -0.5, 0).rotateX(Math.PI),
    fill.clone());
  beam.material.side = THREE.DoubleSide;
  beam.position.y = TOOL;
  wrist.add(beam);

  // груз для режима захвата
  const cube = holo(new THREE.BoxGeometry(0.22, 0.22, 0.22), root);
  cube.material = lamp;

  // модель из Blender заменяет простую; если robot.glb нет, остаётся простая
  new GLTFLoader().load("/robot.glb", ({ scene }) => {
    const meshes = [];
    scene.traverse((o) => o.isMesh && meshes.push(o));
    const body = new THREE.MeshStandardMaterial({ color: 0x1b4f8f, emissive: 0x0a3a78,
      metalness: 0.6, roughness: 0.35, transparent: true, opacity: 0.93 });
    const bright = new THREE.LineBasicMaterial({ color: 0xbff0ff });
    meshes.forEach((m) => {
      m.material = body;
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 12), bright));
    });
    const get = (name) => scene.getObjectByName(name);
    root.remove(oldBase, yaw);
    yaw = get("r_yaw");
    shoulder = get("r_shoulder");
    elbow = get("r_elbow");
    wrist = get("r_wrist");
    fingers = [get("r_finger_l"), get("r_finger_r")];
    root.add(get("r_base"), yaw);
    wrist.add(tip, beam);

    // светящиеся точки на суставах
    [[shoulder, 0.27], [elbow, 0.21], [wrist, 0.14]].forEach(([joint, r]) => {
      [-0.27, 0.27].forEach((z) => {
        for (let i = 0; i < 6; i++) {
          const d = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), lamp);
          d.position.set(Math.cos((i * Math.PI) / 3) * r * 0.82, Math.sin((i * Math.PI) / 3) * r * 0.82, z);
          joint.add(d);
        }
      });
    });
  }, undefined, (error) => console.warn("robot.glb не загружен", error));

  // два экрана с живой телеметрией
  const screens = [-1, 1].map((s) => {
    const c = document.createElement("canvas");
    c.width = 384;
    c.height = 256;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.position.set((s * 2.5) / SIZE, 0.1, -0.3);
    mesh.scale.setScalar(1 / SIZE);
    mesh.rotation.y = -s * 0.4;
    root.add(mesh);
    return { x: c.getContext("2d"), tex, mesh };
  });
  const history = [];

  const names = [["yaw", "Поворот", -180, 180], ["shoulder", "Плечо", -90, 90],
    ["elbow", "Локоть", -150, 150], ["wrist", "Кисть", -120, 120], ["grip", "Захват", 0, 100]];
  const manual = { yaw: -30, shoulder: 30, elbow: 70, wrist: 30, grip: 60 };
  const now = { yaw: 0, shoulder: 0, elbow: 0, wrist: 0, grip: 60 };
  let mode = "scan", power = 0, wasActive = false, start = 0, last = 0, clock = 0;

  // углы суставов, чтобы захват оказался в точке (вылет r, высота y)
  const reach = (yawDeg, r, y, grip) => {
    const dy = y + TOOL - SHOULDER;
    const D = Math.min(Math.hypot(r, dy), L1 + L2 - 0.01);
    const a = Math.acos((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D));
    const b = Math.acos((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2));
    const s = THREE.MathUtils.radToDeg(Math.atan2(r, dy) - a);
    const e = 180 - THREE.MathUtils.radToDeg(b);
    return { yaw: yawDeg, shoulder: s, elbow: e, wrist: 180 - s - e, grip };
  };

  const spot = (yawDeg) => new THREE.Vector3(Math.cos(rad(yawDeg)) * 1.2, -1.3, -Math.sin(rad(yawDeg)) * 1.2);

  function grab(t) {
    const n = Math.floor(t / 8), p = t % 8;
    const from = n % 2 ? -180 : 0, to = n % 2 ? 0 : -180;
    const keys = [[0, from, -0.4, 80], [1.2, from, -1.3, 80], [1.8, from, -1.3, 20], [3, from, -0.2, 20],
      [5, to, -0.2, 20], [6.2, to, -1.3, 20], [6.8, to, -1.3, 80], [8, to, -0.4, 80]];
    const i = keys.findIndex((k) => p < k[0]);
    const A = keys[i - 1], B = keys[i];
    const k = THREE.MathUtils.smoothstep(p, A[0], B[0]);
    const mix = (j) => A[j] + (B[j] - A[j]) * k;
    if (p > 1.8 && p < 6.8) root.worldToLocal(tip.getWorldPosition(cube.position));
    else cube.position.copy(spot(p <= 1.8 ? from : to));
    return reach(mix(1), 1.2, mix(2), mix(3));
  }

  function mount() {
    const back = panel.querySelector("button");
    back.textContent = "← Назад";
    back.style.cssText = "float:right;background:none;border:1px solid #2aa8ff;border-radius:8px;color:#fff;padding:4px 10px;cursor:pointer";
    const box = document.createElement("div");
    box.style.cssText = "clear:both;margin-bottom:12px";
    const sliders = document.createElement("div");
    names.forEach(([key, label, min, max]) => {
      const row = document.createElement("label");
      row.style.cssText = "display:flex;gap:8px;align-items:center";
      row.innerHTML = `<span style="width:70px">${label}</span><input type="range" min="${min}" max="${max}" value="${manual[key]}" style="flex:1">`;
      row.querySelector("input").oninput = (e) => (manual[key] = +e.target.value);
      sliders.appendChild(row);
    });
    const buttons = [["scan", "Сканирование"], ["grab", "Захват объекта"], ["manual", "Вручную"]].map(([id, text]) => {
      const b = document.createElement("button");
      b.textContent = text;
      b.style.cssText = "margin:0 6px 6px 0;padding:6px 10px;border:1px solid #2aa8ff;border-radius:8px;color:#fff;cursor:pointer";
      b.onclick = () => pick(id);
      box.appendChild(b);
      return [id, b];
    });
    const pick = (id) => {
      mode = id;
      start = clock;
      sliders.style.display = id === "manual" ? "block" : "none";
      buttons.forEach(([key, b]) => (b.style.background = key === id ? "#1466c8" : "transparent"));
    };
    box.appendChild(sliders);
    panel.querySelector("h2").after(box);
    pick("scan");
  }

  function draw() {
    screens.forEach(({ x, tex }, i) => {
      x.clearRect(0, 0, 384, 256);
      x.fillStyle = "rgba(10,60,130,.45)";
      x.fillRect(0, 0, 384, 256);
      x.strokeStyle = "#55d0ff";
      x.lineWidth = 4;
      x.strokeRect(2, 2, 380, 252);
      x.fillStyle = "#cfe8ff";
      x.font = "22px sans-serif";
      x.fillText(i ? "Углы суставов" : "Движение плеча и локтя", 18, 34);
      if (i) {
        names.slice(0, 4).forEach(([key, label], n) => {
          x.fillStyle = "#cfe8ff";
          x.fillText(`${label} ${Math.round(now[key])}°`, 18, 78 + n * 48);
          x.fillStyle = "#3fb4ff";
          x.fillRect(200, 62 + n * 48, Math.min(Math.abs(now[key]), 180), 18);
        });
      } else {
        ["#55d0ff", "#c08cff"].forEach((color, j) => {
          x.strokeStyle = color;
          x.beginPath();
          history.forEach((h, n) => x.lineTo(18 + n * 5.8, 145 - h[j] * 0.6));
          x.stroke();
        });
      }
      tex.needsUpdate = true;
    });
  }

  return {
    update(t, active) {
      clock = t;
      if (active && !wasActive) mount();
      wasActive = active;
      power += ((active ? 1 : 0) - power) * 0.06;
      root.visible = power > 0.02;
      torus.visible = power < 0.15;
      if (!root.visible) return;
      root.scale.setScalar(power * SIZE);
      root.position.y = 1.5 * (SIZE - 1) * power;   // основание остаётся на месте

      const time = t - start;
      let goal = manual;
      if (mode === "scan") goal = { yaw: -90 + Math.sin(time * 0.6) * 75, shoulder: 25 + Math.sin(time) * 10,
        elbow: 75, wrist: 50 + Math.sin(time * 2) * 20, grip: 60 };
      if (mode === "grab") goal = grab(time);
      for (const key in now) now[key] += (goal[key] - now[key]) * 0.15;

      yaw.rotation.y = rad(now.yaw);
      shoulder.rotation.z = -rad(now.shoulder);
      elbow.rotation.z = -rad(now.elbow);
      wrist.rotation.z = -rad(now.wrist);
      fingers.forEach((f, i) => (f.position.x = (i ? 1 : -1) * (0.06 + now.grip * 0.0013)));
      beam.visible = mode === "scan";
      beam.material.opacity = 0.05 + Math.sin(t * 8) * 0.02;
      cube.visible = mode === "grab";

      screens.forEach((s) => (s.mesh.visible = camera.aspect >= 1));
      if (t - last > 0.1) {
        last = t;
        history.push([now.shoulder, now.elbow]);
        if (history.length > 60) history.shift();
        draw();
      }
    },
  };
}
