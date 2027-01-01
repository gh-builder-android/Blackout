import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';
import { ItemKind, NpcKind } from './levels';
import { NeighborhoodTextures } from './textures';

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
  kind: NpcKind;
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

// Player character (ভাই) - articulated 3rd person character with hip/knee/shoulder/elbow joints & phone torch
export function buildPlayer(textures: NeighborhoodTextures): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0x9b6848, roughness: 0.68, metalness: 0.02 });
  const panjabiMat = new THREE.MeshStandardMaterial({ color: 0x456078, roughness: 0.84, metalness: 0.03 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.88, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.88 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2e2119, roughness: 0.75 });

  // Pelvis pivot
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), pantsMat);
  pelvis.position.y = 0.86;
  pelvis.castShadow = true;
  body.add(pelvis);

  // Upper torso/chest group (independent lean & counter-twist during walking)
  const chest = new THREE.Group();
  chest.position.y = 0.94;
  body.add(chest);

  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.56, 0.24, 4, 0.09), panjabiMat);
  torso.position.y = 0.28;
  torso.castShadow = true;
  chest.add(torso);

  // Subtle lower kurta/panjabi hem & embroidered collar placket
  const hem = new THREE.Mesh(new RoundedBoxGeometry(0.43, 0.18, 0.25, 3, 0.07), panjabiMat);
  hem.position.y = -0.02;
  chest.add(hem);
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.72 });
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.05, 10), collarMat);
  collar.position.set(0, 0.57, 0);
  chest.add(collar);
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.025), collarMat);
  placket.position.set(0, 0.42, -0.125);
  chest.add(placket);

  // Articulated neck & expressive head (facing -Z)
  const head = new THREE.Group();
  head.position.set(0, 0.6, 0);
  chest.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.1, 8), skinMat);
  neck.position.y = 0.03;
  head.add(neck);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), skinMat);
  headMesh.position.y = 0.17;
  headMesh.castShadow = true;
  head.add(headMesh);

  // Hair cap + soft front fringe tuft
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hair.position.set(0, 0.2, 0.02);
  head.add(hair);
  const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.08), hairMat);
  fringe.position.set(0, 0.255, -0.11);
  fringe.rotation.x = 0.22;
  head.add(fringe);

  // Clear eyes, eyebrows, nose, gentle mouth (facing forward -Z)
  const bEyeMat = new THREE.MeshBasicMaterial({ color: 0xf4efe8 });
  const bPupilMat = new THREE.MeshBasicMaterial({ color: 0x151110 });
  for (const sx of [-0.05, 0.05]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), bEyeMat);
    eye.position.set(sx, 0.185, -0.136);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), bPupilMat);
    pupil.position.set(sx, 0.185, -0.15);
    head.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.012, 0.014), hairMat);
    brow.position.set(sx, 0.22, -0.134);
    head.add(brow);
  }
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.04, 0.028), skinMat);
  nose.position.set(0, 0.16, -0.148);
  head.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.012, 0.014), new THREE.MeshBasicMaterial({ color: 0x5c342b }));
  mouth.position.set(0, 0.118, -0.138);
  head.add(mouth);

  // Articulated Legs: Hip -> Thigh -> Knee -> Shin -> Foot
  const makeLeg = (x: number) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.84, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.080, 0.36, 6, 12), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), pantsMat);
    knee.add(kneeCap);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.32, 6, 12), pantsMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.135, 0.085, 0.23, 3, 0.04), shoeMat);
    shoe.position.set(0, -0.39, -0.045); // toe faces forward (-Z)
    shoe.castShadow = true;
    knee.add(shoe);

    body.add(hip);
    return { hip, knee };
  };
  const leftLegParts = makeLeg(-0.115);
  const rightLegParts = makeLeg(0.115);

  // Articulated Left Arm: Shoulder -> UpperArm -> Elbow -> Forearm -> Hand
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.245, 0.49, 0);
  leftArm.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), panjabiMat)); // কাঁধের জোড়া
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.057, 0.25, 6, 12), panjabiMat);
  lUpper.position.y = -0.14;
  lUpper.castShadow = true;
  leftArm.add(lUpper);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.29, 0);
  leftArm.add(leftElbow);
  const lElbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), panjabiMat);
  leftElbow.add(lElbowBall);
  const lFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.23, 6, 12), skinMat);
  lFore.position.y = -0.135;
  leftElbow.add(lFore);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
  lHand.position.y = -0.285;
  leftElbow.add(lHand);
  chest.add(leftArm);

  // Articulated Right Arm holding smartphone torch pointed straight forward (-Z)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.245, 0.49, 0);
  rightArm.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), panjabiMat)); // কাঁধের জোড়া
  rightArm.rotation.x = 0.62; // slight forward lift from shoulder
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.057, 0.25, 6, 12), panjabiMat);
  rUpper.position.y = -0.14;
  rUpper.castShadow = true;
  rightArm.add(rUpper);

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.29, 0);
  rightElbow.rotation.x = 0.88; // forearm bends up-forward aiming phone ahead (-Z)
  rightArm.add(rightElbow);
  const rElbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), panjabiMat);
  rightElbow.add(rElbowBall);
  const rFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.23, 6, 12), skinMat);
  rFore.position.y = -0.135;
  rightElbow.add(rFore);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
  rHand.position.y = -0.285;
  rightElbow.add(rHand);

  // Smartphone mesh gripped at hand tip
  const phoneBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.078, 0.135, 0.022),
    new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.25, metalness: 0.72 })
  );
  phoneBody.position.set(0, -0.34, 0.02);
  rightElbow.add(phoneBody);

  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.064, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x9bd0ff })
  );
  phoneScreen.position.set(0, -0.34, 0.032);
  rightElbow.add(phoneScreen);

  // Glowing rear LED flash point pointing forward toward -Z!
  const phoneLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff7dd })
  );
  phoneLed.position.set(0, -0.39, -0.015);
  rightElbow.add(phoneLed);

  const torchOrigin = new THREE.Object3D();
  torchOrigin.position.set(0, -0.395, -0.035);
  rightElbow.add(torchOrigin);

  chest.add(rightArm);
  addContactShadow(root, textures.contactShadow, 0.42, 0.42, 0.5);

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

