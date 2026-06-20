# Circular — Mini Social Media App

A full-stack social media app: user profiles, posts with images, comments, likes, and a follow system. Backend is Express.js; frontend is vanilla HTML/CSS/JS served by the same server.

## Stack

- **Backend:** Express.js, JWT auth (`jsonwebtoken`), password hashing (`bcryptjs`), file uploads (`multer`)
- **Database:** A lightweight JSON file-backed store (`backend/db/database.js`) — no native build tools required, persists to `backend/db/data/db.json`. Swappable for real SQL later (see "Swapping in a real database" below).
- **Frontend:** Plain HTML/CSS/JavaScript, no build step, no framework

## Project structure

```
social-app/
├── backend/
│   ├── server.js              # Express app entry point
│   ├── db/
│   │   ├── database.js        # JSON file-backed data layer (users, posts, comments, likes, follows)
│   │   └── data/db.json        # created automatically on first run
│   ├── middleware/
│   │   ├── auth.js            # JWT verification (requireAuth / optionalAuth)
│   │   └── upload.js          # multer config for avatars & post images
│   ├── routes/
│   │   ├── auth.js            # register, login, /me
│   │   ├── users.js           # profiles, follow/unfollow, followers/following, avatar upload
│   │   ├── posts.js           # CRUD posts, feed, explore, like/unlike
│   │   └── comments.js        # list/add/delete comments
│   └── uploads/                # uploaded avatar & post images served at /uploads/...
└── frontend/
    ├── index.html
    ├── styles.css
    ├── api.js                  # fetch() wrapper for the REST API
    └── app.js                  # view rendering & interaction logic
```

## Running it

```bash
cd backend
npm install
npm start
```

Then open **http://localhost:3000** — the backend serves the frontend directly, so there's nothing else to run.

Optional: copy `.env.example` to `.env` to set a custom `PORT` or `JWT_SECRET` (recommended for anything beyond local testing).

## Features

- **Auth:** sign up / sign in with username+password, JWT stored in `localStorage`, 7-day expiry
- **Profiles:** bio, avatar upload, follower/following counts and lists
- **Posts:** text + optional image, newest-first feed
- **Feed modes:** "Following" (you + people you follow) and "Everyone" (global)
- **Comments:** threaded under each post in a modal, oldest-first
- **Likes:** optimistic UI update with server confirmation
- **Follow system:** follow/unfollow from any profile, live counts

## API overview

All routes are under `/api`.

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | – | Create account |
| POST | `/auth/login` | – | Log in |
| GET | `/auth/me` | required | Current user |
| GET | `/users/:username` | optional | Profile + counts |
| PATCH | `/users/me/profile` | required | Update bio |
| POST | `/users/me/avatar` | required | Upload avatar (multipart, field `avatar`) |
| POST/DELETE | `/users/:username/follow` | required | Follow / unfollow |
| GET | `/users/:username/followers` | – | Follower list |
| GET | `/users/:username/following` | – | Following list |
| GET | `/posts/feed` | optional | Feed (following + own, or global if logged out) |
| GET | `/posts` | optional | Global/explore feed |
| GET | `/posts/user/:username` | optional | One user's posts |
| POST | `/posts` | required | Create post (multipart, fields `content`, `image`) |
| DELETE | `/posts/:id` | required | Delete own post |
| POST/DELETE | `/posts/:id/like` | required | Like / unlike |
| GET | `/posts/:postId/comments` | – | List comments |
| POST | `/posts/:postId/comments` | required | Add comment |
| DELETE | `/comments/:id` | required | Delete own comment |

## Swapping in a real database

The data layer is isolated in `backend/db/database.js` behind a small collection API (`all`, `find`, `filter`, `findById`, `insert`, `update`, `remove`, `removeWhere`). To move to Postgres/MySQL/MongoDB/SQLite, reimplement that file with the same exported shape (`users`, `posts`, `comments`, `likes`, `follows`) and the rest of the app — routes, frontend — doesn't need to change.

(Note: `better-sqlite3` was the original plan but needs a native compile step that isn't available in this environment; the JSON-file store is a drop-in stand-in with the same relational shape.)
