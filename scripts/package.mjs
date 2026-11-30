import { mkdir, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const output = path.join(dist, "lite-translate-1.0.0.zip");

await mkdir(dist, { recursive: true });
await rm(output, { force: true });
execFileSync("zip", ["-qr", output, "manifest.json", "LICENSE", "README.md", "src"], { cwd: root });
console.log(`打包完成：${output}`);
