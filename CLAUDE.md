# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Upscayl is a free, open-source AI image upscaler built with Electron + Next.js. It spawns a native `upscayl-bin` binary (C++/NCNN Vulkan) as a child process to perform GPU-accelerated image upscaling.

## Commands

- **Dev:** `npm run start` or `npm run dev` — compiles TypeScript and launches Electron with Next.js dev server on port 8000
- **Build:** `npm run build` — TypeScript compilation + i18n schema validation + Next.js static export
- **Package (unsigned):** `npm run pack-app`
- **Distribute:** `npm run dist` (auto-detects OS), or platform-specific: `dist:appimage`, `dist:deb`, `dist:rpm`, `dist:dmg`, `dist:msi`
- **Validate translations:** `npm run validate-schema` — checks all locale JSON files against the English schema using AJV
- **Format:** Prettier with Tailwind plugin (`.prettierrc`); no standalone lint command configured
- **Mac App Store toggle:** `npm run enable-store` / `npm run disable-store` — flips `APP_STORE_BUILD` flag in `common/feature-flags.ts`

No test framework is configured.

## Architecture

```text
electron/              Main process (Node.js)
  index.ts             Entry point — protocol registration, IPC handler setup
  main-window.ts       BrowserWindow creation (loads Next.js app)
  preload.ts           contextBridge exposing window.electron (send/on/invoke)
  commands/            IPC command handlers (image-upscayl, batch-upscayl, double-upscayl, etc.)
  utils/               Spawning upscayl-bin, resource paths, device specs, logging

renderer/              Frontend (Next.js static export)
  pages/               Next.js pages (index.tsx is the single-page app)
  components/          React components + hooks/
  atoms/               Jotai atoms (atomWithStorage for persistent settings)
  locales/             21 language JSON files
  styles/              Tailwind CSS

common/                Shared between main + renderer
  electron-commands.ts IPC channel name constants
  types/               Shared TypeScript types
  feature-flags.ts     APP_STORE_BUILD, SHOW_UPSCAYL_CLOUD_INFO
  models-list.ts       Built-in AI model definitions
```

## Key Patterns

**IPC communication:** Command constants live in `common/electron-commands.ts`. Two patterns:

- `ipcMain.on()` for fire-and-forget messages (UPSCAYL, STOP, etc.) — main sends progress/completion back via separate channels
- `ipcMain.handle()` for promise-based calls (SELECT_FILE, SELECT_FOLDER, get-gpu-info)

**Upscaling flow:** Renderer sends IPC event → main process builds CLI args (`electron/utils/get-arguments.ts`) → spawns `upscayl-bin` child process → streams progress via stdout/stderr → sends UPSCAYL_PROGRESS/UPSCAYL_DONE back to renderer.

**State management:** Jotai atoms with `atomWithStorage` for localStorage persistence. Atoms defined in `renderer/atoms/user-settings-atom.ts`.

**TypeScript path aliases** (defined in root `tsconfig.json`):

- `@electron/*` → `./electron/*`
- `@/*` → `./renderer/*`
- `@common/*` → `./common/*`

**Resource paths:** Platform-specific binaries in `resources/{os}/bin/`, models in `resources/models/`. Resolution logic differs between dev and production (ASAR-unpacked) — see `electron/utils/get-resource-paths.ts`.

**i18n:** English (`renderer/locales/en.json`) is the reference schema. All 21 translations are validated against it at build time. Translation hook: `renderer/components/hooks/use-translation.ts`.

**Styling:** Tailwind CSS + DaisyUI with a custom "upscayl" dark theme defined in `tailwind.config.js`. Shadcn UI components configured via `components.json`.

## Build & Release

electron-builder config is in the `build` section of `package.json`. GitHub Actions workflows in `.github/workflows/` handle CI for Windows, macOS (with notarization), and Linux. Releases publish to GitHub Releases via electron-builder's GitHub provider.
