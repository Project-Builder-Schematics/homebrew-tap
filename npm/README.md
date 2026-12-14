# npm packaging

The `@pbuilder/cli` npm packages are built from the release archives that goreleaser attaches to a GitHub Release of this repository.

- `build-packages.mjs` downloads the archives for one release, verifies them against `checksums.txt` and builds the root package plus the six platform packages.
- `root/` and `platform/` are the package templates.
- `.github/workflows/npm-publish.yml` runs the script and publishes with npm Trusted Publishing when a release is published.

This copy is the one the automation runs. The copy in the private CLI repository (`scripts/npm/` and `npm/`) is the manual fallback; keep the two in step.

Run the script by hand without publishing:

```sh
node npm/build-packages.mjs --version <x.y.z> --out "$(mktemp -d)"
```