// Little sister (ছোট বোন - মিতু) wearing warm marigold/crimson jama with articulated elbow wave
export function buildSister(textures: NeighborhoodTextures): SisterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xa46f50, roughness: 0.65, metalness: 0.02 });
  const jamaMat = new THREE.MeshStandardMaterial({ color: 0xf0a828, roughness: 0.75, metalness: 0.04 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xc83737, roughness: 0.72, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x151110, roughness: 0.85 });

  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 12), jamaMat);
  skirt.position.y = 0.44;
  skirt.castShadow = true;
  body.add(skirt);

  const border = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.025, 6, 16), trimMat);
  border.rotation.x = Math.PI / 2;
  border.position.y = 0.17;
  body.add(border);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 10), jamaMat);
  torso.position.y = 0.72;
  torso.castShadow = true;
  body.add(torso);

  for (const fx of [-0.08, 0.08]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.14), trimMat);
    foot.position.set(fx, 0.05, 0.05);
    body.add(foot);
  }

  const head = new THREE.Group();
  head.position.y = 1.02;
  body.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), skinMat);
  headMesh.castShadow = true;
  head.add(headMesh);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hair.position.set(0, 0.02, -0.01);
  head.add(hair);

  // Expressive gentle face on sister (facing +Z in local rig)
  const sEyeMat = new THREE.MeshBasicMaterial({ color: 0xf7f2ea });
  const sPupilMat = new THREE.MeshBasicMaterial({ color: 0x161110 });
  for (const sx of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), sEyeMat);
    eye.position.set(sx, 0.015, 0.125);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), sPupilMat);
    pupil.position.set(sx, 0.015, 0.14);
    head.add(pupil);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.01, 0.012), hairMat);
    brow.position.set(sx, 0.048, 0.126);
    brow.rotation.z = sx < 0 ? 0.18 : -0.18;
    head.add(brow);
  }
  const bindi = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), new THREE.MeshBasicMaterial({ color: 0xd93829 }));
  bindi.position.set(0, 0.056, 0.132);
  head.add(bindi);
  const sMouth = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.01, 0.012), new THREE.MeshBasicMaterial({ color: 0x7a3832 }));
  sMouth.position.set(0, -0.045, 0.126);
  head.add(sMouth);

  // Small red scarf/orna draped warmly around shoulders
  const orna = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.032, 6, 14), trimMat);
  orna.rotation.x = Math.PI / 2;
  orna.position.set(0, 0.86, 0);
  body.add(orna);

  for (const side of [-1, 1]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), hairMat);
    puff.position.set(side * 0.15, 0.01, -0.04);
    head.add(puff);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.04), trimMat);
    ribbon.position.set(side * 0.135, 0.045, -0.02);
    head.add(ribbon);
  }

  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.3, 8), skinMat);
  leftArm.position.set(-0.18, 0.72, 0.08);
  leftArm.rotation.z = -0.35;
  leftArm.rotation.x = 0.6;
  body.add(leftArm);

  // Articulated right shoulder + elbow for natural waving
  const waveArm = new THREE.Group();
  waveArm.position.set(0.17, 0.8, 0);
  const wUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.18, 8), skinMat);
  wUpper.position.y = -0.08;
  waveArm.add(wUpper);

  const waveElbow = new THREE.Group();
  waveElbow.position.set(0, -0.17, 0);
  const wFore = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.18, 8), skinMat);
  wFore.position.y = -0.09;
  waveElbow.add(wFore);
  const wHand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), skinMat);
  wHand.position.y = -0.19;
  waveElbow.add(wHand);
  waveArm.add(waveElbow);
  body.add(waveArm);

  addContactShadow(root, textures.contactShadow, 0.34, 0.34, 0.48);
  return { root, body, waveArm, waveElbow, head };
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

