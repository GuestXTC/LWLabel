# LWLabel

[![GitHub release](https://img.shields.io/github/v/release/GuestXTC/LWLabel?style=flat-square&logo=github)](https://github.com/GuestXTC/LWLabel/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![CI gates](https://github.com/GuestXTC/LWLabel/actions/workflows/gates.yml/badge.svg?branch=main)](https://github.com/GuestXTC/LWLabel/actions/workflows/gates.yml)
[![GitHub stars](https://img.shields.io/github/stars/GuestXTC/LWLabel?style=flat-square&logo=github)](https://github.com/GuestXTC/LWLabel/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/GuestXTC/LWLabel?style=flat-square&logo=github)](https://github.com/GuestXTC/LWLabel/forks)
[![Contributors](https://img.shields.io/github/contributors/GuestXTC/LWLabel?style=flat-square)](https://github.com/GuestXTC/LWLabel/graphs/contributors)
[![Last commit](https://img.shields.io/github/last-commit/GuestXTC/LWLabel?style=flat-square)](https://github.com/GuestXTC/LWLabel/commits/main)
[![Website](https://img.shields.io/badge/website-lwlabel.cn-6d5efc?style=flat-square)](https://lwlabel.cn/)

<img src="docs/logo.png" alt="LWLabel logo" width="96" align="right" />

LWLabel is an open-source visual label designer, ZPL editor, and print platform. It runs as a desktop app for Windows, macOS and Linux (Tauri 2 + React + Rust), as a static web app, and as a self-hosted server edition with a REST API, CLI, batch data and print queues.

Drag objects onto the canvas, edit their properties, then copy or export the ZPL. Imported ZPL is kept as an editable source.

This project is built on the open-source **ZPLab** project (MIT, by u8array). In this edition, the printing pipeline, table object, text typography, server/API layer and user interface have been reworked for real-world "what you see is what you print" labeling. See "Copyright and attribution" below for license and credit requirements.

- Official website (Simplified Chinese homepage + 35 language pages + guides): <https://lwlabel.cn/>
- Online demo (server edition, v1.0.1): <https://demo.lwlabel.cn/>
- Source code: [GitHub](https://github.com/GuestXTC/LWLabel) · [Gitee mirror](https://gitee.com/GuestXTC/LWLabel)
- Community: [GitHub Discussions](https://github.com/GuestXTC/LWLabel/discussions) · [Issues](https://github.com/GuestXTC/LWLabel/issues) · [Contributing](CONTRIBUTING.md) · [Changelog](https://lwlabel.cn/changelog.html) · QQ group 69909136

> If LWLabel saves you time, please **star** and **share** the repository — stars, real user reports and contributions are what help an open-source project get found and keep improving.

---

## Highlights

- **Works with all printers**: Zebra printers use ZPL (network / USB / system print queue); TSPL models such as the QR-588 use the built-in TSPL direct sender. Windows supports driverless direct USB and Bluetooth SPP serial connections, and mobile browsers support WebUSB / Web Bluetooth direct printing. Other brands can print through the system print queue as long as a Windows driver is installed. A unified print queue handles batch jobs, copies, reprints and failure diagnostics.
- **Tables**: a table is a standalone object drawn in a single Canvas pass. Drag inner vertical lines to change column widths, drag horizontal lines to change row heights, right-click to merge / split cells, and type text directly into cells.
- **Text typography (1.0)**: text boxes with padding, borders, rounded corners, background fill and vertical alignment; line/paragraph spacing; rich text with italic, baseline offset, justified/distributed alignment and per-run font overrides; character map; invisible-character display; RTF import; font substitution table; and **text to outline** with real TrueType glyph contours plus the bundled Noto Sans SC CJK fallback. Missing glyphs are reported instead of silently dropped (CFF/OpenType-PS fonts are reported with a TrueType hint).
- **Opens legacy `.ddl` / `.xtc` files**: both can be opened directly and converted into an editable design (text, lines, boxes, barcodes / 2D codes, and table grids are restored; embedded images are not imported yet). Once installed, `.xtc` files can be opened by double-clicking them with LWLabel. PDF/image old-label restore, a new-label wizard, preflight with one-click fixes, and first-article verification are also built in.
- **Data, batches and automation**: variables, CSV / Excel / database sources, data source center, batch print queue, print station forms, hot folders, CLI, HTTP API, WPS spreadsheet add-in and external triggers. See [Automation, server and integrations](#automation-server-and-integrations).
- **Compliance and production**: GS1 / UDI content builders with validation, QR / Data Matrix / Aztec builders (URLs, Wi-Fi, contacts, email, phone, SMS, coordinates and GS1 Digital Link), multi-label imposition, RFID Gen2 encoding, cutter/peel control, audit trail, e-signatures, Part 11 evidence packs, GHS pictograms and template versioning. See [`docs/`](docs/).
- **Cross-platform preview for `.lw` designs**: on Windows, selecting a `.lw` file in Explorer shows its first page in the Preview pane without launching the app (installing registers a lightweight in-process preview handler; uninstalling removes it). On macOS, the DMG ships a Finder Quick Look extension so pressing Space on a `.lw` file previews it. On Linux, the `.deb` / `.rpm` packages install a freedesktop thumbnailer (`lwlabel-thumbnailer`) so file managers that support thumbnailers (GNOME Files, Dolphin, Thunar, etc.) show `.lw` thumbnails. Text (with default variable values), shapes, tables (column widths, row heights, merged cells), barcodes, and QR / Data Matrix codes are rendered; embedded images appear as placeholders because `.lw` files do not store image data.
- **What you see is what you print**: the canvas renders with the original system fonts, and printing no longer substitutes fonts, avoiding the classic "looks fine on screen, prints with overlapping characters" problem.
- Visual canvas: layers, alignment guides, text, serial numbers, 1D/2D barcodes, shapes, images, and graphic symbols.
- Editable ZPL source with a reference entry for every ZPL II command.
- 36 interface languages (Japanese is not supported), light / dark themes.
- Built-in MCP server on desktop for connecting local AI assistants.
- **Built-in AI assistant**: supports online providers (DeepSeek, Qwen DashScope-compatible mode, SiliconFlow, OpenRouter, Kimi, Zhipu, OpenAI, etc.) and local runtimes (LM Studio, Ollama; OpenAI-compatible `/v1`, just change the Base URL). The model only outputs constrained template JSON / structured edit operations / field mappings, which are validated by LWLabel's schema, out-of-bounds and overlap checks, serialization, and ZPL rendering before touching the canvas; edits can be undone in one step. Supports streaming output, automatic fallback providers, API keys stored in the system credential store, a separately configured vector model, and token usage estimation.

## Community and contributing

LWLabel is maintained in the open. Releases, commit history, issues and roadmap discussions are public.

- **Star / fork**: [Star the repository](https://github.com/GuestXTC/LWLabel) if it is useful; fork it to build your own edition.
- **Questions and feedback**: [GitHub Discussions](https://github.com/GuestXTC/LWLabel/discussions) — introduce yourself, share a label design or ask a usage question.
- **Bug reports**: [Issues](https://github.com/GuestXTC/LWLabel/issues) with a version, platform and a minimal sample file when possible.
- **Good first contributions**: improve translations (36 languages), fix docs, report printer compatibility with photos of printed labels, or pick an issue labeled [`good first issue`](https://github.com/GuestXTC/LWLabel/labels/good%20first%20issue).
- **Printer compatibility reports**: use the "Printer compatibility report" issue template. Real test results are added to the [printer compatibility list](https://lwlabel.cn/printers.html).
- **Chinese community**: QQ group 69909136; Gitee mirror <https://gitee.com/GuestXTC/LWLabel>.
- **Contributing guide**: [CONTRIBUTING.md](CONTRIBUTING.md) · **Security**: [SECURITY.md](SECURITY.md).
- **Website**: <https://lwlabel.cn/> · contribute page <https://lwlabel.cn/contribute.html>.

## Downloads

Current version **1.1.8** — **国内直下镜像（官网）**：<https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe> · [Gitee Release v1.1.8](https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8) · [GitHub Release v1.1.8](https://github.com/GuestXTC/LWLabel/releases/tag/v1.1.8) · [Gitee mirror](https://gitee.com/GuestXTC/LWLabel).

**Windows x64**

- Installer (NSIS), 国内直下（推荐）: <https://lwlabel.cn/downloads/LWLabel_1.1.8_x64-setup.exe>
- Installer (NSIS), GitHub fallback: <https://github.com/GuestXTC/LWLabel/releases/download/v1.1.8/LWLabel_1.1.8_x64-setup.exe>
- Gitee Release attachments: <https://gitee.com/GuestXTC/LWLabel/releases/tag/v1.1.8>
- Updater manifest and signature: <https://lwlabel.cn/downloads/latest.json> (国内源), `LWLabel_1.1.8_x64-setup.exe.sig` on the release page / mirror

```powershell
# Silent install (in-place upgrade)
.\LWLabel_1.1.8_x64-setup.exe /S
```

**macOS (Apple Silicon and Intel)**

- Apple Silicon (arm64): <https://github.com/GuestXTC/LWLabel/releases/download/v1.1.8/LWLabel_1.1.8_aarch64.dmg>
- Intel (x64): <https://github.com/GuestXTC/LWLabel/releases/download/v1.1.8/LWLabel_1.1.8_x64.dmg>

The macOS builds are ad-hoc signed (not notarized). On first launch, right-click the app and choose **Open**, or run `xattr -dr com.apple.quarantine /Applications/LWLabel.app` after dragging it into Applications. The Finder Quick Look extension is embedded in `LWLabel.app/Contents/PlugIns/LWLabelPreview.appex`; open LWLabel once after installation to register it, then select a `.lw` file and press **Space**.

**Linux x86_64 (Ubuntu, Debian, Fedora, openSUSE, RHEL)**

Download Linux AppImage / `.deb` / `.rpm` attachments for the version you need from the release page: <https://github.com/GuestXTC/LWLabel/releases/latest>.

```bash
# Replace <version> with the downloaded release version
chmod +x LWLabel_<version>_amd64.AppImage && ./LWLabel_<version>_amd64.AppImage
sudo apt install ./LWLabel_<version>_amd64.deb
sudo dnf install ./LWLabel-<version>-1.x86_64.rpm
```

The `.deb` / `.rpm` packages install `/usr/bin/lwlabel-thumbnailer`, register the `application/x-lwlabel` MIME type, and keep the MIME database refreshed during install/remove. GNOME Files, Dolphin, Thunar and other file managers with freedesktop thumbnailer support then show `.lw` thumbnails; the Quick Look-style full preview pane depends on each file manager. The portable AppImage includes the thumbnailer binary but cannot register a system thumbnailer by itself.

The in-app update check reads `https://lwlabel.cn/downloads/latest.json` first (domestic mirror) and falls back to GitHub `releases/latest/download/latest.json` when the mirror is unreachable.

See [`VERSIONS.md`](VERSIONS.md) for version history and [`docs/release-notes-v1.1.8.md`](docs/release-notes-v1.1.8.md) for the latest release notes.

**Version policy**: the current version is `1.1.8`. Every release increments the patch number by 1 (`1.0.0 → 1.0.1 → 1.0.2 → … → 1.0.9 → 1.1.0`, never `1.0.10`), kept in sync across `package.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/THIRD-PARTY-LICENSES-RUST.md`, and `docs/release-notes-v<version>.md`.

**LWLabel user QQ group: 69909136**

If SmartScreen blocks the first launch, click "More info → Run anyway". Installers published before SignPath Foundation signing is enabled are not code-signed yet; once enabled, only signed installers will be released.

## Code signing policy

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

This repository has applied to SignPath Foundation for free code signing. Once onboarded, Windows installers are code signed for free by SignPath Foundation. Only installers built on this repository's GitHub Actions (GitHub-hosted runners) and produced by the same workflow run are submitted for signing; every signing request requires manual approval.

- **Authors / Committers**: GuestXTC ([@GuestXTC](https://github.com/GuestXTC)) — develops, builds, tests, and submits signing requests.
- **Reviewers**: GuestXTC — reviews external contributions.
- **Approvers**: GuestXTC — manually approves or rejects each signing request in the SignPath portal.
- **Build system**: GitHub Actions, `windows-latest` hosted runner; artifacts are first uploaded with `upload-artifact`, then retrieved by a separate signing job.
- **Signing policies**: `release-signing` (manual approval) for official releases; `test-signing` for test signatures.
- **Artifact flow**: unsigned installer → workflow artifact → SignPath signing → verification → only the signed installer is attached to the Release / offered for download.
- **Local and intranet builds**: do not go through SignPath; use `scripts/sign-windows.ps1` for self-signing. Target machines must import `LWLabel-selfsigned.cer` into "Trusted Root Certification Authorities" to show the publisher.
- **Privacy policy**: [PRIVACY.md](PRIVACY.md). This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it (for example, configured AI services, data sources, print servers, or GitHub update checks; see the privacy policy for details).
- **Integration details**: see [`docs/code-signing.md`](docs/code-signing.md).

## Quick start

### 1. Set up the label

Click an empty area of the canvas to deselect, then set the label size and print resolution on the **Properties** tab. The resolution must match the printer; most models use 8 dot/mm (203 dpi), with 6 (152 dpi), 12 (300 dpi), and 24 (600 dpi) also available. The new-label wizard offers common presets.

### 2. Add objects

Drag objects from the left object bar onto the canvas, or double-click to place them in the center.

<details>
<summary>Barcodes in the object bar</summary>

**1D:** Code 128, GS1-128, Code 39, Code 93, EAN-13, EAN-8, UPC-A, UPC-E, UPC/EAN extensions, GS1 Databar, Interleaved 2 of 5

**2D:** QR Code, Data Matrix, GS1 DataMatrix, PDF417, MicroPDF417, Aztec, MaxiCode, CODABLOCK

**Legacy symbologies:** Codabar, Code 11, Code 49, Industrial 2 of 5, Standard 2 of 5, LOGMARS, MSI, Plessey, Planet Code, POSTNET, TLC39

</details>

### 3. Edit properties

Select an object and edit its content, size, font, and barcode parameters on the **Properties** tab. Shift-click or marquee-select to select multiple objects; position and size changes apply to all selected objects. Text objects additionally support rich text, character map, RTF import, font substitution, text boxes and text-to-outline.

Tables are edited differently: with a table selected, **dragging inside a cell moves the whole table**, **dragging an inner line changes column width / row height**, and the right-click menu merges or splits cells.

### 4. Preflight, print or export

Run **Preflight** to check label bounds, font, barcode, contrast and variable issues, then apply one-click fixes where offered. The **Print** flow supports print queues, copies, print station forms and reprint history. First-article verification helps catch setup mistakes before a full batch.

The **ZPL** panel at the bottom shows the generated commands in real time. **Copy** puts them on the clipboard; **Output** opens the output dialog.

- **File → Export ZPL**: save as `.zpl`, or save as `.prn`
- **File → Output**: two destinations
  - **Print**: Zebra printers go over the network, through the server, or through the desktop system queue / USB; TSPL models use the built-in direct sender; the web version and other printers use "System Print", handing output to the operating system's print dialog and driver — no Zebra Browser Print agent required
  - **File**: export **PDF** (one page per label page) or **PNG** (a canvas snapshot of the current label)

### 5. Save the design

**File → Save Design** writes a `.lw` file by default (the content is the design JSON); you can also choose `.prn` in the same dialog — both are byte-for-byte identical and differ only by extension. The file contains the imported source and editor settings: groups, object names, lock and visibility, export exclusions, and variable bindings. Files are identified by content when opened, so old `.prn` / `.zpl` / `.json` designs open directly, and `.ddl` / `.xtc` files are also recognized and imported.

> Opening supports `.ddl` / `.xtc` / `.zpl` / `.prn` (plus legacy `.json`); saving defaults to `.lw`, with `.prn` (same content) or `.xtc` (legacy project) as options. No other formats are supported.

## Automation, server and integrations

- **Desktop MCP server**: expose label design, validation, patch, import/export and printing tools to local AI assistants.
- **CLI and HTTP API**: `@lwlabel/server` provides a REST API, CLI and OpenAPI document; see [`docs/erp-device-integration.md`](docs/erp-device-integration.md) and [`docs/btxml-com.md`](docs/btxml-com.md).
- **WPS add-in**: batch print selected spreadsheet rows through local templates and printers; see [`docs/wps-addin.md`](docs/wps-addin.md).
- **Print channels and production**: see [`docs/printing-channels.md`](docs/printing-channels.md), [`docs/preflight-rules.md`](docs/preflight-rules.md), [`docs/cluster-ha.md`](docs/cluster-ha.md) and [`docs/rfid-gen2.md`](docs/rfid-gen2.md).
- **Compliance**: [`docs/compliance/ghs-label-template.md`](docs/compliance/ghs-label-template.md) and [`docs/compliance/part11-evidence-pack.md`](docs/compliance/part11-evidence-pack.md).
- **Templates and developer docs**: [`docs/templates.md`](docs/templates.md), [`docs/development.md`](docs/development.md) and [`packages/server/README.md`](packages/server/README.md).

### Self-hosting

Two container images are published from the Docker workflow:

| Image | Role | Notes |
|---|---|---|
| `ghcr.io/guestxtc/lwlabel` | Static web designer | Nginx on port `8080`; runs fully client-side |
| `ghcr.io/guestxtc/lwlabel-server` | Server edition | Port `8787`; serves the designer, REST API and SQLite data volume at `/app/data`; `/api/v1/health` reports the version |

A ready-to-use compose file is available at [`docker/compose.example.yml`](docker/compose.example.yml). The server requires `LWLABEL_TOKEN` (admin bearer token); see [`packages/server/README.md`](packages/server/README.md) for `LWLABEL_READONLY_TOKEN`, `LWLABEL_PRINTERS`, `LWLABEL_DESIGNER_DIR`, SSO (OIDC/LDAP) and other environment variables. The token travels in plain text, so put the server behind a TLS reverse proxy such as Caddy or Nginx.

```bash
export LWLABEL_TOKEN=change-me
docker compose -f docker/compose.example.yml up -d
```

The official static website source lives in [`website/`](website/) (Simplified Chinese homepage, 35 language pages and SEO guides); rebuild it with `python3 build_langs.py`, `python3 build_guides.py` and `python3 build_sitemap.py` inside `website/`.

## Build from source

Requirements: Node **24+**, pnpm **10.30.3** (`corepack enable`), Rust stable (with `rustfmt` and `clippy` for checks), plus platform prerequisites below.

```bash
pnpm install --frozen-lockfile
pnpm dev                              # local development (Vite)
```

Platform bundles:

```bash
# Windows (NSIS installer)
pnpm tauri build --bundles nsis

# Linux (Ubuntu 22.04/24.04; install libwebkit2gtk-4.1-dev libappindicator3-dev
# librsvg2-dev libcups2-dev libdbus-1-dev patchelf libfuse2 rpm libssl-dev first)
pnpm tauri build --bundles appimage,deb,rpm

# macOS: use .github/workflows/macos.yml (builds arm64 + x64 .app, embeds the
# Quick Look extension and packages both DMGs); local .app build:
pnpm tauri build --bundles app
```

The Tauri `beforeBuildCommand` compiles the MCP sidecar and the native preview components (`lwlabel-preview.dll` on Windows, `lwlabel-thumbnailer` on Linux); on Linux the thumbnailer is bundled by `src-tauri/tauri.linux.conf.json`. On macOS the Quick Look extension is built and embedded by `.github/workflows/macos.yml`.

Checks:

```bash
pnpm exec tsc -b --noEmit
pnpm typecheck:test
pnpm lint
pnpm exec vitest run
pnpm golden
pnpm licenses:check
pnpm attribution:check
pnpm coverage:check
(cd src-tauri && cargo fmt --all --check && cargo clippy --all-targets --locked -- -D warnings && cargo test --locked)
appstreamcli validate --no-net src-tauri/packaging/linux/cn.lwlabel.desktop.metainfo.xml
```

GitHub Actions runs the same gates on Linux, Windows and macOS (`rust.yml`, `gates.yml`, `docker.yml`, `macos.yml`, `release.yml`).

## ZPL command coverage

<!-- coverage:start (generated from packages/core/src/catalog/commands.json by scripts/gen-coverage.mjs; run `pnpm coverage:gen`) -->
132 of the 225 ZPL II commands are modelled in the browser. 15 more work with a connected printer on desktop and server. 2 more are planned for every build. 55 need a connected printer and are planned for desktop and server. See per-command coverage: [docs/zpl-coverage.md](docs/zpl-coverage.md).

| Area | Modelled |
|---|---|
| Layout & flow | 15 / 15 |
| Templates & variables | 3 / 3 |
| Barcodes | 29 / 29 |
| Fields | 16 / 17 |
| Serialisation | 2 / 2 |
| Encoding & language | 3 / 3 |
| Clock & time | 4 / 4 |
| Identity & access | 2 / 2 |
| Graphics | 10 / 14 |
| Media & feed | 9 / 9 |
| Text & fonts | 14 / 15 |
| Print quality | 10 / 18 |
| Configuration & persistence | 4 / 5 |
| Hardware / Host comm / RFID / Network | 11 / 89 |
<!-- coverage:end -->

## Copyright and attribution

This repository is a **secondary development** of an upstream project. Please state the relationship clearly so changes are not attributed to the original author:

- **Upstream project**: ZPLab, by u8array, MIT license. The original copyright notice is kept in [`LICENSE`](LICENSE) (`Copyright (c) 2026 u8array`); this repository has not modified that file.
- **Changes in this edition**: reworked printing pipeline (built-in TSPL direct sender, system-font printing, print queue), standalone table object, text typography and TrueType outline support, `.ddl` / `.xtc` import, server/CLI/MCP/WPS integrations, compliance and production tooling, a compact professional desktop layout with ribbon toolbar, default design extension `.lw` since 0.0.3 (`.prn` can still be saved with identical content), and the official website. All of these were made by the authors of this edition and are **not** the work of the upstream author.
- **Distribution requirements**: under the MIT license, redistributions must keep both `LICENSE` and the copyright notice above; `NOTICE.md` records the modification notice, and the built app bundles `LICENSE`, `NOTICE.md` and the third-party license files in `dist/`. External descriptions should say "based on the open-source ZPLab project (MIT)".
- **Application identifier**: LWLabel uses its own Tauri/AppStream identifier `cn.lwlabel.desktop`. On first launch after upgrading from a build that used the upstream identifier, existing profile data and saved credentials are migrated automatically; see `NOTICE.md` for the upstream attribution.
- **Trademarks**: Zebra is a trademark of Zebra Technologies Corp. This project is not affiliated with or endorsed by Zebra; other trademarks belong to their respective owners.

## Sponsoring

Thank you for your support! If this edition saved you some work, scan the code to buy the author a coffee.

<img src="docs/sponsor-wechat.jpg" alt="WeChat Pay sponsorship QR code" width="260" />