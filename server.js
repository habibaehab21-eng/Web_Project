// Load email settings from .env if the file exists (built into Node, no extra package).
try { process.loadEnvFile(require('node:path').join(__dirname, '.env')); } catch { /* no .env: emails are logged only */ }
const express = require('express');
const mailer = require('./mailer');
const events = require('./events');
const { paymentFor, ORDER_METHODS, BOOKING_METHODS } = require('./payments');
const crypto = require('node:crypto');
const path = require('node:path');
const { open, hashPassword, checkPassword, code } = require('./db');

const db = open();
const app = express();
const PORT = process.env.PORT || 3000;
const DEPOSIT_PER_PERSON = 500;
const ORDER_STATUSES = ['received', 'preparing', 'on_the_way', 'delivered', 'cancelled'];
const RES_STATUSES = ['confirmed', 'completed', 'cancelled'];
const TIME_SLOTS = ['12:00 PM', '1:00 PM', '2:00 PM', '6:00 PM', '7:00 PM', '8:00 PM', '9:00 PM'];

app.set('trust proxy', 1); // hosts put a proxy in front: use the visitor's real IP (login lockout)
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- helpers ----------
const all = (sql, ...p) => db.prepare(sql).all(...p);
const get = (sql, ...p) => db.prepare(sql).get(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

// Reads a required trimmed string from the body, with a length cap.
function text(body, key, { max = 200, optional = false } = {}) {
    const v = typeof body[key] === 'string' ? body[key].trim() : '';
    if (!v && !optional) fail(400, `${key.replace(/_/g, ' ')} is required`);
    if (v.length > max) fail(400, `${key.replace(/_/g, ' ')} is too long`);
    return v || null;
}
function int(v, name, min, max) {
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) fail(400, `Invalid ${name}`);
    return n;
}
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isPhone = (p) => /^\+?[0-9 ]{8,15}$/.test(p);

// Wraps handlers so thrown errors become JSON responses.
const h = (fn) => (req, res) => {
    try {
        const out = fn(req, res);
        if (out !== undefined) res.json(out);
    } catch (e) {
        if (!(e instanceof HttpError)) console.error(e);
        res.status(e.status || 500).json({ error: e.status ? e.message : 'Server error' });
    }
};

