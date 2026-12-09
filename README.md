# Injured Dragons

**Injured Dragons** is a 2.5D arcade beat-'em-up set across iconic locations in Nepal—from the bustling streets of Kathmandu and rainy Lakeside Pokhara to the 8-floor elevator of Ciya Cafe and the wild rivers of Chitwan. Built in the spirit of 1990s arcade brawlers, up to **4 players** can team up locally or online to battle waves of street thugs, maroon-kurta clones, armored tanks, and larger-than-life bosses.

---

## Visual & Art Style

- **Digitized 90s Arcade Aesthetic**: Photorealistic, digitized-human fighter sprites inspired by classic 1990s arcade games, paired with hand-crafted 2.5D parallax streetscapes, Nepalese landmarks (Dharahara, Narayanhiti, Pokhara Peace Plaza, Chamero Gufa, Chitwan Safari), and comic-book style animated character prologues.
- **2.5D World & Dynamic Weather**: Real-time 3D WebGL trees, swaying flowers, drifting leaves, *Wind Waker*-inspired wind streaks, flying newspaper debris, and rolling street cans—all reacting dynamically to sunny skies or heavy Pokhara thunderstorms.
- **CRT & Display Filters**: Ships with **Sony Trinitron** (aperture-grille RGB phosphor triads + CRT glass vignette) enabled by default, alongside **Scanlines** and **None (Default)**. Filters can be changed from the Main Menu or switched live inside the Pause Menu.

---

## Playable Heroes

Every hero features a 4-panel animated comic prologue, custom stage dialogue, and distinct combat mechanics:

1. **Saroj** — A street brawler flying back from Canada on three economy layovers to recover his favorite olive bomber jacket and unpaid momo tab.
2. **Kiran** — Fresh off six weeks of Muay Thai training in Bangkok, armed with heavy elbows and flying kicks.
3. **Manoj (LFC)** — Die-hard Liverpool fan armed with a live match soccer ball for combo shots, rebounds, and bicycle-kick finishers.
4. **Abhas Dhaubanjar** — Sporting a 1990s Miami beach shirt and wielding a traditional curved Nepalese **Khukuri** to track down his stolen Royal Enfield Bullet 350cc.

---

## Game Modes

- **Story Mode (1P + Drop-In 2P–4P Local Co-op on PC)**
  - Start as Player 1; up to 3 additional local players (`P2`, `P3`, `P4`) can press **Start** at any time to pick an unused hero with **Up / Down** and jump straight into the brawl.
  - Controllers and the single keyboard unit are automatically assigned across `P1`–`P4` with no duplicate heroes allowed.
- **Online Multiplayer *(Experimental)***
  - Supports **4 players** with **no room code required**—host an open match and it appears immediately in the live **Open Matches** list, with mid-game drop-in and **Quick Match**.
  - **Desktop Cross-Play**: Windows (`.exe`), macOS (`.dmg`), and Desktop Web Browsers play together in the shared Desktop server pool.
  - **Mobile Matchmaking**: Mobile browsers connect to their own dedicated mobile server pool.
  - Story progression and boss cutscenes follow the **Host's** character.

---

## Controls

### Keyboard (PC — 1 Controlling Unit)
| Action | Key |
| --- | --- |
| Move | `Arrow Keys` |
| Punch / Pick Up Item | `Z` |
| Kick | `X` |
| Jump | `C` or `Space` |
| Police Special | `A` |
| Pause / Filter Menu | `P` or `Esc` |
| Mute / Unmute Audio | `M` |

### Controllers (Xbox, PlayStation DualSense / DualShock, Generic USB/Bluetooth)
- **Move**: Left Analog Stick or D-Pad
- **Punch**: `X` (Xbox) / `□` (PS)
- **Kick**: `Y` (Xbox) / `△` (PS)
- **Jump / Confirm**: `A` (Xbox) / `✕` (PS)
- **Police Special / Back**: `B` (Xbox) / `○` (PS)
- **Pause / Join Game**: `Start` / `Options`

### Mobile
- Virtual 8-way Saturn-style D-Pad + **PUNCH**, **KICK**, **JUMP**, **SPECIAL**, and **Pause (`II`)** buttons.
- On character select, tap a hero to preview and **tap the selected hero again** to confirm.

