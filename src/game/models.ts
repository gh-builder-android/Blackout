import * as THREE from 'three';
import { ItemKind, NpcKind } from './levels';
import { MissionNpcKind } from './missions';
import { NeighborhoodTextures } from './textures';

export type AnyNpcKind = NpcKind | MissionNpcKind;

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  chest: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  leftElbow: THREE.Group;
  rightArm: THREE.Group;
  rightElbow: THREE.Group;
  torchOrigin: THREE.Object3D;
  phoneLed: THREE.Mesh;
}

export interface SisterRig {
  root: THREE.Group;
  body: THREE.Group;
  chest: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  leftElbow: THREE.Group;
  waveArm: THREE.Group;
  waveElbow: THREE.Group;
  head: THREE.Group;
}

export interface TeaStallRig {
  root: THREE.Group;
  lanternLight: THREE.PointLight;
  signLight: THREE.PointLight;
  signMaterial: THREE.MeshStandardMaterial;
  lanternFlame: THREE.Mesh;
  lanternHalo: THREE.Sprite;
  shopkeeperBody: THREE.Group;
  shopkeeperHead: THREE.Group;
  lanternGroup: THREE.Group;
}

export interface DogRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  legs: THREE.Group[];
  eyes: THREE.Mesh[];
}

export interface NpcRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  kind: AnyNpcKind;
}

export interface PlayerCandleRig {
  group: THREE.Group;
  light: THREE.PointLight;
  flame: THREE.Mesh;
  halo: THREE.Sprite;
}

function addContactShadow(parent: THREE.Group, tex: THREE.Texture, radiusX: number, radiusZ: number, opacity = 0.5) {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  parent.add(mesh);
}

// Composite tin-roof Bangladeshi house (টিনের ঘর) - 8-11 parts per house
export function buildTinHouse(
  width: number,
  depth: number,
  textures: NeighborhoodTextures,
  variantIndex: number,
  hasWarmWindow: boolean
): THREE.Group {
  const group = new THREE.Group();
  const wallHeight = 2.85 + (variantIndex % 3) * 0.42;
  const plinthH = 0.28;

  // 1. Concrete plinth/foundation
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.92, metalness: 0.02 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, plinthH, depth + 0.14), plinthMat);
  plinth.position.y = plinthH / 2;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Main house wall body with brick/mortar bump relief
  const wallTex = textures.walls[variantIndex % textures.walls.length];
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    bumpMap: textures.wallBump,
    bumpScale: 0.045,
    roughness: 0.88,
    metalness: 0.03,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, wallHeight, depth), wallMat);
  body.position.y = plinthH + wallHeight / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 3. Gable corrugated tin roof (two pitched panels + ridge cap)
  const tinMat = new THREE.MeshStandardMaterial({
    map: textures.tinRoof,
    bumpMap: textures.tinRoofBump,
    bumpScale: 0.06,
    roughness: 0.46,
    metalness: 0.58,
  });
  const overhang = 0.38;
  const roofPeakH = 0.85 + (variantIndex % 2) * 0.25;
  const halfSpan = width / 2 + overhang;
  const slopeLen = Math.hypot(halfSpan, roofPeakH);
  const slopeAngle = Math.atan2(roofPeakH, halfSpan);
  const roofLen = depth + overhang * 2;
  const roofBaseY = plinthH + wallHeight;

  const leftSlope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.07, roofLen), tinMat);
  leftSlope.position.set(-halfSpan / 2, roofBaseY + roofPeakH / 2, 0);
  leftSlope.rotation.z = slopeAngle;
  leftSlope.castShadow = true;
  leftSlope.receiveShadow = true;
  group.add(leftSlope);

  const rightSlope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.07, roofLen), tinMat);
  rightSlope.position.set(halfSpan / 2, roofBaseY + roofPeakH / 2, 0);
  rightSlope.rotation.z = -slopeAngle;
  rightSlope.castShadow = true;
  rightSlope.receiveShadow = true;
  group.add(rightSlope);

  // Ridge cap
  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.1, roofLen + 0.06),
    new THREE.MeshStandardMaterial({ color: 0x5c6470, roughness: 0.38, metalness: 0.72 })
  );
  ridge.position.y = roofBaseY + roofPeakH + 0.03;
  group.add(ridge);

  // Gable filler triangles (front and back)
  const triShape = new THREE.Shape();
  triShape.moveTo(-width / 2, 0);
  triShape.lineTo(width / 2, 0);
  triShape.lineTo(0, roofPeakH - 0.04);
  triShape.closePath();
  const triGeo = new THREE.ShapeGeometry(triShape);
  const frontGable = new THREE.Mesh(triGeo, wallMat);
  frontGable.position.set(0, roofBaseY, depth / 2 + 0.005);
  group.add(frontGable);
  const backGable = new THREE.Mesh(triGeo, wallMat);
  backGable.rotation.y = Math.PI;
  backGable.position.set(0, roofBaseY, -depth / 2 - 0.005);
  group.add(backGable);

  // 4. Wooden door & frame on front face
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodPlank, roughness: 0.78, metalness: 0.05 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2d1f15, roughness: 0.85, metalness: 0.04 });
  const doorOffset = ((variantIndex % 3) - 1) * 0.55;
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.98, 0.08), frameMat);
  doorFrame.position.set(doorOffset, plinthH + 0.99, depth / 2 + 0.03);
  group.add(doorFrame);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.84, 0.06), woodMat);
  doorPanel.position.set(doorOffset, plinthH + 0.92, depth / 2 + 0.055);
  group.add(doorPanel);

  // 5. Window with bars (and occasional dim warm candlelight slit inside)
  const winX = doorOffset >= 0 ? -width * 0.25 : width * 0.25;
  const winY = plinthH + 1.55;
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.76, 0.07), frameMat);
  winFrame.position.set(winX, winY, depth / 2 + 0.03);
  group.add(winFrame);

  const winPaneMat = new THREE.MeshStandardMaterial({
    color: hasWarmWindow ? 0x6b3e16 : 0x1a2230,
    emissive: hasWarmWindow ? 0xe0822a : 0xffbe66,
    emissiveIntensity: hasWarmWindow ? 0.78 : 0.0,
    roughness: 0.32,
    metalness: 0.08,
  });
  winPaneMat.userData = { isHouseWindow: true, baseWarm: hasWarmWindow };
  const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.05), winPaneMat);
  winPane.position.set(winX, winY, depth / 2 + 0.045);
  group.add(winPane);

  // Metal window grill bars
  const barMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.45, metalness: 0.78 });
  for (let i = -1; i <= 1; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.64, 6), barMat);
    bar.position.set(winX + i * 0.19, winY, depth / 2 + 0.08);
    group.add(bar);
  }

  return group;
}

