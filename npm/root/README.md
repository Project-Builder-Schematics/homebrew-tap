# @pbuilder/cli

The `builder` command of [Project Builder](https://github.com/Project-Builder-Schematics/homebrew-tap): a schematic-driven CLI for initialising, scaffolding, and maintaining software projects.

```sh
npm i -g @pbuilder/cli
builder --version
```

The package holds a small launcher. The binary itself comes from one of six platform packages, which npm installs as optional dependencies, so install scripts are not needed and `--ignore-scripts` works:

| Platform | Package |
|---|---|
| macOS arm64 | `@pbuilder/cli-darwin-arm64` |
| macOS x64 | `@pbuilder/cli-darwin-x64` |
| Linux arm64 | `@pbuilder/cli-linux-arm64` |
| Linux x64 | `@pbuilder/cli-linux-x64` |
| Windows arm64 | `@pbuilder/cli-win32-arm64` |
| Windows x64 | `@pbuilder/cli-win32-x64` |

Do not install with `--omit=optional`: the launcher then has no binary to run and exits with an error.

`builder` runs schematics through a Bun sidecar that it provisions itself. The first `execute` downloads a pinned, checksum-verified Bun into your user cache directory, so it needs network access once.

Versions of this package before 0.58.5 belong to a legacy Node.js CLI and are deprecated.
