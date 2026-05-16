const router = require('express').Router();
const pool = require('../db');

/**
 * POST /tasks/:id/complete
 * Body: { voice_note_transcript }
 *
 * 1. Marks current task as 'done'
 * 2. Unlocks the next task (sets to 'active')
 * 3. Awards points to user
 * 4. Returns updated task + points earned
 */
router.post('/:id/complete', async (req, res) => {
  const { voice_note_transcript } = req.body;
  const taskId = req.params.id;

  if (!voice_note_transcript) {
    return res.status(400).json({ error: 'voice_note_transcript is required' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Fetch task and verify it belongs to this user
    const taskRes = await client.query(
      'SELECT * FROM tasks WHERE id = $1',
      [taskId]
    );
    if (!taskRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Task not found' });
    }

    const task = taskRes.rows[0];

    // Verify ownership via firebase_uid
    const userRes = await client.query(
      'SELECT id FROM users WHERE firebase_uid = $1',
      [req.uid]
    );
    if (!userRes.rows.length || userRes.rows[0].id !== task.user_id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Not authorised' });
    }

    if (task.status === 'done') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Task already completed' });
    }

    // Mark current task done
    await client.query(
      `UPDATE tasks
       SET status = 'done', voice_note_transcript = $1, completed_at = NOW()
       WHERE id = $2`,
      [voice_note_transcript, taskId]
    );

    // Unlock next task
    const nextRes = await client.query(
      `UPDATE tasks SET status = 'active'
       WHERE wish_id = $1 AND order_index = $2 AND status = 'locked'
       RETURNING id`,
      [task.wish_id, task.order_index + 1]
    );
    const nextTaskId = nextRes.rows[0]?.id ?? null;

    // Award points + update streak
    await client.query(
      `UPDATE users
       SET total_points    = total_points + $1,
           last_active_date = CURRENT_DATE,
           streak_count    = CASE
             WHEN last_active_date = CURRENT_DATE - INTERVAL '1 day' THEN streak_count + 1
             WHEN last_active_date = CURRENT_DATE THEN streak_count
             ELSE 1
           END
       WHERE firebase_uid = $2`,
      [task.points, req.uid]
    );

    // If no next task, mark wish as completed
    if (!nextTaskId) {
      await client.query(
        `UPDATE wishes SET status = 'completed' WHERE id = $1`,
        [task.wish_id]
      );
    }

    await client.query('COMMIT');

    res.json({
      success: true,
      points_earned: task.points,
      next_task_id: nextTaskId,
      wish_completed: !nextTaskId
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /tasks/:id/complete error:', err);
    res.status(500).json({ error: 'Failed to complete task' });
  } finally {
    client.release();
  }
});

/**
 * GET /tasks/:id
 * Returns a single task (must belong to the authenticated user)
 */
router.get('/:id', async (req, res) => {
  try {
    const taskRes = await pool.query(
      'SELECT * FROM tasks WHERE id = $1',
      [req.params.id]
    );
    if (!taskRes.rows.length) return res.status(404).json({ error: 'Task not found' });

    const task = taskRes.rows[0];
    const userRes = await pool.query(
      'SELECT id FROM users WHERE firebase_uid = $1',
      [req.uid]
    );
    if (!userRes.rows.length || userRes.rows[0].id !== task.user_id) {
      return res.status(403).json({ error: 'Not authorised' });
    }

    res.json(task);
  } catch (err) {
    console.error('GET /tasks/:id error:', err);
    res.status(500).json({ error: 'Failed to fetch task' });
  }
});

module.exports = router;