// Authentic Bangladeshi neighborhood tea stall (চায়ের দোকান) with hanging hurricane lantern (হারিকেন)
export function buildTeaStall(textures: NeighborhoodTextures, lit: boolean): TeaStallRig {
  const root = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodPlank, roughness: 0.78, metalness: 0.04 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.85, metalness: 0.04 });
  const tinMat = new THREE.MeshStandardMaterial({
    map: textures.tinRoof,
    bumpMap: textures.tinRoofBump,
    bumpScale: 0.05,
    roughness: 0.42,
    metalness: 0.62,
  });

  // Back recessed shelter panel & timber posts
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.12), woodMat);
  backWall.position.set(0, 1.1, -1.25);
  backWall.castShadow = true;
  root.add(backWall);

  const postPositions: [number, number][] = [
    [-1.52, -1.18],
    [1.52, -1.18],
    [-1.52, 0.95],
    [1.52, 0.95],
  ];
  for (const [px, pz] of postPositions) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.38, 8), darkWoodMat);
    post.position.set(px, 1.19, pz);
    post.castShadow = true;
    root.add(post);
  }

  // Sloped corrugated tin roof awning
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 2.85), tinMat);
  roof.position.set(0, 2.42, -0.05);
  roof.rotation.x = 0.14;
  roof.castShadow = true;
  root.add(roof);

  // Prominent unobstructed signboard ("মামার চায়ের দোকান") mounted cleanly in front of & above roof overhang
  const signFrameMat = new THREE.MeshStandardMaterial({ color: 0x452c16, roughness: 0.72, metalness: 0.18 });
  const signFaceMat = new THREE.MeshStandardMaterial({
    map: textures.teaSign,
    emissiveMap: textures.teaSign,
    emissive: 0xffe49e,
    emissiveIntensity: lit ? 0.92 : 0.42,
    roughness: 0.42,
    metalness: 0.05,
  });
  // Support posts lifting banner cleanly above the sloped corrugated roof front edge
  for (const bx of [-1.25, 1.25]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.08), signFrameMat);
    bracket.position.set(bx, 2.52, 1.38);
    root.add(bracket);
  }
  const signBacking = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.82, 0.09), signFrameMat);
  signBacking.position.set(0, 2.74, 1.44);
  root.add(signBacking);
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(3.04, 0.74), signFaceMat);
  signFront.position.set(0, 2.74, 1.495);
  root.add(signFront);
  const signBack = new THREE.Mesh(new THREE.PlaneGeometry(3.04, 0.74), signFaceMat);
  signBack.rotation.y = Math.PI;
  signBack.position.set(0, 2.74, 1.385);
  root.add(signBack);

  // Soft dedicated front signboard lamp so text pops vividly from afar in the dark alley
  const signBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshBasicMaterial({ color: lit ? 0xfff3c4 : 0x5c5346 })
  );
  signBulb.position.set(0, 3.22, 1.66);
  root.add(signBulb);
  const signLight = new THREE.PointLight(0xffcf7a, lit ? 5.5 : 1.4, 7.5, 1.5);
  signLight.position.set(0, 3.12, 2.08);
  signLight.castShadow = false;
  root.add(signLight);

  // Wooden serving counter
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.92, 0.65), woodMat);
  counterBase.position.set(0, 0.46, 0.32);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  root.add(counterBase);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.08, 0.8), darkWoodMat);
  counterTop.position.set(0, 0.96, 0.32);
  counterTop.receiveShadow = true;
  root.add(counterTop);

  // Aluminum kettle (চায়ের কেটলি)
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xb7c0cc, roughness: 0.25, metalness: 0.88 });
  const kettleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.26, 14), metalMat);
  kettleBody.position.set(-0.72, 1.13, 0.32);
  root.add(kettleBody);
  const kettleLid = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), metalMat);
  kettleLid.position.set(-0.72, 1.25, 0.32);
  root.add(kettleLid);
  const kettleSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.18, 8), metalMat);
  kettleSpout.position.set(-0.56, 1.16, 0.32);
  kettleSpout.rotation.z = -0.85;
  root.add(kettleSpout);

  // Small glass tea cups on counter
  const cupMat = new THREE.MeshStandardMaterial({
    color: 0xd9e8ed,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.62,
  });
  for (let i = 0; i < 4; i++) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.095, 10), cupMat);
    cup.position.set(0.28 + i * 0.16, 1.05, 0.36 + (i % 2) * 0.08);
    root.add(cup);
  }

  // Side wooden bench for customers
  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.44), woodMat);
  benchTop.position.set(0, 0.46, 1.28);
  root.add(benchTop);
  for (const bx of [-0.82, 0.82]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.38), darkWoodMat);
    leg.position.set(bx, 0.22, 1.28);
    root.add(leg);
  }

  // Tea-stall keeper (চা-দোকানদার) composite figure behind counter
  const shopkeeperBody = new THREE.Group();
  shopkeeperBody.position.set(0.08, 0, -0.45);
  root.add(shopkeeperBody);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d5b3e, roughness: 0.68, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xd7d2c6, roughness: 0.85, metalness: 0.02 });
  const lungiMat = new THREE.MeshStandardMaterial({ color: 0x2f4b5e, roughness: 0.88, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b3838, roughness: 0.85 });

  const stool = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.38), darkWoodMat);
  stool.position.y = 0.21;
  shopkeeperBody.add(stool);

  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.36), lungiMat);
  hips.position.y = 0.56;
  shopkeeperBody.add(hips);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.66, 10), shirtMat);
  torso.position.y = 1.04;
  shopkeeperBody.add(torso);

  const shopkeeperHead = new THREE.Group();
  shopkeeperHead.position.y = 1.52;
  shopkeeperBody.add(shopkeeperHead);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), skinMat);
  shopkeeperHead.add(headMesh);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.172, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairCap.position.y = 0.02;
  shopkeeperHead.add(hairCap);
  // Warm expressive eyes & eyebrows
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf4eee6 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x161210 });
  for (const sx of [-0.056, 0.056]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), eyeWhiteMat);
    eye.position.set(sx, 0.02, 0.148);
    shopkeeperHead.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), pupilMat);
    pupil.position.set(sx, 0.02, 0.162);
    shopkeeperHead.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.018), hairMat);
    brow.position.set(sx, 0.058, 0.148);
    shopkeeperHead.add(brow);
  }
  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.05), hairMat);
  mustache.position.set(0, -0.05, 0.145);
  shopkeeperHead.add(mustache);

  // Classic red-cream Bangladeshi gamcha draped over shoulder
  const gamcha = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.36, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xb8382c, roughness: 0.85 })
  );
  gamcha.position.set(-0.2, 1.18, 0.02);
  gamcha.rotation.z = 0.12;
  shopkeeperBody.add(gamcha);

  // Arms resting on counter
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.48, 8), shirtMat);
    arm.position.set(side * 0.26, 1.08, 0.22);
    arm.rotation.x = 1.05;
    shopkeeperBody.add(arm);
  }

  // Hanging Hurricane Lantern (হারিকেন)
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(-0.22, 1.88, 0.85);
  root.add(lanternGroup);

  const lanternMetal = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.4, metalness: 0.8 });
  const wireHook = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.45, 6), lanternMetal);
  wireHook.position.y = 0.26;
  lanternGroup.add(wireHook);

  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.09, 12), lanternMetal);
  lanternCap.position.y = 0.06;
  lanternGroup.add(lanternCap);

  const glassGlobe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.095, 0.22, 12),
    new THREE.MeshStandardMaterial({
      color: lit ? 0xffe4aa : 0x5c646d,
      emissive: lit ? 0xff9a2e : 0x111111,
      emissiveIntensity: lit ? 1.15 : 0.04,
      roughness: 0.18,
      transparent: true,
      opacity: lit ? 0.86 : 0.42,
    })
  );
  glassGlobe.position.y = -0.09;
  lanternGroup.add(glassGlobe);

  const lanternFlame = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 8, 8),
    new THREE.MeshBasicMaterial({ color: lit ? 0xfff2c2 : 0x2b241c })
  );
  lanternFlame.scale.set(0.75, 1.35, 0.75);
  lanternFlame.position.y = -0.11;
  lanternGroup.add(lanternFlame);

  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.14, 0.1, 12), lanternMetal);
  lanternBase.position.y = -0.24;
  lanternGroup.add(lanternBase);

  const lanternHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.radialGlow,
      color: lit ? 0xffb35c : 0x332b22,
      transparent: true,
      opacity: lit ? 0.65 : 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  lanternHalo.scale.set(2.2, 2.2, 1);
  lanternHalo.position.y = -0.09;
  lanternGroup.add(lanternHalo);

  const lanternLight = new THREE.PointLight(0xffa142, lit ? 13 : 0.8, lit ? 14 : 4, 1.65);
  lanternLight.position.set(-0.22, 1.76, 0.92);
  lanternLight.castShadow = false;
  root.add(lanternLight);

  addContactShadow(root, textures.contactShadow, 2.0, 1.6, 0.52);

  return {
    root,
    lanternLight,
    signLight,
    signMaterial: signFaceMat,
    lanternFlame,
    lanternHalo,
    shopkeeperBody,
    shopkeeperHead,
    lanternGroup,
  };
}

