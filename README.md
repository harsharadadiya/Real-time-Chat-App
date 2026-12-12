# Relay – Real-Time Chat Application

Relay is a full-stack chat app built for the Sapphire IQ "Realtime Chat App" project. It covers all five modules of the brief: accounts and JWT login, one-to-one and group chats, live messaging with Socket.io, online status, typing indicators, unread counts, message history with pagination, image sharing with Multer and Cloudinary, and deployment to Atlas, Render and Vercel.

This guide is written for beginners. Follow it from top to bottom and you will go from an empty computer to a live app you can open on two phones.

| Part | Technology |
| --- | --- |
| Frontend | React 19 + Vite, Tailwind CSS 4, Material UI 9, shadcn/ui (Radix), React Router, Axios, React Hook Form + Zod |
| Backend | Node.js + Express 5, Socket.io 4, JWT, bcrypt, Zod validation, Helmet, CORS, rate limiting |
| Database | MongoDB Atlas with Mongoose 9 |
| Images | Multer (receives the file) + Cloudinary (stores it) |
| Hosting | Atlas (database), Render (API + WebSockets), Vercel (website) |

---

## Contents

1. [How the app works (architecture)](#1-how-the-app-works-architecture)
2. [Folder structure](#2-folder-structure)
3. [What you need before you start](#3-what-you-need-before-you-start)
4. [Set up MongoDB Atlas](#4-set-up-mongodb-atlas)
5. [Set up Cloudinary](#5-set-up-cloudinary)
6. [Run the backend – your first working API](#6-run-the-backend--your-first-working-api)
7. [Test the API with Postman](#7-test-the-api-with-postman)
8. [Run the frontend](#8-run-the-frontend)
9. [Test real-time features with two browsers](#9-test-real-time-features-with-two-browsers)
10. [How each module is built (code walkthrough)](#10-how-each-module-is-built-code-walkthrough)
11. [Validation, error handling and security](#11-validation-error-handling-and-security)
12. [Deploy: Atlas + Render + Vercel](#12-deploy-atlas--render--vercel)
13. [API reference](#13-api-reference)
14. [Socket.io events reference](#14-socketio-events-reference)
15. [Troubleshooting](#15-troubleshooting)

---

## 1. How the app works (architecture)

```
   Browser A (React)                                   Browser B (React)
 ┌────────────────────┐                             ┌────────────────────┐
 │ AuthContext        │                             │                    │
 │ SocketContext ─────┼──── WebSocket (Socket.io) ──┼──── SocketContext  │
 │ ChatContext        │                             │                    │
 │   Axios (REST) ────┼──── HTTPS /api/... ──┐      │                    │
 └────────────────────┘                      │      └────────────────────┘
                                             ▼
                          ┌──────────────────────────────────────┐
                          │ Node.js server (one process)         │
                          │  Express  → routes → controllers     │
                          │  Socket.io → rooms, presence, typing │
                          └───────┬───────────────────┬──────────┘
                                  │                   │
                         MongoDB Atlas          Cloudinary
                    (users, chats, messages)     (images)
```

Express and Socket.io share **one** HTTP server, so one Render service runs both.

**How one message travels ("save and emit"):**

1. Asha types "Hi" and presses Enter. The message appears at once with a clock icon (an *optimistic* draft with a temporary `clientId`).
2. The browser sends `POST /api/conversations/:id/messages` with the text.
3. The server checks the token and that Asha is a member, **saves** the message in MongoDB, and adds 1 to the unread count of every other member.
4. The server **emits** `message:new` to the Socket.io room `conv:<id>`. Every member's open browser is in that room.
5. Ravi's browser adds the message and shows a badge. Asha's browser swaps the draft for the saved message (matched by `clientId`) and shows a tick.

Sending through REST (instead of through the socket) means every message can be tested in Postman, gets the same validation and rate limits, and is always saved before anyone sees it.

**Rooms.** Each connected user joins `user:<theirId>` (for personal notices such as "you were added to a group") and one `conv:<conversationId>` room for every chat they are in.

---

## 2. Folder structure

```
relay-chat/
├── render.yaml                         Render blueprint (deploys the API)
├── relay-chat.postman_collection.json  Postman tests for every endpoint
├── server/                             Node.js + Express + Socket.io API
│   ├── .env.example                    Settings template (copy to .env)
│   ├── scripts/api-test.js             End-to-end test of REST + sockets (modules 1–5)
│   └── src/
│       ├── index.js                    Starts DB → HTTP server → Socket.io
│       ├── app.js                      Express app: security, CORS, routes, errors
│       ├── config/   env.js db.js      Checked settings, MongoDB connection
│       ├── models/   User Conversation Message
│       ├── routes/   auth user conversation
│       ├── controllers/                What each endpoint does
│       ├── services/
│       │   ├── conversationService.js  createMessage (save + unread + emit)
│       │   ├── presence.js             Who is online (counts open sockets)
│       │   └── imageStorage.js         Cloudinary upload (or local folder in dev)
│       ├── socket/index.js             Socket auth, rooms, presence, typing
│       ├── middleware/                 auth, validate, upload, rate limits, errors
│       ├── validators/schemas.js       Zod rules for every request
│       └── utils/                      AppError, JWT helpers
└── client/                             React (Vite) website
    ├── .env.example                    VITE_SERVER_URL for production
    ├── vercel.json                     SPA routing + cache headers for Vercel
    ├── vite.config.js                  Dev proxy to the API (/api, /socket.io)
    └── src/
        ├── main.jsx                    Providers: MUI theme, Router, Auth, Socket
        ├── App.jsx                     Routes + protected route
        ├── index.css                   Tailwind + design tokens + shadcn variables
        ├── theme/muiTheme.js           MUI theme matching the Tailwind colors
        ├── lib/                        api (Axios), formatting, helpers
        ├── services/index.js           One function per API endpoint
        ├── context/
        │   ├── AuthContext.jsx         Logged-in user + token
        │   ├── SocketContext.jsx       Socket connection + online users
        │   ├── ChatContext.jsx         Chats, messages, socket events
        │   └── chatReducer.js          All chat state changes in one place
        ├── pages/                      Login, Register, ChatPage
        └── components/
            ├── ui/                     shadcn/ui: Button, Dialog, Input, Menu…
            ├── common/                 Avatar, loaders, ErrorBoundary
            └── chat/                   Sidebar, ChatWindow, MessageList,
                                        Composer, GroupInfoDrawer, Dialogs
```

**Where each UI library is used:** Tailwind CSS styles every screen. shadcn/ui gives the buttons, inputs, dialogs and the profile menu. Material UI gives the chat-filter tabs, the people picker (Autocomplete with chips), the group-info drawer, loading skeletons, spinners and alerts. MUI styles are placed in a CSS layer (`@layer mui`) so Tailwind classes can always override them.

---

## 3. What you need before you start

Install these once:

- **Node.js 18.18 or newer** (20 or 22 LTS recommended) from https://nodejs.org. Check with `node -v`.
- **Git** from https://git-scm.com (needed for deployment).
- **VS Code** (or any editor).
- **Postman** from https://www.postman.com/downloads.
- Free accounts on **MongoDB Atlas**, **Cloudinary**, **GitHub**, **Render** and **Vercel**.

All commands below work in Windows PowerShell, macOS and Linux unless noted.

---

## 4. Set up MongoDB Atlas

1. Go to https://cloud.mongodb.com and sign up.
2. **Create a cluster:** choose the free **M0** tier and a region close to you (for India, Mumbai `ap-south-1`). Click **Create Deployment**.
3. **Create a database user:** Atlas asks for a username and password. Use letters and numbers only in the password (symbols like `@` or `#` must be URL-encoded later). Save them somewhere safe.
4. **Allow your computer to connect:** open **Security → Network Access → Add IP Address**.
   - For local development: click **Add Current IP Address**.
   - For Render (later): add `0.0.0.0/0` ("allow access from anywhere"). Render's free plan has no fixed IP address, so this is needed. Your database is still protected by the username and password.
5. **Get the connection string:** **Database → Connect → Drivers → Node.js**. Copy the string. It looks like:

   ```
   mongodb+srv://relayuser:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
   ```

6. Replace `<db_password>` with your real password, and **add the database name `relay-chat` before the `?`**:

   ```
   mongodb+srv://relayuser:MyPass123@cluster0.abcde.mongodb.net/relay-chat?retryWrites=true&w=majority&appName=Cluster0
   ```

You do not need to create collections. Mongoose creates `users`, `conversations` and `messages` (and their indexes) the first time the server starts.

---

## 5. Set up Cloudinary

1. Sign up at https://cloudinary.com (free plan).
2. Open **Settings → API Keys** (or the Dashboard). Copy the **API environment variable**. It looks like:

   ```
   CLOUDINARY_URL=cloudinary://123456789012345:AbCdEfGhIjKlMnOp@your-cloud-name
   ```

3. You will paste the part after `CLOUDINARY_URL=` into `server/.env`.

Cloudinary is optional on your own computer: if `CLOUDINARY_URL` is empty, images are saved in `server/uploads` so you can still test. In production you **must** set it, because Render's disk is wiped on every restart.

---

## 6. Run the backend – your first working API

### 6.1 Install

```powershell
cd relay-chat\server
npm install
```

### 6.2 Create your settings file

```powershell
Copy-Item .env.example .env        # macOS/Linux: cp .env.example .env
```

Make a strong JWT secret:

```powershell 
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Open `server/.env` and fill it in:

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb+srv://relayuser:MyPass123@cluster0.abcde.mongodb.net/relay-chat?retryWrites=true&w=majority
JWT_SECRET=paste-the-long-random-text-here
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
CLOUDINARY_URL=cloudinary://123456789012345:AbCdEfGhIjKlMnOp@your-cloud-name
CLOUDINARY_FOLDER=relay-chat
```

The server checks these values when it starts (`src/config/env.js`). If something is missing or wrong, it stops and tells you exactly which line to fix.

### 6.3 Start it

```powershell
npm run dev
```

You should see:

```
✅ MongoDB connected: cluster0-shard-00-01.abcde.mongodb.net/relay-chat
🖼️  Images: Cloudinary
🚀 Relay API + Socket.io running on http://localhost:5000 (development)
```

`npm run dev` restarts the server automatically when you save a file. Keep this terminal open.

### 6.4 Call your first API (Module 1 exercise)

Open **a second terminal**. In PowerShell:

```powershell
# 1. Is the server alive?
Invoke-RestMethod http://localhost:5000/api/health

# 2. Register two users
$asha = Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/register -ContentType 'application/json' -Body '{"name":"Asha Mehta","email":"asha@example.com","password":"Secret123"}'
$ravi = Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/register -ContentType 'application/json' -Body '{"name":"Ravi Kumar","email":"ravi@example.com","password":"Secret123"}'

# 3. Log in as each one (returns a new token)
$asha = Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/login -ContentType 'application/json' -Body '{"email":"asha@example.com","password":"Secret123"}'

# 4. Call a protected route WITH the token → your profile
Invoke-RestMethod http://localhost:5000/api/auth/me -Headers @{ Authorization = "Bearer $($asha.token)" }

# 5. WITHOUT the token → 401 "Please log in to continue"
Invoke-RestMethod http://localhost:5000/api/auth/me
```

macOS/Linux users can use `curl` instead, for example:
`curl -X POST http://localhost:5000/api/auth/register -H "Content-Type: application/json" -d '{"name":"Asha Mehta","email":"asha@example.com","password":"Secret123"}'`

Now open Atlas → **Database → Browse Collections**. You will see your two users, with the passwords stored as bcrypt hashes, never as plain text.

### 6.5 The automatic end-to-end test

With `npm run dev` still running, in the second terminal:

```powershell
npm run test:api
```

It acts like three real people with real sockets and checks all five modules: auth, chats, history pages, live `message:new` events, typing, presence, unread counts, read receipts, group admin rules, images and security. It ends with `🎉 66 passed, 0 failed` and **deletes its test data**. To keep the data so you can look at it in Atlas, run `npm run test:api:keep`.

---

## 7. Test the API with Postman

The PDF asks you to test the REST API in Postman **before** adding Socket.io. A ready-made collection is included.

1. Open Postman → **Import** → choose `relay-chat.postman_collection.json`.
2. Open the collection → **Variables** tab. `baseUrl` is `http://localhost:5000/api`. Every other variable (tokens, ids) fills itself in when you run the requests.
3. **Before running:** open *Module 5 → Send image*, go to **Body**, click **Select Files** next to `image`, pick any JPG/PNG (5 MB or less) and press **Save**.
4. Click the collection → **Run** → **Run Relay Chat API**. All requests should be green.

What happens inside: "Register Asha" makes a new `runId` so the emails are new every run. Each register/login request saves its token into a collection variable (`tokenAsha`, `tokenRavi`, `tokenMeera`), and later requests use it as a **Bearer token** (see each request's **Authorization** tab). The last folder deletes the three test accounts.

You can also click requests one by one from the top. For the Module 2 exercise, click **Send message (Asha)** five times, then **List my chats (Ravi)** and look at `unreadCount`, then **Message history** to see pages of messages with `hasMore` and `nextCursor`.

---

## 8. Run the frontend

Open a **third terminal** (keep the API running):

```powershell
cd relay-chat\client
npm install
npm run dev
```

Open http://localhost:5173.

You do **not** need a `.env` file for local development. `vite.config.js` forwards `/api`, `/uploads` and `/socket.io` (including WebSockets) to `http://localhost:5000`, so the browser thinks everything is one website and there are no CORS problems.

Create an account, and you are in.

---

## 9. Test real-time features with two browsers

Two users need two separate logins. A normal window and an **incognito/private** window (or Chrome + Edge) keep separate logins. Put them side by side.

| Module | Exercise | What you should see |
| --- | --- | --- |
| 1 | Register Asha in window A and Ravi in window B | Both land on the chat screen |
| 2 | In A, type Ravi's name or email in the search box, click him, send 5 messages, press F5 | History loads again after the refresh |
| 3 | Watch window B while A sends | Messages appear in B **without refreshing** |
| 4 | Look at B's chat list | Green dot on Asha's avatar, a **5** badge, the tab title shows "(5) Relay" |
| 4 | In B, open the chat | Badge disappears; in A the ticks turn into double ticks (seen) |
| 4 | In B, type without sending | A's header says **typing…** and three dots appear; it stops 2.5 s after B stops typing |
| 4 | Close window B | After a few seconds A shows "last seen today at …" |
| 5 | Register Meera in a third browser. In A, click the **people icon → New group**, add Ravi and Meera | The group appears live for Ravi and Meera |
| 5 | Click the **photo icon** (or paste / drag an image) and send it | The photo appears in every member's window; click it to open it full size |
| 5 | In B (not admin), open **Group info** | No remove buttons: only admins can rename and add or remove people; anyone can send |

On a phone (or a narrow window) the chat list and the chat take turns: tap a chat to open it, tap the back arrow to return.

---

## 10. How each module is built (code walkthrough)

### Module 1 – Setup, auth and data models

**Models** (`server/src/models`):

- `User`: name, email (unique, lowercase), password (bcrypt hash, `select: false` so it is never returned by accident), about, avatar color, `lastSeen`, `tokenVersion`.
- `Conversation`: `isGroup`, `members` (two for a one-to-one chat, many for a group), `admins`, `name`, `lastMessage`, `lastMessageAt`, and two per-member maps: `unread` (how many unread messages each member has) and `lastRead` (when each member last read the chat).
- `Message`: `conversation`, `sender`, `type` (`text`, `image` or `system`), `text`, `image`, timestamps. Index `{ conversation: 1, _id: -1 }` makes history pages fast.

**Register and login** (`controllers/authController.js`): the password is hashed with bcrypt (cost 12) in a `pre('save')` hook. The token is a JWT signed with `JWT_SECRET`, valid for `JWT_EXPIRES_IN`, and it carries the user's `tokenVersion`.

**Auth middleware** (`middleware/auth.js`) runs on every protected route:

```js
export async function userFromToken(token) {
  const payload = verifyToken(token); // throws for fake or expired tokens
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user) throw new AppError('This account no longer exists', 401);
  if ((payload.ver ?? 0) !== (user.tokenVersion ?? 0)) throw new AppError('Your session has ended. Please log in again.', 401);
  return user;
}

export async function requireAuth(req, _res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError('Please log in to continue', 401);
  req.user = await userFromToken(token);
  next();
}
```

If a password is ever changed, the `pre('save')` hook increases `tokenVersion`, so every old token stops working at once. Express 5 catches errors thrown in `async` functions, so there is no `try/catch` in every route; the central error handler turns them into clean JSON.

**Frontend:** `AuthContext.jsx` keeps the user and token (in `localStorage`), and `App.jsx` has a `ProtectedRoute` that sends logged-out visitors to `/login`. The login and register forms use React Hook Form + Zod, with the same rules as the server.

### Module 2 – Conversations and REST messaging

- **Search:** `GET /api/users?q=ravi` searches names and emails (the search text is escaped so it can't be used as a regex attack) and leaves you out.
- **Find-or-create a one-to-one chat:** `POST /api/conversations/direct`. Each one-to-one chat stores a `directKey` made of the two user ids sorted (`idA:idB`), with a **unique index**. If two clicks race, MongoDB rejects the second insert and the code returns the chat that already exists, so you never get two chats with the same person.
- **History with pagination:** `GET /api/conversations/:id/messages?before=<messageId>&limit=30`. It uses **cursor pagination**: "give me 30 messages older than this id". Unlike `skip`, new messages arriving while you scroll don't make you see the same message twice. The response has `messages` (oldest first), `hasMore` and `nextCursor`.
- **Frontend:** `ChatContext` (React Context + `useReducer`) holds chats and messages. `MessageList` watches the top of the list with an `IntersectionObserver`; when you scroll up it loads the next page and keeps your scroll position steady.

### Module 3 – Live messaging with Socket.io

**Authenticated sockets** (`server/src/socket/index.js`): the token is checked *before* the connection is accepted.

```js
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.headers.authorization?.replace(/^Bearer /, '');
    if (!token) return next(new Error('UNAUTHORIZED: please log in'));
    const user = await userFromToken(token);           // same check as REST
    socket.data.user = { id: String(user._id), name: user.name };
    next();
  } catch {
    next(new Error('UNAUTHORIZED: your session is not valid'));
  }
});
```

On connection the socket joins `user:<id>` and every `conv:<id>` room the user belongs to. When a chat is created or someone is added to a group, the server moves their open sockets into the new room with `io.in('user:<id>').socketsJoin('conv:<id>')`.

**Save and emit** (`services/conversationService.js`):

```js
const message = await Message.create({ conversation: conversation._id, sender: senderId, type, text, image });
// +1 unread for everyone except the sender; the sender has read the chat up to now
await Conversation.updateOne({ _id: conversation._id }, { $set: set, $inc: inc });
emitToConversation(conversation._id, 'message:new', { message: payload, conversationId, clientId });
```

**Frontend:** `SocketContext` connects with `io(SERVER_URL, { auth: (cb) => cb({ token }) })`. Passing a function means the newest token is sent on every reconnect. `ChatContext` listens for `message:new` and dispatches `MESSAGE_ADD`, which ignores duplicates and replaces the optimistic draft that has the same `clientId`.

### Module 4 – Presence, typing and unread counts

- **Presence** (`services/presence.js`): a map of userId → set of open socket ids. You are online while you have at least one tab open. When the last tab closes, the server waits 3 seconds (so a page refresh doesn't flicker "offline"), saves `lastSeen`, and emits `presence:update` to your chats. A heartbeat (`pingInterval` 10 s, `pingTimeout` 5 s) notices tabs that vanished without saying goodbye.
- **Typing:** the browser sends `typing:start` when you start typing and `typing:stop` after 2.5 seconds without a key press (or when you send). The server only relays it if the socket is really in that chat's room. Each receiving browser also hides "typing…" after 6 seconds of silence, in case a stop event is lost. Typing is never saved in the database.
- **Unread counts and read state:** unread numbers live on the conversation (`unread.<userId>`) and are updated with `$inc` in the same write as the new message. Opening a chat calls `POST /api/conversations/:id/read`, which sets your count to 0 and your `lastRead` time, and emits `conversation:read` so the sender's ticks turn into "seen".

### Module 5 – Groups, images and deployment

**Group rules** (`controllers/conversationController.js`): the creator becomes admin; a group needs at least 3 members; only admins can rename, add or remove; any member can send; anyone can leave. If the last admin leaves, the longest-standing member becomes admin. Each change creates a grey system message ("Asha added Meera") so everyone sees what happened.

**Images:** `middleware/upload.js` uses Multer with **memory storage**, 1 file, 5 MB maximum, and only JPG/PNG/WebP/GIF. `services/imageStorage.js` also checks the file's first bytes (so a renamed `.exe` is rejected) and streams it to Cloudinary:

```js
cloudinary.uploader.upload_stream(
  { folder: env.CLOUDINARY_FOLDER, resource_type: 'image',
    transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }] },
  (error, result) => (error ? reject(error) : resolve(result))
).end(file.buffer);
```

The message stores the Cloudinary URL, size and `public_id` (used to delete the image when an account is deleted). The browser asks Cloudinary for smaller versions (`c_limit,w_800,q_auto,f_auto`) so chats load fast on phones.

---

## 11. Validation, error handling and security

- **Validation:** every body, query and URL id is checked with Zod (`validators/schemas.js`) before the controller runs. Errors come back as `400` with a list of fields: `{"message":"Please fix the highlighted fields","errors":[{"field":"email","message":"Enter a valid email address"}]}`. The forms show these next to the right input.
- **One error handler** (`middleware/errorHandler.js`) turns every error into clean JSON: bad ids → 400, duplicate email → 409, bad/expired token → 401, a file over 5 MB or in the wrong field → 400 with a clear message, unknown route → 404. In production, unexpected errors never leak stack traces.
- **Passwords:** bcrypt with cost 12; never returned by the API.
- **Access control:** every conversation route checks that you are a member (otherwise 404, so outsiders can't even learn a chat exists). Group admin actions check `admins`.
- **Helmet** sets secure HTTP headers. **CORS** only allows the addresses in `CLIENT_URL` (same rule for REST and Socket.io).
- **Rate limits:** login/register 20 per 15 minutes per IP in production, messages 60 per minute per user, image uploads 30 per 10 minutes per user, and a general API limit.
- **Size limits:** JSON bodies 100 KB, socket packets 100 KB, messages 2,000 characters, images 5 MB.
- **Secrets** live only in `.env` (never committed; see `.gitignore`).

---

## 12. Deploy: Atlas + Render + Vercel

The order matters: **database → API → website → connect them**.

### 12.1 Put the code on GitHub

```powershell
cd relay-chat
git init
git add .
git commit -m "Relay chat app"
```

Create an empty repository on GitHub, then:

```powershell
git remote add origin https://github.com/YOUR-NAME/relay-chat.git
git branch -M main
git push -u origin main
```

`.gitignore` keeps `node_modules` and every `.env` file out of GitHub. Check that `server/.env` is **not** listed on GitHub.

### 12.2 Database (Atlas)

In **Network Access**, make sure `0.0.0.0/0` is in the list (step 4.4). Use the same connection string as before (or create a separate database such as `/relay-chat-prod`).

### 12.3 API on Render (supports WebSockets)

1. Sign in to https://render.com with GitHub.
2. **New → Blueprint** → choose your `relay-chat` repository. Render reads `render.yaml` and creates the `relay-chat-api` web service (root folder `server`, start command `npm start`, health check `/api/health`, and a random `JWT_SECRET` it generates for you).
3. Render asks for the secret values:
   - `MONGODB_URI`: your Atlas connection string.
   - `CLIENT_URL`: type `http://localhost:5173` for now. You will change it after Vercel.
   - `CLOUDINARY_URL`: `cloudinary://...`.
4. Click **Apply**. When it is live, open `https://relay-chat-api.onrender.com/api/health` (your name may differ). You should see `{"status":"ok","database":"connected"}`.

*Without Blueprint:* **New → Web Service**, Root Directory `server`, Build Command `npm ci`, Start Command `npm start`, add the same environment variables plus `NODE_ENV=production` and a `JWT_SECRET` of at least 32 characters.

Render web services support WebSockets with no extra setting. The free plan sleeps after 15 minutes without traffic, so the first request after a break can take about a minute; the app shows "Reconnecting…" and catches up by itself.

### 12.4 Website on Vercel

1. Sign in to https://vercel.com with GitHub → **Add New → Project** → import `relay-chat`.
2. Set **Root Directory** to `client`. Vercel detects Vite (build `npm run build`, output `dist`).
3. Under **Environment Variables** add:
   - `VITE_SERVER_URL` = `https://relay-chat-api.onrender.com` (your Render address, no `/api`, no slash at the end).
4. Click **Deploy**. You get an address such as `https://relay-chat.vercel.app`.

`vercel.json` makes page refreshes on addresses like `/chat/123` work (it sends every page to `index.html`) and caches the built files.

### 12.5 Connect them (CORS)

Back in Render → your service → **Environment**: set `CLIENT_URL` to your Vercel address, for example `https://relay-chat.vercel.app`. To allow several addresses, separate them with commas: `https://relay-chat.vercel.app,http://localhost:5173`. Save; Render redeploys.

### 12.6 Final test from two devices

Open your Vercel address on your laptop and your phone, log in as two different users, and repeat the table in section 9. You can also run the automatic test against production:

```powershell
cd server
$env:API_URL="https://relay-chat-api.onrender.com"; npm run test:api
```

(macOS/Linux: `API_URL=https://relay-chat-api.onrender.com npm run test:api`.) The production login limit is 20 attempts per 15 minutes, so don't run it many times in a row.

---

## 13. API reference

Base URL: `http://localhost:5000/api` (or `https://YOUR-API.onrender.com/api`). 🔒 = needs `Authorization: Bearer <token>`.

| Method | Path | Body / query | What it does |
| --- | --- | --- | --- |
| GET | `/health` | | Server and database status |
| POST | `/auth/register` | `name, email, password` | Create an account → `201 { token, user }` |
| POST | `/auth/login` | `email, password` | Log in → `{ token, user }` |
| GET 🔒 | `/auth/me` | | The logged-in user |
| GET 🔒 | `/users?q=ravi&limit=20` | | Search people by name or email |
| PATCH 🔒 | `/users/me` | `name?, about?` | Update my profile |
| DELETE 🔒 | `/users/me` | `password` | Delete my account (removes my one-to-one chats and their images, and takes me out of groups) |
| GET 🔒 | `/conversations` | | My chats, newest first, with `unreadCount` and online flags |
| POST 🔒 | `/conversations/direct` | `userId` | Find or create a one-to-one chat (`201` new, `200` existing) |
| POST 🔒 | `/conversations/group` | `name, memberIds[]` (2 or more) | Create a group; I become admin |
| GET 🔒 | `/conversations/:id` | | One chat |
| PATCH 🔒 | `/conversations/:id` | `name` | Rename a group (admin) |
| POST 🔒 | `/conversations/:id/members` | `memberIds[]` | Add people (admin) |
| DELETE 🔒 | `/conversations/:id/members/:userId` | | Remove someone (admin) or leave (your own id) |
| POST 🔒 | `/conversations/:id/read` | | Mark as read → unread 0, emits `conversation:read` |
| GET 🔒 | `/conversations/:id/messages` | `?before=<id>&limit=30` | History page: `{ messages, hasMore, nextCursor }` |
| POST 🔒 | `/conversations/:id/messages` | `text, clientId?` | Send a text message → `201` + `message:new` |
| POST 🔒 | `/conversations/:id/images` | form-data `image` (file), `text?`, `clientId?` | Send a photo → `201` + `message:new` |

---

## 14. Socket.io events reference

Connect with `io(SERVER_URL, { auth: { token } })`.

| Direction | Event | Data | Meaning |
| --- | --- | --- | --- |
| client → server | `typing:start` | `{ conversationId }` | I started typing |
| client → server | `typing:stop` | `{ conversationId }` | I stopped typing |
| server → client | `presence:init` | `{ online: [userId] }` | Which of my contacts are online right now |
| server → client | `presence:update` | `{ userId, online, lastSeen? }` | A contact came online or went offline |
| server → client | `typing` | `{ conversationId, userId, name, isTyping }` | Someone in a chat is (not) typing |
| server → client | `message:new` | `{ message, conversationId, clientId }` | A new message was saved |
| server → client | `conversation:new` | `{ conversation }` | A chat was created or I was added to a group |
| server → client | `conversation:updated` | `{ conversation }` | Group renamed, members changed |
| server → client | `conversation:removed` | `{ conversationId }` | I was removed from a group (or it was deleted) |
| server → client | `conversation:read` | `{ conversationId, userId, readAt }` | Someone read the chat (for "seen" ticks) |

If the token is missing or invalid, the connection is refused with an error starting with `UNAUTHORIZED`, and the website logs you out.

---

## 15. Troubleshooting

| Problem | Fix |
| --- | --- |
| `❌ Invalid environment settings` when the server starts | Read the line it prints, then fix that value in `server/.env`. |
| `MongooseServerSelectionError` / cannot connect | Add your current IP in Atlas **Network Access**; check the username and password in `MONGODB_URI`; special characters in the password must be URL-encoded (`@` → `%40`). |
| `bad auth : authentication failed` | Wrong database username or password. Reset it in Atlas **Database Access**. |
| `ECONNREFUSED` in `npm run test:api` or Postman | The API isn't running. Start `npm run dev` in another terminal first. |
| `EADDRINUSE: port 5000` | Another program uses port 5000. Close it, or set `PORT=5001` in `.env` and start Vite with `$env:VITE_DEV_API_PROXY="http://localhost:5001"; npm run dev`. |
| Website shows "Reconnecting…" forever | The API is down or asleep (Render free plan). Open `/api/health` on the API address and wait for it to wake up. |
| CORS error in the browser console after deploying | `CLIENT_URL` on Render must exactly match your Vercel address (https, no slash at the end). |
| Website works but nothing loads in production | `VITE_SERVER_URL` must be set in Vercel **before** building. Change it, then **Redeploy**. |
| "Too many attempts" (429) | Rate limit protection. Wait 15 minutes, or use the dev server (`NODE_ENV=development` has higher limits). |
| "Image upload failed: Cloudinary rejected the API key" | Copy `CLOUDINARY_URL` again from the Cloudinary dashboard (it must start with `cloudinary://`). |
| Images disappear after a Render restart | `CLOUDINARY_URL` is not set on Render; local files are deleted on restart. |
| Both windows show the same user | Both windows share the same login. Use an incognito window or another browser for the second user. |
| No "typing…" or live messages | Check the browser console for socket errors. Locally, both the API (`:5000`) and Vite (`:5173`) must be running. |

---

## Scripts

| Folder | Command | What it does |
| --- | --- | --- |
| server | `npm run dev` | Start the API and restart on file changes |
| server | `npm start` | Start the API (production) |
| server | `npm run test:api` | End-to-end test of REST + Socket.io (cleans up after itself) |
| server | `npm run test:api:keep` | Same test, but keeps the test data in your database |
| client | `npm run dev` | Start the website at http://localhost:5173 |
| client | `npm run build` | Build the website into `client/dist` |
| client | `npm run preview` | Preview the built website |
