import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcTauri = join(root, "runtime-src", "src-tauri");
const outDir = join(root, "src-tauri", "resources", "runtime");

const platform = process.platform;
const isWindows = platform === "win32";
const isMac = platform === "darwin";
const binaryName = isWindows ? "PakeRuntime.exe" : "PakeRuntime";

const env = { ...process.env, RUSTUP_TOOLCHAIN: process.env.RUSTUP_TOOLCHAIN || "stable" };
// Windows and Linux have no Objective-C exceptions, so a smaller abort build is safe.
if (!isMac) env.CARGO_PROFILE_RELEASE_PANIC = "abort";

// tauri.conf.json points frontendDist at runtime-src/dist, which is gitignored.
// A bare index.html is enough: the runtime loads the site itself, not app pages.
const distDir = join(root, "runtime-src", "dist");
await mkdir(distDir, { recursive: true });
try {
  await readFile(join(distDir, "index.html"));
} catch {
  await writeFile(
    join(distDir, "index.html"),
    '<!doctype html>\n<html lang="en">\n  <head><meta charset="utf-8" /><title>Pake</title></head>\n  <body></body>\n</html>\n',
  );
}

console.log(`Building Pake runtime (${platform}, runtime-template)...`);
const build = spawnSync(
  "cargo",
  ["build", "--release", "--features", "runtime-template"],
  { cwd: srcTauri, env, stdio: "inherit", shell: process.platform === "win32" },
);
if (build.status !== 0) {
  console.error("Runtime build failed.");
  process.exit(build.status ?? 1);
}

const pakePackage = JSON.parse(await readFile(join(root, "runtime-src", "Pake-package.json"), "utf8"));
const built = join(srcTauri, "target", "release", isWindows ? "pake.exe" : "pake");
await mkdir(outDir, { recursive: true });
await copyFile(built, join(outDir, binaryName));
await writeFile(
  join(outDir, "version.json"),
  JSON.stringify(
    {
      version: pakePackage.version,
      builtAt: new Date().toISOString(),
      platform: `${platform}-${process.arch}`,
    },
    null,
    2,
  ) + "\n",
);
console.log(`Runtime ready: ${join(outDir, binaryName)}`);
