// ==========================================
// 0. SHARED HELPERS (used by every page)
// ==========================================
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const egp = (n) => `${Number(n).toLocaleString('en-US')} EGP`;
const formToObject = (form) => Object.fromEntries(new FormData(form));

async function api(url, { method = 'GET', body } = {}) {
    const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) })
        .catch(() => { throw new Error("Can't reach the Savora server. Make sure it is running (npm start) and try again."); });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong, please try again');
    return data;
}

function toast(message, type = 'success') {
    let box = $('.toast-box');
    if (!box) { box = document.createElement('div'); box.className = 'toast-box'; document.body.append(box); }
    const icon = { success: 'fa-circle-check', error: 'fa-circle-exclamation', info: 'fa-circle-info' }[type];
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.setAttribute('role', 'status');
    t.innerHTML = `<i class="fa-solid ${icon}"></i><span>${esc(message)}</span>`;
    box.append(t);
    setTimeout(() => { t.classList.add('hide'); setTimeout(() => t.remove(), 400); }, 3500);
}

// Centered pop-up with an animated check mark (used after bookings / orders).
function showModal(title, html) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <svg class="checkmark" viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M14 27l8 8 16-16"/></svg>
        <h3>${esc(title)}</h3><div class="modal-body">${html}</div>
        <button class="btn btn-primary modal-close">Done</button></div>`;
    const close = () => { overlay.classList.add('hide'); setTimeout(() => overlay.remove(), 300); };
    overlay.addEventListener('click', (e) => { if (e.target === overlay || e.target.closest('.modal-close')) close(); });
    document.body.append(overlay);
    $('.modal-close', overlay).focus();
}

const setBusy = (btn, busy, label) => {
    if (busy) { btn.dataset.label = btn.innerHTML; btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${label}`; }
    else btn.innerHTML = btn.dataset.label;
    btn.disabled = busy;
};

const ORDER_STEPS = ['received', 'preparing', 'on_the_way', 'delivered'];
const STATUS_LABEL = { received: 'Order Received', preparing: 'Preparing', on_the_way: 'On the Way', delivered: 'Delivered', cancelled: 'Cancelled', confirmed: 'Confirmed', completed: 'Completed' };
const statusPill = (s) => `<span class="pill pill-${s}">${STATUS_LABEL[s] || s}</span>`;
const stars = (n) => '<i class="fa-solid fa-star"></i>'.repeat(n) + '<i class="fa-regular fa-star"></i>'.repeat(5 - n);

// Cart lives in localStorage so it survives moving between pages.
const cart = {
    items: JSON.parse(localStorage.getItem('savora-cart') || '[]'),
    save() { localStorage.setItem('savora-cart', JSON.stringify(this.items)); updateCartBadge(); },
    count() { return this.items.reduce((n, i) => n + i.qty, 0); },
};

