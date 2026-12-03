const http = require('http');
const path = require('path');
const { initDb } = require('./src/db');
const { sendJson, serveStatic } = require('./src/http');
const { getSessionUser, handleAuthRoutes } = require('./src/auth');
const { fetchHianimeCatalog } = require('./src/hianime');
const { handleTrackedRoutes } = require('./src/tracked');
const { handleFriendsRoutes } = require('./src/friends');
const { handleRecommendationsRoutes } = require('./src/recommendations');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host}`);
  const pathname = reqUrl.pathname;

  try {
    if (pathname === '/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, db: 'postgres' });
    }

    const user = await getSessionUser(req);

    if (await handleAuthRoutes(req, res, pathname, user)) {
      return;
    }

    if (pathname === '/api/anime' && req.method === 'GET') {
      const q = reqUrl.searchParams.get('q') || '';
      const letter = reqUrl.searchParams.get('letter') || '';
      const page = Math.max(1, Number(reqUrl.searchParams.get('page') || 1));
      const result = await fetchHianimeCatalog({ q, letter, page });
      return sendJson(res, 200, { ...result, page });
    }

    if (await handleTrackedRoutes(req, res, pathname, user)) {
      return;
    }

    if (await handleFriendsRoutes(req, res, pathname, reqUrl, user)) {
      return;
    }

    if (await handleRecommendationsRoutes(req, res, pathname, user)) {
      return;
    }

    if (pathname === '/friends') {
      return serveStatic(PUBLIC_DIR, '/friends.html', res);
    }

    if (pathname === '/recommendations') {
      return serveStatic(PUBLIC_DIR, '/recommendations.html', res);
    }

    serveStatic(PUBLIC_DIR, pathname, res);
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

initDb()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Anime Watch Tracker running at http://localhost:${PORT}`);
    });
  })
  .catch(err => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