// Helpful neighborhood NPCs: grandma (দাদি), rickshaw puller (রিকশাওয়ালা), night guard (পাহারাদার)
export function buildNpc(kind: NpcKind, textures: NeighborhoodTextures): NpcRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({
    color: kind === 'grandma' ? 0x996d52 : kind === 'rickshaw' ? 0x805136 : 0x8b5d40,
    roughness: 0.72,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: kind === 'grandma' ? 0xdad5cd : 0x1e1a18, roughness: 0.88 });
  const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xf4eee6 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x151210 });

  if (kind === 'grandma') {
    const sareeMat = new THREE.MeshStandardMaterial({ color: 0x8f2e3b, roughness: 0.82 });
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xf2e4cc, roughness: 0.78 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.92, 12), sareeMat);
    skirt.position.y = 0.46;
    skirt.castShadow = true;
    body.add(skirt);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.24), borderMat);
    torso.position.y = 1.08;
    body.add(torso);
    const shawl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.28), sareeMat);
    shawl.position.set(0, 1.24, 0.02);
    body.add(shawl);
    // Walking cane
    const cane = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 0.96, 6),
      new THREE.MeshStandardMaterial({ color: 0x4f3520, roughness: 0.8 })
    );
    cane.position.set(0.28, 0.48, 0.16);
    body.add(cane);
  } else if (kind === 'rickshaw') {
    const lungiMat = new THREE.MeshStandardMaterial({ color: 0x265947, roughness: 0.86 });
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x3b728c, roughness: 0.82 });
    const gamchaMat = new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.82 });
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.86, 10), lungiMat);
    lower.position.y = 0.43;
    body.add(lower);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.25), vestMat);
    torso.position.y = 1.12;
    torso.castShadow = true;
    body.add(torso);
    const gamcha = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.32), gamchaMat);
    gamcha.position.set(0.2, 1.26, 0.02);
    body.add(gamcha);
  } else {
    // Night guard (পাহারাদার) with khaki uniform & bamboo lathi
    const khakiMat = new THREE.MeshStandardMaterial({ color: 0x7c7050, roughness: 0.85 });
    const darkBelt = new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.65 });
    for (const sx of [-0.11, 0.11]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.068, 0.82, 8), khakiMat);
      leg.position.set(sx, 0.41, 0);
      body.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.26), khakiMat);
    torso.position.y = 1.12;
    torso.castShadow = true;
    body.add(torso);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.28), darkBelt);
    belt.position.y = 0.86;
    body.add(belt);
    const lathi = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 1.55, 6),
      new THREE.MeshStandardMaterial({ color: 0x997947, roughness: 0.8 })
    );
    lathi.position.set(0.32, 0.78, 0.14);
    lathi.rotation.z = -0.12;
    body.add(lathi);
  }

  const head = new THREE.Group();
  head.position.y = kind === 'grandma' ? 1.46 : 1.58;
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), skinMat);
  head.add(skull);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.162, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairCap.position.y = 0.02;
  head.add(hairCap);
  if (kind === 'grandma') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), hairMat);
    bun.position.set(0, 0.02, -0.16);
    head.add(bun);
  } else if (kind === 'guard') {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.175, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x4d4a3a, roughness: 0.78 })
    );
    cap.position.y = 0.12;
    head.add(cap);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.025, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x26241d, roughness: 0.5 })
    );
    visor.position.set(0, 0.08, 0.14);
    head.add(visor);
  } else if (kind === 'rickshaw') {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.152, 0.024, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.8 })
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.06;
    head.add(band);
  }

  for (const sx of [-0.052, 0.052]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), eyeWhite);
    eye.position.set(sx, 0.02, 0.14);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), pupilMat);
    pupil.position.set(sx, 0.02, 0.154);
    head.add(pupil);
  }

  // Subtle warm lantern dot beside NPC so players notice them at night
  const npcGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.radialGlow,
      color: kind === 'guard' ? 0xaad4ff : 0xffcf7a,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  npcGlow.scale.set(1.1, 1.1, 1);
  npcGlow.position.set(0, 1.15, 0.25);
  root.add(npcGlow);

  addContactShadow(root, textures.contactShadow, 0.38, 0.38, 0.48);
  return { root, body, head, kind };
}
