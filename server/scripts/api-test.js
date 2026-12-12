/**
 * End-to-end test of the REST API AND the Socket.io events, module by module.
 * It acts like three real users with real sockets, talking to your running API.
 *
 *   1. npm run dev         (terminal 1 – keep it running)
 *   2. npm run test:api    (terminal 2)
 *
 * It creates real users, chats and messages in your database, checks everything,
 * and deletes them at the end. To KEEP the test data and look at it in Atlas:
 *   npm run test:api:keep
 *
 * Another address:  API_URL=https://your-api.onrender.com npm run test:api
 */
import { io as connectSocket } from 'socket.io-client';

const API = (process.env.API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
const KEEP = process.argv.includes('--keep') || process.env.KEEP_TEST_DATA === 'true';

let passed = 0;
let failed = 0;
const check = (name, condition, details = '') => {
  if (condition) {
    passed += 1;
    console.log(`  ✅ ${name}`);
  } else {
    failed += 1;
    console.log(`  ❌ ${name} ${details}`);
  }
};

async function call(method, path, { token, body, form } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, data, headers: res.headers };
}

/** Connects a socket with a login token and records every event it receives */
function openSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = connectSocket(API, { auth: { token }, transports: ['websocket'], reconnection: false, timeout: 8000 });
    socket.received = [];
    socket.onAny((event, payload) => socket.received.push({ event, payload }));
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