### Dev Mode (Stage Select)
- **Desktop Web**: On the **Press Start** screen, type `vickeyshrestha` on your keyboard to unlock **DEV MODE (STAGE SELECT)** in the Main Menu.
- **Windows (`.exe`) & macOS (`.dmg`)**: **DEV MODE (STAGE SELECT)** is unlocked automatically in the Main Menu.
- **Mobile (Web & Android APK)**: On the **Press Start** screen, tap the **PUNCH** and **KICK** buttons in the sequence **`Punch, Punch, Kick, Kick, Punch`** to unlock **DEV MODE (STAGE SELECT)** in the Main Menu.

---

## Download & Installation

### Play in Browser
Play directly online at: **https://clash-in-kathmandu.vercel.app**

### Windows (`.exe` Installer)
1. Download `Injured-Dragons-Setup-<version>.exe` from **[GitHub Releases](https://github.com/vickeyshrestha/Multiple-Dragon/releases)**.
2. Run the installer. *(If Windows SmartScreen shows "Windows protected your PC", click **More info** → **Run anyway**.)*
3. The desktop app always launches in hardware-accelerated fullscreen and includes built-in **Update Game** support from the Main Menu (replacing old files in-place cleanly).

### macOS (`.dmg` — Apple Silicon `arm64` & Intel `x64`)
1. Download the matching `.dmg` for your Mac from **[GitHub Releases](https://github.com/vickeyshrestha/Multiple-Dragon/releases)**:
   - **Apple Silicon (M1 / M2 / M3 / M4)**: `Injured-Dragons-<version>-mac-arm64.dmg`
   - **Intel Mac**: `Injured-Dragons-<version>-mac-x64.dmg`
2. Open the `.dmg` and drag **Injured Dragons.app** into your **Applications** folder.
3. Because the app is not notarized with an Apple Developer ID, macOS Gatekeeper may display *"Injured Dragons.app is damaged and can't be opened"* when first launched. Open **Terminal** and run:
   ```bash
   xattr -cr "/Applications/Injured Dragons.app"
   ```
4. Launch **Injured Dragons** from Applications or Spotlight.

### System Requirements

The game renders live 3D (WebGL 2 / three.js) on top of 2D sprites, so the **GPU matters more than the CPU**. Every platform needs WebGL 2 with hardware acceleration on.

| | Minimum | Recommended |
|---|---|---|
| **Windows** | Windows 10 64-bit, dual-core CPU, 4 GB RAM, Intel HD 620 / Vega 8 class GPU, ~600 MB disk | Windows 10/11 64-bit, quad-core CPU, 8 GB RAM, GTX 1050 / RX 560 / Iris Xe or better |
| **macOS** | macOS 12 Monterey, Intel or Apple Silicon, 4 GB RAM, ~600 MB disk | Apple Silicon (M1 or newer), 8 GB RAM |
| **Android (APK)** | Android 7.0 (API 24), 3 GB RAM, Adreno 610 / Mali-G52 class GPU, up-to-date Android System WebView, ~400 MB storage | Android 10+, 6 GB RAM, Snapdragon 7-series / Dimensity 900 or better |
| **Browser** | Latest Chrome, Edge, Firefox or Safari 16+ with hardware acceleration on; same hardware as the platform rows above | Chrome or Edge on desktop |

- **Browser (Vercel):** nothing is installed, but the first load downloads ~200 MB of art and audio (cached after that), so a steady connection helps. Vercel only hosts the files; your own device does all the work.
- **Local multiplayer (2–4 players):** PC only; one keyboard plus Xbox / PlayStation / generic USB or Bluetooth pads.
- Stuttering or a blank stage usually means hardware acceleration is off (browser) or the GPU driver / Android System WebView is out of date.

---

## Local Development

### Prerequisites
- Node.js 20+
- npm

### Scripts
```bash
# Install dependencies
npm install

# Run web dev server
npm run dev

# Type-check and build production web bundle
npm run build

# Run desktop app locally with Electron
npm run electron:start

# Package Windows NSIS installer (.exe)
npm run dist:win

# Package macOS DMG & ZIP (run on macOS)
npm run dist:mac
```

---

© 2026 Vickey Entertainment / Vickey Shrestha. All Rights Reserved.
