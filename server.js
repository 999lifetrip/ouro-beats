const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = parseInt(process.env.PORT || '3010', 10);
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const MEDIA_DIR = path.join(ROOT_DIR, 'media');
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
  '.wav': 'audio/wav',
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

function streamFile(req, res, filePath, options = {}) {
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
      'Cache-Control': options.downloadFilename ? 'no-cache' : 'public, max-age=3600'
    };

    if (options.downloadFilename) {
      const safeName = options.downloadFilename.replace(/["\\r\n]/g, '');
      baseHeaders['Content-Disposition'] = `attachment; filename="${safeName}"`;
      baseHeaders['Content-Length'] = total;
      res.writeHead(200, baseHeaders);
      return fs.createReadStream(filePath).pipe(res);
    }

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
        return fs.createReadStream(filePath, { start, end }).pipe(res);
      }
    }

    res.writeHead(200, {
      ...baseHeaders,
      'Content-Length': total
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (req.method === 'GET' && pathname === '/health') {
    return sendJson(res, 200, { ok: true, service: 'ouro-beats', port: PORT });
  }

  if (req.method === 'GET' && pathname === '/api/beats') {
    const raw = loadCatalog();
    // Never expose downloadSecret to public API clients
    const { downloadSecret, ...publicCatalog } = raw;
    return sendJson(res, 200, publicCatalog);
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

  // Download direto protegido por ID e formato (/download/:id/:format)
  const dlMatch = pathname.match(/^\/download\/([a-z0-9-]+)\/(mp3|wav)$/i);
  if (req.method === 'GET' && dlMatch) {
    const [, beatId, fmtRaw] = dlMatch;
    const fmt = fmtRaw.toLowerCase();
    const catalog = loadCatalog();
    const beat = catalog.beats.find(b => b.id === beatId);
    if (!beat || !beat.formats || !beat.formats[fmt]) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Formato ou beat não encontrado.');
    }
    if ((beat.price || 0) > 0) {
      const providedKey = urlObj.searchParams.get('key') || req.headers['x-download-key'] || '';
      if (!catalog.downloadSecret || providedKey !== catalog.downloadSecret) {
        return sendJson(res, 402, {
          error: 'Pagamento necessário via PIX para liberar download.',
          priceFormatted: beat.priceFormatted || 'R$ 50,00',
          pixKey: catalog.pixKey
        });
      }
    }
    const formatInfo = beat.formats[fmt];
    const relMedia = formatInfo.url.replace(/^\/media\//, '');
    const filePath = safeResolve(MEDIA_DIR, relMedia);
    if (!filePath) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Acesso negado.');
    }
    return streamFile(req, res, filePath, { downloadFilename: formatInfo.filename });
  }

  // Streaming de áudio (/media/*)
  if (req.method === 'GET' && pathname.startsWith('/media/')) {
    const filePath = safeResolve(MEDIA_DIR, pathname.slice('/media/'.length));
    if (!filePath) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    return streamFile(req, res, filePath);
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

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🔥 [OURO BEATS] Servidor rodando em http://localhost:${PORT}`);
  console.log(`🎧 Domínio alvo: beat.omelhorvendedoronline.com.br`);
});
