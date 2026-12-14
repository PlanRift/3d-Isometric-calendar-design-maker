import express from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Zero-dependency .env loader (real environment variables take precedence)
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
const ADMIN_USER = (process.env.ADMIN_USER || 'admin').trim();
const ADMIN_PASS = (process.env.ADMIN_PASS || 'changeme').trim();
const SESSION_SECRET = (process.env.SESSION_SECRET || 'planrift-city-secret').trim();
const TOKEN_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

const DATA_DIR = path.join(__dirname, 'data');
const PREFABS_DIR = path.join(DATA_DIR, 'prefabs');
const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
const MODELS_DIR = path.join(DATA_DIR, 'models');

await Promise.all([
  fs.mkdir(PREFABS_DIR, { recursive: true }),
  fs.mkdir(PROJECTS_DIR, { recursive: true }),
  fs.mkdir(MODELS_DIR, { recursive: true }),
]);

// =========================================================================
// HELPERS & SIGNED TOKEN AUTH
// =========================================================================
function sanitizeId(input, fallback = 'item') {
  const cleaned = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

function sanitizeFileName(input) {
  return path
    .basename(String(input || 'model.bin'))
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(username) {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Date.now() + TOKEN_TTL_MS })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded || !decoded.u || typeof decoded.exp !== 'number') return null;
    if (decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

function extractBearer(req) {
  const auth = String(req.headers.authorization || '');
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function requireAuth(req, res, next) {
  const decoded = verifyToken(extractBearer(req));
  if (!decoded) {
    return res.status(401).json({ ok: false, error: 'Unauthorized — please sign in' });
  }
  req.user = decoded.u;
  return next();
}

async function saveSingleModel(m) {
  if (!m || !m.id || !Array.isArray(m.files)) return null;
  const safeModelId = sanitizeId(m.id, `model_${Date.now()}`);
  const modelDir = path.join(MODELS_DIR, safeModelId);
  await fs.mkdir(modelDir, { recursive: true });

  const filesMeta = [];
  for (const f of m.files) {
    if (!f || !f.name) continue;
    const safeFile = sanitizeFileName(f.name);
    const targetPath = path.join(modelDir, safeFile);
    if (typeof f.base64 === 'string' && f.base64.length > 0) {
      await fs.writeFile(targetPath, Buffer.from(f.base64, 'base64'));
    }
    filesMeta.push({
      name: f.name,
      mimeType: f.mimeType || 'application/octet-stream',
      url: `/data/models/${safeModelId}/${safeFile}`,
    });
  }

  const record = {
    id: m.id,
    dirId: safeModelId,
    name: m.name || safeModelId,
    mainFileName: m.mainFileName || filesMeta[0]?.name || 'model.glb',
    format: m.format || 'glb',
    mimeType: m.mimeType || 'application/octet-stream',
    transform: m.transform || null,
    files: filesMeta,
    updatedAt: new Date().toISOString(),
  };

  await fs.writeFile(path.join(modelDir, 'meta.json'), JSON.stringify(record, null, 2), 'utf8');
  return record;
}

async function persistModels(models = []) {
  const manifest = [];
  for (const m of models) {
    const saved = await saveSingleModel(m);
    if (saved) manifest.push(saved);
  }
  return manifest;
}

// =========================================================================
// EXPRESS APP & ROUTES
// =========================================================================
const app = express();
app.use(express.json({ limit: '50mb' }));

// Static assets & uploaded models
app.use('/data/models', express.static(MODELS_DIR));
app.use(express.static(__dirname));

// Public health & auth endpoints
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, authRequired: true });
});

app.post('/api/login', (req, res) => {
  const { username = '', password = '' } = req.body || {};
  if (safeEqual(String(username).trim(), ADMIN_USER) && safeEqual(String(password), ADMIN_PASS)) {
    const token = signToken(ADMIN_USER);
    return res.json({ ok: true, token, username: ADMIN_USER });
  }
  return res.status(401).json({ ok: false, error: 'Invalid username or password' });
});

app.get('/api/auth/check', (req, res) => {
  const decoded = verifyToken(extractBearer(req));
  if (!decoded) {
    return res.status(401).json({ ok: false, authenticated: false });
  }
  return res.json({ ok: true, authenticated: true, username: decoded.u });
});

// =========================================================================
// MODELS API (Protected)
// =========================================================================
app.get('/api/models', requireAuth, async (_req, res) => {
  try {
    const entries = await fs.readdir(MODELS_DIR, { withFileTypes: true });
    const models = [];
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const metaPath = path.join(MODELS_DIR, ent.name, 'meta.json');
      try {
        const raw = await fs.readFile(metaPath, 'utf8');
        models.push(JSON.parse(raw));
      } catch {
        // skip directories without meta.json
      }
    }
    models.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    res.json({ models });
  } catch (err) {
    console.error('GET /api/models error:', err);
    res.status(500).json({ error: 'Failed to list models' });
  }
});

