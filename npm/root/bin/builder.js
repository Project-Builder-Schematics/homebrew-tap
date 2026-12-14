#!/usr/bin/env node
"use strict";

const { spawnSync } = require("node:child_process");
const path = require("node:path");

const PLATFORMS = {
  "darwin-arm64": "@pbuilder/cli-darwin-arm64",
  "darwin-x64": "@pbuilder/cli-darwin-x64",
  "linux-arm64": "@pbuilder/cli-linux-arm64",
  "linux-x64": "@pbuilder/cli-linux-x64",
  "win32-arm64": "@pbuilder/cli-win32-arm64",
  "win32-x64": "@pbuilder/cli-win32-x64",
};

function fail(message) {
  console.error(`builder: ${message}`);
  process.exit(1);
}

const key = `${process.platform}-${process.arch}`;
const pkg = PLATFORMS[key];
if (!pkg) {
  fail(
    `unsupported platform ${key}. Supported platforms: ${Object.keys(PLATFORMS).join(", ")}.`,
  );
}

let bin;
try {
  const pkgJson = require.resolve(`${pkg}/package.json`);
  bin = path.join(
    path.dirname(pkgJson),
    "bin",
    process.platform === "win32" ? "builder.exe" : "builder",
  );
} catch {
  fail(
    `the platform package ${pkg} is not installed. ` +
      "Reinstall @pbuilder/cli without --omit=optional (or --no-optional), " +
      "and make sure your package manager installs optional dependencies for this platform.",
  );
}

const result = spawnSync(bin, process.argv.slice(2), { stdio: "inherit" });

if (result.error) {
  fail(`could not run ${bin}: ${result.error.message}`);
}
if (result.signal) {
  process.exitCode = 1;
  process.kill(process.pid, result.signal);
} else {
  process.exit(result.status ?? 1);
}