// Composite Bangladeshi cycle rickshaw (রিকশা)
export function buildRickshaw(textures: NeighborhoodTextures): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.35, metalness: 0.82 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8d2dd, roughness: 0.2, metalness: 0.92 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.92, metalness: 0.05 });
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodPlank, roughness: 0.8, metalness: 0.04 });
  const hoodMat = new THREE.MeshStandardMaterial({
    map: textures.rickshawHood,
    roughness: 0.62,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0xa62626, roughness: 0.72, metalness: 0.06 });

  const buildWheel = (radius: number) => {
    const wheel = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.036, 8, 22), tireMat);
    rim.rotation.y = Math.PI / 2;
    rim.castShadow = true;
    wheel.add(rim);
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.03, 0.015, 6, 18), chromeMat);
    innerRim.rotation.y = Math.PI / 2;
    wheel.add(innerRim);
    // Spokes
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, radius * 1.9, 4), chromeMat);
      spoke.rotation.x = (i / 6) * Math.PI;
      wheel.add(spoke);
    }
    return wheel;
  };

  // Two rear wheels
  for (const side of [-0.58, 0.58]) {
    const w = buildWheel(0.46);
    w.position.set(side, 0.46, -0.45);
    group.add(w);
  }
  // Front wheel
  const fw = buildWheel(0.42);
  fw.position.set(0, 0.42, 0.96);
  group.add(fw);

  // Rear axle & footboard chassis
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.24, 8), metalMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, 0.46, -0.45);
  group.add(axle);

  const footboard = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.85), woodMat);
  footboard.position.set(0, 0.42, -0.2);
  group.add(footboard);

  // Passenger seat & backrest
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.48), seatMat);
  seat.position.set(0, 0.72, -0.44);
  seat.castShadow = true;
  group.add(seat);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.55, 0.1), seatMat);
  backrest.position.set(0, 1.02, -0.66);
  backrest.rotation.x = -0.18;
  group.add(backrest);

  // Arched painted hood (রিকশার হুড)
  const hoodGeo = new THREE.CylinderGeometry(0.56, 0.56, 1.02, 16, 1, true, 0, Math.PI * 1.15);
  const hood = new THREE.Mesh(hoodGeo, hoodMat);
  hood.rotation.z = Math.PI / 2;
  hood.rotation.x = -0.2;
  hood.position.set(0, 1.22, -0.32);
  hood.castShadow = true;
  group.add(hood);

  // Frame linking passenger body to front fork
  const frameBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.32, 8), metalMat);
  frameBar.rotation.x = Math.PI / 2 + 0.16;
  frameBar.position.set(0, 0.56, 0.34);
  group.add(frameBar);

  // Puller seat & handlebars with brass bell
  const riderSeat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.28), tireMat);
  riderSeat.position.set(0, 0.88, 0.32);
  group.add(riderSeat);

  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.86, 8), metalMat);
  fork.position.set(0, 0.76, 0.86);
  fork.rotation.x = -0.2;
  group.add(fork);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), chromeMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 1.14, 0.76);
  group.add(handlebar);

  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2b44b, roughness: 0.22, metalness: 0.9 })
  );
  bell.position.set(0.18, 1.18, 0.78);
  group.add(bell);

  addContactShadow(group, textures.contactShadow, 0.82, 1.35, 0.52);
  return group;
}

