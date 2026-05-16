const router = require('express').Router();
const pool = require('../db');

/**
 * GET /users/me
 * Returns the authenticated user's profile: points, streak, display_name
 */
router.get('/me', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, display_name, total_points, streak_count, last_active_date, created_at
       FROM users WHERE firebase_uid = $1`,
      [req.uid]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('GET /users/me error:', err);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

/**
 * PATCH /users/me
 * Body: { display_name }
 * Updates display name
 */
router.patch('/me', async (req, res) => {
  const { display_name } = req.body;
  if (!display_name) return res.status(400).json({ error: 'display_name is required' });

  try {
    const result = await pool.query(
      `UPDATE users SET display_name = $1 WHERE firebase_uid = $2
       RETURNING id, display_name, total_points, streak_count`,
      [display_name, req.uid]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'User not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('PATCH /users/me error:', err);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

module.exports = router;