function updateCartBadge(bump) {
    const badge = $('.cart-badge');
    if (!badge) return;
    badge.textContent = cart.count();
    badge.classList.toggle('empty', cart.count() === 0);
    if (bump) { badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump'); }
}

// Shared dish card markup (same design as the original hand-written cards).
function dishCard(item, mode) {
    const sold = !item.is_available;
    const badge = sold ? '<span class="dish-badge sold">Sold out</span>'
        : item.is_featured ? '<span class="dish-badge"><i class="fa-solid fa-crown"></i> Chef\'s pick</span>' : '';
    const action = mode === 'order'
        ? `<button class="add-to-cart-btn" data-id="${item.id}" ${sold ? 'disabled' : ''}>${sold ? 'Sold Out' : 'Add to Cart'}</button>`
        : mode === 'featured' ? '<a href="order.html" class="add-to-cart-btn">Order Now</a>' : '';
    return `<div class="dish-card${sold ? ' sold-out' : ''}" data-category="${esc(item.category)}" tabindex="0">
        <div class="dish-card-inner">
            <div class="dish-card-front">
                <img src="${esc(item.image_url)}" alt="${esc(item.name)}" loading="lazy">${badge}
                <div class="dish-name-box"><h3>${esc(item.name)}</h3><span class="front-price">${egp(item.price)}</span></div>
            </div>
            <div class="dish-card-back">
                <h3>${esc(item.name)}</h3>
                <p>${esc(item.description)}</p>
                ${item.sides ? `<div class="sides-box"><strong>Choose 2 Sides:</strong><br>${esc(item.sides)}</div>` : ''}
                <span class="price">${egp(item.price)}</span>
                ${action}
            </div>
        </div>
    </div>`;
}

const skeletons = (n) => Array.from({ length: n }, () => '<div class="dish-card skeleton"></div>').join('');

// Card number / expiry formatting (Reservations + Order Online)
document.addEventListener('input', (e) => {
    if (e.target.id === 'cardNumber') {
        const value = e.target.value.replace(/\D/g, '');
        e.target.value = value.match(/.{1,4}/g)?.join(' ') || value;
    }
    if (e.target.id === 'expiryDate') {
        const value = e.target.value.replace(/\D/g, '');
        e.target.value = value.length >= 2 ? value.substring(0, 2) + '/' + value.substring(2, 4) : value;
    }
});

// Card details are only checked in the browser; they are never sent to the server.
function cardError() {
    const num = $('#cardNumber').value.replace(/\s/g, '');
    const [mm, yy] = $('#expiryDate').value.split('/').map(Number);
    if (!/^\d{16}$/.test(num)) return 'Card number must be 16 digits';
    if (!$('#cardName').value.trim()) return 'Please enter the cardholder name';
    if (!(mm >= 1 && mm <= 12) || !yy || new Date(2000 + yy, mm) <= new Date()) return 'Card expiry date is not valid';
    if (!/^\d{3,4}$/.test($('#cardCvv').value)) return 'CVV must be 3 or 4 digits';
    return null;
}

document.addEventListener('DOMContentLoaded', async () => {
    const page = location.pathname.split('/').pop() || 'index.html';
    const me = await api('/api/auth/me').then((r) => r.user).catch(() => null);

    // ==========================================
    // 1. GLOBAL: Navbar (hamburger, cart, account), loader, transitions
    // ==========================================
    const navbar = $('.navbar');
    const navLinks = $('.nav-links');
    if (navbar && navLinks) {
        const accountHref = me ? (me.role === 'admin' ? 'admin.html' : 'account.html') : 'login.html';
        const accountText = me ? (me.role === 'admin' ? 'Dashboard' : me.name.split(' ')[0]) : 'Login';
        navLinks.insertAdjacentHTML('beforeend', `
            <li><a href="order.html" class="nav-cart" aria-label="Cart"><i class="fa-solid fa-bag-shopping"></i><span class="cart-badge">0</span></a></li>
            <li><a href="${accountHref}" class="nav-account${me ? '' : ' guest'}${accountHref === page ? ' active' : ''}"><i class="fa-${me ? 'regular fa-user' : 'solid fa-right-to-bracket'}"></i> ${esc(accountText)}</a></li>`);
        const burger = document.createElement('button');
        burger.className = 'hamburger';
        burger.setAttribute('aria-label', 'Open menu');
        burger.innerHTML = '<span></span><span></span><span></span>';
        // Small screens: keep the account/login button visible next to the hamburger
        const quickAccount = $('.nav-account', navLinks).cloneNode(true);
        quickAccount.classList.add('nav-account-quick');
        navbar.append(quickAccount, burger);
        $$('li', navLinks).forEach((li, i) => li.style.setProperty('--i', i));
        burger.addEventListener('click', () => {
            burger.classList.toggle('active');
            navLinks.classList.toggle('active');
        });
        updateCartBadge();
    }

    // Navbar Scroll Effect + back-to-top button
    const toTop = document.createElement('button');
    toTop.className = 'to-top';
    toTop.setAttribute('aria-label', 'Back to top');
    toTop.innerHTML = '<i class="fa-solid fa-arrow-up"></i>';
    toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    document.body.append(toTop);
    const onScroll = () => {
        navbar?.classList.toggle('scrolled', window.scrollY > 50);
        toTop.classList.toggle('show', window.scrollY > 600);
        const progress = window.scrollY / Math.max(1, document.body.scrollHeight - innerHeight);
        document.documentElement.style.setProperty('--scroll', progress);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Page loader fades out; links fade the page out before leaving.
    $('.page-loader')?.classList.add('done');
    document.addEventListener('click', (e) => {
        const a = e.target.closest('a[href]');
        if (!a || a.target === '_blank' || e.ctrlKey || e.metaKey || e.shiftKey) return;
        const url = new URL(a.href, location.href);
        if (url.origin !== location.origin || (url.pathname === location.pathname && url.hash)) return;
        e.preventDefault();
        document.body.classList.add('leaving');
        setTimeout(() => { location.href = a.href; }, 250);
    });
    window.addEventListener('pageshow', (e) => { if (e.persisted) document.body.classList.remove('leaving'); });

    // Scroll reveal
    const revealer = new IntersectionObserver((entries) => entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('visible'); revealer.unobserve(en.target); }
    }), { threshold: 0.15 });
    const reveal = (els) => els.forEach((el, i) => {
        el.classList.add('reveal');
        el.style.transitionDelay = `${(i % 4) * 0.08}s`;
        revealer.observe(el);
    });
    reveal($$('.section-title, .about-image, .about-text, .stat, .contact-form, .featured-cta, .reservation-form-wrapper, .reservation-summary, .account-card'));

    // Tap to flip dish cards on touch screens (hover already flips on desktop)
    document.addEventListener('click', (e) => {
        const card = e.target.closest('.dish-card');
        if (card && !e.target.closest('button, a')) card.classList.toggle('flipped');
    });

    // ==========================================
    // 2. MENU + ORDER: Load dishes, Search & Filter
    // ==========================================
    const menuGrid = $('#menuGrid');
    let menuItems = [];
    if (menuGrid) {
        const mode = menuGrid.dataset.mode;
        menuGrid.innerHTML = skeletons(6);
        try {
            const data = await api('/api/menu');
            menuItems = data.items;
            $('#filterButtons').insertAdjacentHTML('beforeend', data.categories.map((c) => `<button class="filter-btn" data-filter="${esc(c.slug)}">${esc(c.name)}</button>`).join(''));
            menuGrid.innerHTML = menuItems.map((i) => dishCard(i, mode)).join('') + '<p class="empty-state" hidden><i class="fa-solid fa-bowl-food"></i> No dishes match your search.</p>';
        } catch (err) {
            menuGrid.innerHTML = `<p class="empty-state"><i class="fa-solid fa-plug-circle-xmark"></i> ${esc(err.message)}</p>`;
        }

        const searchInput = $('.search-input');
        let category = 'all';
        const applyFilters = () => {
            const term = (searchInput?.value || '').toLowerCase().trim();
            let shown = 0;
            $$('.dish-card', menuGrid).forEach((card, i) => {
                const item = menuItems[i];
                const match = (category === 'all' || item.category === category)
                    && (!term || item.name.toLowerCase().includes(term) || item.description.toLowerCase().includes(term));
                card.style.display = match ? 'block' : 'none';
                if (match) { card.style.animation = 'none'; void card.offsetWidth; card.style.animation = `popIn 0.45s ease-out ${Math.min(shown, 8) * 0.04}s both`; shown++; }
            });
            const empty = $('.empty-state', menuGrid);
            if (empty) empty.hidden = shown > 0;
        };
        searchInput?.addEventListener('input', applyFilters);
        $('#filterButtons')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.filter-btn');
            if (!btn) return;
            $$('.filter-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            category = btn.dataset.filter;
            applyFilters();
        });
    }

    // ==========================================
    // 3. BRANCHES: Load cards + Toggle Opening Hours
    // ==========================================
    const branchesGrid = $('#branchesGrid');
    if (branchesGrid) {
        try {
            const branches = await api('/api/branches');
            branchesGrid.innerHTML = branches.map((b) => `
            <div class="branch-card">
                <div class="branch-image">
                    <img src="${esc(b.image_url)}" alt="${esc(b.name)} Branch" loading="lazy">
                    ${b.badge ? `<div class="branch-badge">${esc(b.badge)}</div>` : ''}
                </div>
                <div class="branch-info">
                    <h3>${esc(b.name)}</h3>
                    <div class="branch-details">
                        <p><i class="fa-solid fa-location-dot"></i> ${esc(b.address)}</p>
                        <a href="tel:${esc(b.phone.replace(/\s/g, ''))}" class="branch-link"><i class="fa-solid fa-phone"></i> ${esc(b.phone)}</a>
                        <p class="hours-toggle" role="button" tabindex="0"><i class="fa-regular fa-clock"></i> Opening Hours <i class="fa-solid fa-chevron-down"></i></p>
                        <div class="hours-details">
                            <div class="hours-row"><span>Sun - Thu:</span><span>${esc(b.weekday_hours)}</span></div>
                            <div class="hours-row weekend"><span>Fri - Sat:</span><span>${esc(b.weekend_hours)}</span><span class="weekend-note">(Extended Hours)</span></div>
                        </div>
                    </div>
                    <div class="branch-actions">
                        <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.map_query)}" target="_blank" rel="noopener" class="btn btn-primary direction-btn"><i class="fa-solid fa-location-crosshairs"></i> Get Directions</a>
                        <a href="reservations.html?branch=${b.id}" class="btn btn-outline direction-btn"><i class="fa-regular fa-calendar-check"></i> Book Here</a>
                    </div>
                </div>
            </div>`).join('');
            reveal($$('.branch-card'));
        } catch (err) { branchesGrid.innerHTML = `<p class="empty-state">${esc(err.message)}</p>`; }

        branchesGrid.addEventListener('click', (e) => toggleHours(e.target.closest('.hours-toggle')));
        branchesGrid.addEventListener('keydown', (e) => { if (e.key === 'Enter') toggleHours(e.target.closest('.hours-toggle')); });
    }
    function toggleHours(toggle) {
        if (!toggle) return;
        toggle.classList.toggle('active');
        toggle.nextElementSibling?.classList.toggle('show');
    }

    // ==========================================
    // 4. ORDER ONLINE: Cart, Checkout & Live Tracking
    // ==========================================
    const cartItemsContainer = $('#cartItems');
    const areaSelect = $('#areaSelect');
    const checkoutForm = $('#checkoutForm');
    const trackingBox = $('#trackingBox');
    let trackTimer;

    if (cartItemsContainer) {
        // Drop cart lines whose dish was removed or re-priced in the database.
        if (menuItems.length) cart.items = cart.items.filter((c) => menuItems.some((m) => m.id === c.id && m.is_available))
            .map((c) => ({ ...c, price: menuItems.find((m) => m.id === c.id).price }));
        cart.save();

        try {
            const areas = await api('/api/areas');
            areaSelect.insertAdjacentHTML('beforeend', areas.map((a) => `<option value="${a.id}" data-fee="${a.fee}">${esc(a.name)} (${a.fee} EGP)</option>`).join(''));
        } catch (err) { toast(err.message, 'error'); }

        if (me) {
            checkoutForm.customer_name.value = me.name;
            checkoutForm.phone.value = me.phone || '';
        }

        menuGrid.addEventListener('click', (e) => {
            const btn = e.target.closest('.add-to-cart-btn');
            if (!btn || btn.disabled) return;
            const item = menuItems.find((m) => m.id === Number(btn.dataset.id));
            const existing = cart.items.find((c) => c.id === item.id);
            if (existing) existing.qty++;
            else cart.items.push({ id: item.id, name: item.name, price: item.price, img: item.image_url, qty: 1 });
            cart.save();
            updateCartUI();
            flyToCart(btn.closest('.dish-card').querySelector('img'));

            const originalText = btn.textContent;
            btn.textContent = '✓ Added!';
            btn.classList.add('added');
            setTimeout(() => { btn.textContent = originalText; btn.classList.remove('added'); }, 1000);
        });

        cartItemsContainer.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-action]');
            if (!btn) return;
            const i = Number(btn.dataset.index);
            if (btn.dataset.action === 'plus') cart.items[i].qty = Math.min(20, cart.items[i].qty + 1);
            if (btn.dataset.action === 'minus') cart.items[i].qty--;
            if (btn.dataset.action === 'remove' || cart.items[i].qty < 1) cart.items.splice(i, 1);
            cart.save();
            updateCartUI();
        });

        areaSelect.addEventListener('change', updateCartUI);
        checkoutForm.addEventListener('change', (e) => {
            if (e.target.name !== 'payment_method') return;
            $('#visaForm').hidden = e.target.value !== 'visa';
            $('#applePayNote').hidden = e.target.value !== 'apple';
        });
        updateCartUI();

        checkoutForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (cart.items.length === 0) { toast('Your cart is empty!', 'error'); return; }
            if (checkoutForm.payment_method.value === 'visa' && cardError()) { toast(cardError(), 'error'); return; }
            const btn = $('.checkout-btn', checkoutForm);
            setBusy(btn, true, 'Placing order...');
            try {
                const order = await api('/api/orders', { method: 'POST', body: { ...formToObject(checkoutForm), items: cart.items.map((c) => ({ id: c.id, qty: c.qty })) } });
                cart.items = [];
                cart.save();
                updateCartUI();
                checkoutForm.reset();
                $('#visaForm').hidden = true;
                $('#applePayNote').hidden = true;
                localStorage.setItem('savora-active-order', order.tracking_code);
                toast(`Order ${order.tracking_code} placed!`);
                startTracking(order.tracking_code);
            } catch (err) { toast(err.message, 'error'); }
            setBusy(btn, false);
        });

        const resumeCode = new URLSearchParams(location.search).get('track') || localStorage.getItem('savora-active-order');
        if (resumeCode) startTracking(resumeCode);
    }

    function updateCartUI() {
        if (!cartItemsContainer) return;
        cartItemsContainer.innerHTML = cart.items.length === 0
            ? '<p class="empty-cart-msg"><i class="fa-solid fa-basket-shopping"></i><br>Your cart is empty</p>'
            : cart.items.map((item, index) => `
                <div class="cart-item">
                    <img src="${esc(item.img)}" alt="${esc(item.name)}">
                    <div class="cart-item-details">
                        <h4>${esc(item.name)}</h4>
                        <p>${item.price} EGP x ${item.qty}</p>
                        <div class="qty-controls">
                            <button data-action="minus" data-index="${index}" aria-label="Less">−</button>
                            <span>${item.qty}</span>
                            <button data-action="plus" data-index="${index}" aria-label="More">+</button>
                        </div>
                    </div>
                    <button class="remove-item" data-action="remove" data-index="${index}" aria-label="Remove"><i class="fa-solid fa-trash"></i></button>
                </div>`).join('');

        const subtotal = cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);
        const delivery = Number(areaSelect?.selectedOptions[0]?.dataset.fee || 0);
        $('#subtotal').textContent = egp(subtotal);
        $('#deliveryFee').textContent = egp(delivery);
        $('#totalAmount').textContent = egp(subtotal + delivery);
    }

    function flyToCart(img) {
        const target = $('.nav-cart');
        if (!img || !target) return updateCartBadge(true);
        const from = img.getBoundingClientRect();
        const to = target.getBoundingClientRect();
        const clone = img.cloneNode();
        clone.className = 'fly-img';
        Object.assign(clone.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
        document.body.append(clone);
        requestAnimationFrame(() => Object.assign(clone.style, {
            left: `${to.left}px`, top: `${to.top}px`, width: '24px', height: '24px', opacity: '0.4', borderRadius: '50%',
        }));
        setTimeout(() => { clone.remove(); updateCartBadge(true); }, 750);
    }

    // Tracking reads the real status from the database every few seconds
    // (the admin moves the order along from the dashboard).
    async function startTracking(code) {
        let order;
        try { order = await api(`/api/orders/track/${encodeURIComponent(code)}`); }
        catch { localStorage.removeItem('savora-active-order'); return; }
        $('.cart-box').style.display = 'none';
        $('.checkout-box').style.display = 'none';
        trackingBox.style.display = 'block';
        $('#trackingCode').textContent = order.tracking_code;
        $('#trackingTotal').textContent = egp(order.total);
        const paint = (o) => {
            const reached = ORDER_STEPS.indexOf(o.status);
            ORDER_STEPS.forEach((s, i) => $(`#step${i + 1}`).classList.toggle('active', i <= reached));
            trackingBox.classList.toggle('cancelled', o.status === 'cancelled');
            $('.tracking-steps').style.setProperty('--progress', Math.max(0, reached) / 3);
            if (o.status === 'delivered' || o.status === 'cancelled') {
                clearInterval(trackTimer);
                localStorage.removeItem('savora-active-order');
            }
        };
        paint(order);
        clearInterval(trackTimer);
        let last = order.status;
        trackTimer = setInterval(async () => {
            try {
                const o = await api(`/api/orders/track/${encodeURIComponent(code)}`);
                if (o.status !== last) { toast(`Order ${STATUS_LABEL[o.status].toLowerCase()}`, 'info'); last = o.status; }
                paint(o);
            } catch { /* keep the last known status on network hiccups */ }
        }, 4000);
    }

    window.resetOrder = function () {
        clearInterval(trackTimer);
        localStorage.removeItem('savora-active-order');
        history.replaceState(null, '', location.pathname);
        updateCartUI();
        $('.cart-box').style.display = 'block';
        $('.checkout-box').style.display = 'block';
        trackingBox.style.display = 'none';
        $$('.step').forEach((step) => step.classList.remove('active'));
    };

    // ==========================================
    // 5. RESERVATIONS: Complete Logic
    // ==========================================
    const DEPOSIT_PER_PERSON = 500;
    const reservationForm = $('#reservationForm');
    if (reservationForm) {
        const branchSelect = $('#branchSelect');
        const guestCount = $('#guestCount');
        const reservationDate = $('#reservationDate');
        const reservationTime = $('#reservationTime');
        const depositAmount = $('#depositAmount');
        const availabilityNote = $('#availabilityNote');
        const visaForm = $('#visaForm');
        const fawryForm = $('#fawryForm');
        const fawryRef = $('#fawryRef');
        let seatsLeft = null;

        try {
            const branches = await api('/api/branches');
            branchSelect.insertAdjacentHTML('beforeend', branches.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join(''));
            const pre = new URLSearchParams(location.search).get('branch');
            if (pre) branchSelect.value = pre;
        } catch (err) { toast(err.message, 'error'); }

        if (me) {
            reservationForm.full_name.value = me.name;
            reservationForm.email.value = me.email;
            reservationForm.phone.value = me.phone || '';
        }

        // A. Update Summary on Change
        const updateSummary = () => {
            const guests = Number(guestCount.value) || 0;
            const deposit = guests * DEPOSIT_PER_PERSON;
            depositAmount.value = egp(deposit);
            $('#summaryDeposit').textContent = egp(deposit);
            $('#summaryGuests').textContent = guests > 0 ? `${guests} ${guests === 1 ? 'Person' : 'People'}` : '-';
            $('#summaryBranch').textContent = branchSelect.value ? branchSelect.selectedOptions[0].text : '-';
            $('#summaryDate').textContent = reservationDate.value || '-';
            $('#summaryTime').textContent = reservationTime.value || '-';
        };
        const checkAvailability = async () => {
            seatsLeft = null;
            availabilityNote.className = 'availability-note';
            availabilityNote.textContent = '';
            if (!branchSelect.value || !reservationDate.value || !reservationTime.value) return;
            try {
                const q = new URLSearchParams({ branch_id: branchSelect.value, date: reservationDate.value, time: reservationTime.value });
                seatsLeft = (await api(`/api/reservations/availability?${q}`)).left;
                const guests = Number(guestCount.value) || 1;
                availabilityNote.classList.add(seatsLeft >= guests ? 'ok' : 'full');
                availabilityNote.innerHTML = seatsLeft === 0 ? '<i class="fa-solid fa-circle-xmark"></i> Fully booked at this time'
                    : `<i class="fa-solid fa-${seatsLeft >= guests ? 'circle-check' : 'triangle-exclamation'}"></i> ${seatsLeft} seats available`;
            } catch { /* availability is a hint only; the server checks again on submit */ }
        };
        [branchSelect, guestCount, reservationDate, reservationTime].forEach((el) => el.addEventListener('change', () => { updateSummary(); checkAvailability(); }));
        reservationDate.min = new Date().toISOString().split('T')[0];
        updateSummary();

        // B. Payment Forms Toggle (Visa / Fawry)
        $('#radioVisa').addEventListener('change', () => {
            visaForm.style.display = 'block';
            visaForm.style.animation = 'fadeInUp 0.4s ease-out';
            fawryForm.style.display = 'none';
        });
        $('#radioFawry').addEventListener('change', () => {
            fawryForm.style.display = 'block';
            fawryForm.style.animation = 'fadeInUp 0.4s ease-out';
            visaForm.style.display = 'none';
            fawryRef.textContent = 'FW-' + Math.floor(1000 + Math.random() * 9000) + '-' + Math.floor(1000 + Math.random() * 9000);
        });

        // C. Card Formatting + checks live in the shared helpers (also used by Order Online)

        // D. Form Submission
        reservationForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const data = formToObject(reservationForm);
            if (!data.branch_id) { toast('Please select a branch!', 'error'); return; }
            if (!Number(data.guests)) { toast('Please select the number of guests!', 'error'); return; }
            if (!data.payment_method) { toast('Please select a payment method!', 'error'); return; }
            if (data.payment_method === 'visa' && cardError()) { toast(cardError(), 'error'); return; }
            if (data.payment_method === 'fawry') data.payment_ref = fawryRef.textContent;

            const btn = $('.submit-btn', reservationForm);
            setBusy(btn, true, 'Confirming...');
            try {
                const r = await api('/api/reservations', { method: 'POST', body: data });
                showModal('Reservation Confirmed!', `
                    <p class="modal-code">${esc(r.code)}</p>
                    <div class="summary-row"><span>Branch:</span><span>${esc(r.branch)}</span></div>
                    <div class="summary-row"><span>Date:</span><span>${esc(r.res_date)} · ${esc(r.res_time)}</span></div>
                    <div class="summary-row"><span>Guests:</span><span>${r.guests}</span></div>
                    <div class="summary-row"><span>Deposit:</span><span>${egp(r.deposit)}</span></div>
                    <div class="summary-row"><span>Payment:</span><span>${r.payment_method.toUpperCase()}${r.payment_ref ? ` · ${esc(r.payment_ref)}` : ''}</span></div>
                    <p class="modal-note">${r.email_sent ? `<i class="fa-solid fa-envelope-circle-check"></i> A confirmation email is on its way to ${esc(r.email)}.` : `Keep your code ${esc(r.code)} to show at the restaurant.`}</p>`);
                reservationForm.reset();
                if (me) { reservationForm.full_name.value = me.name; reservationForm.email.value = me.email; reservationForm.phone.value = me.phone || ''; }
                visaForm.style.display = 'none';
                fawryForm.style.display = 'none';
                updateSummary();
                checkAvailability();
            } catch (err) { toast(err.message, 'error'); }
            setBusy(btn, false);
        });
    }

    // ==========================================
    // 6. HOME: Featured dishes, live stats, reviews, contact
    // ==========================================
    const featuredGrid = $('#featuredGrid');
    if (featuredGrid) {
        featuredGrid.innerHTML = skeletons(3);
        api('/api/menu').then(({ items }) => {
            featuredGrid.innerHTML = items.filter((i) => i.is_featured).slice(0, 6).map((i) => dishCard(i, 'featured')).join('');
        }).catch((err) => { featuredGrid.innerHTML = `<p class="empty-state">${esc(err.message)}</p>`; });

        // Count-up numbers when the stats band scrolls into view
        api('/api/stats').then((stats) => {
            const counter = new IntersectionObserver((entries) => entries.forEach((en) => {
                if (!en.isIntersecting) return;
                counter.unobserve(en.target);
                const el = en.target;
                const target = stats[el.dataset.stat];
                const decimals = Number(el.dataset.decimals || 0);
                const start = performance.now();
                const tick = (t) => {
                    const p = Math.min(1, (t - start) / 1600);
                    el.textContent = (target * (1 - Math.pow(1 - p, 3))).toFixed(decimals) + (el.dataset.stat === 'guests' && p === 1 ? '+' : '');
                    if (p < 1) requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            }), { threshold: 0.5 });
            $$('.stat-num').forEach((el) => counter.observe(el));
        }).catch(() => {});

        const reviewsGrid = $('#reviewsGrid');
        const renderReviews = (reviews) => {
            reviewsGrid.innerHTML = reviews.map((r) => `
                <div class="testimonial-card">
                    <p class="quote">"${esc(r.comment)}"</p>
                    <p class="author">— ${esc(r.author_name)}</p>
                    <div class="stars">${stars(r.rating)}</div>
                </div>`).join('');
            reveal($$('.testimonial-card', reviewsGrid));
        };
        api('/api/reviews').then((r) => renderReviews(r.slice(0, 3))).catch(() => {});

        const reviewBox = $('#reviewBox');
        if (!me) {
            reviewBox.innerHTML = '<p class="review-login">Enjoyed your meal? <a href="login.html?next=index.html%23reviewBox">Log in</a> to leave a review.</p>';
        } else {
            reviewBox.innerHTML = `
                <form class="review-form" id="reviewForm">
                    <h3>Leave a review</h3>
                    <div class="star-picker" role="radiogroup" aria-label="Rating">
                        ${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-rating="${n}" aria-label="${n} stars" class="on"><i class="fa-solid fa-star"></i></button>`).join('')}
                    </div>
                    <textarea name="comment" rows="3" maxlength="400" placeholder="Tell us about your experience..." required></textarea>
                    <button class="btn btn-primary" type="submit"><i class="fa-solid fa-paper-plane"></i> Post Review</button>
                </form>`;
            let rating = 5;
            const picker = $('.star-picker', reviewBox);
            picker.addEventListener('click', (e) => {
                const b = e.target.closest('button');
                if (!b) return;
                rating = Number(b.dataset.rating);
                $$('button', picker).forEach((s) => s.classList.toggle('on', Number(s.dataset.rating) <= rating));
            });
            $('#reviewForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const btn = $('button[type=submit]', e.target);
                setBusy(btn, true, 'Posting...');
                try {
                    await api('/api/reviews', { method: 'POST', body: { rating, comment: e.target.comment.value } });
                    e.target.reset();
                    renderReviews((await api('/api/reviews')).slice(0, 3));
                    toast('Thank you for your review!');
                } catch (err) { toast(err.message, 'error'); }
                setBusy(btn, false);
            });
        }
    }

    const contactForm = $('#contactForm');
    contactForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = $('.submit-btn', contactForm);
        setBusy(btn, true, 'Sending...');
        try {
            await api('/api/messages', { method: 'POST', body: formToObject(contactForm) });
            contactForm.reset();
            toast("Message sent! We'll get back to you soon.");
        } catch (err) { toast(err.message, 'error'); }
        setBusy(btn, false);
    });

    // ==========================================
    // 7. LOGIN / REGISTER
    // ==========================================
    const authBox = $('#authBox');
    if (authBox) {
        const next = new URLSearchParams(location.search).get('next');
        const goNext = (user) => { location.href = next && !next.includes('//') ? next : (user.role === 'admin' ? 'admin.html' : 'account.html'); };
        if (me) return goNext(me);
        $$('.auth-tab').forEach((tab) => tab.addEventListener('click', () => {
            $$('.auth-tab').forEach((t) => t.classList.toggle('active', t === tab));
            $$('.auth-form').forEach((f) => f.classList.toggle('active', f.id === tab.dataset.form));
        }));
        $$('.auth-form').forEach((form) => form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = $('button[type=submit]', form);
            setBusy(btn, true, 'Please wait...');
            try {
                const { user } = await api(form.dataset.endpoint, { method: 'POST', body: formToObject(form) });
                toast(`Welcome, ${user.name.split(' ')[0]}!`);
                setTimeout(() => goNext(user), 600);
            } catch (err) {
                toast(err.message, 'error');
                form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
                setBusy(btn, false);
            }
        }));
        // Demo buttons: Customer opens Create Account (no shared demo password), Admin fills the email only.
        $('#loginForm').insertAdjacentHTML('beforeend', `<div class="demo-accounts"><span>Demo accounts:</span>
            <button type="button" class="demo-login" data-role="customer"><i class="fa-regular fa-user"></i> Customer</button>
            <button type="button" class="demo-login" data-role="admin"><i class="fa-solid fa-user-shield"></i> Admin</button></div>`);
        $$('.demo-login').forEach((b) => b.addEventListener('click', () => {
            if (b.dataset.role === 'customer') {
                $('.auth-tab[data-form="registerForm"]').click();
                $('#registerForm').elements.name.focus();
                return;
            }
            const f = $('#loginForm');
            f.email.value = 'admin@savora.com';
            f.password.value = '';
            f.password.focus(); // admin password is typed by hand, never stored in the page
        }));
    }

    // ==========================================
    // 8. MY ACCOUNT: orders & reservations
    // ==========================================
    const accountPage = $('#accountPage');
    if (accountPage) {
        if (!me) { location.href = 'login.html?next=account.html'; return; }
        $('#accountName').textContent = me.name.split(' ')[0];
        $('#accountEmail').textContent = me.email;
        $('#logoutBtn').addEventListener('click', logout);

        const loadAccount = async () => {
            const [orders, reservations] = await Promise.all([api('/api/my/orders'), api('/api/my/reservations')]);
            $('#myOrders').innerHTML = orders.length ? orders.map((o) => `
                <div class="history-item">
                    <div><strong>${esc(o.tracking_code)}</strong> ${statusPill(o.status)}
                        <p>${o.items.map((i) => `${i.quantity}× ${esc(i.item_name)}`).join(', ')}</p>
                        <small>${esc(o.created_at)} UTC · ${esc(o.area)}</small></div>
                    <div class="history-side"><span class="price-sm">${egp(o.total)}</span>
                        ${['received', 'preparing', 'on_the_way'].includes(o.status) ? `<a class="btn-mini" href="order.html?track=${esc(o.tracking_code)}"><i class="fa-solid fa-route"></i> Track</a>` : ''}</div>
                </div>`).join('') : '<p class="empty-state small">No orders yet. <a href="order.html">Order something delicious →</a></p>';

            const today = new Date().toISOString().slice(0, 10);
            $('#myReservations').innerHTML = reservations.length ? reservations.map((r) => `
                <div class="history-item">
                    <div><strong>${esc(r.code)}</strong> ${statusPill(r.status)}
                        <p>${esc(r.branch)} · ${esc(r.res_date)} at ${esc(r.res_time)} · ${r.guests} guests</p>
                        <small>Deposit ${egp(r.deposit)} via ${esc(r.payment_method.toUpperCase())}${r.payment_ref ? ` (${esc(r.payment_ref)})` : ''}</small></div>
                    <div class="history-side">${r.status === 'confirmed' && r.res_date >= today ? `<button class="btn-mini danger" data-cancel="${r.id}">Cancel</button>` : ''}</div>
                </div>`).join('') : '<p class="empty-state small">No reservations yet. <a href="reservations.html">Book a table →</a></p>';
        };
        loadAccount().catch((err) => toast(err.message, 'error'));

        $('#myReservations').addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-cancel]');
            if (!btn || !confirm('Cancel this reservation?')) return;
            try {
                await api(`/api/my/reservations/${btn.dataset.cancel}/cancel`, { method: 'PATCH' });
                toast('Reservation cancelled', 'info');
                loadAccount();
            } catch (err) { toast(err.message, 'error'); }
        });
    }
});

async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    location.href = 'index.html';
}
