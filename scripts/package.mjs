import { mkdir, readFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) throw new Error("version 必须使用 X.Y.Z 数字版本格式");
const output = path.join(dist, `lite-translate-${manifest.version}.zip`);

await mkdir(dist, { recursive: true });
await rm(output, { force: true });
execFileSync("zip", ["-qr", output, "manifest.json", "LICENSE", "README.md", "src"], { cwd: root });
console.log(`打包完成：${output}`);