// Player character (ভাই - 1.72m) upgraded from attached characters reference:
// smooth CapsuleGeometry limbs, rounded joints, natural shoulders/ears/nose/eyes, articulated hips/knees/shoulders/elbows
export function buildPlayer(textures: NeighborhoodTextures): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb97a50, roughness: 0.68, metalness: 0.02 });
  const panjabiMat = new THREE.MeshStandardMaterial({ color: 0x2f6f8f, roughness: 0.82, metalness: 0.03 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2b3142, roughness: 0.86, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x16110e, roughness: 0.88 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.72 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.74 });

  // Natural pelvis pivot (leg length ~0.78m)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.17, 0.16, 16), pantsMat);
  pelvis.scale.z = 0.68;
  pelvis.position.y = 0.79;
  pelvis.castShadow = true;
  body.add(pelvis);

  // Upper torso/chest group (independent lean & counter-twist during walking/running)
  const chest = new THREE.Group();
  chest.position.y = 0.87;
  body.add(chest);

  // Tapered rounded torso (shoulders wider than waist for realistic human silhouette)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.172, 0.56, 18), panjabiMat);
  torso.scale.z = 0.64;
  torso.position.y = 0.28;
  torso.castShadow = true;
  torso.receiveShadow = true;
  chest.add(torso);

  // Rounded shoulders cap connecting arms seamlessly
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.24, 4, 12), panjabiMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.scale.y = 0.92;
  shoulders.position.set(0, 0.51, 0);
  chest.add(shoulders);

  // Panjabi lower hem & embroidered collar placket (facing -Z)
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.205, 0.22, 16), panjabiMat);
  hem.scale.z = 0.68;
  hem.position.y = -0.02;
  hem.castShadow = true;
  chest.add(hem);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.055, 14), collarMat);
  collar.position.set(0, 0.575, 0);
  chest.add(collar);
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.24, 0.022), collarMat);
  placket.position.set(0, 0.43, -0.125);
  chest.add(placket);

  // Articulated neck & natural sculpted head (facing -Z)
  const head = new THREE.Group();
  head.position.set(0, 0.6, 0);
  chest.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.064, 0.12, 12), skinMat);
  neck.position.y = 0.035;
  head.add(neck);

  const headR = 0.138;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headR, 20, 16), skinMat);
  headMesh.position.y = 0.17;
  headMesh.scale.set(0.95, 1.06, 1.0);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Ears (from user reference)
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.18, 10, 8), skinMat);
    ear.position.set(sx * headR * 0.94, 0.165, 0.005);
    ear.scale.set(0.55, 1.0, 0.78);
    head.add(ear);
  }

  // Smooth natural hair cap & front fringe
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(headR * 1.08, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 0.185, 0.018);
  hair.rotation.x = 0.28;
  head.add(hair);
  const fringe = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.14, 4, 8), hairMat);
  fringe.rotation.z = Math.PI / 2;
  fringe.position.set(0, 0.265, -0.1);
  head.add(fringe);

  // Expressive eyes, brows, nose, gentle mouth (facing forward -Z)
  const bEyeMat = new THREE.MeshBasicMaterial({ color: 0xf7f2eb });
  const bPupilMat = new THREE.MeshBasicMaterial({ color: 0x16100c });
  for (const sx of [-0.046, 0.046]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), bEyeMat);
    eye.position.set(sx, 0.182, -0.125);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), bPupilMat);
    pupil.position.set(sx, 0.182, -0.14);
    head.add(pupil);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.032, 3, 6), hairMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(sx, 0.214, -0.124);
    head.add(brow);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), skinMat);
  nose.scale.set(0.9, 1.15, 1.25);
  nose.position.set(0, 0.156, -0.138);
  head.add(nose);
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 0.011, 0.014),
    new THREE.MeshBasicMaterial({ color: 0x7a3b35 })
  );
  mouth.position.set(0, 0.114, -0.126);
  head.add(mouth);

  // Articulated Capsule Legs: Hip -> Thigh -> Knee -> Shin -> Rounded Shoe
  const makeLeg = (x: number) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.25, 4, 12), pantsMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.39, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), pantsMat);
    knee.add(kneeCap);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.24, 4, 12), pantsMat);
    shin.position.y = -0.175;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.1, 4, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.y = 0.78;
    shoe.position.set(0, -0.355, -0.045); // toe faces forward (-Z)
    shoe.castShadow = true;
    knee.add(shoe);

    body.add(hip);
    return { hip, knee };
  };
  const leftLegParts = makeLeg(-0.105);
  const rightLegParts = makeLeg(0.105);

  // Articulated Capsule Left Arm: Shoulder -> UpperArm -> Elbow -> Forearm -> Hand
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.248, 0.505, 0);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.19, 4, 10), panjabiMat);
  lUpper.position.y = -0.14;
  lUpper.castShadow = true;
  leftArm.add(lUpper);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.28, 0);
  leftArm.add(leftElbow);
  const lElbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), panjabiMat);
  leftElbow.add(lElbowBall);
  const lFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.041, 0.18, 4, 10), skinMat);
  lFore.position.y = -0.13;
  lFore.castShadow = true;
  leftElbow.add(lFore);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), skinMat);
  lHand.position.y = -0.275;
  leftElbow.add(lHand);
  chest.add(leftArm);

  // Articulated Capsule Right Arm holding smartphone torch pointed straight forward (-Z)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.248, 0.505, 0);
  rightArm.rotation.x = 0.62;
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.19, 4, 10), panjabiMat);
  rUpper.position.y = -0.14;
  rUpper.castShadow = true;
  rightArm.add(rUpper);

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.28, 0);
  rightElbow.rotation.x = 0.88;
  rightArm.add(rightElbow);
  const rElbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), panjabiMat);
  rightElbow.add(rElbowBall);
  const rFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.041, 0.18, 4, 10), skinMat);
  rFore.position.y = -0.13;
  rFore.castShadow = true;
  rightElbow.add(rFore);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), skinMat);
  rHand.position.y = -0.275;
  rightElbow.add(rHand);

  // Smartphone mesh gripped at hand tip
  const phoneBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.13, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.24, metalness: 0.72 })
  );
  phoneBody.position.set(0, -0.33, 0.018);
  rightElbow.add(phoneBody);

  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.062, 0.108),
    new THREE.MeshBasicMaterial({ color: 0x9bd0ff })
  );
  phoneScreen.position.set(0, -0.33, 0.03);
  rightElbow.add(phoneScreen);

  const phoneLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff7dd })
  );
  phoneLed.position.set(0, -0.38, -0.015);
  rightElbow.add(phoneLed);

  const torchOrigin = new THREE.Object3D();
  torchOrigin.position.set(0, -0.385, -0.035);
  rightElbow.add(torchOrigin);

  chest.add(rightArm);
  addContactShadow(root, textures.contactShadow, 0.42, 0.42, 0.48);

  return {
    root,
    body,
    chest,
    head,
    leftLeg: leftLegParts.hip,
    leftKnee: leftLegParts.knee,
    rightLeg: rightLegParts.hip,
    rightKnee: rightLegParts.knee,
    leftArm,
    leftElbow,
    rightArm,
    rightElbow,
    torchOrigin,
    phoneLed,
  };
}

// Little sister (ছোট বোন মিতু - 1.14m) upgraded from attached characters reference:
// cute big eyes, marigold ribbon twin hair puffs, crimson/marigold frock, AND full walking/running joints!
export function buildSister(textures: NeighborhoodTextures): SisterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc4875c, roughness: 0.65, metalness: 0.02 });
  const jamaMat = new THREE.MeshStandardMaterial({ color: 0xd9486b, roughness: 0.74, metalness: 0.03 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.68, metalness: 0.05 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x140e0b, roughness: 0.86 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x8a2d3f, roughness: 0.72 });

  // Full articulated legs under her frock so she genuinely walks & runs beside brother!
  const makeLeg = (x: number) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.52, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.14, 4, 10), skinMat);
    thigh.position.y = -0.12;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.24, 0);
    hip.add(knee);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.14, 4, 10), skinMat);
    shin.position.y = -0.12;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.065, 4, 8), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.y = 0.75;
    shoe.position.set(0, -0.245, 0.03); // local +Z forward
    shoe.castShadow = true;
    knee.add(shoe);

    body.add(hip);
    return { hip, knee };
  };
  const leftLegParts = makeLeg(-0.072);
  const rightLegParts = makeLeg(0.072);

  // Flared frock skirt anchored neatly at waist
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.255, 0.36, 18), jamaMat);
  skirt.position.y = 0.44;
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  body.add(skirt);

  const border = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.018, 6, 20), goldTrimMat);
  border.rotation.x = Math.PI / 2;
  border.position.y = 0.27;
  body.add(border);

  // Upper chest group
  const chest = new THREE.Group();
  chest.position.y = 0.6;
  body.add(chest);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.118, 0.29, 16), jamaMat);
  torso.scale.z = 0.72;
  torso.position.y = 0.145;
  torso.castShadow = true;
  chest.add(torso);

  // Small golden scarf/orna draped warmly around shoulders
  const orna = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.025, 6, 16), goldTrimMat);
  orna.rotation.x = Math.PI / 2;
  orna.position.set(0, 0.27, 0);
  chest.add(orna);

  // Neck & expressive adorable head (facing +Z in local rig)
  const head = new THREE.Group();
  head.position.y = 0.34;
  chest.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.07, 10), skinMat);
  neck.position.y = 0.015;
  head.add(neck);

  const headR = 0.132;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headR, 20, 16), skinMat);
  headMesh.position.y = 0.125;
  headMesh.castShadow = true;
  head.add(headMesh);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.17, 8, 8), skinMat);
    ear.position.set(sx * headR * 0.94, 0.12, 0);
    ear.scale.set(0.55, 1.0, 0.75);
    head.add(ear);
  }

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(headR * 1.07, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 0.138, -0.012);
  hair.rotation.x = -0.32;
  head.add(hair);

  // Twin hair puffs + marigold yellow hair ties (from attached reference!)
  for (const side of [-1, 1]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.4, 12, 10), hairMat);
    puff.position.set(side * headR * 1.08, 0.145, -headR * 0.25);
    head.add(puff);
    const tie = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.17, 10, 8), goldTrimMat);
    tie.position.set(side * headR * 0.92, 0.172, -headR * 0.14);
    head.add(tie);
  }

  // Cute bigger expressive eyes, red bindi, nose, soft smile
  const sEyeMat = new THREE.MeshBasicMaterial({ color: 0xfffaf2 });
  const sPupilMat = new THREE.MeshBasicMaterial({ color: 0x140e0a });
  for (const sx of [-0.044, 0.044]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), sEyeMat);
    eye.position.set(sx, 0.128, 0.114);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), sPupilMat);
    pupil.position.set(sx, 0.128, 0.129);
    head.add(pupil);
  }
  const bindi = new THREE.Mesh(
    new THREE.SphereGeometry(0.01, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xd93829 })
  );
  bindi.position.set(0, 0.172, 0.122);
  head.add(bindi);
  const sNose = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), skinMat);
  sNose.position.set(0, 0.104, 0.128);
  head.add(sNose);
  const sMouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.01, 0.012),
    new THREE.MeshBasicMaterial({ color: 0x8a393a })
  );
  sMouth.position.set(0, 0.072, 0.116);
  head.add(sMouth);

  // Articulated Left Arm
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.155, 0.255, 0);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.033, 0.11, 4, 8), jamaMat);
  lUpper.position.y = -0.085;
  leftArm.add(lUpper);
  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.165, 0);
  leftArm.add(leftElbow);
  const lFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.11, 4, 8), skinMat);
  lFore.position.y = -0.085;
  leftElbow.add(lFore);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), skinMat);
  lHand.position.y = -0.165;
  leftElbow.add(lHand);
  chest.add(leftArm);

  // Articulated Right Arm (waveArm / waveElbow)
  const waveArm = new THREE.Group();
  waveArm.position.set(0.155, 0.255, 0);
  const wUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.033, 0.11, 4, 8), jamaMat);
  wUpper.position.y = -0.085;
  waveArm.add(wUpper);
  const waveElbow = new THREE.Group();
  waveElbow.position.set(0, -0.165, 0);
  waveArm.add(waveElbow);
  const wFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.11, 4, 8), skinMat);
  wFore.position.y = -0.085;
  waveElbow.add(wFore);
  const wHand = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), skinMat);
  wHand.position.y = -0.165;
  waveElbow.add(wHand);
  chest.add(waveArm);

  addContactShadow(root, textures.contactShadow, 0.34, 0.34, 0.45);
  return {
    root,
    body,
    chest,
    leftLeg: leftLegParts.hip,
    leftKnee: leftLegParts.knee,
    rightLeg: rightLegParts.hip,
    rightKnee: rightLegParts.knee,
    leftArm,
    leftElbow,
    waveArm,
    waveElbow,
    head,
  };
}

