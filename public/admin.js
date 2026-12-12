// Admin dashboard. Uses the helpers defined in script.js ($, api, esc, toast, egp, statusPill...).
document.addEventListener('DOMContentLoaded', async () => {
    const me = await api('/api/auth/me').then((r) => r.user).catch(() => null);
    if (!me) { location.href = 'login.html?next=admin.html'; return; }
    if (me.role !== 'admin') { toast('Admins only', 'error'); location.href = 'account.html'; return; }
    $('#adminName').textContent = me.name;
    $('#adminLogout').addEventListener('click', logout);

    let orders = [], reservations = [], menu = { categories: [], items: [] };
    const filters = { orders: 'all', reservations: 'all' };
    const ago = (utc) => {
        const mins = Math.round((Date.now() - new Date(utc.replace(' ', 'T') + 'Z')) / 60000);
        return mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
    };
    const options = (list, current) => list.map((s) => `<option value="${s}" ${s === current ? 'selected' : ''}>${STATUS_LABEL[s]}</option>`).join('');

    // ---------- tabs ----------
    $$('.admin-tab[data-tab]').forEach((tab) => tab.addEventListener('click', () => {
        $$('.admin-tab').forEach((t) => t.classList.toggle('active', t === tab));
        $$('.admin-panel').forEach((p) => p.classList.toggle('active', p.id === `panel-${tab.dataset.tab}`));
    }));
    $$('.admin-filters').forEach((bar) => bar.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        $$('.chip', bar).forEach((c) => c.classList.toggle('active', c === chip));
        filters[bar.dataset.target] = chip.dataset.status;
        bar.dataset.target === 'orders' ? renderOrders() : renderReservations();
    }));

    // ---------- overview ----------
    async function loadSummary() {
        const s = await api('/api/admin/summary');
        const kpis = [
            ['fa-receipt', 'Orders today', s.ordersToday], ['fa-fire-burner', 'Active orders', s.activeOrders],
            ['fa-sack-dollar', 'Total revenue', egp(s.revenue)], ['fa-calendar-check', 'Upcoming bookings', s.upcomingReservations],
            ['fa-users', 'Customers', s.customers], ['fa-envelope', 'Unread messages', s.unreadMessages],
        ];
        $('#kpis').innerHTML = kpis.map(([icon, label, value], i) => `
            <div class="kpi" style="animation-delay:${i * 0.06}s"><i class="fa-solid ${icon}"></i><div><span>${value}</span><small>${label}</small></div></div>`).join('');
        const max = Math.max(1, ...s.topDishes.map((d) => d.qty));
        $('#topDishes').innerHTML = s.topDishes.length ? s.topDishes.map((d) => `
            <div class="bar-row"><span>${esc(d.item_name)}</span><div class="bar"><div style="width:${(d.qty / max) * 100}%"></div></div><b>${d.qty}</b></div>`).join('')
            : '<p class="empty-state small">No orders yet.</p>';
        $('#countMessages').textContent = s.unreadMessages || '';
        $('#countOrders').textContent = s.activeOrders || '';
    }

    // ---------- orders ----------
    function renderOrders() {
        const list = orders.filter((o) => filters.orders === 'all' || o.status === filters.orders);
        $('#ordersBody').innerHTML = list.length ? list.map((o) => `
            <tr class="${o.status === 'received' ? 'is-new' : ''}">
                <td><strong>${esc(o.tracking_code)}</strong><br><small>${esc(o.payment_method.toUpperCase())}</small></td>
                <td>${esc(o.customer_name)}<br><small>${esc(o.phone)} · ${esc(o.area)}, ${esc(o.building)} / ${esc(o.apartment)}</small></td>
                <td><small>${o.items.map((i) => `${i.quantity}× ${esc(i.item_name)}`).join('<br>')}</small></td>
                <td>${egp(o.total)}</td>
                <td><small>${ago(o.created_at)}</small></td>
                <td><select class="status-select status-${o.status}" data-order="${o.id}">${options([...ORDER_STEPS, 'cancelled'], o.status)}</select></td>
            </tr>`).join('') : '<tr><td colspan="6" class="empty-state small">No orders here.</td></tr>';
    }
    async function loadOrders() { orders = await api('/api/admin/orders'); renderOrders(); }

    $('#ordersBody').addEventListener('change', async (e) => {
        const sel = e.target.closest('[data-order]');
        if (!sel) return;
        try {
            await api(`/api/admin/orders/${sel.dataset.order}`, { method: 'PATCH', body: { status: sel.value } });
            toast(`Order marked as ${STATUS_LABEL[sel.value]}`);
            await Promise.all([loadOrders(), loadSummary()]);
        } catch (err) { toast(err.message, 'error'); }
    });

    // ---------- reservations ----------
    function renderReservations() {
        const list = reservations.filter((r) => filters.reservations === 'all' || r.status === filters.reservations);
        $('#reservationsBody').innerHTML = list.length ? list.map((r) => `
            <tr>
                <td><strong>${esc(r.code)}</strong></td>
                <td>${esc(r.full_name)}<br><small>${esc(r.phone)} · ${esc(r.email)}</small>${r.special_requests ? `<br><small class="note"><i class="fa-solid fa-comment-dots"></i> ${esc(r.special_requests)}</small>` : ''}</td>
                <td>${esc(r.branch)}</td>
                <td>${esc(r.res_date)}<br><small>${esc(r.res_time)}</small></td>
                <td>${r.guests}</td>
                <td>${egp(r.deposit)}<br><small>${esc(r.payment_method.toUpperCase())}${r.payment_ref ? ` · ${esc(r.payment_ref)}` : ''}</small></td>
                <td><select class="status-select status-${r.status}" data-res="${r.id}">${options(['confirmed', 'completed', 'cancelled'], r.status)}</select></td>
            </tr>`).join('') : '<tr><td colspan="7" class="empty-state small">No reservations here.</td></tr>';
    }
    async function loadReservations() { reservations = await api('/api/admin/reservations'); renderReservations(); }

    $('#reservationsBody').addEventListener('change', async (e) => {
        const sel = e.target.closest('[data-res]');
        if (!sel) return;
        try {
            await api(`/api/admin/reservations/${sel.dataset.res}`, { method: 'PATCH', body: { status: sel.value } });
            toast(`Reservation ${STATUS_LABEL[sel.value].toLowerCase()}`);
            await Promise.all([loadReservations(), loadSummary()]);
        } catch (err) { toast(err.message, 'error'); }
    });

    // ---------- menu ----------
    function renderMenu() {
        const term = $('#menuSearch').value.toLowerCase();
        const catName = Object.fromEntries(menu.categories.map((c) => [c.slug, c.name]));
        $('#menuBody').innerHTML = menu.items.filter((i) => i.name.toLowerCase().includes(term)).map((i) => `
            <tr class="${i.is_available ? '' : 'muted'}">
                <td><img class="thumb" src="${esc(i.image_url)}" alt="" loading="lazy"></td>
                <td><strong>${esc(i.name)}</strong><br><small>${esc(i.description)}</small></td>
                <td>${esc(catName[i.category])}</td>
                <td>${egp(i.price)}</td>
                <td><label class="switch"><input type="checkbox" data-toggle="is_featured" data-id="${i.id}" ${i.is_featured ? 'checked' : ''}><span></span></label></td>
                <td><label class="switch"><input type="checkbox" data-toggle="is_available" data-id="${i.id}" ${i.is_available ? 'checked' : ''}><span></span></label></td>
                <td class="row-actions">
                    <button class="icon-btn" data-edit="${i.id}" aria-label="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button class="icon-btn danger" data-delete="${i.id}" aria-label="Delete"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>`).join('');
    }
    async function loadMenu() {
        menu = await api('/api/menu');
        $('#dishCategory').innerHTML = menu.categories.map((c) => `<option value="${c.slug}">${esc(c.name)}</option>`).join('');
        renderMenu();
    }
    $('#menuSearch').addEventListener('input', renderMenu);

    const saveDish = (item, changes) => api(`/api/admin/menu/${item.id}`, { method: 'PUT', body: { ...item, ...changes, is_featured: !!(changes.is_featured ?? item.is_featured), is_available: !!(changes.is_available ?? item.is_available) } });

    $('#menuBody').addEventListener('change', async (e) => {
        const t = e.target.closest('[data-toggle]');
        if (!t) return;
        const item = menu.items.find((i) => i.id === Number(t.dataset.id));
        try { await saveDish(item, { [t.dataset.toggle]: t.checked }); toast(`${item.name} updated`); await loadMenu(); }
        catch (err) { toast(err.message, 'error'); t.checked = !t.checked; }
    });

    const dishModal = $('#dishModal');
    const dishForm = $('#dishForm');
    let editing = null;
    const openDish = (item) => {
        editing = item;
        dishForm.reset();
        $('#dishFormTitle').textContent = item ? `Edit ${item.name}` : 'Add Dish';
        if (item) {
            ['name', 'description', 'price', 'sides', 'image_url', 'category'].forEach((k) => { dishForm[k].value = item[k] ?? ''; });
            dishForm.is_featured.checked = !!item.is_featured;
            dishForm.is_available.checked = !!item.is_available;
        }
        dishModal.hidden = false;
        dishForm.name.focus();
    };
    $('#addDishBtn').addEventListener('click', () => openDish(null));
    $('#dishCancel').addEventListener('click', () => { dishModal.hidden = true; });
    dishModal.addEventListener('click', (e) => { if (e.target === dishModal) dishModal.hidden = true; });

    $('#menuBody').addEventListener('click', async (e) => {
        const edit = e.target.closest('[data-edit]');
        const del = e.target.closest('[data-delete]');
        if (edit) openDish(menu.items.find((i) => i.id === Number(edit.dataset.edit)));
        if (del) {
            const item = menu.items.find((i) => i.id === Number(del.dataset.delete));
            if (!confirm(`Delete "${item.name}" from the menu? This cannot be undone.`)) return;
            try { await api(`/api/admin/menu/${item.id}`, { method: 'DELETE' }); toast(`${item.name} deleted`, 'info'); await loadMenu(); }
            catch (err) { toast(err.message, 'error'); }
        }
    });

    dishForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = { ...formToObject(dishForm), is_featured: dishForm.is_featured.checked, is_available: dishForm.is_available.checked };
        try {
            await api(editing ? `/api/admin/menu/${editing.id}` : '/api/admin/menu', { method: editing ? 'PUT' : 'POST', body });
            toast(editing ? 'Dish updated' : 'Dish added to the menu');
            dishModal.hidden = true;
            await loadMenu();
        } catch (err) { toast(err.message, 'error'); }
    });

    // ---------- transactions ----------
    const isoDay = (d) => d.toISOString().slice(0, 10);
    $('#txFrom').value = isoDay(new Date(Date.now() - 30 * 864e5));
    $('#txTo').value = isoDay(new Date());
    async function loadTransactions() {
        const t = await api(`/api/admin/transactions?from=${$('#txFrom').value}&to=${$('#txTo').value}`);
        $('#txBody').innerHTML = t.rows.length ? t.rows.map((r) => `
            <tr>
                <td><small>${esc(r.created_at)}</small></td>
                <td>${esc(r.type)}</td>
                <td><strong>${esc(r.ref)}</strong></td>
                <td>${esc(r.customer)}</td>
                <td>${esc(r.method.toUpperCase())}</td>
                <td>${egp(r.amount)}</td>
            </tr>`).join('') : '<tr><td colspan="6" class="empty-state small">No transactions in this period.</td></tr>';
        $('#txTotal').textContent = `${t.rows.length} transactions · Total ${egp(t.total)}`;
    }
    $('#txForm').addEventListener('submit', (e) => {
        e.preventDefault();
        loadTransactions().catch((err) => toast(err.message, 'error'));
    });

    // ---------- users ----------
    let users = [];
    function renderUsers() {
        const term = $('#userSearch').value.toLowerCase();
        const list = users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(term));
        $('#usersBody').innerHTML = list.length ? list.map((u) => `
            <tr>
                <td><strong>${esc(u.name)}</strong></td>
                <td>${esc(u.email)}<br><small>${esc(u.phone || '')}</small></td>
                <td>${u.role === 'admin' ? 'Admin' : 'Customer'}</td>
                <td><small>${esc(u.created_at.slice(0, 10))}</small></td>
                <td>${u.orders}</td>
                <td>${u.reservations}</td>
            </tr>`).join('') : '<tr><td colspan="6" class="empty-state small">No users found.</td></tr>';
    }
    async function loadUsers() { users = await api('/api/admin/users'); renderUsers(); }
    $('#userSearch').addEventListener('input', renderUsers);

    // ---------- inbox ----------
    async function loadInbox() {
        const [messages, reviews] = await Promise.all([api('/api/admin/messages'), api('/api/reviews')]);
        $('#messagesList').innerHTML = messages.length ? messages.map((m) => `
            <div class="admin-card message ${m.is_read ? '' : 'unread'}">
                <div><strong>${esc(m.name)}</strong> <a href="mailto:${esc(m.email)}">${esc(m.email)}</a> <small>· ${ago(m.created_at)}</small>
                <p>${esc(m.message)}</p></div>
                ${m.is_read ? '' : `<button class="btn-mini" data-read="${m.id}"><i class="fa-solid fa-check"></i> Mark read</button>`}
            </div>`).join('') : '<p class="empty-state small">No messages.</p>';
        $('#reviewsList').innerHTML = reviews.map((r) => `
            <div class="admin-card message">
                <div><strong>${esc(r.author_name)}</strong> <span class="stars">${stars(r.rating)}</span><p>${esc(r.comment)}</p></div>
                <button class="btn-mini danger" data-review="${r.id}"><i class="fa-solid fa-trash"></i> Remove</button>
            </div>`).join('');
    }
    $('#panel-inbox').addEventListener('click', async (e) => {
        const read = e.target.closest('[data-read]');
        const review = e.target.closest('[data-review]');
        try {
            if (read) await api(`/api/admin/messages/${read.dataset.read}/read`, { method: 'PATCH' });
            if (review) {
                if (!confirm('Remove this review from the website?')) return;
                await api(`/api/admin/reviews/${review.dataset.review}`, { method: 'DELETE' });
                toast('Review removed', 'info');
            }
            if (read || review) await Promise.all([loadInbox(), loadSummary()]);
        } catch (err) { toast(err.message, 'error'); }
    });

    try {
        await Promise.all([loadSummary(), loadOrders(), loadReservations(), loadMenu(), loadTransactions(), loadUsers(), loadInbox()]);
    } catch (err) { toast(err.message, 'error'); }

    // New orders show up without reloading (skip while a status menu is open).
    setInterval(() => {
        if (document.activeElement?.matches('.status-select')) return;
        Promise.all([loadOrders(), loadSummary()]).catch(() => {});
    }, 10000);
});
