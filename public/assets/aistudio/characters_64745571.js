// লোডশেডিং - চরিত্র (low-poly)। একক: ১ = ১ মিটার
import * as THREE from 'three';

const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
function add(parent, geo, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  parent.add(m); return m;
}
const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10);
const ball = r => new THREE.SphereGeometry(r, 18, 14);
const tube = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 16);
const pivot = (p, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

function human(o) {
  const H = o.height, head = H * o.headRatio, leg = H * 0.45, torso = H - leg - head * 1.9;
  const root = new THREE.Group(), body = pivot(root, 0, 0), w = H * o.width;
  const parts = { body, legs: [], arms: [] };
  for (const s of [-1, 1]) {
    const l = pivot(body, s * w * 0.28, leg);
    add(l, cap(w * 0.2, leg - w * 0.4), o.pants, 0, -leg / 2);
    add(l, new THREE.BoxGeometry(w * 0.4, H * 0.04, w * 0.65), o.shoe, 0, -leg + H * 0.02, w * 0.12);
    parts.legs.push(l);
    const a = pivot(body, s * w * 0.66, leg + torso * 0.92);
    const al = torso * 1.05;
    add(a, cap(w * 0.13, al * 0.35), o.shirt, 0, -al * 0.22);
    add(a, cap(w * 0.11, al * 0.4), o.skin, 0, -al * 0.65);
    add(a, ball(w * 0.13), o.skin, 0, -al * 0.98);
    a.rotation.z = s * 0.08; parts.arms.push(a);
  }
  const t = add(body, tube(w * 0.45, w * 0.48, torso), o.shirt, 0, leg + torso / 2);
  t.scale.z = 0.65;
  if (o.dress) add(body, tube(w * 0.45, w * 0.85, H * 0.28), o.dress, 0, leg - H * 0.04);
  add(body, tube(w * 0.14, w * 0.14, head * 0.4), o.skin, 0, leg + torso + head * 0.1);
  const hd = pivot(body, 0, leg + torso + head * 0.95);
  parts.head = hd;
  add(hd, ball(head), o.skin);
  const hair = add(hd, new THREE.SphereGeometry(head * 1.07, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), o.hair, 0, head * 0.06, -head * 0.04);
  hair.rotation.x = -0.35;
  for (const s of [-1, 1]) {
    add(hd, ball(head * (o.eye || 0.09)), 0x16100c, s * head * 0.34, 0, head * 0.93);
    add(hd, ball(head * 0.16), o.skin, s * head * 0.98, -head * 0.05, 0);
  }
  add(hd, ball(head * 0.1), o.skin, 0, -head * 0.18, head * 0.99);
  add(hd, new THREE.BoxGeometry(head * 0.34, head * 0.06, head * 0.06), 0x7a3b35, 0, -head * 0.45, head * 0.86);
  root.userData = { parts, height: H, head };
  return root;
}

export function createBrother() {
  const c = human({ height: 1.72, headRatio: 0.075, width: 0.23, skin: 0xb97a50, hair: 0x14100d, shirt: 0x2f6f8f, pants: 0x2b3142, shoe: 0x3a2a20 });
  const hand = c.userData.parts.arms[0];
  const torch = pivot(hand, 0, -0.63, 0.06);
  add(torch, tube(0.03, 0.025, 0.16), 0x333333).rotation.x = Math.PI / 2;
  const light = new THREE.SpotLight(0xffe2a8, 15, 12, Math.PI / 7, 0.6, 1.5);
  light.position.z = 0.1; light.target.position.set(0, -0.2, 3);
  torch.add(light, light.target);
  c.userData.torch = light; c.userData.holding = hand;
  return c;
}

export function createSister() {
  const c = human({ height: 1.14, headRatio: 0.11, width: 0.22, eye: 0.12, skin: 0xc4875c, hair: 0x120d0b, shirt: 0xd9486b, dress: 0xd9486b, pants: 0xc4875c, shoe: 0x8a2d3f });
  const { head } = c.userData, hd = c.userData.parts.head;
  for (const s of [-1, 1]) {
    add(hd, ball(head * 0.38), 0x120d0b, s * head * 1.1, head * 0.15, -head * 0.25);
    add(hd, ball(head * 0.15), 0xffd23f, s * head * 0.93, head * 0.35, -head * 0.15);
  }
  return c;
}

export function createShopkeeper() {
  const c = human({ height: 1.65, headRatio: 0.078, width: 0.28, skin: 0xa96c46, hair: 0x2a2522, shirt: 0xe8e2d0, pants: 0x3f6b4a, dress: 0x3f6b4a, shoe: 0x4a3525 });
  return c;
}
export function createMother() {
  const c = human({ height: 1.58, headRatio: 0.078, width: 0.24, skin: 0xb9794f, hair: 0x15100e, shirt: 0x8e3b63, dress: 0x8e3b63, pants: 0x6d2c4c, shoe: 0x50303a });
  const { head } = c.userData, hd = c.userData.parts.head;
  const veil = add(hd, new THREE.SphereGeometry(head * 1.18, 18, 12, Math.PI * 0.85, Math.PI * 1.3, 0, Math.PI * 0.7), 0xd9902f);
  veil.material.side = THREE.DoubleSide;
  return c;
}
export function createOldMan() {
  const c = human({ height: 1.6, headRatio: 0.078, width: 0.23, skin: 0x9f6a48, hair: 0xd8d8d8, shirt: 0xf0f0e8, pants: 0xbfc3c8, shoe: 0x3b2b20 });
  const { head, parts } = c.userData;
  add(parts.head, ball(head * 0.55), 0xe5e5e5, 0, -head * 0.82, head * 0.45).scale.set(1, 1.1, 0.6);
  add(c, tube(0.018, 0.018, 0.85), 0x6b4423, 0.31, 0.425, 0.08);
  return c;
}
export function createRickshawPuller() {
  const c = human({ height: 1.66, headRatio: 0.076, width: 0.23, skin: 0x8f5b3c, hair: 0x181310, shirt: 0x5d7a3a, pants: 0x35507a, shoe: 0x4a3525 });
  const { head, parts } = c.userData;
  add(parts.head, new THREE.TorusGeometry(head * 0.95, head * 0.2, 8, 20), 0xc0392b, 0, head * 0.55).rotation.x = Math.PI / 2 - 0.25;
  return c;
}

// প্রতি ফ্রেমে ডাকুন। mode: 'idle' | 'walk' | 'hug'
export function animateCharacter(c, time, mode = 'idle') {
  const { legs, arms, body, head } = c.userData.parts;
  const s = Math.sin(time * 6);
  legs.forEach((l, i) => l.rotation.x = mode === 'walk' ? (i ? -s : s) * 0.55 : 0);
  arms.forEach((a, i) => {
    const side = i ? 1 : -1;
    a.rotation.set(0, 0, side * 0.08);
    if (mode === 'walk') a.rotation.x = (i ? s : -s) * 0.45;
    if (mode === 'hug') a.rotation.set(-1.35, 0, -side * 0.3);
    if (a === c.userData.holding && mode !== 'hug') a.rotation.x = -0.7;
  });
  if (a_torch(c)) a_torch(c).parent.rotation.x = mode === 'hug' ? 0 : 0.7;
  body.position.y = mode === 'walk' ? Math.abs(s) * 0.03 : Math.sin(time * 2) * 0.006;
  head.rotation.y = mode === 'idle' ? Math.sin(time * 0.7) * 0.25 : 0;
}
const a_torch = c => c.userData.torch;
