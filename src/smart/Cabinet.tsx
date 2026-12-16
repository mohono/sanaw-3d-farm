import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, MathUtils } from "three";
import { Near } from "../kit/scene";
import { paintedTexture } from "../kit/signs";
import { groundAt } from "../land/terrain";
import { Solid, ink, steel, teal, amber, ivory, type Model } from "../showcase/model";
import { demonstration } from "../story/now";
import { circuit, slotAt, type Cabinet } from "./topology";

const metal = "#bbc5c7",
  rubber = "#232d35",
  green = "#087055",
  gold = "#ddac56";
function Badge({ x, y, z, w, text }: { x: number; y: number; z: number; w: number; text: string }) {
  const map = useMemo(
    () =>
      paintedTexture(512, 86, (c) => {
        const ctx = c.getContext("2d")!;
        ctx.fillStyle = ink;
        ctx.fillRect(0, 0, 512, 86);
        ctx.textAlign = "center";
        ctx.font = "bold 54px sans-serif";
        ctx.fillStyle = "#94f9c5";
        ctx.fillText(text, 256, 63, 480);
      }),
    [text],
  );
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={[x, y, z]}>
      <planeGeometry args={[w, w * 0.168]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}
function pcb(m: Model, x: number, y: number, z: number, model: number) {
  const box = (c: string, a: number, b: number, w: number, h: number, d = 0.009) =>
    m.box(c, x + a, y + b, z + d / 2, w, h, d);
  box(model === 85 || model === 84 ? "#145494" : green, 0, 0, 0.129, 0.151, 0.006);
  box(rubber, -0.019, 0.015, 0.062, 0.083, 0.012);
  box(metal, -0.019, 0.007, 0.048, 0.048, 0.015);
  box(ink, -0.019, 0.036, 0.044, 0.008, 0.016);
  for (let i = 0; i < 8; i++) for (const a of [-0.055, 0.017]) box(gold, a, 0.046 - i * 0.009, 0.005, 0.004, 0.014);
  for (let i = 0; i < 6; i++) {
    const a = -0.05 + i * 0.02;
    box("#49ab78", a, -0.058, 0.019, 0.023, 0.024);
    m.disc(steel, x + a, y - 0.058, z + 0.024, 0.004, 0.002);
  }
  const color =
    model === 86 ? amber : model <= 90 && model >= 88 ? "#59baff" : model <= 93 && model >= 91 ? "#e37743" : steel;
  box(color, 0.043, 0.005, 0.029, 0.052, 0.026);
  for (const a of [-1, 1]) m.disc(gold, x + a * 0.055, y + 0.065, z + 0.008, 0.004, 0.003);
  box("#8aff97", 0.037, 0.051, 0.011, 0.006, 0.011);
}
function shell(m: Model) {
  m.box(metal, 0, 0.075, 0, 0.56, 0.15, 0.55);
  m.rod(steel, [0, 0, 0], [0, 2.85, 0], 0.078);
  for (const a of [-1, 1]) {
    m.rod(steel, [0, 2.35, 0], [a * 0.62, 2.83, 0], 0.025);
    m.box(ivory, a * 0.572, 1.53, 0.237, 0.036, 1.36, 0.325);
    m.box(ivory, 0, 1.53 + a * 0.68, 0.24, 1.185, 0.042, 0.343);
    m.rod(rubber, [a * 0.26, 0.03, 0.19], [a * 0.26, 0.87, 0.19], 0.021);
    for (let k = 0; k < 4; k++)
      m.rod(ink, [a * (0.11 + k * 0.071), 0.78, 0.23], [a * (0.11 + k * 0.071), 0.88, 0.23], 0.027);
  }
  m.box(metal, 0, 1.53, 0.098, 1.15, 1.36, 0.046);
  m.box(ivory, 0, 2.25, 0.25, 1.24, 0.043, 0.44);
  m.rod(ink, [0.53, 2.15, 0.22], [0.66, 2.42, 0.22], 0.018);
  m.rod(rubber, [0.66, 2.42, 0.22], [0.66, 3.35, 0.22], 0.013, 0.007);
  m.rod(rubber, [0.66, 2.42, 0.22], [0.66, 2.56, 0.22], 0.03);
}
function door(m: Model) {
  m.box(ivory, 0.58, 0, 0, 1.16, 1.34, 0.042);
  m.box(teal, 0.58, 0.505, 0.023, 1.15, 0.063, 0.01);
  m.box(metal, 1.058, 0, 0.046, 0.065, 0.253, 0.061);
  m.box(ink, 1.058, 0, 0.079, 0.036, 0.198, 0.018);
  for (const i of [-1, 1]) m.rod(steel, [0, i * 0.43, 0], [0, i * 0.43 + 0.12, 0], 0.023);
  for (let i = 0; i < 6; i++) m.box(steel, 0.58, -0.38 - i * 0.03, 0.027, 0.6, 0.011, 0.011);
}
function solar(m: Model) {
  m.box(steel, 0, 0, 0, 1.92, 0.068, 1.13);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 5; j++) {
      const x = (i - 3.5) * 0.233,
        z = (j - 2) * 0.215;
      m.box("#1c3e66", x, 0.036, z, 0.227, 0.009, 0.21);
      m.box("#6481a3", x, 0.041, z, 0.003, 0.002, 0.21);
    }
}
function Interior({ cab }: { cab: Cabinet }) {
  const dot = useRef<Group>(null);
  useFrame(() => {
    const e = demonstration.event;
    const line = e ? circuit(e.active) : undefined;
    const [x, y] = slotAt(line?.cab === cab && e?.phase !== 2 ? line.slot : (demonstration.walkthroughSlot ?? 0));
    dot.current!.position.set(x + 0.037, y + 0.051, 0.207);
  });
  return (
    <>
      <Solid
        build={(m) => {
          const types = [85, ...Object.values(cab.boards)];
          for (let i = 0; i < Math.ceil(types.length / 6); i++) {
            const y = slotAt(i * 6)[1];
            m.box(steel, 0, y, 0.13, 1.09, 0.054, 0.03);
            for (const a of [-1, 1]) {
              const bus = y - 0.089 + a * 0.004;
              const color = a < 0 ? "#1660a2" : amber;
              m.rod(color, [-0.5, bus, 0.147], [0.5, bus, 0.147], 0.003);
              if (i > 0) m.rod(color, [0.5, bus, 0.147], [0.5, bus + 0.193, 0.147], 0.003);
            }
          }
          types.forEach((v, i) => {
            const [x, y] = slotAt(i);
            pcb(m, x, y, 0.16, v);
            for (const a of [-1, 1])
              m.rod(
                a < 0 ? "#1660a2" : amber,
                [x + a * 0.011, y - 0.06, 0.184],
                [x + a * 0.027, y - 0.096, 0.142],
                0.004,
              );
          });
          m.box(ink, 0, 1.012, 0.23, 0.7, 0.201, 0.19);
          m.box(teal, 0, 1.016, 0.33, 0.41, 0.122, 0.01);
          for (const a of [-1, 1]) {
            m.rod(a === 1 ? "#ba3825" : ink, [a * 0.24, 1.11, 0.22], [a * 0.24, 1.16, 0.22], 0.021);
            m.rod(rubber, [a * 0.52, 0.91, 0.16], [a * 0.52, 2.05, 0.16], 0.013);
          }
        }}
      />
      <Badge x={0} y={1.015} z={0.34} w={0.37} text="SANAW · 12 V" />
      <Badge x={-0.437} y={2.126} z={0.19} w={0.17} text="AP · LoRa" />
      <group ref={dot}>
        <mesh>
          <sphereGeometry args={[0.012, 8, 6]} />
          <meshBasicMaterial color="#67ff90" toneMapped={false} />
        </mesh>
      </group>
    </>
  );
}
export function CabinetModel({ cab }: { cab: Cabinet }) {
  const { x, z, id } = cab,
    rect = { x0: x, x1: x, z0: z, z1: z };
  const hinge = useRef<Group>(null);
  useFrame((_, dt) => {
    if (!hinge.current || demonstration.paused) return;
    const source = demonstration.shot?.cabinet;
    const open = source && circuit(source).cab === cab;
    hinge.current.rotation.y = MathUtils.damp(hinge.current.rotation.y, open ? -1.98 : 0, 4, dt);
  });
  return (
    <Near rect={rect} r={190}>
      <group name={"cabinet-" + id} position={[x, groundAt(x, z), z]}>
        <Solid build={shell} />
        <group rotation-x={0.46} position={[0, 2.85, 0]}>
          <Solid build={solar} />
        </group>
        <Near rect={rect} r={14}>
          <Interior cab={cab} />
        </Near>
        <group name={"cabinet-door-" + id} ref={hinge} position={[-0.58, 1.53, 0.42]}>
          <Solid build={door} />
          <Badge x={0.58} y={0.236} z={0.024} w={0.72} text={"SANAW   /   " + id.toUpperCase()} />
        </group>
      </group>
    </Near>
  );
}

