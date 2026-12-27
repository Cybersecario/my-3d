import * as THREE from "three";

// место и размер стола: меняй эти числа, чтобы подогнать под сцену
const TABLE_Z = -10;      // меньше число = дальше в глубину
const TABLE_SCALE = 1.3;   // 1.2 = крупнее, 0.8 = мельче

export function createLab(scene) {
  scene.background = new THREE.Color(0x03050b);
  scene.fog = new THREE.FogExp2(0x040a18, 0.018);

  const accent = new THREE.Color(0x2a8cff);
  const goal = accent.clone();
  const neon = new THREE.MeshBasicMaterial({ color: accent });
  const steel = new THREE.MeshStandardMaterial({ color: 0x14233f, metalness: 0.8, roughness: 0.45 });

  const R = 18;                         // радиус зала
  const H = 12;                         // высота зала
  const SPAN = THREE.MathUtils.degToRad(220);

  // весь зал стоит на полу и двигается вместе с ним
  const hall = new THREE.Group();
  scene.add(hall);
  const add = (geo, mat, x, y, z, parent = hall) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const flat = (mesh) => { mesh.rotation.x = -Math.PI / 2; return mesh; };

  // пол с круговой разметкой
  flat(add(new THREE.CircleGeometry(40, 96),
    new THREE.MeshStandardMaterial({ color: 0x060c19, metalness: 0.9, roughness: 0.3 }), 0, 0, 0));
  [4, 7.5, 11, 15].forEach((r) =>
    flat(add(new THREE.RingGeometry(r, r + 0.04, 128), neon, 0, 0.02, 0)));

  // окна с огнями города
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d");
  g.fillStyle = "#040a1c";
  g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 18) {
    const top = 90 + Math.random() * 110;
    g.fillStyle = "#0a1734";
    g.fillRect(x, top, 15, 256 - top);
    for (let y = top + 5; y < 252; y += 8) {
      if (Math.random() > 0.65) {
        g.fillStyle = Math.random() > 0.8 ? "#b060ff" : "#3fa8ff";
        g.fillRect(x + 3 + Math.floor(Math.random() * 2) * 6, y, 3, 3);
      }
    }
  }
  const city = new THREE.CanvasTexture(cv);
  city.colorSpace = THREE.SRGBColorSpace;
  city.wrapS = THREE.RepeatWrapping;
  city.repeat.x = 7;
  add(new THREE.CylinderGeometry(R + 0.4, R + 0.4, H, 96, 1, true, Math.PI - SPAN / 2, SPAN),
    new THREE.MeshBasicMaterial({ map: city, side: THREE.BackSide, fog: false }), 0, H / 2, 0);

  // колонны от пола до потолка, между ними окна
  const column = new THREE.BoxGeometry(0.45, H, 0.45);
  const line = new THREE.BoxGeometry(0.06, H, 0.06);
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI - SPAN / 2 + (i / 10) * SPAN;
    add(column, steel, Math.sin(a) * R, H / 2, Math.cos(a) * R);
    add(line, neon, Math.sin(a) * (R - 0.3), H / 2, Math.cos(a) * (R - 0.3));
  }

  // потолочные дуги лежат на колоннах
  [[H, 0.35, steel], [H - 0.45, 0.05, neon], [0.3, 0.06, neon]].forEach(([y, tube, mat]) => {
    const arc = add(new THREE.TorusGeometry(R - 0.2, tube, 8, 128, SPAN), mat, 0, y, 0);
    arc.rotation.set(Math.PI / 2, 0, 1.5 * Math.PI - SPAN / 2);
  });

  // ---------- голографический стол ----------
  const table = new THREE.Group();
  table.position.set(0, 0, TABLE_Z);
  table.scale.setScalar(TABLE_SCALE);
  hall.add(table);

  const white = new THREE.MeshStandardMaterial({
    color: 0xc9d6ea, metalness: 0.3, roughness: 0.35, emissive: 0x16243d,
  });
  const glow = (opacity, extra = {}) => new THREE.MeshBasicMaterial({
    color: accent, transparent: true, opacity, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...extra,
  });
  const diskMat = glow(0.55);
  const beamMat = glow(0.07);
  const bodyMat = glow(0.22);
  const wireMat = glow(0.35, { wireframe: true });

  // тумба, светящиеся пояса и круг на полу
  add(new THREE.CylinderGeometry(2.5, 2.7, 1, 64), white, 0, 0.5, 0, table);
  [0.3, 1].forEach((y) => {
    const r = y === 1 ? 2.5 : 2.66;
    flat(add(new THREE.TorusGeometry(r, 0.05, 8, 96), neon, 0, y, 0, table));
  });
  flat(add(new THREE.RingGeometry(3.2, 3.3, 96), neon, 0, 0.04, 0, table));
  flat(add(new THREE.CircleGeometry(2, 64), diskMat, 0, 1.02, 0, table));
  flat(add(new THREE.RingGeometry(1.4, 1.48, 64), neon, 0, 1.03, 0, table));

  // столб света
  add(new THREE.CylinderGeometry(1.7, 1.9, 4.6, 48, 1, true), beamMat, 0, 3.3, 0, table);

  // человек-голограмма из простых форм
  const human = new THREE.Group();
  human.position.y = 1.15;
  table.add(human);
  const part = (geo, x, y, tilt = 0) => {
    [bodyMat, wireMat].forEach((mat) => {
      add(geo, mat, x, y, 0, human).rotation.z = tilt;
    });
  };
  part(new THREE.SphereGeometry(0.3, 16, 12), 0, 3.8);                  // голова
  part(new THREE.CylinderGeometry(0.11, 0.13, 0.25, 8), 0, 3.42);       // шея
  part(new THREE.CylinderGeometry(0.55, 0.32, 1.15, 14, 5), 0, 2.75);   // грудь
  part(new THREE.CylinderGeometry(0.32, 0.4, 0.45, 14, 2), 0, 1.98);    // таз
  [-1, 1].forEach((s) => {
    part(new THREE.CapsuleGeometry(0.13, 0.7, 4, 10), s * 0.68, 2.75, s * 0.12);  // плечо
    part(new THREE.CapsuleGeometry(0.1, 0.7, 4, 10), s * 0.82, 1.9, s * 0.1);     // предплечье
    part(new THREE.CapsuleGeometry(0.18, 0.7, 4, 10), s * 0.23, 1.3, s * 0.03);   // бедро
    part(new THREE.CapsuleGeometry(0.13, 0.65, 4, 10), s * 0.27, 0.45, s * 0.02); // голень
  });

  // сканирующее кольцо ходит вверх-вниз
  const scan = flat(add(new THREE.TorusGeometry(1.25, 0.025, 8, 64), neon, 0, 2, 0, table));

  // частицы внутри луча
  const points = [];
  for (let i = 0; i < 180; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.6 + Math.random() * 1.1;
    points.push(Math.cos(a) * r, 1.1 + Math.random() * 4.4, Math.sin(a) * r);
  }
  const dustMat = new THREE.PointsMaterial({
    color: accent, size: 0.06, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3)),
    dustMat);
  table.add(dust);

  // ---------- голографические экраны ----------
  const SCREEN_Y = 8.5;                                   // высота экранов
  const SCREEN_ANGLE = THREE.MathUtils.degToRad(33);      // разнос влево и вправо
  const SCREEN_W = THREE.MathUtils.degToRad(18);          // ширина (дугой)
  const SCREEN_H = 4.2;                                   // высота самого экрана

  // рисуем белым, а цвет берём из акцента лаборатории
  const drawScreen = (kind) => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 384;
    const x = c.getContext("2d");
    x.strokeStyle = x.fillStyle = "#ffffff";
    const stroke = (alpha, width, points) => {
      x.globalAlpha = alpha;
      x.lineWidth = width;
      x.beginPath();
      points.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
      x.stroke();
    };
    const rect = (alpha, px, py, w, h) => {
      x.globalAlpha = alpha;
      x.fillRect(px, py, w, h);
    };

    // фон, сетка и рамка со срезанными углами
    rect(0.1, 8, 8, 496, 368);
    for (let px = 32; px < 500; px += 32) stroke(0.1, 1, [[px, 8], [px, 376]]);
    for (let py = 32; py < 370; py += 32) stroke(0.1, 1, [[8, py], [504, py]]);
    stroke(1, 6, [[36, 8], [476, 8], [504, 36], [504, 348], [476, 376], [36, 376], [8, 348], [8, 36], [36, 8]]);

    // боковые панели с "данными"
    [30, 392].forEach((px) => {
      for (let i = 0; i < 6; i++) rect(0.7, px, 40 + i * 14, 40 + Math.random() * 50, 5);
      for (let i = 0; i < 8; i++) {
        const h = 10 + Math.random() * 55;
        rect(0.6, px + i * 11, 340 - h, 7, h);
      }
    });

    if (kind === "network") {
      const nodes = Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const r = i % 3 ? 120 : 60;
        return [256 + Math.cos(a) * r, 192 + Math.sin(a) * r];
      });
      nodes.forEach((p, i) => nodes.slice(i + 1).forEach((q, j) => {
        if ((i + j) % 3 !== 0) stroke(0.35, 1.5, [p, q]);
      }));
      nodes.forEach(([px, py]) => {
        x.globalAlpha = 1;
        x.beginPath();
        x.arc(px, py, 7, 0, Math.PI * 2);
        x.fill();
      });
    } else {
      // двойная волна
      const wave = (sign) => Array.from({ length: 61 }, (_, i) =>
        [136 + i * 4, 192 + sign * Math.sin(i / 8) * 90 * Math.sin((i / 60) * Math.PI)]);
      const a = wave(1), b = wave(-1);
      stroke(1, 4, a);
      stroke(1, 4, b);
      for (let i = 2; i < 60; i += 3) stroke(0.5, 2, [a[i], b[i]]);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1;          // чтобы изнутри зала не было зеркально
    return tex;
  };

  const screenMats = [["network", -1], ["wave", 1]].map(([kind, side]) => {
    const mat = glow(0.85, { map: drawScreen(kind), side: THREE.BackSide, fog: false });
    const start = Math.PI + side * SCREEN_ANGLE - SCREEN_W / 2;
    add(new THREE.CylinderGeometry(R - 0.8, R - 0.8, SCREEN_H, 32, 1, true, start, SCREEN_W),
      mat, 0, SCREEN_Y, 0);
    return mat;
  });

  // импульсы данных бегут по кругам на полу
  const dot = new THREE.SphereGeometry(0.09, 8, 8);
  const pulses = Array.from({ length: 12 }, () => add(dot, neon, 0, 0.08, 0));

  return {
    setAccent(hex) { goal.set(hex); },
    setFloor(y) { hall.position.y = y; },
    update(t) {
      accent.lerp(goal, 0.05);
      [neon, diskMat, beamMat, bodyMat, wireMat, dustMat, ...screenMats].forEach((m) => m.color.copy(accent));
      screenMats.forEach((m, i) => { m.opacity = 0.8 + Math.sin(t * 2 + i * 3) * 0.08; });
      city.offset.x = t * 0.002;
      human.rotation.y = Math.sin(t * 0.4) * 0.6;
      dust.rotation.y = t * 0.15;
      scan.position.y = 3.1 + Math.sin(t * 0.9) * 1.9;
      pulses.forEach((p, n) => {
        const r = [4, 7.5, 11, 15][n % 4];
        const a = t * (n % 2 ? 0.35 : -0.25) + n * 1.7;
        p.position.set(Math.cos(a) * r, 0.08, Math.sin(a) * r);
      });
    },
  };
}