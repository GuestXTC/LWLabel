# I built an open-source label design & printing app (ZPL/TSPL, batch data, AI) — LWLabel v1.0.1

> Target: dev.to / Hashnode / Medium / personal blog. Keep the "honest limitations" section — it increases trust and reduces angry comments.
> Suggested cover: `website/assets/og-cover.png`; inline images: `screenshot-light.png`, screenshot of `features.html` or `printers.html`.

## The problem

If you have ever printed barcode labels for a warehouse, a shop or a small factory, you know the drill: a commercial label designer charges per seat, per printer or per year; your templates live in a binary format; and half of the printers on the floor are cheap TSPL thermal units that refuse to print properly from a browser or a generic driver.

I maintain **LWLabel**, an open-source (MIT) label design and printing application for Windows, macOS, Linux and the web. Version **v1.0.1** was released on 2026-12-28. It is a ground-up rework on top of the MIT-licensed ZPLab project: printing pipeline, table object, text typography, server/API layer and desktop UI were largely rebuilt.

- Website: https://lwlabel.cn/
- Online demo: https://demo.lwlabel.cn/
- GitHub: https://github.com/GuestXTC/LWLabel
- Gitee mirror: https://gitee.com/GuestXTC/LWLabel

## What it does

**Three printing paths.** ZPL printers work over network / USB / system queue. TSPL printers (TSC, Gprinter QR-588, etc.) use a built-in direct sender — no vendor agent required. Everything else can print through the OS driver queue. EPL / EPL2 / CPCL are also supported, plus WebUSB / Web Bluetooth in browsers.

**Legacy files and ZPL.** Open `.ddl` / `.xtc` label templates directly and restore text, lines, boxes, barcodes, 2D codes and table grids (embedded images are not imported yet). ZPL source stays editable; 132 of 225 ZPL II commands are visually modelled, with 15 more on desktop/server. Be aware: **BarTender `.btw` files are not parsed** — export ZPL from BarTender first, or rebuild from a PDF sample.

**Batch data and automation.** CSV, Excel, SQLite, PostgreSQL and MySQL sources; one row per label. Data source center, batch print queue, print station forms, hot folders, CLI, HTTP API, REST server edition, Docker images and a WPS spreadsheet add-in.

**Tables and typography.** Tables are standalone objects: drag inner lines to resize columns/rows, right-click to merge or split cells, type directly into cells. Text objects support padding, borders, rounded corners, line/paragraph spacing, rich text, RTF import, character map, font substitution and text-to-outline with real TrueType contours (plus a bundled Noto Sans SC CJK fallback).

**Privacy-friendly AI assistant.** The model only emits constrained template JSON, structured edit operations or field mappings, which are validated (schema, bounds, overlap, ZPL rendering) before touching the canvas, and can be undone in one step. Use online providers (DeepSeek, Qwen, Kimi, OpenAI, etc.) or local runtimes such as LM Studio and Ollama — nothing leaves your machine with local models. A built-in MCP server is available on desktop.

**Compliance and production.** 28 barcode / 2D symbologies, GS1 / UDI builders, multi-label imposition, RFID Gen2 encoding, cutter/peel control, audit trail, e-signatures, Part 11 evidence packs, GHS pictograms and template versioning.

## Honest limitations

- The project is young: first public release was December 2026, stars and contributors are still small, and docs are being expanded.
- 30 printer profiles ship with the app, but **only the Gprinter QR-588 (50×40 and 100×70 mm) has real print-output test records so far**. Other models are marked "spec-supported / awaiting real-device verification". Reports are welcome.
- Advanced layout features do not yet match 20-year-old commercial tools like BarTender or NiceLabel.
- Windows signing is in the SignPath process; before it completes you may see a SmartScreen prompt. macOS builds are ad-hoc signed (right-click → Open, or `xattr -dr com.apple.quarantine /Applications/LWLabel.app`).
- Interface is available in 36 languages; Japanese is intentionally not supported.

## Try it and tell me what to fix

Download v1.0.1 from https://lwlabel.cn/download.html or GitHub Releases. Try the web demo at https://demo.lwlabel.cn/ if you just want a quick look.

If this saves you a license fee or a few hours of work, **a GitHub star genuinely helps** an early open-source project get discovered: https://github.com/GuestXTC/LWLabel

And if you print labels, I would love to know your printer model, label size and whether it worked. Open a "Printer compatibility report" issue or post in Discussions — real test results go straight into the public compatibility list.