// ---------- auth (cookie session stored in the sessions table) ----------
function currentUser(req) {
    const token = (req.headers.cookie || '').match(/(?:^|;\s*)sid=([a-f0-9]+)/)?.[1];
    if (!token) return null;
    return get(`SELECT u.id, u.name, u.email, u.phone, u.role FROM sessions s JOIN users u ON u.id = s.user_id
                WHERE s.token = ? AND s.expires_at > datetime('now')`, token) || null;
}
function startSession(res, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    run(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+7 days'))`, token, userId);
    res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 86400}${res.req.secure ? '; Secure' : ''}`);
}
const requireUser = (req) => currentUser(req) || fail(401, 'Please log in first');
const requireAdmin = (req) => {
    const u = requireUser(req);
    if (u.role !== 'admin') fail(403, 'Admins only');
    return u;
};

app.post('/api/auth/register', h((req, res) => {
    const name = text(req.body, 'name', { max: 80 });
    const email = text(req.body, 'email', { max: 120 }).toLowerCase();
    const phone = text(req.body, 'phone', { max: 20 });
    const password = String(req.body.password || '');
    if (!isEmail(email)) fail(400, 'Please enter a valid email');
    if (!isPhone(phone)) fail(400, 'Please enter a valid phone number');
    if (password.length < 6) fail(400, 'Password must be at least 6 characters');
    if (get('SELECT 1 FROM users WHERE email = ?', email)) fail(409, 'An account with this email already exists');
    const id = run('INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)', name, email, phone, hashPassword(password)).lastInsertRowid;
    startSession(res, id);
    return { user: { id, name, email, phone, role: 'customer' } };
}));

// Blocks password guessing: 5 wrong tries for the same email + IP locks it for 15 minutes.
// shortcut: kept in memory, so a server restart clears it; move to the database if the site gets real traffic.
const failedLogins = new Map();
const MAX_TRIES = 5, LOCK_MS = 15 * 60 * 1000;

app.post('/api/auth/login', h((req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const key = `${req.ip}|${email}`;
    const record = failedLogins.get(key);
    if (record && record.count >= MAX_TRIES && Date.now() < record.until) {
        fail(429, `Too many wrong tries. Try again in ${Math.ceil((record.until - Date.now()) / 60000)} minutes`);
    }
    const user = get('SELECT * FROM users WHERE email = ?', email);
    if (!user || !checkPassword(String(req.body.password || ''), user.password_hash)) {
        const count = record && Date.now() < record.until ? record.count + 1 : 1;
        failedLogins.set(key, { count, until: Date.now() + LOCK_MS });
        fail(401, count >= MAX_TRIES ? 'Too many wrong tries. Try again in 15 minutes' : 'Wrong email or password');
    }
    failedLogins.delete(key);
    startSession(res, user.id);
    return { user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role } };
}));

app.post('/api/auth/logout', h((req, res) => {
    const token = (req.headers.cookie || '').match(/(?:^|;\s*)sid=([a-f0-9]+)/)?.[1];
    if (token) run('DELETE FROM sessions WHERE token = ?', token);
    res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    return { ok: true };
}));

app.get('/api/auth/me', h((req) => ({ user: currentUser(req) })));

// ---------- public data ----------
const MENU_SQL = `SELECT m.*, c.slug AS category FROM menu_items m JOIN categories c ON c.id = m.category_id
                  ORDER BY c.sort_order, m.id`;

app.get('/api/menu', h(() => ({
    categories: all('SELECT slug, name FROM categories ORDER BY sort_order'),
    items: all(MENU_SQL),
})));

app.get('/api/branches', h(() => all('SELECT * FROM branches ORDER BY id')));
app.get('/api/areas', h(() => all('SELECT * FROM delivery_areas ORDER BY id')));

app.get('/api/stats', h(() => ({
    dishes: get('SELECT COUNT(*) n FROM menu_items').n,
    branches: get('SELECT COUNT(*) n FROM branches').n,
    guests: get(`SELECT (SELECT COALESCE(SUM(guests),0) FROM reservations WHERE status != 'cancelled')
                      + (SELECT COUNT(*) FROM orders WHERE status != 'cancelled') n`).n,
    rating: get('SELECT ROUND(AVG(rating), 1) r FROM reviews').r || 0,
})));

app.get('/api/reviews', h(() => all('SELECT id, author_name, rating, comment, created_at FROM reviews ORDER BY id DESC LIMIT 50')));

app.post('/api/reviews', h((req) => {
    const user = requireUser(req);
    const rating = int(req.body.rating, 'rating', 1, 5);
    const comment = text(req.body, 'comment', { max: 400 });
    const [first, last] = user.name.split(' ');
    const author = last ? `${first} ${last[0]}.` : first;
    const id = run('INSERT INTO reviews (user_id, author_name, rating, comment) VALUES (?, ?, ?, ?)', user.id, author, rating, comment).lastInsertRowid;
    return get('SELECT id, author_name, rating, comment, created_at FROM reviews WHERE id = ?', id);
}));

app.post('/api/messages', h((req) => {
    const name = text(req.body, 'name', { max: 80 });
    const email = text(req.body, 'email', { max: 120 });
    const message = text(req.body, 'message', { max: 1000 });
    if (!isEmail(email)) fail(400, 'Please enter a valid email');
    run('INSERT INTO messages (name, email, message) VALUES (?, ?, ?)', name, email, message);
    mailer.sendContactNotification({ name, email, message });
    return { ok: true };
}));

// ---------- reservations ----------
function seatsLeft(branchId, date, time) {
    const branch = get('SELECT capacity FROM branches WHERE id = ?', branchId) || fail(400, 'Unknown branch');
    const taken = get(`SELECT COALESCE(SUM(guests), 0) n FROM reservations
                       WHERE branch_id = ? AND res_date = ? AND res_time = ? AND status = 'confirmed'`, branchId, date, time).n;
    return Math.max(0, branch.capacity - taken);
}

app.get('/api/reservations/availability', h((req) => {
    const { branch_id, date, time } = req.query;
    return { left: seatsLeft(int(branch_id, 'branch', 1, 1e9), String(date), String(time)) };
}));

app.post('/api/reservations', h((req) => {
    const user = currentUser(req);
    const b = req.body;
    const branchId = int(b.branch_id, 'branch', 1, 1e9);
    const full_name = text(b, 'full_name', { max: 80 });
    const email = text(b, 'email', { max: 120 });
    const phone = text(b, 'phone', { max: 20 });
    const date = text(b, 'date', { max: 10 });
    const time = text(b, 'time', { max: 10 });
    const guests = int(b.guests, 'number of guests', 1, 8);
    const payment = text(b, 'payment_method', { max: 10 });
    const requests = text(b, 'special_requests', { max: 500, optional: true });
    if (!isEmail(email)) fail(400, 'Please enter a valid email');
    if (!isPhone(phone)) fail(400, 'Please enter a valid phone number');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < new Date().toISOString().slice(0, 10)) fail(400, 'Please choose a valid future date');
    if (!TIME_SLOTS.includes(time)) fail(400, 'Please choose a valid time');
    const pay = paymentFor(payment, BOOKING_METHODS) || fail(400, 'Invalid payment method');
    const left = seatsLeft(branchId, date, time);
    if (guests > left) fail(409, left ? `Only ${left} seats left at this time` : 'This time slot is fully booked, please pick another');

    // Card details never reach the server; only the method and Fawry reference are kept.
    const paymentRef = pay.reference(b.payment_ref);
    const resCode = code('RSV');
    run(`INSERT INTO reservations (code, user_id, branch_id, full_name, email, phone, res_date, res_time, guests, deposit, payment_method, payment_ref, special_requests)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        resCode, user?.id ?? null, branchId, full_name, email, phone, date, time, guests, guests * DEPOSIT_PER_PERSON, payment, paymentRef, requests);
    const saved = get(`SELECT r.*, b.name AS branch FROM reservations r JOIN branches b ON b.id = r.branch_id WHERE r.code = ?`, resCode);
    events.emit('reservation:created', saved);
    return { ...saved, email_sent: mailer.enabled };
}));

