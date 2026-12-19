import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Camera, Focus, Hand, Info, Maximize2, Minimize2, RotateCcw, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import avatarUrl from "./assets/avatar.webp";
import discordMain from "./assets/discord/main.png";
import discordNo1 from "./assets/discord/no1.png";
import discordNo2 from "./assets/discord/no2.png";
import discordNo3 from "./assets/discord/no3.png";
import discordNo4 from "./assets/discord/no4.png";
import discordNo5 from "./assets/discord/no5.png";
import discordNo6 from "./assets/discord/no6.png";

/** Placeholder avatar images bundled with this public copy.
 * The real member avatars are not included; each entry is a solid-color
 * initial placeholder. Replace the files under assets/ to use real images. */
export const MEMBER_AVATARS: Record<string, string> = {
  main: discordMain,
  no1: discordNo1,
  no2: discordNo2,
  no3: discordNo3,
  no4: discordNo4,
  no5: discordNo5,
  no6: discordNo6,
};
export const memberAvatar = (id: string): string => MEMBER_AVATARS[id] ?? avatarUrl;

export type OfficeProject = { id: number; name: string; detail: string; status: "active" | "attention" | "done" };
export type OfficeTeamMember = { id: string; name: string; tasks: string[] };
export type OfficeSnapshot = {
  memory: { sizeKb: number; lines: number; fileCount: number; updatedLabel: string };
  spaces: { name: string; note: string }[];
  skills: { name: string; custom: boolean }[];
  tasks: { name: string; schedule: string; enabled: boolean }[];
  services: { name: string; status: string }[];
  team: OfficeTeamMember[];
};

export const MEMBER_COLORS: Record<string, number> = {
  main: 0x0f7e8c,
  no1: 0x2563eb,
  no2: 0x059669,
  no3: 0xd97706,
  no4: 0x7c3aed,
  no5: 0xdb2777,
  no6: 0x0891b2,
};
export const memberColor = (id: string): number => MEMBER_COLORS[id] ?? 0x64748b;
export const memberColorCss = (id: string): string => `#${memberColor(id).toString(16).padStart(6, "0")}`;

type RoomKey = "all" | "memory" | "spaces" | "control" | "skills" | "reception" | "team" | "projects";

const ROOM_VIEWS: Record<RoomKey, { label: string; pos: [number, number, number]; target: [number, number, number] }> = {
  all: { label: "全体", pos: [20, 18, 25], target: [0, 0, 4] },
  memory: { label: "メモリーの部屋", pos: [-10.5, 8, 4], target: [-10.5, 0.6, -8.5] },
  spaces: { label: "スペース展示室", pos: [0, 8, 4], target: [0, 0.6, -8.5] },
  control: { label: "定期タスク管制室", pos: [10.5, 8, 4], target: [10.5, 0.6, -8.5] },
  skills: { label: "スキル書庫", pos: [-10.5, 8, 13], target: [-10.5, 0.6, 1.5] },
  reception: { label: "連携サービス受付", pos: [10.5, 8, 13], target: [10.5, 0.6, 1.5] },
  team: { label: "チームエリア", pos: [0, 7.5, 14], target: [0, 0.5, 1.75] },
  projects: { label: "プロジェクトフロア", pos: [0, 12, 30], target: [0, 0.4, 14] },
};

const STATUS_COLOR: Record<OfficeProject["status"], number> = {
  active: 0x2f9e6e,
  attention: 0xd97706,
  done: 0x94a3b8,
};
/** Camera pose for the "all" view, fitted so the whole building fits any aspect. */
function allViewPose(aspect: number): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const vfov = THREE.MathUtils.degToRad(46);
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * Math.max(0.4, aspect));
  const dist = Math.max(19.5 / Math.tan(hfov / 2), 16.5 / Math.tan(vfov / 2)) * 1.12;
  const dir = new THREE.Vector3(20, 18, 25).normalize();
  const target = new THREE.Vector3(0, 0, 4);
  return { pos: target.clone().add(dir.multiplyScalar(dist)), target };
}

const STATUS_LABEL: Record<OfficeProject["status"], string> = {
  active: "進行中",
  attention: "要対応",
  done: "完了",
};

function makeLabelSprite(text: string, sub: string, bg: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(6, 6, 500, 148, 28);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = 5;
    g.stroke();
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.font = "700 52px 'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic',sans-serif";
    g.fillText(text, 256, 74);
    g.font = "500 34px 'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic',sans-serif";
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.fillText(sub, 256, 126);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.6, 1.44, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/**
 * Circular-cropped texture of a member's avatar. Draws the image
 * into a round clip on a canvas (white ring included) so the 3D face reads
 * as a round icon.
 */
function makeCircleAvatarTexture(id: string): THREE.Texture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const draw = (img?: HTMLImageElement) => {
    const g = canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, size, size);
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
    g.closePath();
    g.save();
    g.clip();
    if (img) {
      g.drawImage(img, 0, 0, size, size);
    } else {
      g.fillStyle = memberColorCss(id);
      g.fillRect(0, 0, size, size);
    }
    g.restore();
    g.lineWidth = 8;
    g.strokeStyle = "#ffffff";
    g.stroke();
    tex.needsUpdate = true;
  };
  draw();
  const img = new Image();
  img.onload = () => draw(img);
  img.src = memberAvatar(id);
  return tex;
}

/** Name plate for a team seat: the member's avatar beside their name. */
function makeMemberPlate(member: OfficeTeamMember): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const draw = (img?: HTMLImageElement) => {
    const g = canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, 512, 160);
    g.fillStyle = memberColorCss(member.id);
    g.beginPath();
    g.roundRect(6, 6, 500, 148, 28);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = 5;
    g.stroke();
    // avatar circle on the left
    g.save();
    g.beginPath();
    g.arc(84, 80, 56, 0, Math.PI * 2);
    g.closePath();
    g.clip();
    if (img) g.drawImage(img, 28, 24, 112, 112);
    else { g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(28, 24, 112, 112); }
    g.restore();
    g.beginPath();
    g.arc(84, 80, 56, 0, Math.PI * 2);
    g.lineWidth = 6;
    g.strokeStyle = "#ffffff";
    g.stroke();
    g.fillStyle = "#ffffff";
    g.textAlign = "left";
    g.font = "700 54px 'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic',sans-serif";
    g.fillText(member.name, 164, 82);
    g.font = "500 32px 'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic',sans-serif";
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.fillText(`担当 ${member.tasks.length}件`, 166, 128);
    tex.needsUpdate = true;
  };
  draw();
  const img = new Image();
  img.onload = () => draw(img);
  img.src = memberAvatar(member.id);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.6, 1.44, 1);
  sprite.renderOrder = 10;
  return sprite;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();

