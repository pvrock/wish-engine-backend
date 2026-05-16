const router = require('express').Router();
const pool = require('../db');
const { generateTasks } = require('../services/claude');

/**
 * POST /wishes
 * Body: { transcript, emotional_tone, display_name, wish_type }
 *
 * 1. Upserts the user row
 * 2. Creates the wish
 * 3. Calls Claude to generate tasks (with 1 automatic retry on failure)
 * 4. Inserts tasks — first task is 'active', rest are 'locked'
 * 5. Returns the wish_id and full task list
 */
router.post('/', async (req, res) => {
  const { transcript, emotional_tone, display_name, wish_type } = req.body;

  if (!transcript || !emotional_tone) {
    return res.status(400).json({ error: 'transcript and emotional_tone are required' });
  }

  try {
    // Upsert user
    await pool.query(
      `INSERT INTO users (firebase_uid, display_name)
       VALUES ($1, $2)
       ON CONFLICT (firebase_uid) DO UPDATE SET display_name = EXCLUDED.display_name`,
      [req.uid, display_name ?? null]
    );

    const userRes = await pool.query(
      'SELECT id FROM users WHERE firebase_uid = $1',
      [req.uid]
    );
    const userId = userRes.rows[0].id;

    // Create wish
    const wishRes = await pool.query(
      `INSERT INTO wishes (user_id, transcript, emotional_tone, wish_type)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [userId, transcript, emotional_tone, wish_type ?? null]
    );
    const wishId = wishRes.rows[0].id;

    // Generate tasks via Claude — retry once on failure (per PRD)
    let tasks;
    try {
      tasks = await generateTasks(transcript, emotional_tone);
    } catch (firstErr) {
      console.warn('Claude first attempt failed, retrying:', firstErr.message);
      try {
        tasks = await generateTasks(transcript, emotional_tone);
      } catch (secondErr) {
        console.error('Claude retry also failed:', secondErr.message);
        return res.status(503).json({ error: 'Task generation failed. Please try again.' });
      }
    }

    // Validate task count (PRD: 6–10 tasks, never fewer, never more)
    if (!Array.isArray(tasks) || tasks.length < 6 || tasks.length > 10) {
      return res.status(500).json({ error: 'Invalid task count returned from AI' });
    }

    // Insert tasks — first task active, rest locked
    for (const task of tasks) {
      await pool.query(
        `INSERT INTO tasks (wish_id, user_id, title, description, proof_type, points, order_index, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          wishId, userId,
          task.title, task.description, task.proof_type,
          task.points, task.order_index,
          task.order_index === 1 ? 'active' : 'locked'
        ]
      );
    }

    const allTasks = await pool.query(
      'SELECT * FROM tasks WHERE wish_id = $1 ORDER BY order_index',
      [wishId]
    );

    res.status(201).json({ wish_id: wishId, tasks: allTasks.rows });
  } catch (err) {
    console.error('POST /wishes error:', err);
    res.status(500).json({ error: 'Failed to create wish' });
  }
});

/**
 * GET /wishes
 * Returns the active wish and its tasks for the authenticated user
 */
router.get('/', async (req, res) => {
  try {
    const userRes = await pool.query(
      'SELECT id FROM users WHERE firebase_uid = $1',
      [req.uid]
    );
    if (!userRes.rows.length) return res.json({ wish: null, tasks: [] });

    const userId = userRes.rows[0].id;

    const wishRes = await pool.query(
      `SELECT * FROM wishes WHERE user_id = $1 AND status = 'active' ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    if (!wishRes.rows.length) return res.json({ wish: null, tasks: [] });

    const wish = wishRes.rows[0];
    const tasksRes = await pool.query(
      'SELECT * FROM tasks WHERE wish_id = $1 ORDER BY order_index',
      [wish.id]
    );

    res.json({ wish, tasks: tasksRes.rows });
  } catch (err) {
    console.error('GET /wishes error:', err);
    res.status(500).json({ error: 'Failed to fetch wish' });
  }
});

module.exports = router;
