# LWLabel notices

LWLabel is a modified version of **ZPLab** (<https://github.com/u8array/ZPLab>),
Copyright (c) 2026 u8array, licensed under the MIT License (see `LICENSE`).

Modifications and additional code are Copyright (c) 2026 GuestXTC and are
distributed under the same MIT License.

The upstream `LICENSE` file is preserved verbatim. LWLabel uses its own bundle
and AppStream identifier `cn.lwlabel.desktop`. On first launch after upgrading
from a build that used the upstream identifier, existing profile data and
saved-credential entries are migrated or read through a compatibility fallback;
the old identifier (`de.u8array.zplab`) is no longer the app's identity and
does not imply affiliation with or endorsement by the upstream author.

## Trademarks and independence

LWLabel is an independent open-source project and is not affiliated with,
sponsored by, or endorsed by:

- Zebra Technologies Corp. (ZPL, ZPL II, Zebra are trademarks of Zebra Technologies Corp.);
- Seagull Scientific, Inc. (BarTender is a trademark of Seagull Scientific, Inc.);
- Loftware, Inc. (NiceLabel is a trademark of Loftware, Inc.);
- X-Rite, Incorporated / Pantone, LLC (Pantone and PMS are trademarks of their respective owners).

Product names, file-format names and trademarks that appear in migration or
interoperability documentation belong to their respective owners and are used
only for identification and descriptive compatibility purposes. LWLabel does
not bundle or emulate any vendor's proprietary software, databases or color
standard data.

## File formats and data

- LWLabel's XML script export uses the independent `LWLabelDocument` schema
  (`lwlabel-xml-1`) defined in `packages/core/src/lib/btxml.ts`. It is not the
  vendor BTXML format; import of legacy LWLabel exports is provided only for
  continuity, and external-template migration is a separate best-effort
  importer for user-supplied files.
- The command catalog in `packages/core/src/catalog/commands.json` is maintained
  by the LWLabel project from publicly documented ZPL command syntax and
  LWLabel's own modeling. See `scripts/data/LWLABEL-CATALOG-SOURCE-NOTICE.md`.
- The built-in spot-color palette (`SPOT_COLOR_LIBRARY`) contains generic
  named reference swatches with approximate screen values. It is not a
  licensed color-standard library and does not claim color accuracy; printed
  output must be verified against ink swatches or ICC profiles.

## Fonts

Bundled fonts are limited to redistribution-compatible families:

- Noto Sans SC / Noto Serif SC, Sarasa Mono SC, Resource Han Rounded CN and
  Zhuque Fangsong — SIL Open Font License 1.1 (see `src-tauri/resources/fonts/OFL.txt`).
- PrintLab ZPL Bold (derived from Roboto Condensed, Apache-2.0), PrintLab Mono
  (derived from Bitstream Vera Sans Mono) and Vera Mono — Apache-2.0 /
  Bitstream Vera license notices in `src/assets/fonts/`.

The previously bundled OCR-A / OCR-B webfonts (no formal distribution license
on file) and ZCOOL QingKe HuangYou (contested license provenance) have been
removed from the distribution; built-in device fonts E/H now render with the
bundled PrintLab Mono face.

Other trademarks belong to their respective owners.