// Concrete electrical pole with cross-arm & insulators
export function buildUtilityPole(height = 6.2): THREE.Group {
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x4b4f57, roughness: 0.9, metalness: 0.06 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.45, metalness: 0.78 });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, height, 8), concreteMat);
  pole.position.y = height / 2;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.09, 0.09), steelMat);
  arm.position.y = height - 0.55;
  group.add(arm);

  for (const ix of [-0.55, 0, 0.55]) {
    const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0x35505e, roughness: 0.25 }));
    ins.position.set(ix, height - 0.42, 0);
    group.add(ins);
  }
  return group;
}

// Banana plant cluster (কলাগাছ) for natural outdoor neighborhood edges
export function buildBananaTree(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x485e36, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x274523,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 2.3, 7), trunkMat);
  trunk.position.y = 1.15;
  group.add(trunk);

  const leafCount = 6;
  for (let i = 0; i < leafCount; i++) {
    const ang = (i / leafCount) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 1.55, 1, 3), leafMat);
    const pivot = new THREE.Group();
    pivot.position.y = 2.15;
    pivot.rotation.y = ang;
    leaf.position.set(0, 0.22, 0.72);
    leaf.rotation.x = Math.PI / 2 - 0.42 - (i % 2) * 0.18;
    pivot.add(leaf);
    group.add(pivot);
  }
  group.scale.setScalar(scale);
  return group;
}

// Leafy street shrub for cozy Bangladesh alley corners
export function buildShrub(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const darkLeaf = new THREE.MeshStandardMaterial({ color: 0x1e381d, roughness: 0.86 });
  const midLeaf = new THREE.MeshStandardMaterial({ color: 0x2a4d25, roughness: 0.82 });
  const puffs: Array<[number, number, number, number, THREE.Material]> = [
    [0, 0.34, 0, 0.38, darkLeaf],
    [-0.24, 0.28, 0.14, 0.28, midLeaf],
    [0.24, 0.26, -0.1, 0.27, midLeaf],
    [0.05, 0.5, 0.08, 0.24, midLeaf],
  ];
  for (const [x, y, z, r, m] of puffs) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), m);
    puff.position.set(x, y, z);
    group.add(puff);
  }
  group.scale.setScalar(scale);
  return group;
}

// Distinct 3D task/puzzle item props placed on wooden stools for Levels 1-10
export function buildTaskItem(kind: ItemKind, textures: NeighborhoodTextures): THREE.Group {
  const group = new THREE.Group();
  const stoolMat = new THREE.MeshStandardMaterial({ map: textures.woodPlank, roughness: 0.82 });
  const stool = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.42), stoolMat);
  stool.position.y = 0.18;
  group.add(stool);

  const itemRoot = new THREE.Group();
  itemRoot.position.y = 0.48;
  itemRoot.name = 'itemMesh';
  group.add(itemRoot);

  switch (kind) {
    case 'matchbox': {
      itemRoot.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.3, 0.12, 0.22),
          new THREE.MeshStandardMaterial({ map: textures.matchbox, emissive: 0x6b3a0c, emissiveIntensity: 0.65, roughness: 0.45 })
        )
      );
      break;
    }
    case 'key': {
      const brass = new THREE.MeshStandardMaterial({ color: 0xe6b94c, emissive: 0x5c3e08, emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.9 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 16), brass);
      ring.position.x = -0.1;
      itemRoot.add(ring);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8), brass);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.x = 0.08;
      itemRoot.add(shaft);
      break;
    }
    case 'ribbon': {
      const redMat = new THREE.MeshStandardMaterial({ color: 0xe63946, emissive: 0x6e0f17, emissiveIntensity: 0.6, roughness: 0.65 });
      for (const s of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.028, 6, 12), redMat);
        bow.position.x = s * 0.085;
        itemRoot.add(bow);
      }
      break;
    }
    case 'oil': {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, 0.34, 10),
        new THREE.MeshStandardMaterial({ color: 0x4ca6d8, emissive: 0x164261, emissiveIntensity: 0.6, roughness: 0.25 })
      );
      itemRoot.add(bottle);
      break;
    }
    case 'tea_tin': {
      const tin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, 0.28, 12),
        new THREE.MeshStandardMaterial({ color: 0x2e8b57, emissive: 0x123d23, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.65 })
      );
      itemRoot.add(tin);
      break;
    }
    case 'bangles': {
      const glassMat = new THREE.MeshStandardMaterial({ color: 0xff6f91, emissive: 0x701e33, emissiveIntensity: 0.65, roughness: 0.18, metalness: 0.3 });
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 8, 18), glassMat);
        b.rotation.x = Math.PI / 2 + i * 0.18;
        b.position.y = (i - 1) * 0.04;
        itemRoot.add(b);
      }
      break;
    }
    case 'umbrella': {
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.24, 10),
        new THREE.MeshStandardMaterial({ color: 0x3b78b8, emissive: 0x15355c, emissiveIntensity: 0.55, roughness: 0.6 })
      );
      canopy.position.y = 0.08;
      itemRoot.add(canopy);
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6),
        new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.7 })
      );
      handle.position.y = -0.08;
      itemRoot.add(handle);
      break;
    }
    case 'battery_cell': {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.26, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x46b877, emissive: 0x1e663d, emissiveIntensity: 0.75, roughness: 0.35, metalness: 0.5 })
      );
      itemRoot.add(body);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8),
        new THREE.MeshStandardMaterial({ color: 0xe6eef5, roughness: 0.25, metalness: 0.88 })
      );
      cap.position.y = 0.155;
      itemRoot.add(cap);
      break;
    }
    case 'bell': {
      const brass = new THREE.MeshStandardMaterial({ color: 0xf2c14e, emissive: 0x6b4708, emissiveIntensity: 0.65, roughness: 0.2, metalness: 0.92 });
      itemRoot.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), brass));
      break;
    }
    case 'note': {
      const paper = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.03, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xf7ecd0, emissive: 0x735b2a, emissiveIntensity: 0.55, roughness: 0.75 })
      );
      paper.rotation.x = 0.35;
      itemRoot.add(paper);
      break;
    }
  }

  const glint = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.radialGlow,
      color: 0xffd275,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glint.scale.set(1.05, 1.05, 1);
  glint.position.set(0, 0.52, 0);
  glint.name = 'itemGlint';
  group.add(glint);

  addContactShadow(group, textures.contactShadow, 0.36, 0.36, 0.45);
  return group;
}

