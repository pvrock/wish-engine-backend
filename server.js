require('dotenv').config();
const express = require('express');
const cors = require('cors');
const auth = require('./src/middleware/auth');

const app = express();
app.use(cors());
app.use(express.json());

// Health check — no auth required (used by Railway to verify deployment)
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// All routes below require a valid Firebase JWT in Authorization: Bearer <token>
app.use(auth);
app.use('/wishes', require('./src/routes/wishes'));
app.use('/tasks', require('./src/routes/tasks'));
app.use('/leaderboard', require('./src/routes/leaderboard'));
app.use('/users', require('./src/routes/users'));

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Wish Engine running on port ${PORT}`));