// ---------- orders ----------
const orderWithItems = (order) => order && { ...order, items: all('SELECT item_name, unit_price, quantity FROM order_items WHERE order_id = ?', order.id) };
const ORDER_SQL = `SELECT o.*, a.name AS area FROM orders o JOIN delivery_areas a ON a.id = o.area_id`;

app.post('/api/orders', h((req) => {
    const user = currentUser(req);
    const b = req.body;
    const name = text(b, 'customer_name', { max: 80 });
    const phone = text(b, 'phone', { max: 20 });
    const building = text(b, 'building', { max: 40 });
    const apartment = text(b, 'apartment', { max: 60 });
    const payment = text(b, 'payment_method', { max: 10 });
    if (!isPhone(phone)) fail(400, 'Please enter a valid phone number');
    paymentFor(payment, ORDER_METHODS) || fail(400, 'Invalid payment method');
    const area = get('SELECT * FROM delivery_areas WHERE id = ?', int(b.area_id, 'area', 1, 1e9)) || fail(400, 'Unknown area');
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) fail(400, 'Your cart is empty');

    // Prices always come from the database, never from the browser.
    const lines = b.items.map((it) => {
        const item = get('SELECT * FROM menu_items WHERE id = ?', int(it.id, 'item', 1, 1e9)) || fail(400, 'A dish in your cart no longer exists');
        if (!item.is_available) fail(409, `${item.name} is sold out right now`);
        return { item, qty: int(it.qty, 'quantity', 1, 20) };
    });
    const subtotal = lines.reduce((s, l) => s + l.item.price * l.qty, 0);
    const tracking = code('ORD');

    db.exec('BEGIN');
    try {
        const id = run(`INSERT INTO orders (tracking_code, user_id, customer_name, phone, area_id, building, apartment, payment_method, subtotal, delivery_fee, total)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            tracking, user?.id ?? null, name, phone, area.id, building, apartment, payment, subtotal, area.fee, subtotal + area.fee).lastInsertRowid;
        for (const l of lines) run('INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, quantity) VALUES (?, ?, ?, ?, ?)', id, l.item.id, l.item.name, l.item.price, l.qty);
        db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    const order = orderWithItems(get(`${ORDER_SQL} WHERE o.tracking_code = ?`, tracking));
    events.emit('order:created', order);
    return order;
}));

app.get('/api/orders/track/:code', h((req) =>
    orderWithItems(get(`${ORDER_SQL} WHERE o.tracking_code = ?`, req.params.code)) || fail(404, 'Order not found')));

// ---------- my account ----------
app.get('/api/my/orders', h((req) => {
    const u = requireUser(req);
    return all(`${ORDER_SQL} WHERE o.user_id = ? ORDER BY o.id DESC`, u.id).map(orderWithItems);
}));

app.get('/api/my/reservations', h((req) => {
    const u = requireUser(req);
    return all(`SELECT r.*, b.name AS branch FROM reservations r JOIN branches b ON b.id = r.branch_id WHERE r.user_id = ? ORDER BY r.res_date DESC`, u.id);
}));

app.patch('/api/my/reservations/:id/cancel', h((req) => {
    const u = requireUser(req);
    const r = run(`UPDATE reservations SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status = 'confirmed'`, req.params.id, u.id);
    if (!r.changes) fail(404, 'Reservation not found or already closed');
    events.emit('reservation:status', { id: Number(req.params.id), status: 'cancelled' });
    return { ok: true };
}));

// ---------- admin ----------
app.get('/api/admin/summary', h((req) => {
    requireAdmin(req);
    return {
        ordersToday: get(`SELECT COUNT(*) n FROM orders WHERE date(created_at) = date('now')`).n,
        revenue: get(`SELECT COALESCE(SUM(total), 0) n FROM orders WHERE status != 'cancelled'`).n,
        activeOrders: get(`SELECT COUNT(*) n FROM orders WHERE status IN ('received','preparing','on_the_way')`).n,
        upcomingReservations: get(`SELECT COUNT(*) n FROM reservations WHERE status = 'confirmed' AND res_date >= date('now')`).n,
        customers: get(`SELECT COUNT(*) n FROM users WHERE role = 'customer'`).n,
        unreadMessages: get('SELECT COUNT(*) n FROM messages WHERE is_read = 0').n,
        topDishes: all(`SELECT item_name, SUM(quantity) qty FROM order_items oi JOIN orders o ON o.id = oi.order_id
                        WHERE o.status != 'cancelled' GROUP BY item_name ORDER BY qty DESC LIMIT 5`),
    };
}));

app.get('/api/admin/orders', h((req) => { requireAdmin(req); return all(`${ORDER_SQL} ORDER BY o.id DESC`).map(orderWithItems); }));

app.patch('/api/admin/orders/:id', h((req) => {
    requireAdmin(req);
    if (!ORDER_STATUSES.includes(req.body.status)) fail(400, 'Invalid status');
    if (!run('UPDATE orders SET status = ? WHERE id = ?', req.body.status, req.params.id).changes) fail(404, 'Order not found');
    events.emit('order:status', { id: Number(req.params.id), status: req.body.status });
    return { ok: true };
}));

app.get('/api/admin/reservations', h((req) => {
    requireAdmin(req);
    return all(`SELECT r.*, b.name AS branch FROM reservations r JOIN branches b ON b.id = r.branch_id ORDER BY r.res_date DESC, r.id DESC`);
}));

app.patch('/api/admin/reservations/:id', h((req) => {
    requireAdmin(req);
    if (!RES_STATUSES.includes(req.body.status)) fail(400, 'Invalid status');
    if (!run('UPDATE reservations SET status = ? WHERE id = ?', req.body.status, req.params.id).changes) fail(404, 'Reservation not found');
    events.emit('reservation:status', { id: Number(req.params.id), status: req.body.status });
    return { ok: true };
}));

function menuFields(b) {
    const cat = get('SELECT id FROM categories WHERE slug = ?', String(b.category)) || fail(400, 'Unknown category');
    const image = text(b, 'image_url', { max: 500 });
    if (!/^https?:\/\//.test(image)) fail(400, 'Image must be a http(s) link');
    return [cat.id, text(b, 'name', { max: 80 }), text(b, 'description', { max: 400 }), int(b.price, 'price', 1, 100000),
        image, text(b, 'sides', { max: 200, optional: true }), b.is_featured ? 1 : 0, b.is_available === false ? 0 : 1];
}

app.post('/api/admin/menu', h((req) => {
    requireAdmin(req);
    try {
        const id = run(`INSERT INTO menu_items (category_id, name, description, price, image_url, sides, is_featured, is_available) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, ...menuFields(req.body)).lastInsertRowid;
        return get(`SELECT m.*, c.slug AS category FROM menu_items m JOIN categories c ON c.id = m.category_id WHERE m.id = ?`, id);
    } catch (e) { if (String(e.message).includes('UNIQUE')) fail(409, 'A dish with this name already exists'); throw e; }
}));

