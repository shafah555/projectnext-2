# ProjectNext

A full-stack collaborative project management tool (like Trello/Asana). Users can create group projects, organize work into boards with lists and task cards, assign tasks to teammates, comment on tasks, and see everything update **live** across all connected users via WebSockets.

## Tech stack

| Layer     | Technology |
|-----------|------------|
| Frontend  | React (Vite) + Tailwind CSS + React Router + Socket.io-client |
| Backend   | Node.js + Express.js + Socket.io |
| Database  | PostgreSQL |
| Auth      | JWT (JSON Web Tokens) + bcrypt password hashing |
| Real-time | WebSockets (Socket.io) for live task/comment/notification updates |
| Hosting   | Frontend on **Vercel**, backend + database on **Railway** |

## Features

- **Auth system** — register/login with hashed passwords and JWT sessions
- **Projects** — create projects, each auto-gets a "To Do / In Progress / Done" board
- **Boards & lists** — add/rename/delete columns
- **Task cards** — create, edit, assign, prioritize, set due dates, drag-and-drop between lists
- **Comments** — threaded discussion on every task
- **Team members** — invite existing users to a project by email, role-based permissions (owner/admin/member)
- **Notifications** — persisted in the DB and pushed instantly via WebSocket (task assigned, comment added, invited to project)
- **Real-time board sync** — everyone viewing a project sees task moves, new cards, new comments, and membership changes live, with no refresh

## Project structure

```
projectnext/
├── backend/                # Node.js + Express + PostgreSQL API + Socket.io
│   ├── src/
│   │   ├── server.js       # entrypoint
│   │   ├── config/db.js    # PostgreSQL pool
│   │   ├── middleware/     # auth + error handling
│   │   ├── routes/         # auth, projects, tasks, comments, notifications
│   │   ├── sockets/        # Socket.io setup + real-time emit helpers
│   │   └── utils/          # migration runner, notification service, access checks
│   ├── migrations/schema.sql
│   ├── railway.json         # Railway build/deploy config
│   ├── package.json
│   └── .env.example
├── frontend/                # React (Vite) SPA
│   ├── src/
│   │   ├── pages/           # Login, Register, Dashboard, ProjectBoard
│   │   ├── components/      # Navbar, TaskCard, TaskModal, ListColumn, etc.
│   │   ├── context/         # AuthContext, SocketContext
│   │   └── api/axios.js
│   ├── package.json
│   ├── vercel.json
│   └── .env.example
└── README.md                 # you are here
```

---

## 1. Run it locally first (recommended before deploying)

### Prerequisites
- Node.js 18+
- PostgreSQL installed locally (or a free cloud Postgres instance)

### Backend

```bash
cd backend
cp .env.example .env
# edit .env and set DATABASE_URL to your local Postgres connection string
npm install
npm run migrate     # creates all tables
npm run dev          # starts on http://localhost:5000
```

### Frontend

```bash
cd frontend
cp .env.example .env
# VITE_API_URL=http://localhost:5000  (already the default)
npm install
npm run dev          # starts on http://localhost:5173
```

Open `http://localhost:5173`, register two accounts (e.g. in two browser tabs/incognito), create a project with one, invite the other by email, and watch tasks/comments sync live between the two tabs.

---

## 2. Push the project to GitHub

From the root `projectnext/` folder:

```bash
git init
git add .
git commit -m "Initial commit: ProjectNext full-stack app"
git branch -M main
git remote add origin https://github.com/<your-username>/projectnext.git
git push -u origin main
```