function box(
  w: number, h: number, d: number,
  color: number,
  opts: { rough?: number; metal?: number; x?: number; y?: number; z?: number; rounded?: number; cast?: boolean } = {},
): THREE.Mesh {
  const gkey = `${w}|${h}|${d}|${opts.rounded ?? 0}`;
  let geo = geoCache.get(gkey);
  if (!geo) {
    geo = opts.rounded ? new RoundedBoxGeometry(w, h, d, 2, opts.rounded) : new THREE.BoxGeometry(w, h, d);
    geoCache.set(gkey, geo);
  }
  const mkey = `${color}|${opts.rough ?? 0.75}|${opts.metal ?? 0}`;
  let mat = matCache.get(mkey);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.75, metalness: opts.metal ?? 0 });
    matCache.set(mkey, mat);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(opts.x ?? 0, opts.y ?? h / 2, opts.z ?? 0);
  mesh.castShadow = opts.cast ?? false;
  mesh.receiveShadow = true;
  return mesh;
}

/** A low partition wall with a doorway gap, built from segments along one axis. */
function wallRun(
  length: number, height: number, color: number,
  doorAt: number | null, doorWidth = 1.7,
): THREE.Group {
  const group = new THREE.Group();
  const t = 0.18;
  const segments: [number, number][] = [];
  if (doorAt === null) {
    segments.push([-length / 2, length / 2]);
  } else {
    const d0 = doorAt - doorWidth / 2;
    const d1 = doorAt + doorWidth / 2;
    if (d0 > -length / 2) segments.push([-length / 2, d0]);
    if (d1 < length / 2) segments.push([d1, length / 2]);
    const lintel = box(doorWidth, height - 2.05, t, color, { y: 2.05 + (height - 2.05) / 2 });
    lintel.position.x = doorAt;
    group.add(lintel);
  }
  for (const [a, b] of segments) {
    const seg = box(b - a, height, t, color, {});
    seg.position.x = (a + b) / 2;
    group.add(seg);
  }
  const cap = box(length, 0.09, t + 0.1, 0x5b6b62, { y: height + 0.045 });
  group.add(cap);
  return group;
}

function roomShell(
  cx: number, cz: number, w: number, d: number,
  floorColor: number, wallColor: number,
  doors: { north?: number | null; south?: number | null; west?: number | null; east?: number | null } = {},
): THREE.Group {
  const group = new THREE.Group();
  const floor = box(w, 0.12, d, floorColor, { rough: 0.9, y: 0.06 });
  group.add(floor);
  floor.position.set(cx, 0.06, cz);
  const H = 2.6;
  const north = wallRun(w, H, wallColor, doors.north ?? null);
  north.position.set(cx, 0, cz - d / 2);
  group.add(north);
  const south = wallRun(w, H, wallColor, doors.south ?? null);
  south.position.set(cx, 0, cz + d / 2);
  group.add(south);
  const west = wallRun(d, H, wallColor, doors.west ?? null);
  west.rotation.y = Math.PI / 2;
  west.position.set(cx - w / 2, 0, cz);
  group.add(west);
  const east = wallRun(d, H, wallColor, doors.east ?? null);
  east.rotation.y = Math.PI / 2;
  east.position.set(cx + w / 2, 0, cz);
  group.add(east);
  return group;
}

/** Bookshelf: frame meshes + ONE InstancedMesh for all book spines. */
function bookshelf(width: number, rows: number, palette: number[], seed: number): THREE.Group {
  const group = new THREE.Group();
  group.add(box(width, 2.2, 0.42, 0x8a5a2b, { rough: 0.6, cast: true }));
  const inner = box(width - 0.16, 2.04, 0.36, 0x5f3d1c, { rough: 0.8, y: 1.1 });
  inner.position.z = 0.02;
  group.add(inner);
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const books: { x: number; y: number; w: number; h: number; c: number }[] = [];
  for (let r = 0; r < rows; r++) {
    const yBase = rows === 1 ? 0.18 : 0.22 + r * (1.8 / rows);
    let x = -width / 2 + 0.22;
    while (x < width / 2 - 0.3) {
      const bw = 0.09 + rnd() * 0.07;
      const bh = 0.42 + rnd() * 0.3;
      books.push({ x: x + bw / 2, y: yBase + bh / 2, w: bw, h: bh, c: palette[Math.floor(rnd() * palette.length)] ?? 0xc2410c });
      x += bw + 0.015;
    }
    group.add(box(width - 0.14, 0.05, 0.38, 0x8a5a2b, { y: yBase - 0.025 }));
  }
  const inst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.55 }),
    books.length,
  );
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  books.forEach((b, i) => {
    m4.compose(new THREE.Vector3(b.x, b.y, 0.05), q, new THREE.Vector3(b.w, b.h, 0.26));
    inst.setMatrixAt(i, m4);
    inst.setColorAt(i, col.setHex(b.c));
  });
  inst.receiveShadow = true;
  group.add(inst);
  return group;
}

type FloorRefs = {
  flags: THREE.InstancedMesh;
  flagBase: { x: number; y: number; z: number }[];
  deskPositions: { x: number; z: number }[];
  pickMeshes: THREE.Object3D[];
};

