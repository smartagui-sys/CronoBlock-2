import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PHOTOSPICKER_BASE = 'https://photospicker.googleapis.com/v1';
const SESSION_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function extractBearerToken(req: Request): string | null {
  const raw = req.headers.authorization;
  if (!raw || typeof raw !== 'string') return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(raw.trim());
  if (!match) return null;
  const token = match[1];
  if (!token || token.length > 4096) return null;
  return token;
}

function isAllowedGooglePhotoUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    // Reject IP literals and private/local hostnames
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
      host.includes(':')
    ) {
      return null;
    }
    const isGoogleMediaHost =
      host === 'lh3.googleusercontent.com' ||
      host.endsWith('.googleusercontent.com') ||
      host.endsWith('.ggpht.com') ||
      host === 'photospicker.googleapis.com';
    return isGoogleMediaHost ? parsed : null;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Create a Google Photos Picker session
  app.post('/api/photos/sessions', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Se requiere autenticación con Google.' });
      return;
    }

    try {
      const upstream = await fetch(`${PHOTOSPICKER_BASE}/sessions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pickingConfig: { maxItemCount: '12' },
        }),
      });

      const data = await upstream.json().catch(() => ({}));
      res.status(upstream.status).json(data);
    } catch {
      res.status(502).json({ error: 'No se pudo iniciar la sesión con Google Fotos.' });
    }
  });

  // Poll session status
  app.get('/api/photos/sessions/:sessionId', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Se requiere autenticación con Google.' });
      return;
    }

    const sessionId = String(req.params.sessionId || '');
    if (!SESSION_ID_RE.test(sessionId)) {
      res.status(400).json({ error: 'ID de sesión inválido.' });
      return;
    }

    try {
      const upstream = await fetch(
        `${PHOTOSPICKER_BASE}/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await upstream.json().catch(() => ({}));
      res.status(upstream.status).json(data);
    } catch {
      res.status(502).json({ error: 'No se pudo consultar el estado de Google Fotos.' });
    }
  });

  // List picked media items for a completed session
  app.get('/api/photos/sessions/:sessionId/media', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Se requiere autenticación con Google.' });
      return;
    }

    const sessionId = String(req.params.sessionId || '');
    if (!SESSION_ID_RE.test(sessionId)) {
      res.status(400).json({ error: 'ID de sesión inválido.' });
      return;
    }

    try {
      const url = new URL(`${PHOTOSPICKER_BASE}/mediaItems`);
      url.searchParams.set('sessionId', sessionId);
      url.searchParams.set('pageSize', '25');

      const upstream = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await upstream.json().catch(() => ({}));
      res.status(upstream.status).json(data);
    } catch {
      res.status(502).json({ error: 'No se pudieron obtener las fotos seleccionadas.' });
    }
  });

  // Delete session cleanup
  app.delete('/api/photos/sessions/:sessionId', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Se requiere autenticación con Google.' });
      return;
    }

    const sessionId = String(req.params.sessionId || '');
    if (!SESSION_ID_RE.test(sessionId)) {
      res.status(400).json({ error: 'ID de sesión inválido.' });
      return;
    }

    try {
      const upstream = await fetch(
        `${PHOTOSPICKER_BASE}/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      res.status(upstream.ok ? 204 : upstream.status).end();
    } catch {
      res.status(502).json({ error: 'No se pudo cerrar la sesión de Google Fotos.' });
    }
  });

  // Fetch authenticated image bytes safely from Google Photos short-lived baseUrl
  app.post('/api/photos/fetch-image', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Se requiere autenticación con Google.' });
      return;
    }

    const rawUrl = typeof req.body?.baseUrl === 'string' ? req.body.baseUrl.trim() : '';
    const parsedUrl = isAllowedGooglePhotoUrl(rawUrl);
    if (!parsedUrl) {
      res.status(400).json({ error: 'URL de imagen de Google Fotos no permitida.' });
      return;
    }

    const sizeSuffix = req.body?.thumb ? '=w360-h360-c' : '=w1024-h1024';
    const targetUrl = `${parsedUrl.toString().replace(/=[^/]+$/, '')}${sizeSuffix}`;
    const validatedTarget = isAllowedGooglePhotoUrl(targetUrl);
    if (!validatedTarget) {
      res.status(400).json({ error: 'URL de imagen inválida.' });
      return;
    }

    try {
      let currentUrl = validatedTarget.toString();
      let upstream = await fetch(currentUrl, {
        headers: { Authorization: `Bearer ${token}` },
        redirect: 'manual',
      });

      // Follow at most 2 redirects, validating each hop stays on allowed Google hosts
      let hops = 0;
      while (upstream.status >= 300 && upstream.status < 400 && hops < 2) {
        const loc = upstream.headers.get('location');
        if (!loc) break;
        const resolved = isAllowedGooglePhotoUrl(new URL(loc, currentUrl).toString());
        if (!resolved) {
          res.status(400).json({ error: 'Redirección no permitida.' });
          return;
        }
        currentUrl = resolved.toString();
        upstream = await fetch(currentUrl, {
          headers: { Authorization: `Bearer ${token}` },
          redirect: 'manual',
        });
        hops += 1;
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({ error: 'No se pudo descargar la imagen.' });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.toLowerCase().startsWith('image/')) {
        res.status(415).json({ error: 'El elemento seleccionado no es una imagen compatible.' });
        return;
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (contentLength > MAX_IMAGE_BYTES) {
        res.status(413).json({ error: 'La imagen supera el tamaño máximo permitido.' });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > MAX_IMAGE_BYTES) {
        res.status(413).json({ error: 'La imagen supera el tamaño máximo permitido.' });
        return;
      }

      const base64 = Buffer.from(arrayBuf).toString('base64');
      const cleanMime = contentType.split(';')[0].trim();
      res.json({
        dataUrl: `data:${cleanMime};base64,${base64}`,
        mimeType: cleanMime,
      });
    } catch {
      res.status(502).json({ error: 'Error descargando imagen de Google Fotos.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CronoBlock server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