// Collectible candle + matchbox bundle (মোমবাতি ও দিয়াশলাই) saving phone battery
export function buildCandlePickup(textures: NeighborhoodTextures): THREE.Group {
  const group = new THREE.Group();
  const saucerMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.45, metalness: 0.25 });
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.05, 14), saucerMat);
  saucer.position.y = 0.04;
  group.add(saucer);

  const floatRoot = new THREE.Group();
  floatRoot.position.y = 0.22;
  floatRoot.name = 'candleMesh';
  group.add(floatRoot);

  const waxMat = new THREE.MeshStandardMaterial({
    color: 0xfff5de,
    emissive: 0x70511c,
    emissiveIntensity: 0.45,
    roughness: 0.55,
  });
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.34, 12), waxMat);
  candle.position.set(-0.04, 0.04, 0);
  floatRoot.add(candle);

  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd268 })
  );
  flame.scale.set(0.75, 1.5, 0.75);
  flame.position.set(-0.04, 0.25, 0);
  floatRoot.add(flame);

  const matchbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.07, 0.12),
    new THREE.MeshStandardMaterial({ map: textures.matchbox, emissive: 0x5c2e0a, emissiveIntensity: 0.5, roughness: 0.5 })
  );
  matchbox.position.set(0.12, -0.09, 0.06);
  matchbox.rotation.y = 0.45;
  floatRoot.add(matchbox);

  const glint = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.radialGlow,
      color: 0xffc864,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glint.scale.set(1.25, 1.25, 1);
  glint.position.set(0, 0.45, 0);
  glint.name = 'candleGlint';
  group.add(glint);

  addContactShadow(group, textures.contactShadow, 0.34, 0.34, 0.45);
  return group;
}

// Handheld warm candle light attached to the player's left hand
export function buildPlayerCandle(textures: NeighborhoodTextures): PlayerCandleRig {
  const group = new THREE.Group();
  const wax = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.03, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff5db, roughness: 0.55 })
  );
  wax.position.y = -0.06;
  group.add(wax);

  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffdf7a })
  );
  flame.scale.set(0.75, 1.45, 0.75);
  flame.position.y = 0.055;
  group.add(flame);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.radialGlow,
      color: 0xffb347,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.set(0.75, 0.75, 1);
  halo.position.y = 0.055;
  group.add(halo);

  const light = new THREE.PointLight(0xffa947, 0, 12.5, 1.55);
  light.position.y = 0.08;
  light.castShadow = false;
  group.add(light);

  group.visible = false;
  return { group, light, flame, halo };
}

// Patrolling / sleeping neighborhood alley dog (পাড়ার কুকুর)
export function buildAlleyDog(textures: NeighborhoodTextures): DogRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const furMat = new THREE.MeshStandardMaterial({ color: 0x8b623c, roughness: 0.86, metalness: 0.02 });
  const darkFur = new THREE.MeshStandardMaterial({ color: 0x523620, roughness: 0.9 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xb9966e, roughness: 0.85 });

  // Torso (facing +Z)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.68), furMat);
  torso.position.y = 0.44;
  torso.castShadow = true;
  body.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.26), bellyMat);
  chest.position.set(0, 0.41, 0.22);
  body.add(chest);

  const head = new THREE.Group();
  head.position.set(0, 0.56, 0.36);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.21, 0.24), furMat);
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.18), darkFur);
  snout.position.set(0, -0.04, 0.16);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  nose.position.set(0, -0.015, 0.25);
  head.add(nose);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.08), darkFur);
    ear.position.set(s * 0.11, 0.09, -0.02);
    ear.rotation.z = s * -0.25;
    head.add(ear);
  }

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe488 });
  const eyes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeMat.clone());
    eye.position.set(s * 0.068, 0.035, 0.12);
    head.add(eye);
    eyes.push(eye);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.54, -0.34);
  const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.34, 6), darkFur);
  tailMesh.position.set(0, 0.12, -0.06);
  tailMesh.rotation.x = -0.6;
  tail.add(tailMesh);
  body.add(tail);

  const legPos: Array<[number, number]> = [
    [-0.11, 0.24],
    [0.11, 0.24],
    [-0.11, -0.24],
    [0.11, -0.24],
  ];
  const legs = legPos.map(([lx, lz]) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.34, lz);
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.34, 6), darkFur);
    legMesh.position.y = -0.17;
    legPivot.add(legMesh);
    body.add(legPivot);
    return legPivot;
  });

  addContactShadow(root, textures.contactShadow, 0.42, 0.55, 0.48);
  return { root, body, head, tail, legs, eyes };
}

