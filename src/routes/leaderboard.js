const router = require('express').Router();
const pool = require('../db');

/**
 * GET /leaderboard
 *
 * Returns:
 * - top100: top 100 users by all-time points (display_name, wish_type, points, rank)
 * - my_rank: current user's rank and points (always included even if outside top 100)
 *
 * PRD: Only display_name + wish_type + points shown — no phone numbers or personal data
 * PRD: Client should throttle to max 1 request per minute
 */
router.get('/', async (req, res) => {
  try {
    const userRes = await pool.query(
      'SELECT id FROM users WHERE firebase_uid = $1',
      [req.uid]
    );
    const userId = userRes.rows[0]?.id ?? null;

    // Top 100 — join with most recent active wish for wish_type
    const top100Res = await pool.query(`
      SELECT
        u.id,
        u.display_name,
        u.total_points,
        RANK() OVER (ORDER BY u.total_points DESC)::int AS rank,
        w.wish_type
      FROM users u
      LEFT JOIN LATERAL (
        SELECT wish_type FROM wishes
        WHERE user_id = u.id
        ORDER BY created_at DESC
        LIMIT 1
      ) w ON true
      ORDER BY u.total_points DESC
      LIMIT 100
    `);

    // Current user's rank (even if outside top 100)
    let myRank = null;
    if (userId) {
      const myRankRes = await pool.query(`
        SELECT rank, total_points FROM (
          SELECT id, total_points,
                 RANK() OVER (ORDER BY total_points DESC)::int AS rank
          FROM users
        ) ranked
        WHERE id = $1
      `, [userId]);
      myRank = myRankRes.rows[0] ?? null;
    }

    // Mark the current user's row in top 100
    const top100 = top100Res.rows.map(row => ({
      ...row,
      is_me: row.id === userId
    }));

    res.json({ top100, my_rank: myRank });
  } catch (err) {
    console.error('GET /leaderboard error:', err);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

module.exports = router;
