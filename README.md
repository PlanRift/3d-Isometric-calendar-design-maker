# A3 Isometric Calendar Studio

3D isometric map, custom building prefab editor, multi-sheet 2027 calendar studio, and high-res print/transparent PNG exporter built with Three.js and Express.

## Features
- **6-Sheet Calendar Projects**: Manage `01 Jan–Feb` through `06 Nov–Des` in one project with one-click sheet cloning.
- **Fast Map Building**: Drag-to-paint 1×1 tiles, drag-to-delete (Eraser drag or `Shift + Right-Click` drag in any mode), `Option/Alt + Click` eyedropper, `X`/`Backspace`/`Delete` shortcut, and per-layer eye toggles.
- **Print & Figcraft Export**: A3/A4/Square/Social/Custom resolution switcher, Solid/Gradient/Transparent alpha PNG export with island drop shadow, and 3D-to-2D Callout Anchor Pins (`1`–`4`) with companion Pin Guide PNG.
- **Portability & Collaboration**: Self-contained `.cal3d.zip` & `.prefab.zip` bundles, automatic IndexedDB background persistence, and shared Express server storage (`/api/prefabs`, `/api/projects`, `/data/models`).

---

## Quick Start

### macOS / Linux
```bash
cp .env.example .env   # optional: customize PORT and STUDIO_PIN
npm install
npm start
```
Open `http://localhost:3005`.

### Windows (PowerShell)
```powershell
Copy-Item .env.example .env   # optional: customize PORT and STUDIO_PIN
npm install
npm start
```
To override environment variables inline in PowerShell without `.env`:
```powershell
$env:PORT=3005; $env:STUDIO_PIN="2027"; npm start
```
Open `http://localhost:3005`.

---

## Exposing via Cloudflare Tunnel

All client API requests use relative `/api/...` paths so the app works identically behind a tunnel subdomain.

1. Start the studio server locally (`npm start` on port `3005`) and set `STUDIO_PIN` in `.env` so write/delete endpoints require the `x-studio-pin` header.
2. Route your tunnel to `http://localhost:3005`:
   - **Quick temporary tunnel**:
     ```bash
     cloudflared tunnel --url http://localhost:3005
     ```
   - **Named tunnel (`config.yml`)**:
     ```yaml
     ingress:
       - hostname: studio.yourdomain.com
         service: http://localhost:3005
       - service: http_status:404
     ```
     Then run `cloudflared tunnel run <tunnel-name>`.

> If opened via a static server without `server.js`, the app automatically falls back to local IndexedDB auto-save and `.cal3d.zip` / `.prefab.zip` import/export.
