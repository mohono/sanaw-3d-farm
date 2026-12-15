// Refresh with node tools/tour-registry.mjs [Hardware path]. Only display metadata leaves the simulator.
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = process.argv[2] || join(homedir(), "Projects/Hardware");
const load = name => JSON.parse(readFileSync(join(root, "Simulator/protocol", name + ".json"), "utf8"));
const registry = load("cmd-structures");
const bindings = load("cmd-bindings");
const supported = new Set(Object.values(bindings.behaviors).flatMap(b => b.variants.map(v => v.structure_id)));
// Selected fields in registry order. Values are examples, never live telemetry.
const samples = {
  84: {2: 3}, 85: {0: null}, 30603: {2: 2},
  86: {2: 39, 3: 12.6, 6: 81}, 87: {2: 1, 4: 0},
  88: [1,180,0], 90: [1,1,0], 91: [70,60,0],
  9: [24], 11: [24,31,36], 95: [3.12,2.50,0.62], 96: [28.3,58], 98: [31.5],
  99: [436], 101: [12.4,3185], 102: [1.32], 104: [560], 105: [5], 106: [290], 107: [2], 109: [4.6],
};
const labels = ({fa,en}) => ({fa,en});
const result = Object.entries(samples).map(([key, values]) => {
  const id = Number(key);
  const device = registry.find(s => s.id === id);
  if (device.deviceType === "endDevice") assert(supported.has(id));
  const command = [84,30603].includes(id) ? "search_receive" : id === 85 ? "informationMessage_receive"
    : [88,90,91].includes(id) ? "sendData" : "receiveData_receive";
  const cmd = device.commands.find(c => c.cmdKey === command);
  const fields = Object.entries(values).map(([index, value]) => {
    const field = cmd.cmdStructures[index];
    assert(value === null || (value >= field.min && value <= field.max), key + " " + field.name);
    return {name:field.name, label:labels(field.label), unit:field.unit, value};
  });
  return {id, label:labels(device.label), command, cmdId:cmd.cmdId, fields};
});
writeFileSync("src/tour/registry.json", JSON.stringify(result,null,2)+"\n");
