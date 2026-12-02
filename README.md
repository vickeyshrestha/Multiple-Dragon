# Clash in Kathmandu: Injured Dragons

**Clash in Kathmandu: Injured Dragons** is a 2.5D arcade beat-'em-up set across iconic locations in Nepal—from the bustling streets of Kathmandu and rainy Lakeside Pokhara to the 8-floor elevator of Ciya Cafe and the wild rivers of Chitwan. Built in the spirit of 1990s arcade brawlers, up to **4 players** can team up locally or online to battle waves of street thugs, maroon-kurta clones, armored tanks, and larger-than-life bosses.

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
1. Download `Clash-in-Kathmandu-Setup-<version>.exe` from **[GitHub Releases](https://github.com/vickeyshrestha/Multiple-Dragon/releases)**.
2. Run the installer. *(If Windows SmartScreen shows "Windows protected your PC", click **More info** → **Run anyway**.)*
3. The desktop app always launches in hardware-accelerated fullscreen and includes built-in **Update Game** support from the Main Menu (replacing old files in-place cleanly).

### macOS (`.dmg` — Apple Silicon `arm64` & Intel `x64`)
1. Download the matching `.dmg` for your Mac from **[GitHub Releases](https://github.com/vickeyshrestha/Multiple-Dragon/releases)**:
   - **Apple Silicon (M1 / M2 / M3 / M4)**: `Clash-in-Kathmandu-<version>-mac-arm64.dmg`
   - **Intel Mac**: `Clash-in-Kathmandu-<version>-mac-x64.dmg`
2. Open the `.dmg` and drag **Clash in Kathmandu.app** into your **Applications** folder.
3. Because the app is not notarized with an Apple Developer ID, macOS Gatekeeper may display *"Clash in Kathmandu.app is damaged and can't be opened"* when first launched. Open **Terminal** and run:
   ```bash
   xattr -cr "/Applications/Clash in Kathmandu.app"
   ```
4. Launch **Clash in Kathmandu** from Applications or Spotlight.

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