/** Project floor: every repeated desk part is a single InstancedMesh. */
function buildProjectFloor(projects: OfficeProject[], avatarTex: THREE.Texture): { group: THREE.Group; refs: FloorRefs } {
  const group = new THREE.Group();
  const n = projects.length;
  // Grid must stay inside the widened project floor room (x ±16, z 6.25–21.75):
  // 9 columns x up to 6 rows at this pitch holds 54 desks.
  const cols = 9;
  const cellW = 3.35;
  const cellD = 2.45;
  const startX = -((cols - 1) * cellW) / 2;
  const positions = projects.map((_, i) => ({
    x: startX + (i % cols) * cellW,
    z: 8.6 + Math.floor(i / cols) * cellD,
  }));

  const std = (color: number, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const mkInst = (geo: THREE.BufferGeometry, mat: THREE.Material, items: { x: number; y: number; z: number }[], cast = false) => {
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    const m4 = new THREE.Matrix4();
    items.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); inst.setMatrixAt(i, m4); });
    inst.castShadow = cast;
    inst.receiveShadow = true;
    group.add(inst);
    return inst;
  };
  const at = (dx: number, dy: number, dz: number) => positions.map((p) => ({ x: p.x + dx, y: dy, z: p.z + dz }));

  const tops = mkInst(new RoundedBoxGeometry(1.7, 0.09, 0.85, 2, 0.02), std(0xe7c99a, 0.5), at(0, 0.86, 0), true);
  mkInst(new THREE.BoxGeometry(0.07, 0.74, 0.8), std(0x9a7a4a, 0.7), [...at(-0.78, 0.49, 0), ...at(0.78, 0.49, 0)]);
  mkInst(new THREE.BoxGeometry(0.62, 0.4, 0.05), std(0x1e293b, 0.35), at(0, 1.24, -0.18));
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0b2530, emissive: 0x38bdf8, emissiveIntensity: 0.55, roughness: 0.4 });
  mkInst(new THREE.PlaneGeometry(0.54, 0.32), screenMat, at(0, 1.24, -0.15));
  mkInst(new THREE.BoxGeometry(0.08, 0.18, 0.08), std(0x334155, 0.5), at(0, 1.0, -0.18));
  mkInst(new THREE.BoxGeometry(0.5, 0.03, 0.18), std(0xe2e8f0, 0.5), at(0, 0.92, 0.08));
  mkInst(new THREE.CylinderGeometry(0.022, 0.022, 1.05, 8), std(0x64748b, 0.4, 0.6), at(-0.8, 1.42, -0.36));
  mkInst(new RoundedBoxGeometry(0.46, 0.07, 0.44, 2, 0.03), std(0x475569, 0.6), at(0, 0.58, 0.78));
  mkInst(new RoundedBoxGeometry(0.46, 0.55, 0.07, 2, 0.03), std(0x475569, 0.6), at(0, 0.9, 0.99));

  // Flags: geometry pre-translated so the pole edge is the rotation pivot.
  const flagGeo = new THREE.PlaneGeometry(0.52, 0.3);
  flagGeo.translate(0.27, 0, 0);
  const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 });
  const flags = new THREE.InstancedMesh(flagGeo, flagMat, n);
  const flagBase = positions.map((p) => ({ x: p.x - 0.8, y: 1.8, z: p.z - 0.36 }));
  const col = new THREE.Color();
  projects.forEach((p, i) => { flags.setColorAt(i, col.setHex(STATUS_COLOR[p.status])); });
  flags.receiveShadow = true;
  group.add(flags);

  // Workers (sprite + torso) on every 4th desk
  projects.forEach((p, i) => {
    if (i % 4 !== 0) return;
    const pos = positions[i];
    if (!pos) return;
    const body = box(0.34, 0.42, 0.2, 0x0f7e8c, { y: 0.8, rounded: 0.06 });
    body.position.set(pos.x, 0.8, pos.z + 0.8);
    group.add(body);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: avatarTex, transparent: true }));
    sp.scale.set(0.52, 0.52, 1);
    sp.position.set(pos.x, 1.18, pos.z + 0.8);
    group.add(sp);
    void p;
  });

  return {
    group,
    refs: {
      flags,
      flagBase,
      deskPositions: positions.map((p) => ({ x: p.x, z: p.z + 0.3 })),
      pickMeshes: [tops],
    },
  };
}

/** Whiteboard texture listing a member's current assignments. */
function makeBoardTexture(member: OfficeTeamMember): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 360;
  const g = canvas.getContext("2d");
  const css = memberColorCss(member.id);
  if (g) {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 512, 360);
    g.strokeStyle = "#94a3b8";
    g.lineWidth = 6;
    g.strokeRect(3, 3, 506, 354);
    g.fillStyle = css;
    g.fillRect(0, 0, 512, 64);
    g.fillStyle = "#ffffff";
    g.font = "700 34px 'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic',sans-serif";
    g.textAlign = "left";
    g.fillText(`${member.name} の担当`, 22, 44);
    g.font = "500 25px 'Hiragino Kaku Gothic ProN','Hiragino Sans','Yu Gothic',sans-serif";
    g.fillStyle = "#1c2b33";
    const shown = member.tasks.slice(0, 5);
    shown.forEach((t, i) => {
      const text = t.length > 21 ? `${t.slice(0, 21)}…` : t;
      g.fillText(`・${text}`, 18, 108 + i * 42);
    });
    if (member.tasks.length > shown.length) {
      g.fillStyle = "#64748b";
      g.fillText(`ほか ${member.tasks.length - shown.length} 件（タップで詳細）`, 18, 108 + shown.length * 42);
    }
    if (member.tasks.length === 0) {
      g.fillStyle = "#64748b";
      g.fillText("担当は未登録です", 18, 108);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

type TeamRefs = {
  group: THREE.Group;
  positions: Map<string, { x: number; z: number }>;
};

/** Team area: one desk + avatar + assignment whiteboard per member. */
function buildTeamArea(team: OfficeTeamMember[]): { group: THREE.Group; refs: TeamRefs } {
  const group = new THREE.Group();
  const positions = new Map<string, { x: number; z: number }>();
  const cols = 3;
  team.forEach((member, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = (col - 1) * 3.3;
    const z = -2.2 + row * 3.5;
    positions.set(member.id, { x, z: z + 0.3 });
    const desk = new THREE.Group();
    desk.position.set(x, 0.12, z);
    const color = memberColor(member.id);
    const top = box(2.1, 0.09, 0.95, 0xe7c99a, { rough: 0.5, rounded: 0.02, cast: true });
    top.position.set(0, 0.74, 0);
    desk.add(top);
    for (const px of [-0.72, 0.72]) {
      const panel = box(0.07, 0.7, 0.72, 0x9a7a4a, { rough: 0.7 });
      panel.position.set(px, 0.37, 0);
      desk.add(panel);
    }
    const mon = box(0.6, 0.38, 0.05, 0x1e293b, { rough: 0.35 });
    mon.position.set(-0.3, 1.1, -0.16);
    desk.add(mon);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x0b2530, emissive: color, emissiveIntensity: 0.5, roughness: 0.4 }),
    );
    screen.position.set(-0.3, 1.1, -0.13);
    desk.add(screen);
    const kb = box(0.48, 0.03, 0.17, 0xe2e8f0, { rough: 0.5 });
    kb.position.set(-0.3, 0.8, 0.1);
    desk.add(kb);
    // papers in the member color
    const paper = box(0.42, 0.02, 0.55, color, { rough: 0.6 });
    paper.position.set(0.45, 0.8, 0.05);
    paper.rotation.y = 0.25;
    desk.add(paper);
    const chairSeat = box(0.44, 0.07, 0.42, 0x475569, { rounded: 0.03 });
    chairSeat.position.set(0, 0.46, 0.72);
    desk.add(chairSeat);
    const chairBack = box(0.44, 0.52, 0.07, 0x475569, { rounded: 0.03 });
    chairBack.position.set(0, 0.76, 0.92);
    desk.add(chairBack);
    const body = box(0.34, 0.42, 0.2, color, { rounded: 0.06 });
    body.position.set(0, 0.68, 0.72);
    desk.add(body);
    const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeCircleAvatarTexture(member.id), transparent: true }));
    face.scale.set(0.56, 0.56, 1);
    face.position.set(0, 1.06, 0.72);
    desk.add(face);
    // assignment whiteboard on a stand beside the desk (mirrored on the
    // rightmost column so it stays inside the room)
    const boardGroup = new THREE.Group();
    const boardSide = col === cols - 1 ? -1 : 1;
    boardGroup.position.set(1.32 * boardSide, 0, 0.15);
    boardGroup.rotation.y = -0.35 * boardSide;
    const legL = box(0.05, 1.5, 0.05, 0x64748b, { metal: 0.5, rough: 0.4 });
    legL.position.set(-0.5, 0.75, 0);
    boardGroup.add(legL);
    const legR = box(0.05, 1.5, 0.05, 0x64748b, { metal: 0.5, rough: 0.4 });
    legR.position.set(0.5, 0.75, 0);
    boardGroup.add(legR);
    const boardFrame = box(1.3, 0.95, 0.05, color, { rough: 0.45 });
    boardFrame.position.set(0, 1.32, 0);
    boardGroup.add(boardFrame);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 0.85),
      new THREE.MeshStandardMaterial({ map: makeBoardTexture(member), roughness: 0.35 }),
    );
    board.position.set(0, 1.32, 0.035);
    boardGroup.add(board);
    desk.add(boardGroup);
    // name plate sprite (Discord avatar + name)
    const plate = makeMemberPlate(member);
    plate.scale.set(2.7, 0.84, 1);
    plate.position.set(0, 2.35, 0.2);
    desk.add(plate);
    desk.traverse((o) => { o.userData.memberId = member.id; });
    group.add(desk);
  });
  return { group, refs: { group, positions } };
}

