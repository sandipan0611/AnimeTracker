const { pool } = require('./db');
const { sendJson, readBody } = require('./http');

async function handleFriendsRoutes(req, res, pathname, reqUrl, user) {
  if (pathname === '/api/users/search' && req.method === 'GET') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in to search users' });
      return true;
    }
    const q = (reqUrl.searchParams.get('q') || '').trim();
    if (!q) {
      sendJson(res, 200, { users: [] });
      return true;
    }
    const { rows } = await pool.query(`
      SELECT u.id, u.username,
        f.status AS friendship_status,
        f.requester_id,
        f.addressee_id
      FROM users u
      LEFT JOIN friendships f
        ON (f.requester_id = $1 AND f.addressee_id = u.id)
        OR (f.addressee_id = $1 AND f.requester_id = u.id)
      WHERE u.id != $1 AND LOWER(u.username) LIKE LOWER($2)
      ORDER BY u.username ASC
      LIMIT 20
    `, [user.id, `%${q}%`]);
    sendJson(res, 200, { users: rows });
    return true;
  }

  if (pathname === '/api/friends' && req.method === 'GET') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in to view friends' });
      return true;
    }

    const friendsRes = await pool.query(`
      SELECT f.id AS friendship_id, u.id, u.username, f.updated_at
      FROM friendships f
      JOIN users u ON u.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
      WHERE (f.requester_id = $1 OR f.addressee_id = $1) AND f.status = 'accepted'
      ORDER BY u.username ASC
    `, [user.id]);

    const incomingRes = await pool.query(`
      SELECT f.id AS friendship_id, u.id, u.username, f.created_at
      FROM friendships f
      JOIN users u ON u.id = f.requester_id
      WHERE f.addressee_id = $1 AND f.status = 'pending'
      ORDER BY f.created_at DESC
    `, [user.id]);

    const outgoingRes = await pool.query(`
      SELECT f.id AS friendship_id, u.id, u.username, f.created_at
      FROM friendships f
      JOIN users u ON u.id = f.addressee_id
      WHERE f.requester_id = $1 AND f.status = 'pending'
      ORDER BY f.created_at DESC
    `, [user.id]);

    sendJson(res, 200, {
      friends: friendsRes.rows,
      incoming: incomingRes.rows,
      outgoing: outgoingRes.rows
    });
    return true;
  }

  if (pathname === '/api/friends/request' && req.method === 'POST') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in to send friend requests' });
      return true;
    }
    const { targetUserId } = await readBody(req);
    const targetId = Number(targetUserId);
    if (!targetId || targetId === user.id) {
      sendJson(res, 400, { error: 'Valid targetUserId is required' });
      return true;
    }

    const existing = await pool.query(`
      SELECT * FROM friendships
      WHERE (requester_id = $1 AND addressee_id = $2)
         OR (requester_id = $2 AND addressee_id = $1)
    `, [user.id, targetId]);

    if (existing.rows.length > 0) {
      sendJson(res, 409, { error: 'Friendship or request already exists' });
      return true;
    }

    await pool.query(
      "INSERT INTO friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'pending')",
      [user.id, targetId]
    );
    sendJson(res, 201, { ok: true });
    return true;
  }

  if (pathname.startsWith('/api/friends/') && req.method === 'PATCH') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in' });
      return true;
    }
    const friendshipId = Number(pathname.slice('/api/friends/'.length));
    const { action } = await readBody(req);
    if (!['accept', 'decline'].includes(action)) {
      sendJson(res, 400, { error: 'Action must be accept or decline' });
      return true;
    }

    if (action === 'decline') {
      await pool.query(
        'DELETE FROM friendships WHERE id = $1 AND (addressee_id = $2 OR requester_id = $2)',
        [friendshipId, user.id]
      );
      sendJson(res, 200, { ok: true });
      return true;
    }

    const result = await pool.query(
      "UPDATE friendships SET status = 'accepted', updated_at = NOW() WHERE id = $1 AND addressee_id = $2 AND status = 'pending'",
      [friendshipId, user.id]
    );
    if (result.rowCount === 0) {
      sendJson(res, 404, { error: 'Pending friend request not found' });
      return true;
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (pathname.startsWith('/api/friends/') && req.method === 'DELETE') {
    if (!user) {
      sendJson(res, 401, { error: 'Please sign in' });
      return true;
    }
    const friendshipId = Number(pathname.slice('/api/friends/'.length));
    await pool.query(
      'DELETE FROM friendships WHERE id = $1 AND (requester_id = $2 OR addressee_id = $2)',
      [friendshipId, user.id]
    );
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}

module.exports = { handleFriendsRoutes };
