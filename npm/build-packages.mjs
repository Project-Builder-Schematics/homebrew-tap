#!/usr/bin/env node
// Builds the seven npm packages for a released builder version and packs them.
// Needs node >=18, tar, unzip, npm and (unless --dist is given) the gh CLI.
// It never publishes: it prints the commands for the maintainer to run.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync,
  readdirSync, rmSync, writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const RELEASE_REPO = "Project-Builder-Schematics/homebrew-tap";
const SCOPE = "@pbuilder";

// npm platform -> goreleaser archive naming (.goreleaser.yaml builds exactly these).
const TARGETS = [
  { os: "darwin", cpu: "arm64", goos: "darwin", goarch: "arm64" },
  { os: "darwin", cpu: "x64", goos: "darwin", goarch: "amd64" },
  { os: "linux", cpu: "arm64", goos: "linux", goarch: "arm64" },
  { os: "linux", cpu: "x64", goos: "linux", goarch: "amd64" },
  { os: "win32", cpu: "arm64", goos: "windows", goarch: "arm64" },
  { os: "win32", cpu: "x64", goos: "windows", goarch: "amd64" },
];

const npmDir = path.dirname(fileURLToPath(import.meta.url));

const { values } = parseArgs({
  options: {
    version: { type: "string" },
    out: { type: "string" },
    dist: { type: "string" },
  },
});
const { version, out, dist } = values;
if (!version || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version) || !out) {
  console.error("usage: build-packages.mjs --version <x.y.z> --out <dir> [--dist <goreleaser dist dir>]");
  process.exit(2);
}

const run = (cmd, args, opts) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "inherit"], ...opts });
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const writeJson = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + "\n");
const archiveName = (t) => `pbuilder_${version}_${t.goos}_${t.goarch}.${t.goos === "windows" ? "zip" : "tar.gz"}`;
const pkgName = (t) => `${SCOPE}/cli-${t.os}-${t.cpu}`;

const outDir = path.resolve(out);
const archives = path.join(outDir, "archives");
const packages = path.join(outDir, "packages");
const tarballs = path.join(outDir, "tarballs");
for (const d of [archives, packages, tarballs]) {
  rmSync(d, { recursive: true, force: true });
  mkdirSync(d, { recursive: true });
}

// 1. Fetch the archives and verify them against checksums.txt.
const wanted = [...TARGETS.map(archiveName), "checksums.txt"];
if (dist) {
  for (const f of wanted) copyFileSync(path.join(path.resolve(dist), f), path.join(archives, f));
} else {
  run("gh", ["release", "download", `v${version}`, "-R", RELEASE_REPO, "-D", archives,
    ...wanted.flatMap((f) => ["-p", f])]);
}
const sums = new Map(
  readFileSync(path.join(archives, "checksums.txt"), "utf8")
    .split("\n").filter(Boolean)
    .map((l) => { const [sum, name] = l.trim().split(/\s+/); return [name, sum]; }),
);
for (const t of TARGETS) {
  const name = archiveName(t);
  const expected = sums.get(name);
  const actual = createHash("sha256").update(readFileSync(path.join(archives, name))).digest("hex");
  if (!expected) throw new Error(`${name} is not listed in checksums.txt`);
  if (expected !== actual) throw new Error(`sha256 mismatch for ${name}: expected ${expected}, got ${actual}`);
}

// 2. Platform packages.
const platformTemplate = readJson(path.join(npmDir, "platform", "package.json"));
const platformReadme = readFileSync(path.join(npmDir, "platform", "README.md"), "utf8");
const optionalDependencies = {};
for (const t of TARGETS) {
  const name = pkgName(t);
  const label = `${t.os}-${t.cpu}`;
  const dir = path.join(packages, `cli-${label}`);
  const binName = t.os === "win32" ? "builder.exe" : "builder";
  const extract = path.join(archives, `extract-${label}`);
  mkdirSync(extract);
  mkdirSync(path.join(dir, "bin"), { recursive: true });
  const archive = path.join(archives, archiveName(t));
  if (t.goos === "windows") run("unzip", ["-q", archive, binName, "-d", extract]);
  else run("tar", ["-xzf", archive, "-C", extract, binName]);
  const binPath = path.join(dir, "bin", binName);
  copyFileSync(path.join(extract, binName), binPath);
  if (t.os !== "win32") chmodSync(binPath, 0o755);
  writeJson(path.join(dir, "package.json"), {
    ...platformTemplate,
    name,
    version,
    description: platformTemplate.description.replaceAll("PLATFORM", label),
    os: [t.os],
    cpu: [t.cpu],
  });
  writeFileSync(path.join(dir, "README.md"), platformReadme.replaceAll("PLATFORM", label));
  optionalDependencies[name] = version;
}

// 3. Root package.
const rootDir = path.join(packages, "cli");
cpSync(path.join(npmDir, "root"), rootDir, { recursive: true });
const rootJson = readJson(path.join(rootDir, "package.json"));
writeJson(path.join(rootDir, "package.json"), { ...rootJson, version, optionalDependencies });
chmodSync(path.join(rootDir, "bin", "builder.js"), 0o755);

// 4. Pack all seven.
const dirs = [...TARGETS.map((t) => `cli-${t.os}-${t.cpu}`), "cli"];
for (const d of dirs) {
  run("npm", ["pack", "--pack-destination", tarballs, "--silent"], { cwd: path.join(packages, d) });
}

// 5. Print the publish flow. Nothing here is run.
const publish = dirs.map((d) => `npm publish ${path.join(packages, d)} --tag next --access public`);
console.log(`\nBuilt ${dirs.length} packages for ${version}.`);
console.log(`Tarballs: ${tarballs}\n  ${readdirSync(tarballs).sort().join("\n  ")}`);
console.log(`
Publish (maintainer only; platform packages first, root last):

${publish.join("\n")}

npm 11 refuses an implicit "latest" for a version lower than the current latest
(npm/cli#7939), so publish under "next", then move "latest" and deprecate the
legacy line:

npm dist-tag add ${SCOPE}/cli@${version} latest
npm deprecate ${SCOPE}/cli@"1.x" "Legacy pre-redesign Project Builder CLI. Install the current release with: npm i -g ${SCOPE}/cli@latest"
`);
