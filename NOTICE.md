# NOTICE

Pake UI is an independent open-source desktop application. It is not the official
Pake product and is not affiliated with or endorsed by the Pake authors.

## Upstream components

This repository includes source code and data derived from
[tw93/Pake](https://github.com/tw93/Pake):

- `runtime-src/` — the Pake runtime source (Tauri + Rust), including the
  `runtime-template` cargo feature, content-blocking filters and gallery
  recipes. Copyright (c) tw93 and Pake contributors.
- `src-tauri/resources/runtime/PakeRuntime.exe` — a build of the above runtime
  (version 3.21.0) distributed as part of Pake UI.
- `src-tauri/resources/gallery.json` — generated from the upstream gallery
  recipes.
- Advertising and tracking filter lists embedded in the runtime: EasyList,
  EasyPrivacy, AdGuard Cookie Notices, EasyList China and uBlock Unbreak.
  Each list retains the license and attribution of its upstream project.

These components are licensed under the GNU General Public License, version 3
or later. See [LICENSE](LICENSE) for the full text and
[LICENSE-EXCEPTION](LICENSE-EXCEPTION) for the upstream exception.

## Names and trademarks

"Pake" and the Pake logo are names and marks of the upstream project. Pake UI
uses the name only to describe compatibility with the Pake runtime. See
[TRADEMARK.md](TRADEMARK.md). Do not present Pake UI as the official Pake
desktop application.

## Paid desktop features

The official paid Pake desktop application includes licensing, payment and
account features. Those are not part of Pake UI; this project implements the
local application-building and management features only.