export function Office3D({
  snapshot,
  projects,
  selectedId,
  onSelectProject,
  selectedMemberId,
  onSelectMember,
}: {
  snapshot: OfficeSnapshot;
  projects: OfficeProject[];
  selectedId: number | null;
  onSelectProject: (id: number | null) => void;
  selectedMemberId: string | null;
  onSelectMember: (id: string | null) => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<{
    renderer: THREE.WebGLRenderer;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    screens: THREE.Mesh[];
    raycaster: THREE.Raycaster;
    animId: number;
    floor: FloorRefs;
    team: TeamRefs;
  } | null>(null);
  const camAnimRef = useRef<{ fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTg: THREE.Vector3; toTg: THREE.Vector3; start: number; dur: number } | null>(null);
  const [view, setView] = useState<RoomKey>("all");
  const [autoRotate, setAutoRotate] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [webglError, setWebglError] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<number | null>(selectedId);
  selectedRef.current = selectedId;
  const selectedMemberRef = useRef<string | null>(selectedMemberId);
  selectedMemberRef.current = selectedMemberId;
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const aspectRef = useRef(1);
  const lastInteractRef = useRef(0);

  const dataKey = JSON.stringify({
    m: snapshot.memory.fileCount,
    sp: snapshot.spaces.length,
    sk: snapshot.skills.map((s) => (s.custom ? 1 : 0)).join(""),
    tk: snapshot.tasks.map((t) => (t.enabled ? 1 : 0)).join(""),
    sv: snapshot.services.map((s) => s.status).join("|"),
    tm: snapshot.team.map((m) => `${m.id}:${m.tasks.join("、")}`).join("|"),
    pj: projects.map((p) => `${p.id}:${p.status}`).join(","),
  });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setWebglError("この端末では3D表示（WebGL）が使えませんでした。下の各部屋パネルとプロジェクトフロアはそのまま使えます。");
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // Casters never move (flags/screens animate but cast no shadow), so the
    // shadow map is rendered once instead of every frame.
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcfe0d3);
    scene.fog = new THREE.Fog(0xcfe0d3, 60, 120);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 220);
    camera.position.set(17, 15, 21);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0.5);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.minDistance = 5;
    controls.maxDistance = 75;
    controls.autoRotateSpeed = 0.9;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x8aa58f, 0.75);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff4e0, 2.0);
    key.position.set(14, 22, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -42; key.shadow.camera.right = 42;
    key.shadow.camera.top = 42; key.shadow.camera.bottom = -42;
    key.shadow.camera.far = 70;
    key.shadow.bias = -0.0004;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdceeff, 0.55);
    fill.position.set(-16, 12, -8);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.35);
    rim.position.set(0, 10, -20);
    scene.add(rim);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(70, 48),
      new THREE.MeshStandardMaterial({ color: 0xb9d2ba, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.09;
    ground.receiveShadow = true;
    scene.add(ground);
    const slab = box(35, 0.18, 42, 0x9aa8a0, { rough: 0.95, y: -0.02 });
    slab.position.set(0, -0.02, 4.5);
    scene.add(slab);

    const avatarTex = new THREE.TextureLoader().load(avatarUrl);
    avatarTex.colorSpace = THREE.SRGBColorSpace;

    const bookPalette = [0xc2410c, 0x0f7e8c, 0xb45309, 0x365314, 0x7c3aed, 0xbe185d, 0x1d4ed8, 0x0f766e];
    const screens: THREE.Mesh[] = [];

    // ── Memory Room (back-left) ──
    scene.add(roomShell(-10.5, -8.5, 11, 9.5, 0xfff3c4, 0xd9c98f, { south: 0, east: null }));
    {
      const shelf1 = bookshelf(4.4, 3, bookPalette, 7);
      shelf1.position.set(-13.6, 0.12, -12.8);
      scene.add(shelf1);
      const shelf2 = bookshelf(3.4, 3, bookPalette, 31);
      shelf2.position.set(-8.4, 0.12, -12.8);
      scene.add(shelf2);
      const shelf3 = bookshelf(3.6, 2, bookPalette, 57);
      shelf3.rotation.y = Math.PI / 2;
      shelf3.position.set(-15.7, 0.12, -9.4);
      scene.add(shelf3);
      const counter = box(3.2, 0.85, 1.1, 0xffffff, { rough: 0.4, rounded: 0.04, cast: true });
      counter.position.set(-10.5, 0.55, -7.2);
      scene.add(counter);
      const counterTop = box(3.2, 0.1, 1.1, 0xfbbf24, {});
      counterTop.position.set(-10.5, 1.02, -7.2);
      scene.add(counterTop);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: avatarTex, transparent: true }));
      sp.scale.set(0.85, 0.85, 1);
      sp.position.set(-11.9, 1.55, -7.2);
      scene.add(sp);
      const sofa = box(1.9, 0.5, 0.8, 0x86c98f, { rounded: 0.08 });
      sofa.position.set(-7.4, 0.37, -11.9);
      scene.add(sofa);
      const pot = box(0.34, 0.5, 0.34, 0xb45309, {});
      pot.position.set(-15.2, 0.37, -5.2);
      scene.add(pot);
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshStandardMaterial({ color: 0x2f9e6e, roughness: 0.9 }));
      leaves.position.set(-15.2, 0.95, -5.2);
      leaves.castShadow = true;
      scene.add(leaves);
      const label = makeLabelSprite("メモリーの部屋", `${snapshot.memory.sizeKb.toFixed(1)}KB ・ ${snapshot.memory.fileCount}ファイル`, "#a16207");
      label.position.set(-10.5, 3.6, -8.5);
      scene.add(label);
    }

    // ── Spaces Gallery (back-center) ──
    scene.add(roomShell(0, -8.5, 9.5, 9.5, 0xdcecf7, 0x9db8cc, { south: -1.2 }));
    {
      const shown = snapshot.spaces.slice(0, 9);
      shown.forEach((_, i) => {
        const col = i % 5;
        const row = Math.floor(i / 5);
        const fx = -3.4 + col * 1.7;
        const fy = row === 0 ? 1.85 : 0.95;
        const frame = box(1.1, 0.78, 0.07, 0x92400e, { rough: 0.5 });
        frame.position.set(fx, fy, -12.8);
        scene.add(frame);
        const art = new THREE.Mesh(
          new THREE.PlaneGeometry(0.94, 0.62),
          new THREE.MeshStandardMaterial({ color: [0xdbeafe, 0xdcfce7, 0xfef3c7][i % 3], roughness: 0.6 }),
        );
        art.position.set(fx, fy, -12.75);
        scene.add(art);
      });
      const bench = box(2.4, 0.45, 0.6, 0xd6a35c, { rounded: 0.04 });
      bench.position.set(0, 0.35, -8.2);
      scene.add(bench);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: avatarTex, transparent: true }));
      sp.scale.set(0.8, 0.8, 1);
      sp.position.set(2.2, 1.1, -6.2);
      scene.add(sp);
      const label = makeLabelSprite("スペース展示室", `${snapshot.spaces.length}作品を展示中`, "#2563eb");
      label.position.set(0, 3.6, -8.5);
      scene.add(label);
    }

    // ── Control Room (back-right, dark) ──
    scene.add(roomShell(10.5, -8.5, 11, 9.5, 0x1c2733, 0x3c4c5e, { south: 0 }));
    {
      const enabled = snapshot.tasks.filter((t) => t.enabled).length;
      const cols = 8;
      const shownTasks = snapshot.tasks.slice(0, 24);
      shownTasks.forEach((t, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const mx = 6.4 + col * 1.18;
        const my = 2.15 - row * 0.62;
        const monFrame = box(0.92, 0.52, 0.06, 0x0b1220, { rough: 0.4 });
        monFrame.position.set(mx, my, -12.8);
        scene.add(monFrame);
        const scr = new THREE.Mesh(
          new THREE.PlaneGeometry(0.82, 0.42),
          new THREE.MeshStandardMaterial({
            color: 0x06131f,
            emissive: t.enabled ? 0x34d399 : 0x1e293b,
            emissiveIntensity: t.enabled ? 0.95 : 0.25,
            roughness: 0.35,
          }),
        );
        scr.position.set(mx, my, -12.75);
        scene.add(scr);
        screens.push(scr);
      });
      for (let i = 0; i < 3; i++) {
        const dx = 7.6 + i * 2.9;
        const dt = box(1.8, 0.08, 0.8, 0x334155, { rounded: 0.02 });
        dt.position.set(dx, 0.72, -9.4);
        scene.add(dt);
        const dm = box(0.55, 0.36, 0.05, 0x0f172a, {});
        dm.position.set(dx, 1.05, -9.7);
        scene.add(dm);
        const glow = new THREE.Mesh(
          new THREE.PlaneGeometry(0.47, 0.28),
          new THREE.MeshStandardMaterial({ color: 0x06131f, emissive: 0x38bdf8, emissiveIntensity: 0.8 }),
        );
        glow.position.set(dx, 1.05, -9.67);
        scene.add(glow);
        screens.push(glow);
      }
      const label = makeLabelSprite("定期タスク管制室", `稼働 ${enabled}/${snapshot.tasks.length}件 ・ LIVE`, "#047857");
      label.position.set(10.5, 3.6, -8.5);
      scene.add(label);
    }

    // ── Skills Library (front-left) ──
    scene.add(roomShell(-10.5, 1.5, 11, 9.5, 0xe9e2fb, 0xb3a4d9, { north: 0, east: null }));
    {
      const custom = snapshot.skills.filter((s) => s.custom);
      const bundled = snapshot.skills.filter((s) => !s.custom);
      const customShelf = bookshelf(4.6, 3, [0x7c3aed, 0x6d28d9, 0x8b5cf6, 0x5b21b6], 91);
      customShelf.position.set(-13.2, 0.12, 5.8);
      customShelf.rotation.y = Math.PI;
      scene.add(customShelf);
      const bundledShelf = bookshelf(4.6, 3, bookPalette, 123);
      bundledShelf.position.set(-7.9, 0.12, 5.8);
      bundledShelf.rotation.y = Math.PI;
      scene.add(bundledShelf);
      const sideShelf = bookshelf(3.8, 3, bookPalette, 149);
      sideShelf.rotation.y = Math.PI / 2;
      sideShelf.position.set(-15.7, 0.12, 1.6);
      scene.add(sideShelf);
      const table = box(2.6, 0.08, 1.2, 0xd6a35c, { rounded: 0.02 });
      table.position.set(-10.5, 0.72, 0.8);
      scene.add(table);
      const bookA = box(0.5, 0.35, 0.35, 0xede9fe, { rounded: 0.02 });
      bookA.position.set(-11, 0.95, 0.8);
      scene.add(bookA);
      const bookB = box(0.5, 0.3, 0.35, 0xf1f5f9, { rounded: 0.02 });
      bookB.position.set(-10, 0.93, 0.9);
      scene.add(bookB);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: avatarTex, transparent: true }));
      sp.scale.set(0.8, 0.8, 1);
      sp.position.set(-8.8, 1.15, -0.6);
      scene.add(sp);
      const label = makeLabelSprite("スキル書庫", `全${snapshot.skills.length}冊 ・ 自作 ${custom.length} / 標準 ${bundled.length}`, "#6d28d9");
      label.position.set(-10.5, 3.6, 1.5);
      scene.add(label);
    }

    // ── Reception (front-right) ──
    scene.add(roomShell(10.5, 1.5, 11, 9.5, 0xd8f3e2, 0x9ccbb0, { north: 0 }));
    {
      const counter = box(4.6, 0.95, 0.9, 0xd6a35c, { rounded: 0.04, cast: true });
      counter.position.set(10.5, 0.6, 4.9);
      scene.add(counter);
      const counterTop = box(4.6, 0.09, 0.95, 0x92400e, {});
      counterTop.position.set(10.5, 1.12, 4.9);
      scene.add(counterTop);
      const shownServices = snapshot.services.slice(0, 8);
      shownServices.forEach((s, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const linked = s.status === "連携済み";
        const wx = 6.6 + col * 2.6;
        const wz = -1.2 + row * 2.3;
        const booth = box(1.7, 1.5, 0.14, linked ? 0xffffff : 0xcbd5e1, { rough: 0.35 });
        booth.position.set(wx, 0.87, wz);
        scene.add(booth);
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(1.4, 0.85),
          new THREE.MeshPhysicalMaterial({
            color: linked ? 0xbfe8d2 : 0x9aa7b1,
            roughness: 0.12,
            metalness: 0,
            transmission: 0.55,
            transparent: true,
            opacity: linked ? 0.85 : 0.6,
          }),
        );
        win.position.set(wx, 1.05, wz + 0.09);
        scene.add(win);
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0x111111, emissive: linked ? 0x22c55e : 0x64748b, emissiveIntensity: linked ? 1.6 : 0.5 }),
        );
        lamp.position.set(wx, 1.78, wz);
        scene.add(lamp);
      });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: avatarTex, transparent: true }));
      sp.scale.set(0.8, 0.8, 1);
      sp.position.set(10.5, 1.55, 4.1);
      scene.add(sp);
      const label = makeLabelSprite("連携サービス受付", `${snapshot.services.length}窓口 ・ 未連携はグレー`, "#15803d");
      label.position.set(10.5, 3.6, 1.5);
      scene.add(label);
    }

    // ── Center corridor / lounge ──
    {
      const carpet = box(8.5, 0.06, 10.5, 0xe8e2d4, { rough: 0.95 });
      carpet.position.set(0, 0.09, -8);
      scene.add(carpet);
      const sofa = box(1.7, 0.45, 0.75, 0x7fb3c8, { rounded: 0.08 });
      sofa.position.set(0, 0.35, -6.2);
      scene.add(sofa);
      const sofaBack = box(1.7, 0.5, 0.18, 0x7fb3c8, { rounded: 0.06 });
      sofaBack.position.set(0, 0.62, -6.55);
      scene.add(sofaBack);
      for (const pz of [-10.5, -5]) {
        for (const px of [-3.8, 3.8]) {
          const pot = box(0.32, 0.42, 0.32, 0xb45309, {});
          pot.position.set(px, 0.33, pz);
          scene.add(pot);
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshStandardMaterial({ color: 0x3d9970, roughness: 0.9 }));
          leaf.position.set(px, 0.85, pz);
          leaf.castShadow = true;
          scene.add(leaf);
        }
      }
    }

    // ── Team Area (center, between skills library and reception) ──
    scene.add(roomShell(0, 1.75, 10.5, 11, 0xfdf3d8, 0xd9c08a, { north: 0, south: 0 }));
    const teamBuilt = buildTeamArea(snapshot.team);
    scene.add(teamBuilt.group);
    {
      const label = makeLabelSprite("チームエリア", "本家＋一号〜六号の席", "#b45309");
      label.position.set(0, 3.6, 1.75);
      scene.add(label);
    }

    // ── Project Floor (front, widest) ──
    scene.add(roomShell(0, 14, 32, 15.5, 0xe6efe9, 0x8fa89a, { north: -6, south: -6 }));
    const floorBuilt = buildProjectFloor(projects, avatarTex);
    scene.add(floorBuilt.group);
    {
      const label = makeLabelSprite("プロジェクトフロア", `${projects.length}デスク ・ 旗の色が状態`, "#0f766e");
      label.position.set(0, 3.7, 14);
      scene.add(label);
      const entrance = makeLabelSprite("ENTRANCE", "正面玄関 ・ 受付", "#1c2b33");
      entrance.scale.set(3.4, 1.06, 1);
      entrance.position.set(-8, 3.1, 22.9);
      scene.add(entrance);
    }

    // Selected-desk highlight ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.25, 1.5, 40),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.16;
    ring.visible = false;
    ring.renderOrder = 5;
    scene.add(ring);

    const raycaster = new THREE.Raycaster();
    stateRef.current = { renderer, camera, controls, screens, raycaster, animId: 0, floor: floorBuilt.refs, team: teamBuilt.refs };

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      aspectRef.current = w / h;
      camera.updateProjectionMatrix();
      lastInteractRef.current = performance.now();
    };
    resize();
    {
      const pose = allViewPose(aspectRef.current);
      camera.position.copy(pose.pos);
      controls.target.copy(pose.target);
      controls.update();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // Pause rendering while the canvas is off-screen (long page below).
    let inView = true;
    const io = new IntersectionObserver((entries) => { inView = entries[0]?.isIntersecting ?? true; }, { rootMargin: "80px" });
    io.observe(mount);

    const setFlag = (i: number, angle: number) => {
      const base = floorBuilt.refs.flagBase[i];
      if (!base) return;
      const m4 = new THREE.Matrix4()
        .makeRotationY(angle)
        .setPosition(base.x, base.y, base.z);
      floorBuilt.refs.flags.setMatrixAt(i, m4);
    };
    for (let i = 0; i < projects.length; i++) setFlag(i, 0);
    floorBuilt.refs.flags.instanceMatrix.needsUpdate = true;

    controls.addEventListener("start", () => { lastInteractRef.current = performance.now(); });
    controls.addEventListener("end", () => { lastInteractRef.current = performance.now(); });
    lastInteractRef.current = performance.now();

    const clock = new THREE.Clock();
    let lastRender = 0;
    let shadowDone = false;
    const animate = () => {
      const st = stateRef.current;
      if (!st) return;
      st.animId = requestAnimationFrame(animate);
      if (!inView || document.hidden) return;
      // Cap at ~30fps so the main thread stays responsive on slow GPUs.
      const nowMs = performance.now();
      if (nowMs - lastRender < 33) return;
      // On-demand rendering: ambient motion (flags, screens, ring pulse)
      // runs for 8s after the last interaction, then the scene goes still
      // so the page can go idle. Camera moves and auto-rotate always render.
      const active = camAnimRef.current !== null || autoRotateRef.current || nowMs - lastInteractRef.current < 8000;
      if (!active && shadowDone) return;
      lastRender = nowMs;
      if (!shadowDone) { renderer.shadowMap.needsUpdate = true; shadowDone = true; }
      const t = clock.getElapsedTime();
      if (!reduced) {
        for (let i = 0; i < projects.length; i++) setFlag(i, Math.sin(t * 2.2 + i * 0.9) * 0.22);
        st.floor.flags.instanceMatrix.needsUpdate = true;
        screens.forEach((s, i) => {
          const m = s.material as THREE.MeshStandardMaterial;
          if (m.emissive) m.emissiveIntensity = 0.75 + Math.sin(t * 1.6 + i * 1.3) * 0.25;
        });
        if (ring.visible) {
          const s = 1 + Math.sin(t * 3) * 0.05;
          ring.scale.set(s, s, 1);
        }
      }
      const anim = camAnimRef.current;
      if (anim) {
        const k = Math.min(1, (performance.now() - anim.start) / anim.dur);
        const e = 1 - Math.pow(1 - k, 3);
        camera.position.lerpVectors(anim.fromPos, anim.toPos, e);
        controls.target.lerpVectors(anim.fromTg, anim.toTg, e);
        if (k >= 1) camAnimRef.current = null;
      }
      controls.autoRotate = autoRotateRef.current && !camAnimRef.current;
      controls.update();
      const memberPos = selectedMemberRef.current ? st.team.positions.get(selectedMemberRef.current) : undefined;
      const sel = selectedRef.current;
      const idx = sel !== null ? projectsRef.current.findIndex((p) => p.id === sel) : -1;
      const pos = memberPos ?? (idx >= 0 ? st.floor.deskPositions[idx] : undefined);
      if (pos) {
        ring.visible = true;
        ring.position.x = pos.x;
        ring.position.z = pos.z;
      } else {
        ring.visible = false;
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      ro.disconnect();
      io.disconnect();
      const st = stateRef.current;
      if (st) cancelAnimationFrame(st.animId);
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        } else if (o instanceof THREE.Sprite) {
          (o.material as THREE.SpriteMaterial).map?.dispose();
          o.material.dispose();
        } else if (o instanceof THREE.Mesh) {
          const m = o.material as THREE.Material | THREE.Material[];
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else if (m && !Array.from(matCache.values()).includes(m)) m.dispose();
        }
      });
      avatarTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
      stateRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataKey]);

  // Pointer picking: distinguish tap from orbit-drag by movement + duration.
  const onSelectProjectRef = useRef(onSelectProject);
  onSelectProjectRef.current = onSelectProject;
  const onSelectMemberRef = useRef(onSelectMember);
  onSelectMemberRef.current = onSelectMember;
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let downX = 0, downY = 0, downT = 0;
    const onDown = (e: PointerEvent) => { downX = e.clientX; downY = e.clientY; downT = performance.now(); };
    const onUp = (e: PointerEvent) => {
      const st = stateRef.current;
      if (!st) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6 || performance.now() - downT > 450) return;
      const rect = mount.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      st.raycaster.setFromCamera(ndc, st.camera);
      const hits = st.raycaster.intersectObjects([st.team.group, ...st.floor.pickMeshes], true);
      const hit = hits[0];
      if (!hit) return;
      let obj: THREE.Object3D | null = hit.object;
      while (obj && obj.userData.memberId === undefined && obj.userData.projectId === undefined) obj = obj.parent;
      const memberId = (hit.object.userData.memberId ?? obj?.userData.memberId) as string | undefined;
      if (memberId) { onSelectMemberRef.current(memberId); return; }
      if (hit.instanceId !== undefined) {
        const project = projectsRef.current[hit.instanceId];
        if (project) onSelectProjectRef.current(project.id);
      }
    };
    mount.addEventListener("pointerdown", onDown);
    mount.addEventListener("pointerup", onUp);
    return () => { mount.removeEventListener("pointerdown", onDown); mount.removeEventListener("pointerup", onUp); };
  }, []);

  const flyTo = (keyName: RoomKey) => {
    const st = stateRef.current;
    if (!st) return;
    lastInteractRef.current = performance.now();
    const v = ROOM_VIEWS[keyName];
    const pose = keyName === "all" ? allViewPose(aspectRef.current) : null;
    const target = pose ? pose.target : new THREE.Vector3(...v.target);
    let pos = pose ? pose.pos : new THREE.Vector3(...v.pos);
    if (!pose && aspectRef.current < 1) {
      // Portrait screens: pull room close-ups back so the room fits the width.
      pos = target.clone().add(pos.clone().sub(target).multiplyScalar(1.4));
    }
    camAnimRef.current = {
      fromPos: st.camera.position.clone(),
      toPos: pos,
      fromTg: st.controls.target.clone(),
      toTg: target,
      start: performance.now(),
      dur: 900,
    };
    setView(keyName);
  };

  const nudge = (kind: "rotL" | "rotR" | "zoomIn" | "zoomOut") => {
    const st = stateRef.current;
    if (!st) return;
    lastInteractRef.current = performance.now();
    camAnimRef.current = null;
    const { camera, controls } = st;
    if (kind === "rotL" || kind === "rotR") {
      const angle = (Math.PI / 6) * (kind === "rotL" ? 1 : -1);
      const off = camera.position.clone().sub(controls.target);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const nx = off.x * cos - off.z * sin;
      const nz = off.x * sin + off.z * cos;
      off.x = nx; off.z = nz;
      camera.position.copy(controls.target).add(off);
    } else {
      const off = camera.position.clone().sub(controls.target);
      const factor = kind === "zoomIn" ? 0.78 : 1.28;
      const len = THREE.MathUtils.clamp(off.length() * factor, controls.minDistance, controls.maxDistance);
      off.setLength(len);
      camera.position.copy(controls.target).add(off);
    }
    controls.update();
  };

  const toggleFullscreen = async () => {
    const el = wrapRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) { await document.exitFullscreen(); }
      else { await el.requestFullscreen(); }
    } catch { /* fullscreen unsupported in this webview; ignore */ }
  };
  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const selected = selectedId !== null ? projects.find((p) => p.id === selectedId) ?? null : null;
  const selectedMember = selectedMemberId !== null ? snapshot.team.find((m) => m.id === selectedMemberId) ?? null : null;
  // Wake the renderer when selection changes from outside the canvas
  // (e.g. the チームエリア panel's "3Dで席を見る" button).
  useEffect(() => { lastInteractRef.current = performance.now(); }, [selectedId, selectedMemberId]);
  const btnCls = "inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/75 active:scale-95";
  const chipCls = (active: boolean) => `rounded-full px-3 py-1.5 text-[11px] font-bold backdrop-blur transition ${active ? "bg-[#1c2b33] text-white" : "bg-white/80 text-[#334155] hover:bg-white"}`;

  if (webglError) {
    return (
      <div className="flex items-center gap-3 bg-[#fef3c7] px-4 py-5 text-sm text-[#92400e]">
        <Info size={18} className="shrink-0" />
        <p>{webglError}</p>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="relative bg-[#cfe0d3]">
      <div className="absolute left-2 right-2 top-2 z-20 flex flex-wrap gap-1.5">
        {(Object.keys(ROOM_VIEWS) as RoomKey[]).map((k) => (
          <button key={k} type="button" onClick={() => flyTo(k)} aria-pressed={view === k} className={chipCls(view === k)}>
            {ROOM_VIEWS[k].label}
          </button>
        ))}
      </div>
      <div
        ref={mountRef}
        role="img"
        aria-label="Museのバーチャルオフィスを立体表示した3Dフロアマップ。ドラッグで回転、ピンチやホイールで拡大縮小、下のボタンでも視点を動かせます。プロジェクトの机をタップすると選択できます。"
        className="h-[540px] w-full cursor-grab active:cursor-grabbing sm:h-[660px] lg:h-[720px]"
      />
      <div className="absolute bottom-2 left-2 z-20 flex items-center gap-1.5">
        <button type="button" aria-label="視点を左に回転" onClick={() => nudge("rotL")} className={btnCls}><RotateCcw size={16} /></button>
        <button type="button" aria-label="視点を右に回転" onClick={() => nudge("rotR")} className={btnCls}><RotateCw size={16} /></button>
        <button type="button" aria-label="拡大" onClick={() => nudge("zoomIn")} className={btnCls}><ZoomIn size={16} /></button>
        <button type="button" aria-label="縮小" onClick={() => nudge("zoomOut")} className={btnCls}><ZoomOut size={16} /></button>
        <button type="button" aria-label="全体表示に戻す" onClick={() => flyTo("all")} className={btnCls}><Camera size={16} /></button>
        <button type="button" aria-label={autoRotate ? "自動回転を止める" : "自動回転する"} aria-pressed={autoRotate} onClick={() => setAutoRotate((v) => !v)} className={`${btnCls} ${autoRotate ? "!bg-[#0f7e8c]" : ""}`}><Focus size={16} /></button>
        <button type="button" aria-label={fullscreen ? "全画面を終了" : "全画面で表示"} onClick={toggleFullscreen} className={btnCls}>{fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
      </div>
      <p className="pointer-events-none absolute bottom-2 right-2 z-20 hidden items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-medium text-white sm:flex">
        <Hand size={11} /> ドラッグで回転 ・ 机をタップで選択
      </p>
      {selectedMember ? (
        <div className="relative z-20 border-t border-black/10 bg-white/90 px-3.5 py-2.5 text-xs backdrop-blur">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <img src={memberAvatar(selectedMember.id)} alt={`${selectedMember.name} のDiscordアイコン`} className="h-8 w-8 rounded-full border-2 object-cover" style={{ borderColor: memberColorCss(selectedMember.id) }} />
            <span className="text-sm font-black text-[#1c2b33]">{selectedMember.name}</span>
            <span className="font-bold text-[#64748b]">担当 {selectedMember.tasks.length}件</span>
            <button type="button" onClick={() => onSelectMember(null)} className="ml-auto font-bold text-[#0f7e8c]">選択を解除</button>
          </div>
          {selectedMember.tasks.length > 0 ? (
            <ul className="mt-1.5 grid gap-x-4 gap-y-1 sm:grid-cols-2">
              {selectedMember.tasks.map((t) => (
                <li key={t} className="flex items-start gap-1.5 leading-relaxed text-[#334155]"><span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: memberColorCss(selectedMember.id) }} />{t}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[#64748b]">担当は未登録です。「今すぐ更新」で読み取り直せます。</p>
          )}
        </div>
      ) : null}
      {selected ? (
        <div className="relative z-20 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-black/10 bg-white/90 px-3.5 py-2 text-xs backdrop-blur">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: `#${STATUS_COLOR[selected.status].toString(16).padStart(6, "0")}` }} />
          <span className="font-black text-[#1c2b33]">{selected.name}</span>
          <span className="font-bold text-[#64748b]">{STATUS_LABEL[selected.status]}</span>
          {selected.detail ? <span className="min-w-0 flex-1 truncate text-[#64748b]">{selected.detail}</span> : null}
          <button type="button" onClick={() => onSelectProject(null)} className="ml-auto font-bold text-[#0f7e8c]">選択を解除</button>
        </div>
      ) : null}
    </div>
  );
}