/** Waits until a socket receives an event that matches */
function waitFor(socket, event, match = () => true, timeoutMs = 4000) {
  const found = socket.received.find((r) => r.event === event && match(r.payload));
  if (found) return Promise.resolve(found.payload);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve(null);
    }, timeoutMs);
    function handler(payload) {
      if (!match(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }
    socket.on(event, handler);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A real (tiny) PNG image
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const stamp = Date.now();
const PASSWORD = 'Password123';
const people = {
  asha: { name: 'Asha Test', email: `asha.${stamp}@example.com`, password: PASSWORD },
  ravi: { name: 'Ravi Test', email: `ravi.${stamp}@example.com`, password: PASSWORD },
  meera: { name: 'Meera Test', email: `meera.${stamp}@example.com`, password: PASSWORD },
};
const sockets = [];
const tokens = {};

async function run() {
  console.log(`\nTesting ${API}\n`);
  const health = await call('GET', '/api/health');
  check('API is up and MongoDB is connected', health.status === 200 && health.data.database === 'connected', JSON.stringify(health.data));

  /* ------------------------------------------------------------------ */
  console.log('\nModule 1 – Auth & data models');
  const bad = await call('POST', '/api/auth/register', { body: { name: 'A', email: 'nope', password: '123' } });
  check('Invalid sign-up returns field errors (400)', bad.status === 400 && bad.data.errors?.length >= 3);
  for (const [key, person] of Object.entries(people)) {
    const r = await call('POST', '/api/auth/register', { body: person });
    tokens[key] = r.data.token;
    person.id = r.data.user?._id;
  }
  check('Three users register', Object.values(tokens).every(Boolean) && people.asha.id);
  check('Same email cannot register twice (409)', (await call('POST', '/api/auth/register', { body: people.asha })).status === 409);
  check('Wrong password is rejected (401)', (await call('POST', '/api/auth/login', { body: { email: people.asha.email, password: 'Wrong12345' } })).status === 401);
  const login = await call('POST', '/api/auth/login', { body: { email: people.ravi.email, password: PASSWORD } });
  check('Login returns a token and no password', login.status === 200 && login.data.token && !login.data.user.password);
  const me = await call('GET', '/api/auth/me', { token: tokens.asha });
  check('Protected route works with the token', me.status === 200 && me.data.user.email === people.asha.email);
  check('Protected route without token is blocked (401)', (await call('GET', '/api/auth/me')).status === 401);
  check('A fake token is rejected (401)', (await call('GET', '/api/auth/me', { token: 'abc.def.ghi' })).status === 401);

  /* ------------------------------------------------------------------ */
  console.log('\nModule 2 – Conversations & REST messaging');
  const search = await call('GET', `/api/users?q=${encodeURIComponent('ravi.' + stamp)}`, { token: tokens.asha });
  check('Search finds another user by email', search.data.users?.length === 1 && search.data.users[0]._id === people.ravi.id);
  const searchSelf = await call('GET', `/api/users?q=${encodeURIComponent('asha.' + stamp)}`, { token: tokens.asha });
  check('Search never returns yourself', searchSelf.data.users?.length === 0);

  // Sockets connect before the chat starts, so we can watch live events
  const [aSock, rSock, mSock] = await Promise.all([openSocket(tokens.asha), openSocket(tokens.ravi), openSocket(tokens.meera)]);
  sockets.push(aSock, rSock, mSock);

  const direct = await call('POST', '/api/conversations/direct', { token: tokens.asha, body: { userId: people.ravi.id } });
  check('Start a one-to-one chat (201)', direct.status === 201 && direct.data.conversation.members.length === 2);
  const convId = direct.data.conversation._id;
  const again = await call('POST', '/api/conversations/direct', { token: tokens.ravi, body: { userId: people.asha.id } });
  check('Find or create: the other person gets the SAME chat (200)', again.status === 200 && again.data.conversation._id === convId);
  const race = await Promise.all([1, 2, 3].map(() => call('POST', '/api/conversations/direct', { token: tokens.meera, body: { userId: people.ravi.id } })));
  check('3 "start chat" clicks at the same moment → still one chat', new Set(race.map((r) => r.data.conversation?._id)).size === 1);
  check('Cannot start a chat with yourself (400)', (await call('POST', '/api/conversations/direct', { token: tokens.asha, body: { userId: people.asha.id } })).status === 400);
  check('Ravi was told about the new chat live (conversation:new)', Boolean(await waitFor(rSock, 'conversation:new', (p) => p.conversation._id === convId)));

  for (let i = 1; i <= 5; i++) await call('POST', `/api/conversations/${convId}/messages`, { token: tokens.asha, body: { text: `Hello ${i}` } });
  const history = await call('GET', `/api/conversations/${convId}/messages`, { token: tokens.ravi });
  check('Send five messages, then the history loads them in order', history.status === 200 && history.data.messages.map((m) => m.text).join() === 'Hello 1,Hello 2,Hello 3,Hello 4,Hello 5');
  check('Empty message is rejected (400)', (await call('POST', `/api/conversations/${convId}/messages`, { token: tokens.asha, body: { text: '   ' } })).status === 400);
  check('Too-long message is rejected (400)', (await call('POST', `/api/conversations/${convId}/messages`, { token: tokens.asha, body: { text: 'x'.repeat(2001) } })).status === 400);
  check('An outsider cannot read the chat (404)', (await call('GET', `/api/conversations/${convId}/messages`, { token: tokens.meera })).status === 404);
  check('An outsider cannot send to the chat (404)', (await call('POST', `/api/conversations/${convId}/messages`, { token: tokens.meera, body: { text: 'hi' } })).status === 404);

  // Pagination: 35 more messages → first page 30, second page the rest
  for (let i = 1; i <= 35; i++) await call('POST', `/api/conversations/${convId}/messages`, { token: tokens.ravi, body: { text: `Page test ${i}` } });
  const page1 = await call('GET', `/api/conversations/${convId}/messages?limit=30`, { token: tokens.asha });
  const page2 = await call('GET', `/api/conversations/${convId}/messages?limit=30&before=${page1.data.nextCursor}`, { token: tokens.asha });
  check('Pagination: newest 30 first, with hasMore', page1.data.messages?.length === 30 && page1.data.hasMore && page1.data.messages.at(-1).text === 'Page test 35');
  check('Pagination: older page continues without gaps', page2.data.messages?.length === 10 && !page2.data.hasMore && page2.data.messages[0].text === 'Hello 1' && page2.data.messages.at(-1).text === 'Page test 5');

  /* ------------------------------------------------------------------ */
  console.log('\nModule 3 – Live messaging with Socket.io');
  let rejected = false;
  try {
    await openSocket('not-a-real-token');
  } catch {
    rejected = true;
  }
  check('A socket with a bad token is refused', rejected);

  const livePromise = waitFor(rSock, 'message:new', (p) => p.message.text === 'Live hello!');
  const outsiderPromise = waitFor(mSock, 'message:new', (p) => p.message.text === 'Live hello!', 1200);
  const started = Date.now();
  await call('POST', `/api/conversations/${convId}/messages`, { token: tokens.asha, body: { text: 'Live hello!', clientId: 'tmp-1' } });
  const live = await livePromise;
  check(`Ravi receives the message instantly (${Date.now() - started} ms), saved first (has _id)`, live?.message?._id && live.conversationId === convId);
  check('The sender gets the clientId back (to replace their draft)', (await waitFor(aSock, 'message:new', (p) => p.clientId === 'tmp-1')) !== null);
  check('Someone outside the room does NOT receive it', (await outsiderPromise) === null);

  /* ------------------------------------------------------------------ */
  console.log('\nModule 4 – Presence, typing & unread counts');
  const initPayload = rSock.received.find((r) => r.event === 'presence:init')?.payload;
  check('presence:init tells who is online among your contacts', Array.isArray(initPayload?.online));
  const list = await call('GET', '/api/conversations', { token: tokens.ravi });
  const asOnline = list.data.conversations.find((c) => c._id === convId)?.members.find((m) => m._id === people.asha.id)?.online;
  check('Conversation list shows Asha as online', asOnline === true);

  const typingPromise = waitFor(rSock, 'typing', (p) => p.conversationId === convId && p.isTyping && p.userId === people.asha.id);
  aSock.emit('typing:start', { conversationId: convId });
  check('Ravi sees "Asha is typing…"', (await typingPromise)?.name === people.asha.name);
  const stopPromise = waitFor(rSock, 'typing', (p) => p.conversationId === convId && !p.isTyping);
  aSock.emit('typing:stop', { conversationId: convId });
  check('Typing stops', Boolean(await stopPromise));
  const sneaky = waitFor(rSock, 'typing', (p) => p.userId === people.meera.id, 1000);
  mSock.emit('typing:start', { conversationId: convId });
  check('Non-members cannot send typing events into a chat', (await sneaky) === null);

  const unreadRavi = (await call('GET', '/api/conversations', { token: tokens.ravi })).data.conversations.find((c) => c._id === convId)?.unreadCount;
  const unreadAsha = (await call('GET', '/api/conversations', { token: tokens.asha })).data.conversations.find((c) => c._id === convId)?.unreadCount;
  // Ravi replied 35 times (sending marks the chat as read for him), then Asha sent 1 live message
  check('Unread count for Ravi = 1 (Asha\'s message after his last reply)', unreadRavi === 1, `(got ${unreadRavi})`);
  check('Unread count for Asha = 0 (sending a message marks the chat as read)', unreadAsha === 0, `(got ${unreadAsha})`);
  for (let i = 1; i <= 3; i++) await call('POST', `/api/conversations/${convId}/messages`, { token: tokens.asha, body: { text: `Unread ${i}` } });
  const unreadNow = (await call('GET', '/api/conversations', { token: tokens.ravi })).data.conversations.find((c) => c._id === convId)?.unreadCount;
  check('3 more messages from Asha → Ravi has 4 unread', unreadNow === 4, `(got ${unreadNow})`);
  const readPromise = waitFor(aSock, 'conversation:read', (p) => p.userId === people.ravi.id);
  const read = await call('POST', `/api/conversations/${convId}/read`, { token: tokens.ravi });
  check('Opening the chat clears the unread badge', read.status === 200 && read.data.unreadCount === 0);
  check('Asha is told Ravi has read it ("Seen") live', Boolean(await readPromise));
  const afterRead = (await call('GET', '/api/conversations', { token: tokens.ravi })).data.conversations.find((c) => c._id === convId);
  check('Unread stays 0 after reload', afterRead?.unreadCount === 0);

  const offlinePromise = waitFor(aSock, 'presence:update', (p) => p.userId === people.ravi.id && p.online === false, 8000);
  rSock.disconnect();
  const offline = await offlinePromise;
  check('When Ravi closes the app, Asha sees him go offline (with last seen)', offline?.online === false && offline.lastSeen);
  const onlinePromise = waitFor(aSock, 'presence:update', (p) => p.userId === people.ravi.id && p.online === true);
  const rSock2 = await openSocket(tokens.ravi);
  sockets.push(rSock2);
  check('When he comes back, Asha sees him online', Boolean(await onlinePromise));

  /* ------------------------------------------------------------------ */
  console.log('\nModule 5 – Groups & images');
  const tooSmall = await call('POST', '/api/conversations/group', { token: tokens.asha, body: { name: 'Tiny', memberIds: [people.ravi.id] } });
  check('A group needs at least 3 members (400)', tooSmall.status === 400);
  const groupNew = waitFor(mSock, 'conversation:new', (p) => p.conversation.isGroup);
  const group = await call('POST', '/api/conversations/group', { token: tokens.asha, body: { name: 'Weekend Trip', memberIds: [people.ravi.id, people.meera.id] } });
  check('Create a group of three users', group.status === 201 && group.data.conversation.members.length === 3 && group.data.conversation.isGroup);
  const groupId = group.data.conversation._id;
  check('The creator is the group admin', group.data.conversation.admins.includes(people.asha.id));
  check('Members are told about the new group live', Boolean(await groupNew));

  const groupMsg = waitFor(rSock2, 'message:new', (p) => p.message.text === 'Hi from Meera');
  const groupMsg2 = waitFor(aSock, 'message:new', (p) => p.message.text === 'Hi from Meera');
  await call('POST', `/api/conversations/${groupId}/messages`, { token: tokens.meera, body: { text: 'Hi from Meera' } });
  check('Any member can send; everyone in the group receives it', Boolean(await groupMsg) && Boolean(await groupMsg2));

  check('Non-admins cannot rename the group (403)', (await call('PATCH', `/api/conversations/${groupId}`, { token: tokens.ravi, body: { name: 'Hacked' } })).status === 403);
  const renamed = await call('PATCH', `/api/conversations/${groupId}`, { token: tokens.asha, body: { name: 'Goa Trip' } });
  check('The admin renames the group', renamed.status === 200 && renamed.data.conversation.name === 'Goa Trip');
  check('Non-admins cannot remove members (403)', (await call('DELETE', `/api/conversations/${groupId}/members/${people.asha.id}`, { token: tokens.ravi })).status === 403);
  const removed = waitFor(mSock, 'conversation:removed', (p) => p.conversationId === groupId);
  check('The admin removes a member', (await call('DELETE', `/api/conversations/${groupId}/members/${people.meera.id}`, { token: tokens.asha })).status === 200);
  check('The removed member is told live', Boolean(await removed));
  check('A removed member cannot read the group any more (404)', (await call('GET', `/api/conversations/${groupId}/messages`, { token: tokens.meera })).status === 404);
  check('Non-admins cannot add members (403)', (await call('POST', `/api/conversations/${groupId}/members`, { token: tokens.ravi, body: { memberIds: [people.meera.id] } })).status === 403);
  const added = await call('POST', `/api/conversations/${groupId}/members`, { token: tokens.asha, body: { memberIds: [people.meera.id] } });
  check('The admin adds a member back', added.status === 200 && added.data.conversation.members.length === 3);
  const systemMsgs = (await call('GET', `/api/conversations/${groupId}/messages`, { token: tokens.meera })).data.messages?.filter((m) => m.type === 'system').map((m) => m.text);
  check('Group events are shown as system messages', systemMsgs?.length >= 4 && systemMsgs.some((t) => t.includes('created the group')) && systemMsgs.some((t) => t.includes('added')));

  const form = new FormData();
  form.append('image', new Blob([PNG], { type: 'image/png' }), 'photo.png');
  form.append('text', 'Look at this!');
  const imgLive = waitFor(mSock, 'message:new', (p) => p.message.type === 'image');
  const image = await call('POST', `/api/conversations/${groupId}/images`, { token: tokens.ravi, form });
  check('Send an image with a caption (Multer + Cloudinary)', image.status === 201 && image.data.message.image?.url && image.data.message.text === 'Look at this!', JSON.stringify(image.data).slice(0, 200));
  check('The image arrives live in the group', Boolean(await imgLive));
  const imgUrl = image.data.message?.image?.url ?? '';
  check('The image can be downloaded', (await fetch(imgUrl.startsWith('http') ? imgUrl : `${API}${imgUrl}`)).status === 200);
  check('Image size is stored (for smooth loading)', image.data.message?.image?.width === 1 && image.data.message.image.height === 1);
  const fakeForm = new FormData();
  fakeForm.append('image', new Blob(['not an image'], { type: 'image/png' }), 'fake.png');
  check('A fake image file is rejected (400)', (await call('POST', `/api/conversations/${groupId}/images`, { token: tokens.ravi, form: fakeForm })).status === 400);
  check('Sending without a file is rejected (400)', (await call('POST', `/api/conversations/${groupId}/images`, { token: tokens.ravi, form: new FormData() })).status === 400);

  const leave = await call('DELETE', `/api/conversations/${groupId}/members/${people.asha.id}`, { token: tokens.asha });
  const afterLeave = await call('GET', `/api/conversations/${groupId}`, { token: tokens.ravi });
  check('When the only admin leaves, another member becomes admin', leave.status === 200 && afterLeave.data.conversation.admins.length === 1 && !afterLeave.data.conversation.admins.includes(people.asha.id));

  /* ------------------------------------------------------------------ */
  console.log('\nSecurity');
  check('Security headers are set (Helmet)', health.headers.get('x-content-type-options') === 'nosniff');
  check('Rate-limit headers are sent', Boolean(me.headers.get('ratelimit')));
  check('Unknown websites are blocked by CORS (403)', (await fetch(`${API}/api/health`, { headers: { Origin: 'https://evil.example.com' } })).status === 403);
  check('Invalid id returns 400', (await call('GET', '/api/conversations/123/messages', { token: tokens.asha })).status === 400);
  check('Unknown route returns 404', (await call('GET', '/api/nope')).status === 404);
}

run()
  .catch((error) => {
    failed += 1;
    console.error(`\n❌ Test crashed. Is the API running at ${API}? (start it with "npm run dev" in another terminal)\n`, error.message);
  })
  .finally(async () => {
    sockets.forEach((s) => s.disconnect());
    if (KEEP) {
      console.log('\n  📦 Test data was KEPT in your database (--keep). Log in on the website with:');
      for (const p of Object.values(people)) console.log(`       ${p.name.padEnd(11)} ${p.email}   password: ${p.password}`);
      console.log('     Collections to look at in Atlas: users, conversations, messages');
      console.log('     To remove it later: log in as each user → Profile → Delete account.\n');
    } else {
      for (const key of Object.keys(people)) {
        if (tokens[key]) await call('DELETE', '/api/users/me', { token: tokens[key], body: { password: PASSWORD } }).catch(() => undefined);
      }
      console.log('\n  🧹 Removed the test users, chats and messages\n');
    }
    console.log(`${failed === 0 ? '🎉' : '⚠️ '} ${passed} passed, ${failed} failed\n`);
    process.exit(failed === 0 ? 0 : 1);
  });
