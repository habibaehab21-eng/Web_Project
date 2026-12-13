// Opens database/savora.db, creates the tables and fills them with sample data the first time.
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// On a host, DB_PATH can point at a persistent disk (e.g. /data/savora.db); a missing file is created with sample data.
const DB_FILE = process.env.DB_PATH || path.join(__dirname, 'database', 'savora.db');

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
    return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

function checkPassword(password, stored) {
    const [salt, hash] = stored.split(':');
    const test = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

const code = (prefix) => `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

function seed(db) {
    const insert = (table, row) => {
        const cols = Object.keys(row);
        return db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
            .run(...Object.values(row)).lastInsertRowid;
    };

    // Users (test accounts are listed in README.md)
    const admin = insert('users', { name: 'Savora Admin', email: 'admin@savora.com', phone: '01000000000', password_hash: hashPassword('admin123'), role: 'admin' });
    const sara = insert('users', { name: 'Sarah Mohamed', email: 'sarah@test.com', phone: '01011112222', password_hash: hashPassword('sarah123') });
    const ahmed = insert('users', { name: 'Ahmed Khaled', email: 'ahmed@test.com', phone: '01033334444', password_hash: hashPassword('ahmed123') });

    // Menu
    const cats = [['appetizers', 'Appetizers'], ['main', 'Main Courses'], ['italian', 'Italian Corner'], ['desserts', 'Desserts'], ['drinks', 'Drinks']];
    const catId = {};
    cats.forEach(([slug, name], i) => { catId[slug] = insert('categories', { slug, name, sort_order: i }); });
    const menu = JSON.parse(fs.readFileSync(path.join(__dirname, 'database', 'seed-menu.json'), 'utf8'));
    const itemId = {};
    for (const m of menu) {
        itemId[m.name] = insert('menu_items', { category_id: catId[m.category], name: m.name, description: m.description, price: m.price, image_url: m.image, sides: m.sides, is_featured: m.featured ? 1 : 0 });
    }

    // Branches
    const branches = [
        { slug: 'downtown', name: 'Downtown Cairo', address: '123 Tahrir St, Downtown', phone: '+20 101 116 6459', image_url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=500&h=300&fit=crop', badge: 'Main Branch', weekday_hours: '10:00 AM - 12:00 AM', weekend_hours: '11:00 AM - 1:00 AM', map_query: 'Downtown Cairo' },
        { slug: 'heliopolis', name: 'Heliopolis', address: '456 El-Merghany St, Heliopolis', phone: '+20 101 116 6459', image_url: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?w=500&h=300&fit=crop', badge: null, weekday_hours: '11:00 AM - 11:00 PM', weekend_hours: '12:00 PM - 12:00 AM', map_query: 'Heliopolis Cairo' },
        { slug: 'newcairo', name: 'New Cairo', address: '789 90th St, 5th Settlement', phone: '+20 101 116 6459', image_url: 'https://images.unsplash.com/photo-1537047902294-62a40c20a6ae?w=500&h=300&fit=crop', badge: null, weekday_hours: '12:00 PM - 11:00 PM', weekend_hours: '1:00 PM - 12:00 AM', map_query: 'New Cairo 5th Settlement' },
    ];
    const branchId = branches.map(b => insert('branches', b));

    const areas = [['Downtown', 30], ['Heliopolis', 40], ['New Cairo', 50], ['Maadi', 45], ['Zamalek', 35]];
    const areaId = areas.map(([name, fee]) => insert('delivery_areas', { name, fee }));

    // Sample orders
    const sampleOrders = [
        { user: sara, name: 'Sarah Mohamed', phone: '01011112222', area: 1, items: [['Truffle Pizza', 1], ['Classic Tiramisu', 2]], pay: 'visa', status: 'delivered', ago: '-3 days' },
        { user: ahmed, name: 'Ahmed Khaled', phone: '01033334444', area: 2, items: [['Ribeye Steak', 1], ['Fresh Mojito', 2]], pay: 'cash', status: 'on_the_way', ago: '-40 minutes' },
        { user: null, name: 'Nour Hassan', phone: '01255556666', area: 0, items: [['Margherita Pizza', 2], ['Fresh Lemonade', 2]], pay: 'apple', status: 'preparing', ago: '-15 minutes' },
        { user: sara, name: 'Sarah Mohamed', phone: '01011112222', area: 4, items: [['Classic Caesar Salad', 1], ['Grilled Salmon Fillet', 1]], pay: 'cash', status: 'received', ago: '-2 minutes' },
    ];
    for (const o of sampleOrders) {
        const lines = o.items.map(([n, q]) => ({ id: itemId[n], name: n, price: menu.find(m => m.name === n).price, q }));
        const subtotal = lines.reduce((s, l) => s + l.price * l.q, 0);
        const fee = areas[o.area][1];
        const id = insert('orders', { tracking_code: code('ORD'), user_id: o.user, customer_name: o.name, phone: o.phone, area_id: areaId[o.area], building: '12', apartment: 'Apt 4, Floor 2', payment_method: o.pay, subtotal, delivery_fee: fee, total: subtotal + fee, status: o.status });
        db.prepare(`UPDATE orders SET created_at = datetime('now', ?) WHERE id = ?`).run(o.ago, id);
        for (const l of lines) insert('order_items', { order_id: id, menu_item_id: l.id, item_name: l.name, unit_price: l.price, quantity: l.q });
    }

    // Sample reservations
    const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    const sampleRes = [
        { user_id: sara, branch_id: branchId[0], full_name: 'Sarah Mohamed', email: 'sarah@test.com', phone: '01011112222', res_date: day(2), res_time: '8:00 PM', guests: 4, payment_method: 'visa', special_requests: 'Birthday celebration' },
        { user_id: ahmed, branch_id: branchId[1], full_name: 'Ahmed Khaled', email: 'ahmed@test.com', phone: '01033334444', res_date: day(5), res_time: '7:00 PM', guests: 2, payment_method: 'fawry', payment_ref: 'FW-4821-7730', special_requests: null },
        { user_id: null, branch_id: branchId[2], full_name: 'Omar Fathy', email: 'omar@example.com', phone: '01199990000', res_date: day(-4), res_time: '1:00 PM', guests: 6, payment_method: 'visa', special_requests: 'Window table please', status: 'completed' },
    ];
    for (const r of sampleRes) insert('reservations', { code: code('RSV'), deposit: r.guests * 500, ...r });

    // Reviews (the original homepage testimonials)
    [[sara, 'Sarah M.', 5, "The best dining experience I've ever had. The truffle pizza is absolutely divine!"],
     [ahmed, 'Ahmed K.', 5, 'Amazing atmosphere, incredible food, and the staff is so friendly. Will definitely come back!'],
     [null, 'Nour H.', 5, "The tiramisu alone is worth the visit. Savora has become our family's favorite spot."],
     [null, 'Omar F.', 4, 'Great steak and lovely service at the New Cairo branch. Desserts are a must!'],
    ].forEach(([user_id, author_name, rating, comment]) => insert('reviews', { user_id, author_name, rating, comment }));

    insert('messages', { name: 'Mona Ali', email: 'mona@example.com', message: 'Do you cater for private events of around 30 people?' });
    console.log(`Database created with sample data (admin id ${admin}).`);
}

function open({ reset = false } = {}) {
    if (reset && fs.existsSync(DB_FILE)) fs.rmSync(DB_FILE);
    const isNew = !fs.existsSync(DB_FILE);
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    const db = new DatabaseSync(DB_FILE);
    db.exec(fs.readFileSync(path.join(__dirname, 'database', 'schema.sql'), 'utf8'));
    if (isNew) {
        db.exec('BEGIN');
        try { seed(db); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    }
    // A public host sets ADMIN_PASSWORD so the README password (admin123) can't open its dashboard.
    if (process.env.ADMIN_PASSWORD) {
        db.prepare("UPDATE users SET password_hash = ? WHERE email = 'admin@savora.com'").run(hashPassword(process.env.ADMIN_PASSWORD));
    }
    return db;
}

module.exports = { open, hashPassword, checkPassword, code };

// `npm run reset-db` rebuilds the database from scratch.
if (require.main === module && process.argv.includes('--reset')) open({ reset: true }).close();