// Full-height tower with a recessed front grille, intake fans and front I/O.
function tower(m: Model) {
  const panel = "#354553",
    rim = "#667989",
    black = "#101921";
  m.box(panel, 0, 0.53, 0, 0.465, 0.98, 0.81);
  for (const x of [-1, 1]) {
    m.box("#536573", x * 0.234, 0.53, 0, 0.012, 0.94, 0.77);
    for (const z of [-0.29, 0.29]) m.box(black, x * 0.17, 0.024, z, 0.086, 0.048, 0.11);
  }
  m.box(black, 0, 0.525, 0.41, 0.45, 0.96, 0.022);
  m.box(panel, 0, 0.913, 0.429, 0.426, 0.175, 0.02);
  for (const x of [-0.147, -0.06]) {
    m.box(black, x, 0.868, 0.442, 0.068, 0.033, 0.01);
    m.box("#4fa8e7", x, 0.865, 0.45, 0.047, 0.009, 0.006);
  }
  m.disc(black, 0.034, 0.87, 0.445, 0.018, 0.012);
  m.disc(rim, 0.148, 0.92, 0.45, 0.047, 0.02);
  m.disc(black, 0.148, 0.92, 0.462, 0.033, 0.008);
  for (const y of [0.269, 0.619]) {
    m.disc(rim, 0, y, 0.426, 0.168, 0.012);
    m.disc(black, 0, y, 0.434, 0.156, 0.012);
    for (let j = 0; j < 9; j++) {
      const a = (2 * Math.PI * j) / 9;
      m.ball("#465965", 0.094 * Math.cos(a), y + 0.094 * Math.sin(a), 0.441, 0.06, 0.021, 0.006, a + 0.37);
    }
    m.disc(black, 0, y, 0.45, 0.056, 0.012);
  }
  for (let i = 0; i < 32; i++) m.box(black, 0, 0.102 + i * 0.022, 0.46, 0.391, 0.006, 0.005);
  for (let i = 0; i < 12; i++) m.box(black, 0.242, 0.77, -0.29 + i * 0.027, 0.006, 0.234, 0.009);
}