app.put('/api/admin/menu/:id', h((req) => {
    requireAdmin(req);
    try {
        const r = run(`UPDATE menu_items SET category_id = ?, name = ?, description = ?, price = ?, image_url = ?, sides = ?, is_featured = ?, is_available = ? WHERE id = ?`, ...menuFields(req.body), req.params.id);
        if (!r.changes) fail(404, 'Dish not found');
    } catch (e) { if (String(e.message).includes('UNIQUE')) fail(409, 'A dish with this name already exists'); throw e; }
    return { ok: true };
}));

app.delete('/api/admin/menu/:id', h((req) => {
    requireAdmin(req);
    if (!run('DELETE FROM menu_items WHERE id = ?', req.params.id).changes) fail(404, 'Dish not found');
    return { ok: true };
}));

app.get('/api/admin/messages', h((req) => { requireAdmin(req); return all('SELECT * FROM messages ORDER BY id DESC'); }));
app.patch('/api/admin/messages/:id/read', h((req) => { requireAdmin(req); run('UPDATE messages SET is_read = 1 WHERE id = ?', req.params.id); return { ok: true }; }));
app.delete('/api/admin/reviews/:id', h((req) => { requireAdmin(req); run('DELETE FROM reviews WHERE id = ?', req.params.id); return { ok: true }; }));

