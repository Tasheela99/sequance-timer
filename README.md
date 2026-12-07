# Sequence Timer

**Sequence Timer** is a production-ready, offline-capable Progressive Web App (PWA) for building, saving, and running **hierarchical, tree-based sequential countdown timers** with automatic section transitions and configurable Web Audio alarms.

Everything runs 100% client-side in your browser — no backend, no database, no accounts, and no external APIs.

---

## Features

- **Recursive Hierarchical Timers**: Divide any timer into 1–4 equal sections, and recursively subdivide any child section to arbitrary depth.
- **Exact Duration Preservation**: All durations are stored as integer milliseconds. Equal division and proportional rescaling distribute remainders deterministically so totals never drift.
- **Equal & Custom Allocations**: Automatically redistribute remaining parent time among siblings, or edit custom durations with live allocated / unallocated / overallocated validation.
- **Configurable Web Audio Alarms**: Six built-in synthesized sounds (`Soft Bell`, `Classic Beep`, `Digital Alert`, `Double Chime`, `Gentle Notification`, `Completion Melody`) with live preview, per-section warning/completion alarms, optional parent-group alarms, and simultaneous alarm prioritization.
- **Accurate Sequential Execution Engine**: Depth-first leaf flattening with absolute epoch deadlines, zero inter-section delay, pause/resume, skip, previous-section restart, inactivity reconciliation, and page-refresh runtime recovery without replaying expired alarms.
- **Distraction-Free Player & Fullscreen Presentation Mode**: Dominant circular countdown, segmented duration-weighted progress bar, visual warning states (normal, amber warning, red final 10s, green complete, paused), and keyboard shortcuts.
- **Local Storage Templates & JSON Backup**: Search, sort, rename, duplicate, delete, export (single or all), and recursively validated JSON import.
- **Installable Offline PWA**: Web app manifest, Workbox service worker, offline shell caching, update prompt, and Screen Wake Lock API support.

---

## Technology Stack

- **React 19** + **TypeScript (strict mode)**
- **Vite** + **vite-plugin-pwa** (Workbox)
- **Material UI (MUI)** + **MUI Icons**
- **React Router**
- **React Context API + `useReducer`**
- **Web Audio API** & **Screen Wake Lock API**
- **Local Storage** (versioned persistence)
- **Vitest** + **React Testing Library**

---

## Getting Started

### Prerequisites

- Node.js 20+ and npm 10+

### Installation

```bash
npm install
```

### Development Server

```bash
npm run dev
```

### Type Checking & Linting

```bash
npm run lint
npx tsc -b
```

### Running Tests

```bash
npm test
```

For watch mode:

```bash
npm run test:watch
```

### Production Build & Preview

```bash
npm run build
npm run preview
```

---

## Architecture Overview

```text
src/
├── app/                     # App shell, providers (Theme + Context), and routes
├── components/
│   ├── common/              # Reusable dialogs (ConfirmDialog)
│   ├── feedback/            # PWA update & offline-ready notifications
│   └── layout/              # Responsive desktop sidebar & mobile bottom navigation
├── constants/               # Alarm sound metadata, presets, PWA & storage keys
├── contexts/                # AppContext (useReducer + Local Storage sync)
├── features/
│   ├── dashboard/           # Quick creation, active timer resume, presets, recent timers
│   ├── timer-builder/       # Recursive tree UI, section edit modal, execution preview
│   ├── timer-player/
│   │   ├── components/      # CircularCountdown, SegmentedProgressBar, FullscreenOverlay
│   │   └── engine/          # Pure, React-independent timerEngine.ts
│   ├── templates/           # Saved Timers search, sort, import/export
│   └── settings/            # Theme, audio defaults, wake lock, display format
├── hooks/                   # useTimerRuntime, usePwaInstall
├── models/                  # Strict TypeScript interfaces & factories
├── services/                # audio.service, storage.service, wake-lock.service
├── tests/                   # Unit & UI integration test suite
├── theme/                   # Material UI light/dark theme tokens
└── utils/                   # Pure tree, duration, validation, sequence, and import utils
```

---

## Recursive Timer Configuration Guide

1. Open **Timer Builder** (or start from a preset on the **Dashboard**).
2. Set the timer name and total duration (Hours / Minutes / Seconds).
3. Use the **1 · 2 · 3 · 4** division buttons on any section to split it into equal subsections:
   - `20:00` ÷ 2 → `10:00 + 10:00`
   - `20:00` ÷ 3 → `06:40 + 06:40 + 06:40`
   - `10:00` ÷ 4 → `02:30 + 02:30 + 02:30 + 02:30`
4. Subdivide any generated section recursively. Parent groups organize the hierarchy; only leaf sections execute in depth-first order.
5. Click the **Edit** icon on any section to rename it, customize its duration (with automatic sibling redistribution or independent custom mode), and configure its alarms.
6. Check the **Execution Order** preview panel to inspect the flattened sequence, then click **Save Timer** or **Start Timer**.

---

## Alarm Configuration Guide

- **Section Warning Alarm**: Enabled by default at 1 minute before section completion (automatically shortened with a notice if a section is shorter than the default warning). Supports presets (`10s`, `15s`, `30s`, `1m`, `2m`) or any custom duration shorter than the section.
- **Section Completion Alarm**: Plays when an individual section finishes and transitions to the next section.
- **Parent Group Alarms**: Disabled by default on parent containers. Enable on any parent node to trigger a group-level warning when the remaining time across all of its descendant sections reaches the threshold.
- **Final Completion Alarm**: Plays once when the entire timer finishes.
- **Simultaneous Alarms**: When multiple alarms trigger at the same moment (e.g., leaf + parent + final), Sequence Timer prioritizes the highest-priority alarm so audio stays clear and non-overlapping.

### Player Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Start / Pause / Resume |
| `ArrowRight` | Skip to next section |
| `ArrowLeft` | Restart previous section |
| `F` | Toggle Fullscreen Presentation Mode |
| `M` | Mute / Unmute alarms |
| `R` | Restart timer (with confirmation when active) |
| `Escape` | Exit Fullscreen Presentation Mode |

---

## PWA Installation & Deployment

### Installing as an App

- **Chrome / Edge (Windows, macOS, Linux, Android)**: Click the **Install App** button in the sidebar/header or the install icon in the browser address bar.
- **Safari (iOS / iPadOS)**: Tap **Share** → **Add to Home Screen**.

Once loaded and cached, Sequence Timer works completely offline.

### Static Deployment

`npm run build` outputs a purely static bundle in `dist/`. Deploy `dist/` to any static hosting service (Netlify, Vercel, Cloudflare Pages, GitHub Pages, S3/CloudFront, or Nginx) with SPA fallback to `index.html`.

---

## Browser Limitations

- **Background / Locked Devices**: Web browsers may throttle or suspend background tabs, locked phones, or closed browser apps. Precise audio alarms cannot be guaranteed when the device is locked or the browser is suspended. Keep Sequence Timer open and enable **Keep screen awake** (where supported by the Screen Wake Lock API) during important presentations, lectures, or exams.
- **Autoplay Policy**: Browsers require a user gesture before playing Web Audio. Clicking Start, Resume, or any Preview button unlocks audio automatically.