> Create the empty repo first on GitHub.com (New repository → don't initialize with a README, since you already have one), then run the commands above.

The `.gitignore` at the root already excludes `node_modules`, `.env` files, and build output, so secrets won't be pushed.

---

## 3. Deploy the backend + database to Railway

Railway will host the Express API and Socket.io server, plus a managed PostgreSQL database. The repo already includes `backend/railway.json`, which tells Railway how to build and start the service.

### Step-by-step

1. Push your code to GitHub (see step 2 above).
2. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo** → select your `projectnext` repo.
3. Railway will create a service from the repo root. Open that service → **Settings** → **Root Directory** → set it to `backend`. This tells Railway to only build/deploy the backend folder (it will pick up `backend/railway.json` automatically).
4. **Add the database**: in the same project, click **+ New** → **Database** → **PostgreSQL**. Railway spins up a managed Postgres instance inside your project.
5. **Connect the database to your backend service**: open your backend service → **Variables** tab → **New Variable** → and add:
   - `DATABASE_URL` → click the "reference" option and select the Postgres plugin's `DATABASE_URL` (or type `${{Postgres.DATABASE_URL}}`, matching whatever your Postgres service is named in the sidebar). This keeps it in sync automatically if Railway rotates credentials.
6. Add the remaining environment variables on the backend service:
   - `JWT_SECRET` = any long random string
   - `JWT_EXPIRES_IN` = `7d`
   - `PGSSL` = `true`
   - `NODE_ENV` = `production`
   - `CLIENT_URL` = your Vercel frontend URL, e.g. `https://projectnext.vercel.app` (comma-separate multiple origins if needed; you can set this after step 4 below, then redeploy)
7. Railway auto-detects Node via Nixpacks and installs dependencies. The `startCommand` in `railway.json` (`npm run migrate && npm start`) runs your migration automatically on every deploy, so tables are created without touching SQL yourself.
8. **Expose a public URL**: open the backend service → **Settings** → **Networking** → **Generate Domain**. You'll get something like `https://projectnext-backend-production.up.railway.app`.
9. Test it: visit `https://<your-railway-domain>/api/health` — it should return `{"status":"ok"}`.

**Notes:**
- Railway's free trial gives you a limited monthly usage credit; after that you'll need to add a payment method for continued hosting (unlike Render's always-free tier, Railway is usage-based).
- Unlike Render's free tier, Railway services don't spin down when idle by default, so your WebSocket connections stay warmer between requests.
- If you ever see `password authentication failed`, double check the `DATABASE_URL` variable is actually referencing the Postgres plugin (step 5) and not a placeholder value.

---

## 4. Deploy the frontend to Vercel

1. Go to [vercel.com](https://vercel.com) → **Add New → Project** → import the same GitHub repo.
2. When asked for the root directory, choose `frontend`.
3. Vercel auto-detects Vite. Confirm:
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Add an environment variable:
   - `VITE_API_URL` = your Railway backend URL, e.g. `https://projectnext-backend-production.up.railway.app` (no trailing slash)
5. Deploy. Vercel gives you a URL like `https://projectnext.vercel.app`.
6. Go back to Railway → your backend service → Variables → set `CLIENT_URL` to that exact Vercel URL, then it will auto-redeploy so CORS allows your frontend to talk to the API.

The included `frontend/vercel.json` adds an SPA rewrite rule so client-side routes like `/projects/:id` work on refresh/direct link instead of 404ing.

---

## 5. Post-deploy checklist

- [ ] Visit the Vercel URL, register a new account
- [ ] Create a project — confirm the default "To Do / In Progress / Done" lists appear
- [ ] Register a second account (different browser/incognito), invite it by email from the first account
- [ ] Open the same project in both sessions — create/move/comment on a task in one and confirm it appears live in the other (this proves the WebSocket connection to Railway is working)
- [ ] Check the notification bell updates in real time when you're assigned a task or someone comments

## Environment variable summary

**Backend (`backend/.env`)**
| Variable | Description |
|---|---|
| `PORT` | Port to run on (Railway sets this automatically) |
| `DATABASE_URL` | PostgreSQL connection string (reference Railway's Postgres plugin in production) |
| `PGSSL` | `true` on Railway/hosted Postgres, `false` for local |
| `JWT_SECRET` | Secret used to sign auth tokens |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `7d` |
| `CLIENT_URL` | Comma-separated allowed CORS origins (your Vercel URL) |

**Frontend (`frontend/.env`)**
| Variable | Description |
|---|---|
| `VITE_API_URL` | Base URL of your deployed Railway backend (no trailing slash) |

---

## API overview

| Method | Route | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Log in, get JWT |
| GET | `/api/auth/me` | Current user |
| GET | `/api/projects` | List my projects |
| POST | `/api/projects` | Create project |
| GET | `/api/projects/:id` | Full board (lists, tasks, members) |
| POST | `/api/projects/:id/members` | Invite member by email |
| POST | `/api/projects/:id/lists` | Add a list/column |
| POST | `/api/tasks` | Create a task |
| PATCH | `/api/tasks/:taskId` | Update/move/assign a task |
| DELETE | `/api/tasks/:taskId` | Delete a task |
| GET/POST | `/api/tasks/:taskId/comments` | View/add comments |
| GET | `/api/notifications` | My notifications |

**WebSocket events** (Socket.io): `task:created`, `task:updated`, `task:deleted`, `list:created`, `list:updated`, `list:deleted`, `member:added`, `member:removed`, `comment:created`, `comment:deleted`, `notification:new`.

---

## License

MIT — free to use and modify for your own portfolio or product.
