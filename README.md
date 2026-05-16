# Wish Engine — Backend

Node.js + Express + PostgreSQL backend for the Wish Engine Android app.
Deployed on Railway.

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 20 + Express |
| Database | PostgreSQL (Railway or Supabase) |
| Auth | Firebase Admin SDK (Phone OTP JWT verification) |
| AI | Claude Sonnet 4 (task generation) |
| Hosting | Railway |

## API Endpoints

All endpoints except `/health` require `Authorization: Bearer <firebase-id-token>`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Health check (no auth) |
| POST | `/wishes` | Create wish + generate tasks via Claude |
| GET | `/wishes` | Get active wish + tasks for current user |
| POST | `/tasks/:id/complete` | Submit voice note transcript, unlock next task, award points |
| GET | `/tasks/:id` | Get single task |
| GET | `/leaderboard` | Top 100 users + current user rank |
| GET | `/users/me` | Current user profile |
| PATCH | `/users/me` | Update display name |

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Set up environment
cp .env.example .env
# Fill in your values in .env

# 3. Set up the database
# Run src/db/schema.sql against your PostgreSQL instance

# 4. Start dev server
npm run dev
```

## Deploy to Railway

1. Push this repo to GitHub
2. Go to [railway.com](https://railway.com) → New Project → Deploy from GitHub repo
3. Select this repo → Deploy Now
4. Add a PostgreSQL service to the same project (Railway auto-injects `DATABASE_URL`)
5. Add environment variables in Railway → your service → Variables:
   - `ANTHROPIC_API_KEY`
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_CLIENT_EMAIL`
   - `FIREBASE_PRIVATE_KEY`
6. Go to Settings → Networking → Generate Domain
7. Run `src/db/schema.sql` via the Railway PostgreSQL console
8. Copy the generated domain → paste as `BASE_URL` in your Android `RetrofitClient.kt`

## Environment Variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | Auto-injected by Railway when PostgreSQL service is added |
| `ANTHROPIC_API_KEY` | From [console.anthropic.com](https://console.anthropic.com) |
| `FIREBASE_PROJECT_ID` | Firebase Console → Project Settings |
| `FIREBASE_CLIENT_EMAIL` | Firebase Console → Project Settings → Service Accounts |
| `FIREBASE_PRIVATE_KEY` | Firebase Console → Project Settings → Service Accounts → Generate new private key |
| `PORT` | Auto-injected by Railway — do not set manually |

## Notes

- Videos are **never uploaded** — only Gemini-generated transcripts reach this server
- Claude is called **once per wish** — tasks are cached in DB, never regenerated
- Task completion works **offline** on Android and syncs when reconnected