export function OfficeLink() {
  return (
    <group position={[4.6, 1.08, 0]} name="management-link">
      <group name="hat-esp32" position={[-0.45, 0.38, 0.16]} scale={3.6}>
        <Solid
          build={(m) => {
            pcb(m, 0, 0, 0, 84);
            for (const x of [-0.045, 0.045]) {
              m.rod(ink, [x, 0.075, 0], [x, 0.147, 0], 0.003);
              m.box(steel, x, -0.03, 0.017, 0.024, 0.016, 0.018);
            }
          }}
        />
      </group>
      <Solid
        build={(m) => {
          m.box(steel, -0.45, 0.346, 0.12, 0.63, 0.66, 0.041);
          m.box(ink, -0.45, 0.035, 0.15, 0.68, 0.069, 0.33);
          m.rod("#18a6c8", [-0.3, 0.27, 0.25], [-0.12, 0.071, 0.32], 0.013);
          m.rod("#18a6c8", [-0.12, 0.071, 0.32], [0.27, 0.089, 0.29], 0.013);
        }}
      />
      <group name="fog-pc-tower" position={[0.5, 0, 0.011]}>
        <Solid build={tower} />
        <Solid
          lit
          build={(m) => {
            m.disc("#6af8ce", 0.148, 0.92, 0.468, 0.018, 0.008);
            m.box("#6af8ce", -0.201, 0.446, 0.446, 0.009, 0.705, 0.008);
          }}
        />
        <Badge x={-0.055} y={0.95} z={0.445} w={0.27} text="FOG   /   PC" />
      </group>
      <Badge x={-0.45} y={0.043} z={0.319} w={0.48} text="HAT   /   ESP32" />
    </group>
  );
}