// Money received in a date range: orders and reservation deposits that were not cancelled.
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
app.get('/api/admin/transactions', h((req) => {
    requireAdmin(req);
    const today = new Date().toISOString().slice(0, 10);
    const from = isDay(req.query.from) ? req.query.from : today;
    const to = isDay(req.query.to) ? req.query.to : today;
    if (from > to) fail(400, 'Start date must be before end date');
    const rows = all(`SELECT created_at, 'Order' AS type, tracking_code AS ref, customer_name AS customer, payment_method AS method, total AS amount
                        FROM orders WHERE status != 'cancelled' AND date(created_at) BETWEEN ? AND ?
                      UNION ALL
                      SELECT created_at, 'Reservation deposit', code, full_name, payment_method, deposit
                        FROM reservations WHERE status != 'cancelled' AND date(created_at) BETWEEN ? AND ?
                      ORDER BY created_at`, from, to, from, to);
    return { from, to, rows, total: rows.reduce((s, r) => s + r.amount, 0) };
}));

app.get('/api/admin/users', h((req) => {
    requireAdmin(req);
    return all(`SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at,
                       (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders,
                       (SELECT COUNT(*) FROM reservations r WHERE r.user_id = u.id) AS reservations
                FROM users u ORDER BY u.id DESC`);
}));

// Whole-database download for the admin (open it with DB Browser for SQLite). Login sessions are left out of the copy.
app.get('/api/admin/backup', h((req, res) => {
    requireAdmin(req);
    const { DatabaseSync } = require('node:sqlite');
    const file = path.join(require('node:os').tmpdir(), `savora-${crypto.randomBytes(6).toString('hex')}.db`);
    db.exec(`VACUUM INTO '${file}'`);
    const copy = new DatabaseSync(file);
    copy.exec('DELETE FROM sessions; VACUUM');
    copy.close();
    res.download(file, `savora-${new Date().toISOString().slice(0, 10)}.db`, () => require('node:fs').rmSync(file, { force: true }));
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.listen(PORT, () => {
    console.log(`Savora is running at http://localhost:${PORT}`);
    console.log(mailer.enabled ? 'Emails: ON' : 'Emails: OFF (add your settings to .env to send real emails)');
});