app.post('/api/models', requireAuth, async (req, res) => {
  try {
    const { model } = req.body || {};
    if (!model || !model.id || !Array.isArray(model.files)) {
      return res.status(400).json({ error: 'Missing model payload' });
    }
    const saved = await saveSingleModel(model);
    res.json({ ok: true, model: saved });
  } catch (err) {
    console.error('POST /api/models error:', err);
    res.status(500).json({ error: 'Failed to save model' });
  }
});

app.delete('/api/models/:id', requireAuth, async (req, res) => {
  try {
    const safeId = sanitizeId(req.params.id, '');
    if (!safeId) return res.status(400).json({ error: 'Invalid model id' });
    await fs.rm(path.join(MODELS_DIR, safeId), { recursive: true, force: true });
    res.json({ ok: true, id: req.params.id });
  } catch (err) {
    console.error('DELETE /api/models/:id error:', err);
    res.status(500).json({ error: 'Failed to delete model' });
  }
});

// =========================================================================
// PREFABS API (Protected)
// =========================================================================
app.get('/api/prefabs', requireAuth, async (_req, res) => {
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
    prefabs.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    res.json({ prefabs });
  } catch (err) {
    console.error('GET /api/prefabs error:', err);
    res.status(500).json({ error: 'Failed to list prefabs' });
  }
});

app.post('/api/prefabs', requireAuth, async (req, res) => {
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

app.delete('/api/prefabs/:id', requireAuth, async (req, res) => {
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
// PROJECTS API (Protected)
// =========================================================================
app.get('/api/projects', requireAuth, async (_req, res) => {
  try {
    const entries = await fs.readdir(PROJECTS_DIR);
    const projects = [];
    for (const file of entries) {
      if (!file.endsWith('.json')) continue;
      const fullPath = path.join(PROJECTS_DIR, file);
      const stat = await fs.stat(fullPath);
      const slug = file.replace(/\.json$/i, '');
      let name = slug;
      let updatedAt = stat.mtime.toISOString();
      let thumbnail = null;
      try {
        const parsed = JSON.parse(await fs.readFile(fullPath, 'utf8'));
        if (parsed.name) name = parsed.name;
        if (parsed.updatedAt) updatedAt = parsed.updatedAt;
        if (parsed.thumbnail) thumbnail = parsed.thumbnail;
      } catch {
        // fallback to filename
      }
      projects.push({ slug, name, updatedAt, size: stat.size, thumbnail });
    }
    projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ projects });
  } catch (err) {
    console.error('GET /api/projects error:', err);
    res.status(500).json({ error: 'Failed to list projects' });
  }
});

app.get('/api/projects/:slug', requireAuth, async (req, res) => {
  try {
    const slug = sanitizeId(req.params.slug, '');
    if (!slug) return res.status(400).json({ error: 'Invalid project slug' });
    const target = path.join(PROJECTS_DIR, `${slug}.json`);
    const raw = await fs.readFile(target, 'utf8');
    res.json(JSON.parse(raw));
  } catch (err) {
    if (err.code === 'ENOENT') return res.status(404).json({ error: 'Project not found' });
    console.error('GET /api/projects/:slug error:', err);
    res.status(500).json({ error: 'Failed to load project' });
  }
});

app.post('/api/projects/:slug', requireAuth, async (req, res) => {
  try {
    const slug = sanitizeId(req.params.slug, '');
    if (!slug) return res.status(400).json({ error: 'Invalid project slug' });
    const { name, project, thumbnail = null, models = [] } = req.body || {};
    if (!project) return res.status(400).json({ error: 'Missing project payload' });

    const serverModels = await persistModels(models);
    const updatedAt = new Date().toISOString();
    const record = {
      slug,
      name: (name || slug).trim(),
      updatedAt,
      thumbnail,
      project,
      serverModels,
    };
    await fs.writeFile(path.join(PROJECTS_DIR, `${slug}.json`), JSON.stringify(record, null, 2), 'utf8');
    res.json({ ok: true, slug, name: record.name, updatedAt });
  } catch (err) {
    console.error('POST /api/projects/:slug error:', err);
    res.status(500).json({ error: 'Failed to save project' });
  }
});

app.delete('/api/projects/:slug', requireAuth, async (req, res) => {
  try {
    const slug = sanitizeId(req.params.slug, '');
    if (!slug) return res.status(400).json({ error: 'Invalid project slug' });
    const target = path.join(PROJECTS_DIR, `${slug}.json`);
    await fs.unlink(target).catch(err => {
      if (err.code !== 'ENOENT') throw err;
    });
    res.json({ ok: true, slug });
  } catch (err) {
    console.error('DELETE /api/projects/:slug error:', err);
    res.status(500).json({ error: 'Failed to delete project' });
  }
});

app.listen(PORT, () => {
  console.log(`A3 Isometric Calendar Studio running at http://localhost:${PORT}`);
  console.log(`Auth enabled (ADMIN_USER=${ADMIN_USER})`);
});
