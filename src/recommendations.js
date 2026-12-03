const { pool } = require('./db');
const { sendJson, readBody } = require('./http');

function parseGenres(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function handleRecommendationsRoutes(req, res, pathname, user) {
  if (pathname === '/api/recommendations' && req.method === 'GET') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in to view recommendations' });
      return true;
    }

    const incomingRes = await pool.query(`
      SELECT r.*, u.username AS from_username
      FROM recommendations r
      JOIN users u ON u.id = r.from_user_id
      WHERE r.to_user_id = $1
      ORDER BY r.created_at DESC
    `, [user.id]);

    const sentRes = await pool.query(`
      SELECT r.*, u.username AS to_username
      FROM recommendations r
      JOIN users u ON u.id = r.to_user_id
      WHERE r.from_user_id = $1
      ORDER BY r.created_at DESC
    `, [user.id]);

    sendJson(res, 200, {
      incoming: incomingRes.rows.map(r => ({ ...r, genres: parseGenres(r.genres) })),
      sent: sentRes.rows.map(r => ({ ...r, genres: parseGenres(r.genres) }))
    });
    return true;
  }

  if (pathname === '/api/recommendations' && req.method === 'POST') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in to recommend anime' });
      return true;
    }

    const body = await readBody(req);
    const toUserId = Number(body.toUserId);
    if (!toUserId || !body.animeId || !body.title) {
      sendJson(res, 400, { error: 'toUserId, animeId, and title are required' });
      return true;
    }

    // Verify they are friends
    const friendCheck = await pool.query(`
      SELECT id FROM friendships
      WHERE status = 'accepted'
        AND ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1))
    `, [user.id, toUserId]);

    if (friendCheck.rows.length === 0) {
      sendJson(res, 403, { error: 'You can only recommend anime to accepted friends' });
      return true;
    }

    await pool.query(`
      INSERT INTO recommendations (from_user_id, to_user_id, anime_id, title, url, poster, type, total_episodes, genres, message)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    `, [
      user.id,
      toUserId,
      String(body.animeId),
      String(body.title),
      body.url || '',
      body.poster || '',
      body.type || 'TV',
      body.totalEpisodes ?? null,
      JSON.stringify(Array.isArray(body.genres) ? body.genres : []),
      String(body.message || '').trim()
    ]);

    sendJson(res, 201, { ok: true });
    return true;
  }

  if (pathname.startsWith('/api/recommendations/') && req.method === 'DELETE') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in' });
      return true;
    }
    const recId = Number(pathname.slice('/api/recommendations/'.length));
    await pool.query(
      'DELETE FROM recommendations WHERE id = $1 AND (to_user_id = $2 OR from_user_id = $2)',
      [recId, user.id]
    );
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}

module.exports = { handleRecommendationsRoutes };
