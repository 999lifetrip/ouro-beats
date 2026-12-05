const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = parseInt(process.env.PORT || '3010', 10);
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const PREVIEWS_DIR = path.join(ROOT_DIR, 'previews');
const BEATS_CONFIG = path.join(ROOT_DIR, 'config', 'beats.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon'
};

let catalogCache = null;

function loadCatalog() {
  if (!catalogCache) {
    try {
      catalogCache = JSON.parse(fs.readFileSync(BEATS_CONFIG, 'utf8'));
    } catch (err) {
      console.error('Erro ao ler config/beats.json:', err);
      catalogCache = { brandName: 'OURO BEATS', artist: 'Lunn', beats: [] };
    }
  }
  return catalogCache;
}

function safeResolve(baseDir, reqPath) {
  const cleanRel = reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, cleanRel);
  const normBase = path.resolve(baseDir) + path.sep;
  if (resolved !== path.resolve(baseDir) && !resolved.startsWith(normBase)) {
    return null;
  }
  return resolved;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache'
  });
  res.end(body);
}

function streamFile(req, res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Arquivo não encontrado.');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const total = stat.size;
    const baseHeaders = {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=3600'
    };

    const range = req.headers.range;
    if (range) {
      const match = range.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (start >= total || start > end || Number.isNaN(start) || Number.isNaN(end)) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          return res.end();
        }
        res.writeHead(206, {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Content-Length': end - start + 1
        });
        if (req.method === 'HEAD') return res.end();
        return fs.createReadStream(filePath, { start, end }).pipe(res);
      }
    }

    res.writeHead(200, {
      ...baseHeaders,
      'Content-Length': total
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname;
  try {
    pathname = decodeURIComponent(urlObj.pathname);
  } catch {
    return sendJson(res, 400, { error: 'Endereço inválido.' });
  }

  if (req.method === 'GET' && pathname === '/health') {
    return sendJson(res, 200, { ok: true, service: 'ouro-beats', port: PORT });
  }

  if (req.method === 'GET' && pathname === '/api/beats') {
    const { downloadSecret, beats, ...catalog } = loadCatalog();
    const publicBeats = beats.map(beat => ({
      ...beat,
      previewUrl: '/previews/' + beat.id + '.mp3',
      formats: Object.fromEntries(Object.entries(beat.formats).map(([name, format]) => [
        name, { label: format.label, quality: format.quality, sizeMB: format.sizeMB }
      ]))
    }));
    return sendJson(res, 200, { ...catalog, beats: publicBeats });
  }

  // Incrementa play counter em memória
  const playMatch = pathname.match(/^\/api\/beats\/([a-z0-9-]+)\/play$/);
  if (req.method === 'POST' && playMatch) {
    const catalog = loadCatalog();
    const beat = catalog.beats.find(b => b.id === playMatch[1]);
    if (!beat) return sendJson(res, 404, { error: 'Beat não encontrado.' });
    beat.plays = (beat.plays || 0) + 1;
    return sendJson(res, 200, { ok: true, plays: beat.plays });
  }

  // Bloqueio explícito das rotas antigas de mídia e download público
  if (/^\/(?:media|download)(?:\/|$)/i.test(pathname)) {
    res.writeHead(404, { 'Cache-Control': 'no-store' });
    return res.end();
  }

  // Streaming exclusivo de prévias de 30s (/previews/:id.mp3)
  if (pathname.startsWith('/previews/')) {
    const match = /^\/previews\/([a-z0-9-]+)\.mp3$/.exec(pathname);
    if (!match || !loadCatalog().beats.some(beat => beat.id === match[1])) {
      res.writeHead(404);
      return res.end();
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      return res.end();
    }
    return streamFile(req, res, path.join(PREVIEWS_DIR, match[1] + '.mp3'));
  }

  // Assets & Capas (/assets/*)
  if (req.method === 'GET' && pathname.startsWith('/assets/')) {
    const filePath = safeResolve(ASSETS_DIR, pathname.slice('/assets/'.length));
    if (!filePath) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    return streamFile(req, res, filePath);
  }

  // Página isolada da Biblioteca Promo (/promo e /promo/) sem alterar a home
  if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/promo' || pathname === '/promo/')) {
    return streamFile(req, res, path.join(PUBLIC_DIR, 'promo', 'index.html'));
  }

  // Arquivos estáticos em public/ ou fallback para SPA index.html
  if (req.method === 'GET') {
    const targetRel = pathname === '/' ? 'index.html' : pathname.slice(1);
    const filePath = safeResolve(PUBLIC_DIR, targetRel);
    if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      return streamFile(req, res, filePath);
    }
    const indexFallback = path.join(PUBLIC_DIR, 'index.html');
    return streamFile(req, res, indexFallback);
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method Not Allowed');
});

server.listen(PORT, process.env.HOST || '0.0.0.0', () => {
  console.log(`🔥 [OURO BEATS] Servidor rodando em http://localhost:${PORT}`);
  console.log(`🎧 Domínio alvo: beat.omelhorvendedoronline.com.br`);
});
