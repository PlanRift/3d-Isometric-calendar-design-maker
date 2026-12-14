# A3 Isometric Calendar Studio

3D isometric map builder, Building Editor with mandatory 3D import calibration, 6-sheet 2027 calendar studio, and high-res print/transparent PNG exporter with `.env`-authenticated Express storage.

## Key Features
- **Mandatory 3D Calibration**: Uploading `.glb`, `.gltf` (+ `.bin`/textures), `.obj` (+ `.mtl`), or `.fbx` saves the raw binary to `./data/models/` and opens the Building Editor to set footprint (`1×1`–`4×4` or `Free Prop`), scale, and floor/center alignment before saving to the permanent **Custom** palette.
- **Modal Tool Shortcuts & Drag-to-Delete**: `[A]` Grid, `[F]` Free Prop, `[V]` Inspect, `[X]` Delete/Eraser (with red hover highlight and single-undo drag-to-delete), `[R]` Rotate 90°, `[Q/E]` Fine Rotate, `Arrow Keys` / `Right-Drag` Pan, `Option/Alt + Click` Eyedropper, `Backspace/Delete` Delete selected.
- **Named Server Projects & Auto-Save**: Open, Overwrite, Save As New, and 6-second debounced Auto-Save to `./data/projects/` (plus `.cal3d.zip` / `.prefab.zip` export and IndexedDB offline fallback).
- **Print & Figcraft Export**: A3/A4/Square/Social/Custom resolution switcher, Solid/Gradient/Transparent alpha PNG export with island drop shadow, and 3D-to-2D Callout Anchor Pins (`1`–`4`) with companion Pin Guide PNG.

---

## Quick Start

### macOS / Linux
```bash
cp .env.example .env   # set ADMIN_USER, ADMIN_PASS, SESSION_SECRET
npm install
npm start
```
Open `http://localhost:3005` and sign in with your `.env` credentials.

### Windows (PowerShell)
```powershell
Copy-Item .env.example .env   # edit .env with your credentials
npm install
npm start
```
Or pass variables inline in PowerShell:
```powershell
$env:PORT=3005; $env:ADMIN_USER="admin"; $env:ADMIN_PASS="changeme"; npm start
```
Open `http://localhost:3005`.

---

## Routing via Cloudflare Tunnel (`city.planrift.me`)

All client API calls use relative `/api/...` paths so authentication and storage work identically on `localhost` and behind a Cloudflare Tunnel subdomain.

1. Configure `.env` with a strong `ADMIN_PASS` and `SESSION_SECRET`, then run `npm start` on port `3005`.
2. Add an ingress rule in your Cloudflare Tunnel `config.yml`:
   ```yaml
   ingress:
     - hostname: city.planrift.me
       service: http://localhost:3005
     - service: http_status:404
   ```
3. Run `cloudflared tunnel run <tunnel-name>`.

> When opened via a static server without `server.js`, the studio automatically bypasses login and runs in local IndexedDB + `.cal3d.zip` mode.