// Helpful neighborhood NPCs upgraded from attached characters reference:
// mother (মা), oldman (বয়স্ক চাচা), grandma (দাদি), rickshaw puller (রিকশাওয়ালা), night guard (পাহারাদার)
export function buildNpc(kind: AnyNpcKind, textures: NeighborhoodTextures, showGlow = true): NpcRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinColor =
    kind === 'mother'
      ? 0xb9794f
      : kind === 'oldman'
        ? 0x9f6a48
        : kind === 'grandma'
          ? 0xa47256
          : kind === 'rickshaw'
            ? 0x8f5b3c
            : 0x916042;
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: kind === 'grandma' || kind === 'oldman' ? 0xdad5cd : 0x181310,
    roughness: 0.88,
  });
  const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xf4eee6 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x151210 });
  let armColor = 0x5d7a3a;
  let headY = 1.54;

  if (kind === 'mother') {
    headY = 1.44;
    armColor = 0x8e3b63;
    const sareeMat = new THREE.MeshStandardMaterial({ color: 0x8e3b63, roughness: 0.8 });
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xd9902f, roughness: 0.76, side: THREE.DoubleSide });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.29, 0.88, 16), sareeMat);
    skirt.position.y = 0.44;
    skirt.castShadow = true;
    body.add(skirt);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.165, 0.5, 16), sareeMat);
    torso.scale.z = 0.68;
    torso.position.y = 1.04;
    torso.castShadow = true;
    body.add(torso);
    const achol = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.28), borderMat);
    achol.position.set(0.05, 1.24, 0.02);
    achol.rotation.z = -0.18;
    body.add(achol);
  } else if (kind === 'oldman') {
    headY = 1.46;
    armColor = 0xf0f0e8;
    const kurtaMat = new THREE.MeshStandardMaterial({ color: 0xf0f0e8, roughness: 0.84 });
    const dhotiMat = new THREE.MeshStandardMaterial({ color: 0xbfc3c8, roughness: 0.86 });
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.8, 14), dhotiMat);
    lower.position.y = 0.4;
    lower.castShadow = true;
    body.add(lower);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.52, 16), kurtaMat);
    torso.scale.z = 0.66;
    torso.position.y = 1.04;
    torso.castShadow = true;
    body.add(torso);
    // Wooden walking cane (from attached reference)
    const cane = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.016, 0.88, 8),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.8 })
    );
    cane.position.set(0.3, 0.44, 0.14);
    body.add(cane);
  } else if (kind === 'grandma') {
    headY = 1.42;
    armColor = 0xf2e4cc;
    const sareeMat = new THREE.MeshStandardMaterial({ color: 0x8f2e3b, roughness: 0.82 });
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xf2e4cc, roughness: 0.78 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.29, 0.88, 16), sareeMat);
    skirt.position.y = 0.44;
    skirt.castShadow = true;
    body.add(skirt);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.17, 0.46, 14), borderMat);
    torso.scale.z = 0.68;
    torso.position.y = 1.04;
    body.add(torso);
    const cane = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.016, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: 0x4f3520, roughness: 0.8 })
    );
    cane.position.set(0.28, 0.45, 0.15);
    body.add(cane);
  } else if (kind === 'rickshaw') {
    headY = 1.52;
    armColor = 0x5d7a3a;
    const lungiMat = new THREE.MeshStandardMaterial({ color: 0x35507a, roughness: 0.86 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0x5d7a3a, roughness: 0.82 });
    const gamchaMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.8 });
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.84, 14), lungiMat);
    lower.position.y = 0.42;
    lower.castShadow = true;
    body.add(lower);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.175, 0.56, 16), shirtMat);
    torso.scale.z = 0.66;
    torso.position.y = 1.08;
    torso.castShadow = true;
    body.add(torso);
    const gamcha = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.3), gamchaMat);
    gamcha.position.set(0.2, 1.24, 0.02);
    body.add(gamcha);
  } else {
    headY = 1.54;
    armColor = 0x7c7050;
    const khakiMat = new THREE.MeshStandardMaterial({ color: 0x7c7050, roughness: 0.85 });
    const darkBelt = new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.65 });
    for (const sx of [-0.1, 0.1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.58, 4, 10), khakiMat);
      leg.position.set(sx, 0.41, 0);
      leg.castShadow = true;
      body.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.18, 0.6, 16), khakiMat);
    torso.scale.z = 0.66;
    torso.position.y = 1.1;
    torso.castShadow = true;
    body.add(torso);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.186, 0.186, 0.07, 14), darkBelt);
    belt.scale.z = 0.68;
    belt.position.y = 0.85;
    body.add(belt);
    const lathi = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 1.55, 8),
      new THREE.MeshStandardMaterial({ color: 0x997947, roughness: 0.8 })
    );
    lathi.position.set(0.32, 0.78, 0.14);
    lathi.rotation.z = -0.12;
    body.add(lathi);
  }

  // Smooth capsule arms matching attached reference
  const armMat = new THREE.MeshStandardMaterial({ color: armColor, roughness: 0.82 });
  for (const s of [-1, 1]) {
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.16, 4, 8), armMat);
    upper.position.set(s * 0.23, headY - 0.34, 0);
    upper.rotation.z = s * 0.1;
    body.add(upper);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.16, 4, 8), skinMat);
    fore.position.set(s * 0.255, headY - 0.56, 0.02);
    body.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), skinMat);
    hand.position.set(s * 0.26, headY - 0.68, 0.03);
    body.add(hand);
  }

  const head = new THREE.Group();
  head.position.y = headY;
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), skinMat);
  skull.castShadow = true;
  head.add(skull);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), skinMat);
    ear.position.set(sx * 0.132, -0.005, 0);
    head.add(ear);
  }
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.148, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairCap.position.y = 0.015;
  head.add(hairCap);

  if (kind === 'mother') {
    const veil = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 18, 12, Math.PI * 0.85, Math.PI * 1.3, 0, Math.PI * 0.72),
      new THREE.MeshStandardMaterial({ color: 0xd9902f, roughness: 0.76, side: THREE.DoubleSide })
    );
    veil.rotation.y = Math.PI;
    head.add(veil);
  } else if (kind === 'oldman') {
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), hairMat);
    beard.position.set(0, -0.105, 0.075);
    beard.scale.set(1, 1.15, 0.62);
    head.add(beard);
  } else if (kind === 'grandma') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), hairMat);
    bun.position.set(0, 0.015, -0.145);
    head.add(bun);
  } else if (kind === 'guard') {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.16, 0.095, 12),
      new THREE.MeshStandardMaterial({ color: 0x4d4a3a, roughness: 0.78 })
    );
    cap.position.y = 0.11;
    head.add(cap);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.024, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x26241d, roughness: 0.5 })
    );
    visor.position.set(0, 0.075, 0.13);
    head.add(visor);
  } else if (kind === 'rickshaw') {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.135, 0.025, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.8 })
    );
    band.rotation.x = Math.PI / 2 - 0.25;
    band.position.y = 0.065;
    head.add(band);
  }

  for (const sx of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), eyeWhite);
    eye.position.set(sx, 0.018, 0.128);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), pupilMat);
    pupil.position.set(sx, 0.018, 0.142);
    head.add(pupil);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), skinMat);
  nose.position.set(0, -0.01, 0.14);
  head.add(nose);

  if (showGlow) {
    const npcGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.radialGlow,
        color: kind === 'guard' ? 0xaad4ff : kind === 'mother' ? 0xffa6bf : 0xffcf7a,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    npcGlow.scale.set(1.05, 1.05, 1);
    npcGlow.position.set(0, 1.15, 0.25);
    root.add(npcGlow);
  }

  addContactShadow(root, textures.contactShadow, 0.38, 0.38, 0.48);
  return { root, body, head, kind };
}

// Natural leafy Mango / Neem shade tree (আমগাছ) for open-world courtyards & daytime stroll
export function buildMangoTree(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x56402e, roughness: 0.92 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x245427, roughness: 0.8 });
  const leafMid = new THREE.MeshStandardMaterial({ color: 0x357030, roughness: 0.78 });
  const leafBright = new THREE.MeshStandardMaterial({ color: 0x4b8f38, roughness: 0.75 });
  const mangoMat = new THREE.MeshStandardMaterial({ color: 0xf4b41a, roughness: 0.55 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 2.5, 10), barkMat);
  trunk.position.y = 1.25;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // Subtle branching arms
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + 0.4;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 1.2, 8), barkMat);
    branch.position.set(Math.cos(ang) * 0.42, 2.55, Math.sin(ang) * 0.42);
    branch.rotation.z = -Math.cos(ang) * 0.55;
    branch.rotation.x = Math.sin(ang) * 0.55;
    branch.castShadow = true;
    group.add(branch);
  }

  const puffs: Array<[number, number, number, number, THREE.Material]> = [
    [0, 3.65, 0, 1.35, leafDark],
    [-0.95, 3.25, 0.55, 0.96, leafMid],
    [0.95, 3.3, -0.45, 0.98, leafMid],
    [0.2, 3.45, 0.95, 0.9, leafBright],
    [-0.35, 3.35, -0.95, 0.88, leafDark],
    [0.15, 4.35, 0.1, 0.86, leafBright],
  ];
  for (const [x, y, z, r, m] of puffs) {
    const p = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), m);
    p.position.set(x, y, z);
    p.castShadow = true;
    p.receiveShadow = true;
    group.add(p);
  }

  // Hanging ripe mangoes adding warm authentic color
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), mangoMat);
    m.scale.set(0.85, 1.15, 0.85);
    m.position.set(Math.cos(a) * 1.1, 2.75 + (i % 2) * 0.25, Math.sin(a) * 1.05);
    group.add(m);
  }

  group.scale.setScalar(scale);
  return group;
}

