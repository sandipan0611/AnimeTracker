const { pool } = require('./db');
const { sendJson, readBody } = require('./http');
const { fetchAnimeGenres } = require('./hianime');

function clampEpisodes(episodes, totalEpisodes) {
  const num = Math.max(0, Number(episodes || 0));
  if (totalEpisodes !== null && totalEpisodes !== undefined && Number(totalEpisodes) > 0) {
    return Math.min(num, Number(totalEpisodes));
  }
  return num;
}

function parseGenres(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatTrackedRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    url: row.url,
    poster: row.poster,
    type: row.type,
    totalEpisodes: row.total_episodes,
    status: row.status,
    isFavourite: Boolean(row.is_favourite),
    episodesWatched: row.episodes_watched,
    rating: row.rating,
    notes: row.notes,
    genres: parseGenres(row.genres),
    updatedAt: row.updated_at
  };
}

async function getTrackedForUser(user) {
  if (!user) return [];
  const { rows } = await pool.query(
    'SELECT * FROM tracked WHERE user_id = $1 ORDER BY updated_at DESC',
    [user.id]
  );
  return rows.map(formatTrackedRow);
}

async function handleTrackedRoutes(req, res, pathname, user) {
  if (pathname === '/api/tracked' && req.method === 'GET') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in to view your watchlist' });
      return true;
    }
    sendJson(res, 200, { items: await getTrackedForUser(user) });
    return true;
  }

  if (pathname === '/api/tracked' && req.method === 'POST') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in to add anime' });
      return true;
    }

    const body = await readBody(req);
    if (!body.id || !body.title) {
      sendJson(res, 400, { error: 'id and title are required' });
      return true;
    }

    const totalEpisodes = body.totalEpisodes ?? null;
    const episodesWatched = clampEpisodes(body.episodesWatched, totalEpisodes);
    const genres = Array.isArray(body.genres) && body.genres.length > 0
      ? body.genres
      : await fetchAnimeGenres(body.url);

    await pool.query(`
      INSERT INTO tracked (id, user_id, title, url, poster, type, total_episodes, status, is_favourite, episodes_watched, rating, notes, genres, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
      ON CONFLICT (id, user_id) DO UPDATE SET
        title = EXCLUDED.title,
        url = EXCLUDED.url,
        poster = EXCLUDED.poster,
        type = EXCLUDED.type,
        total_episodes = EXCLUDED.total_episodes,
        status = EXCLUDED.status,
        is_favourite = EXCLUDED.is_favourite,
        episodes_watched = EXCLUDED.episodes_watched,
        rating = EXCLUDED.rating,
        notes = EXCLUDED.notes,
        genres = EXCLUDED.genres,
        updated_at = NOW()
    `, [
      String(body.id),
      user.id,
      String(body.title),
      body.url || '',
      body.poster || '',
      body.type || 'TV',
      totalEpisodes,
      body.status || 'Watch Later',
      Boolean(body.isFavourite),
      episodesWatched,
      body.rating ? Number(body.rating) : null,
      body.notes || '',
      JSON.stringify(genres)
    ]);

    sendJson(res, 200, { items: await getTrackedForUser(user) });
    return true;
  }

  if (pathname.startsWith('/api/tracked/') && req.method === 'PATCH') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in to update anime' });
      return true;
    }

    const id = decodeURIComponent(pathname.slice('/api/tracked/'.length));
    const { rows } = await pool.query(
      'SELECT * FROM tracked WHERE id = $1 AND user_id = $2',
      [id, user.id]
    );
    const existing = rows[0];
    if (!existing) {
      sendJson(res, 404, { error: 'Not found' });
      return true;
    }

    const body = await readBody(req);
    const mergedTotal = body.totalEpisodes !== undefined ? body.totalEpisodes : existing.total_episodes;
    const nextEpisodes = body.episodesWatched !== undefined
      ? clampEpisodes(body.episodesWatched, mergedTotal)
      : existing.episodes_watched;
    const nextStatus = body.status ?? existing.status;
    const nextFav = body.isFavourite !== undefined ? Boolean(body.isFavourite) : existing.is_favourite;
    const nextRating = body.rating !== undefined ? (body.rating ? Number(body.rating) : null) : existing.rating;

    await pool.query(`
      UPDATE tracked
      SET status = $1, is_favourite = $2, episodes_watched = $3, rating = $4, updated_at = NOW()
      WHERE id = $5 AND user_id = $6
    `, [nextStatus, nextFav, nextEpisodes, nextRating, id, user.id]);

    sendJson(res, 200, { items: await getTrackedForUser(user) });
    return true;
  }

  if (pathname.startsWith('/api/tracked/') && req.method === 'DELETE') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in to remove anime' });
      return true;
    }

    const id = decodeURIComponent(pathname.slice('/api/tracked/'.length));
    const result = await pool.query(
      'DELETE FROM tracked WHERE id = $1 AND user_id = $2',
      [id, user.id]
    );
    if (result.rowCount === 0) {
      sendJson(res, 404, { error: 'Not found' });
      return true;
    }
    sendJson(res, 200, { items: await getTrackedForUser(user) });
    return true;
  }

  return false;
}

module.exports = { clampEpisodes, handleTrackedRoutes };
