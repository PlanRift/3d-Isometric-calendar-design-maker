import express from 'express';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Lightweight .env loader (zero external deps; real env vars take precedence)
async function loadDotEnv() {
  try {
    const raw = await fs.readFile(path.join(__dirname, '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // .env is optional
  }
}

await loadDotEnv();

const PORT = Number(process.env.PORT) || 3005;
const STUDIO_PIN = (process.env.STUDIO_PIN || '').trim();

const DATA_DIR = path.join(__dirname, 'data');
const PREFABS_DIR = path.join(DATA_DIR, 'prefabs');
const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
const MODELS_DIR = path.join(DATA_DIR, 'models');

await Promise.all([
  fs.mkdir(PREFABS_DIR, { recursive: true }),
  fs.mkdir(PROJECTS_DIR, { recursive: true }),
  fs.mkdir(MODELS_DIR, { recursive: true }),
]);

function sanitizeId(input, fallback = 'item') {
  const cleaned = String(input || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(0, 80);
  return cleaned || fallback;
}

function sanitizeFileName(input) {
  return path
    .basename(String(input || 'model.bin'))
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
}

function requirePin(req, res, next) {
  if (!STUDIO_PIN) return next();
  const provided = String(req.headers['x-studio-pin'] || '').trim();
  if (provided === STUDIO_PIN) return next();
  return res.status(401).json({ error: 'Invalid or missing Studio PIN', pinRequired: true });
}

async function persistModels(models = []) {
  const manifest = [];
  for (const m of models) {
    if (!m || !m.id || !Array.isArray(m.files)) continue;
    const safeModelId = sanitizeId(m.id, 'model');
    const modelDir = path.join(MODELS_DIR, safeModelId);
    await fs.mkdir(modelDir, { recursive: true });

    const filesMeta = [];
    for (const f of m.files) {
      if (!f || !f.name) continue;
      const safeFile = sanitizeFileName(f.name);
      const targetPath = path.join(modelDir, safeFile);
      if (typeof f.base64 === 'string' && f.base64.length > 0) {
        const buf = Buffer.from(f.base64, 'base64');
        await fs.writeFile(targetPath, buf);
      }
      filesMeta.push({
        name: f.name,
        mimeType: f.mimeType || 'application/octet-stream',
        url: `/data/models/${safeModelId}/${safeFile}`,
      });
    }

    manifest.push({
      id: m.id,
      name: m.name || safeModelId,
      mainFileName: m.mainFileName || filesMeta[0]?.name || 'model.glb',
      format: m.format || 'glb',
      mimeType: m.mimeType || 'application/octet-stream',
      transform: m.transform || null,
      files: filesMeta,
    });
  }
  return manifest;
}

const app = express();
app.use(express.json({ limit: '50mb' }));

// Static assets & uploaded models
app.use('/data/models', express.static(MODELS_DIR));
app.use(express.static(__dirname));

// Health / Auth discovery
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, pinRequired: Boolean(STUDIO_PIN) });
});

// =========================================================================
// PREFABS API
// =========================================================================
app.get('/api/prefabs', async (_req, res) => {
  try {
    const entries = await fs.readdir(PREFABS_DIR);
    const prefabs = [];
    for (const file of entries) {
      if (!file.endsWith('.json')) continue;
      try {
        const raw = await fs.readFile(path.join(PREFABS_DIR, file), 'utf8');
        prefabs.push(JSON.parse(raw));
      } catch {
        // skip corrupted json
      }
    }
    res.json({ prefabs });
  } catch (err) {
    console.error('GET /api/prefabs error:', err);
    res.status(500).json({ error: 'Failed to list prefabs' });
  }
});

app.post('/api/prefabs', requirePin, async (req, res) => {
  try {
    const { prefab, models = [] } = req.body || {};
    if (!prefab || !Array.isArray(prefab.parts)) {
      return res.status(400).json({ error: 'Missing prefab payload' });
    }
    const id = sanitizeId(prefab.id || `prefab_${Date.now()}`, `prefab_${Date.now()}`);
    const serverModels = await persistModels(models);
    const record = {
      ...prefab,
      id,
      serverModels,
      updatedAt: new Date().toISOString(),
    };
    await fs.writeFile(path.join(PREFABS_DIR, `${id}.json`), JSON.stringify(record, null, 2), 'utf8');
    res.json({ ok: true, id, prefab: record });
  } catch (err) {
    console.error('POST /api/prefabs error:', err);
    res.status(500).json({ error: 'Failed to save prefab' });
  }
});

app.delete('/api/prefabs/:id', requirePin, async (req, res) => {
  try {
    const id = sanitizeId(req.params.id, '');
    if (!id) return res.status(400).json({ error: 'Invalid prefab id' });
    const target = path.join(PREFABS_DIR, `${id}.json`);
    await fs.unlink(target).catch(err => {
      if (err.code !== 'ENOENT') throw err;
    });
    res.json({ ok: true, id });
  } catch (err) {
    console.error('DELETE /api/prefabs/:id error:', err);
    res.status(500).json({ error: 'Failed to delete prefab' });
  }
});

// =========================================================================
// PROJECTS API
// =========================================================================
app.get('/api/projects', async (_req, res) => {
  try {
    const entries = await fs.readdir(PROJECTS_DIR);
    const projects = [];
    for (const file of entries) {
      if (!file.endsWith('.json')) continue;
      const stat = await fs.stat(path.join(PROJECTS_DIR, file));
      projects.push({
        name: file.replace(/\.json$/i, ''),
        updatedAt: stat.mtime.toISOString(),
        size: stat.size,
      });
    }
    projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ projects });
  } catch (err) {
    console.error('GET /api/projects error:', err);
    res.status(500).json({ error: 'Failed to list projects' });
  }
});

app.get('/api/projects/:name', async (req, res) => {
  try {
    const name = sanitizeId(req.params.name, '');
    if (!name) return res.status(400).json({ error: 'Invalid project name' });
    const target = path.join(PROJECTS_DIR, `${name}.json`);
    const raw = await fs.readFile(target, 'utf8');
    res.json(JSON.parse(raw));
  } catch (err) {
    if (err.code === 'ENOENT') return res.status(404).json({ error: 'Project not found' });
    console.error('GET /api/projects/:name error:', err);
    res.status(500).json({ error: 'Failed to load project' });
  }
});

app.post('/api/projects/:name', requirePin, async (req, res) => {
  try {
    const name = sanitizeId(req.params.name, '');
    if (!name) return res.status(400).json({ error: 'Invalid project name' });
    const { project, models = [] } = req.body || {};
    if (!project) return res.status(400).json({ error: 'Missing project payload' });

    const serverModels = await persistModels(models);
    const record = {
      name,
      updatedAt: new Date().toISOString(),
      project,
      serverModels,
    };
    await fs.writeFile(path.join(PROJECTS_DIR, `${name}.json`), JSON.stringify(record, null, 2), 'utf8');
    res.json({ ok: true, name });
  } catch (err) {
    console.error('POST /api/projects/:name error:', err);
    res.status(500).json({ error: 'Failed to save project' });
  }
});

app.listen(PORT, () => {
  console.log(`A3 Isometric Calendar Studio running at http://localhost:${PORT}`);
  if (STUDIO_PIN) {
    console.log('Studio PIN protection enabled for write/delete endpoints.');
  }
});