// Neighborhood arched streetlamp (রাস্তার ল্যাম্পপোস্ট)
export function buildStreetLamp(lit: boolean): { root: THREE.Group; bulbMat: THREE.MeshBasicMaterial; light: THREE.PointLight } {
  const root = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x2c333d, roughness: 0.48, metalness: 0.72 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 4.4, 8), steelMat);
  pole.position.y = 2.2;
  pole.castShadow = true;
  root.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.06), steelMat);
  arm.position.set(0.32, 4.35, 0);
  root.add(arm);

  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.14, 10), steelMat);
  hood.position.set(0.62, 4.26, 0);
  root.add(hood);

  const bulbMat = new THREE.MeshBasicMaterial({ color: lit ? 0xfff0b8 : 0x5c636e });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bulbMat);
  bulb.position.set(0.62, 4.15, 0);
  root.add(bulb);

  const light = new THREE.PointLight(0xffcf7a, lit ? 16 : 0, 14, 1.5);
  light.position.set(0.62, 4.05, 0);
  light.castShadow = false;
  root.add(light);

  return { root, bulbMat, light };
}

// Wooden roadside slatted park bench (বসার বেঞ্চ)
export function buildParkBench(textures: NeighborhoodTextures): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodPlank, roughness: 0.78 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.45, metalness: 0.78 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.07, 0.46), woodMat);
  seat.position.y = 0.45;
  seat.castShadow = true;
  seat.receiveShadow = true;
  group.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.34, 0.06), woodMat);
  back.position.set(0, 0.72, -0.2);
  back.rotation.x = -0.14;
  back.castShadow = true;
  group.add(back);

  for (const lx of [-0.72, 0.72]) {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.06), ironMat);
    legF.position.set(lx, 0.225, 0.16);
    group.add(legF);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.06), ironMat);
    legB.position.set(lx, 0.425, -0.18);
    group.add(legB);
  }
  addContactShadow(group, textures.contactShadow, 1.0, 0.45, 0.42);
  return group;
}

// Colorful Bangladeshi fruit & grocery bazar stall (ফলের দোকান / বাজার)
export function buildBazarStall(textures: NeighborhoodTextures): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodPlank, roughness: 0.8 });
  const awningA = new THREE.MeshStandardMaterial({ color: 0xc83e32, roughness: 0.65 });
  const awningB = new THREE.MeshStandardMaterial({ color: 0xfff0cc, roughness: 0.7 });

  for (const [px, pz] of [
    [-1.4, -0.95],
    [1.4, -0.95],
    [-1.4, 0.95],
    [1.4, 0.95],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.35, 8), woodMat);
    post.position.set(px, 1.175, pz);
    post.castShadow = true;
    group.add(post);
  }

  // Striped colorful cloth awning
  for (let i = 0; i < 6; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 2.35), i % 2 === 0 ? awningA : awningB);
    stripe.position.set(-1.35 + i * 0.54, 2.38, 0.05);
    stripe.rotation.x = 0.14;
    stripe.castShadow = true;
    group.add(stripe);
  }

  // Slanted wooden fruit counter
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.86, 1.05), woodMat);
  counter.position.set(0, 0.43, 0.25);
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);

  // Woven baskets of mangoes, oranges & bananas
  const basketMat = new THREE.MeshStandardMaterial({ color: 0x9c7640, roughness: 0.9 });
  const fruitColors = [0xf4b41a, 0xe86f2c, 0x4ca64c, 0xf2d14b];
  fruitColors.forEach((fc, idx) => {
    const bx = -0.95 + idx * 0.64;
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.16, 12), basketMat);
    basket.position.set(bx, 0.94, 0.28);
    group.add(basket);
    const fMat = new THREE.MeshStandardMaterial({ color: fc, roughness: 0.55 });
    for (let j = 0; j < 5; j++) {
      const a = (j / 5) * Math.PI * 2;
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), fMat);
      fruit.position.set(bx + Math.cos(a) * 0.1, 1.04 + (j === 0 ? 0.04 : 0), 0.28 + Math.sin(a) * 0.1);
      group.add(fruit);
    }
  });

  // Clay pots (মাটির হাঁড়ি) beside stall
  const clayMat = new THREE.MeshStandardMaterial({ color: 0xa6593a, roughness: 0.82 });
  for (const [cx, cz, r] of [
    [-1.75, 0.45, 0.22],
    [-1.55, 0.82, 0.16],
  ]) {
    const pot = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), clayMat);
    pot.scale.y = 0.86;
    pot.position.set(cx, r * 0.82, cz);
    pot.castShadow = true;
    group.add(pot);
  }

  addContactShadow(group, textures.contactShadow, 1.85, 1.35, 0.48);
  return group;
}

// Peaceful neighborhood pond with brick ghat steps & floating water lilies (পুকুরঘাট ও শাপলা)
export function buildPond(isDay: boolean): THREE.Group {
  const group = new THREE.Group();
  const bankMat = new THREE.MeshStandardMaterial({ color: isDay ? 0x5c7a3e : 0x263829, roughness: 0.92 });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.16, 24), bankMat);
  rim.position.y = 0.02;
  rim.receiveShadow = true;
  group.add(rim);

  const waterMat = new THREE.MeshStandardMaterial({
    color: isDay ? 0x24829c : 0x102838,
    roughness: 0.14,
    metalness: 0.35,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(3.75, 24), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.11;
  water.receiveShadow = true;
  group.add(water);

  // Brick ghat steps on +X side facing central courtyard
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x8f4e3c, roughness: 0.86 });
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 2.2), brickMat);
    step.position.set(3.9 - i * 0.42, 0.24 - i * 0.07, 0);
    step.receiveShadow = true;
    group.add(step);
  }

  // Lily pads & blooming pink shapla lotus flowers
  const padMat = new THREE.MeshStandardMaterial({ color: 0x2f7d3a, roughness: 0.72 });
  const lotusMat = new THREE.MeshStandardMaterial({
    color: 0xff85a2,
    emissive: isDay ? 0x220810 : 0x000000,
    roughness: 0.5,
  });
  const spots: Array<[number, number, boolean]> = [
    [-1.2, -0.8, true],
    [0.4, 1.3, true],
    [-0.2, -1.6, false],
    [1.3, -0.4, true],
    [-1.9, 1.1, false],
  ];
  for (const [lx, lz, bloom] of spots) {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(lx, 0.13, lz);
    group.add(pad);
    if (bloom) {
      const lotus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), lotusMat);
      lotus.scale.y = 0.65;
      lotus.position.set(lx, 0.22, lz);
      group.add(lotus);
    }
  }

  return group;
}

// Soft floating objective beacon ring for Open-World Missions
export function buildMissionMarker(color: number, textures: NeighborhoodTextures): THREE.Group {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.1;
  ring.name = 'markerRing';
  group.add(ring);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.radialGlow,
      color,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glow.scale.set(1.3, 1.3, 1);
  glow.position.y = 2.05;
  glow.name = 'markerOrb';
  group.add(glow);

  return group;
}
