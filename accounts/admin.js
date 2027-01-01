import { supabase } from './supabase.js';

const STORAGE_BUCKET = 'medicine-images';
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const ORDER_STATUSES = ['pending', 'confirmed', 'ready', 'completed', 'cancelled'];

// Core UI elements
const statusMessage = document.getElementById('statusMessage');
const toast = document.getElementById('toast');
const adminEmail = document.getElementById('adminEmail');
const loginButton = document.getElementById('loginButton');
const logoutButton = document.getElementById('logoutButton');
const loggedOutSection = document.getElementById('loggedOutSection');
const dashboardContent = document.getElementById('dashboardContent');

const tabButtons = document.querySelectorAll('.side-btn');
const navMedCount = document.getElementById('navMedCount');
const navOrderCount = document.getElementById('navOrderCount');
const navFormLabel = document.getElementById('navFormLabel');

// Stats
const statTotal = document.getElementById('statTotal');
const statAvgPrice = document.getElementById('statAvgPrice');
const statActive = document.getElementById('statActive');
const statHiddenSub = document.getElementById('statHiddenSub');
const statPending = document.getElementById('statPending');
const statTotalOrdersSub = document.getElementById('statTotalOrdersSub');
const statRevenue = document.getElementById('statRevenue');
const statCompletedSub = document.getElementById('statCompletedSub');
const recentOrdersBody = document.getElementById('recentOrdersBody');

// Medicines elements
const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');
const sortSelect = document.getElementById('sortSelect');
const selectAllCheckbox = document.getElementById('selectAllCheckbox');
const bulkBar = document.getElementById('bulkBar');
const bulkCount = document.getElementById('bulkCount');
const recordsTableBody = document.getElementById('recordsTableBody');

// Orders elements
const ordersSetupNotice = document.getElementById('ordersSetupNotice');
const orderSearchInput = document.getElementById('orderSearchInput');
const orderStatusFilter = document.getElementById('orderStatusFilter');
const ordersTableBody = document.getElementById('ordersTableBody');
const liveIndicator = document.getElementById('liveIndicator');
const liveIndicatorText = document.getElementById('liveIndicatorText');
const soundToggleBtn = document.getElementById('soundToggleBtn');

// Form elements
const formHeading = document.getElementById('formHeading');
const recordForm = document.getElementById('recordForm');
const medicineNameInput = document.getElementById('medicineNameInput');
const medicineDescriptionInput = document.getElementById('medicineDescriptionInput');
const medicinePriceInput = document.getElementById('medicinePriceInput');
const medicineStockInput = document.getElementById('medicineStockInput');
const stockSetupNotice = document.getElementById('stockSetupNotice');
const medicineImageFileInput = document.getElementById('medicineImageFile');
const medicineImageInput = document.getElementById('medicineImageInput');
const imagePreviewWrap = document.getElementById('imagePreviewWrap');
const imagePreview = document.getElementById('imagePreview');
const removeImageBtn = document.getElementById('removeImageBtn');
const medicineActiveInput = document.getElementById('medicineActiveInput');
const duplicateWarning = document.getElementById('duplicateWarning');
const submitRecordButton = document.getElementById('submitRecordButton');
const cancelEditButton = document.getElementById('cancelEditButton');

let medicines = [];
let orders = [];
let ordersAvailable = true;
let stockAvailable = true;
let selectedIds = new Set();
let editingId = null;
let editingOriginalImage = null;
let selectedImageFile = null;
let previewObjectUrl = null;
let toastTimer = null;
let ordersChannel = null;
let soundEnabled = true;

try {
    soundEnabled = localStorage.getItem('rmh_admin_sound') !== 'off';
} catch {}

function updateSoundButton() {
    if (!soundToggleBtn) return;
    soundToggleBtn.textContent = soundEnabled ? 'Sound: On' : 'Sound: Off';
    soundToggleBtn.setAttribute('aria-pressed', String(soundEnabled));
}

function playNewOrderChime() {
    if (!soundEnabled) return;
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        [587.33, 880].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + i * 0.16);
            gain.gain.setValueAtTime(0.001, now + i * 0.16);
            gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.16 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.28);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + i * 0.16);
            osc.stop(now + i * 0.16 + 0.3);
        });
        setTimeout(() => { ctx.close().catch(() => {}); }, 800);
    } catch {}
}

function setLiveState(state) {
    if (!liveIndicator || !liveIndicatorText) return;
    const isLive = state === 'SUBSCRIBED';
    liveIndicator.classList.toggle('is-live', isLive);
    liveIndicatorText.textContent = isLive ? 'Live' : state === 'OFF' ? 'Offline' : 'Connecting...';
}

function unsubscribeOrdersRealtime() {
    if (ordersChannel) {
        supabase.removeChannel(ordersChannel);
        ordersChannel = null;
    }
    setLiveState('OFF');
}

function subscribeOrdersRealtime() {
    if (ordersChannel || !ordersAvailable) return;
    ordersChannel = supabase
        .channel('orders-live')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'orders' },
            async (payload) => {
                await loadOrders();
                if (payload.eventType === 'INSERT' && payload.new) {
                    const o = payload.new;
                    playNewOrderChime();
                    showToast(`New Order ${o.order_code || ''} from ${o.customer_name || 'Customer'} — ${formatPrice(o.total_amount)}`, 'success');
                }
            }
        )
        .subscribe((status) => {
            setLiveState(status);
        });
}

function formatPrice(value) {
    const num = Number(value);
    return Number.isFinite(num) ? `₹${num.toFixed(num % 1 === 0 ? 0 : 2)}` : '—';
}

function formatDate(iso) {
    if (!iso) return '';
    try {
        return new Date(iso).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return '';
    }
}

function setStatus(message, type = '') {
    statusMessage.textContent = message;
    statusMessage.className = type ? `status-banner ${type}` : 'status-banner';
}

function showToast(message, type = '') {
    toast.textContent = message;
    toast.className = `toast show ${type}`.trim();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.className = 'toast';
    }, 3200);
}

function showTab(tabName) {
    ['overview', 'medicines', 'orders', 'form'].forEach((t) => {
        document.getElementById(`tab-${t}`).classList.toggle('panel-hidden', t !== tabName);
    });
    tabButtons.forEach((btn) => {
        const active = btn.dataset.tab === tabName;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
    });
}

function revokePreviewObjectUrl() {
    if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
    }
}

function clearSelectedImageFile() {
    selectedImageFile = null;
    medicineImageFileInput.value = '';
    revokePreviewObjectUrl();
}

function resetForm() {
    editingId = null;
    editingOriginalImage = null;
    clearSelectedImageFile();
    recordForm.reset();
    medicineActiveInput.checked = true;
    medicineStockInput.value = '0';
    formHeading.textContent = 'Add New Medicine';
    submitRecordButton.textContent = 'Save Medicine';
    navFormLabel.textContent = 'Add Medicine';
    imagePreviewWrap.classList.add('panel-hidden');
    duplicateWarning.classList.add('panel-hidden');
}

function updateImagePreview() {
    if (selectedImageFile) {
        revokePreviewObjectUrl();
        previewObjectUrl = URL.createObjectURL(selectedImageFile);
        imagePreview.src = previewObjectUrl;
        imagePreviewWrap.classList.remove('panel-hidden');
        return;
    }
    const url = medicineImageInput.value.trim();
    if (url && /^https?:\/\//i.test(url)) {
        imagePreview.src = url;
        imagePreviewWrap.classList.remove('panel-hidden');
    } else {
        imagePreview.removeAttribute('src');
        imagePreviewWrap.classList.add('panel-hidden');
    }
}

function getStoragePathFromUrl(publicUrl) {
    if (!publicUrl || typeof publicUrl !== 'string') return null;
    const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
    const idx = publicUrl.indexOf(marker);
    if (idx === -1) return null;
    const pathPart = publicUrl.slice(idx + marker.length).split('?')[0];
    return pathPart ? decodeURIComponent(pathPart) : null;
}

async function removeStorageImageIfUnused(imageUrl, excludeId = null) {
    const path = getStoragePathFromUrl(imageUrl);
    if (!path) return;
    const stillUsed = medicines.some((m) => m.id !== excludeId && m.image_path === imageUrl);
    if (stillUsed) return;
    const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([path]);
    if (error) console.warn('Storage image cleanup skipped:', error.message);
}

async function uploadMedicineImage(file) {
    const extMap = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
    const ext = extMap[file.type] || 'jpg';
    const rand = Math.random().toString(36).slice(2, 8);
    const filePath = `medicines/${Date.now()}-${rand}.${ext}`;

    const { error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type
        });

    if (error) {
        return { url: null, error };
    }

    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
    return { url: data?.publicUrl || null, error: null };
}

imagePreview.addEventListener('error', () => {
    imagePreviewWrap.classList.add('panel-hidden');
});

function checkDuplicateName() {
    const name = medicineNameInput.value.trim().toLowerCase();
    if (!name) {
        duplicateWarning.classList.add('panel-hidden');
        return;
    }
    const exists = medicines.some(
        (m) => m.id !== editingId && String(m.name || '').trim().toLowerCase() === name
    );
    if (exists) {
        duplicateWarning.textContent = `Warning: A medicine named "${medicineNameInput.value.trim()}" already exists.`;
        duplicateWarning.classList.remove('panel-hidden');
    } else {
        duplicateWarning.classList.add('panel-hidden');
    }
}

function updateStats() {
    const total = medicines.length;
    const active = medicines.filter((m) => m.is_active).length;
    const hidden = total - active;
    const avg = total ? medicines.reduce((s, m) => s + Number(m.price || 0), 0) / total : 0;

    statTotal.textContent = String(total);
    statAvgPrice.textContent = `Avg: ${formatPrice(avg)}`;
    statActive.textContent = String(active);
    if (stockAvailable) {
        const lowCount = medicines.filter((m) => Number(m.stock_qty || 0) > 0 && Number(m.stock_qty || 0) <= 5).length;
        const outCount = medicines.filter((m) => Number(m.stock_qty || 0) <= 0).length;
        statHiddenSub.textContent = `${hidden} hidden • ${lowCount} low • ${outCount} out`;
    } else {
        statHiddenSub.textContent = `${hidden} hidden`;
    }
    navMedCount.textContent = String(total);

    const pending = orders.filter((o) => o.status === 'pending').length;
    const completed = orders.filter((o) => o.status === 'completed');
    const revenue = completed.reduce((s, o) => s + Number(o.total_amount || 0), 0);

    statPending.textContent = ordersAvailable ? String(pending) : '—';
    statTotalOrdersSub.textContent = ordersAvailable ? `${orders.length} total orders` : 'Setup required';
    statRevenue.textContent = ordersAvailable ? formatPrice(revenue) : '—';
    statCompletedSub.textContent = ordersAvailable ? `${completed.length} completed` : 'Setup required';
    navOrderCount.textContent = ordersAvailable ? String(pending) : '!';
    navOrderCount.classList.toggle('warn', !ordersAvailable || pending > 0);

    renderRecentOrders();
}

function renderRecentOrders() {
    recentOrdersBody.innerHTML = '';

    if (!ordersAvailable) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 4;
        cell.className = 'empty-cell';
        cell.textContent = 'Run accounts/supabase-setup.sql in Supabase to track orders here.';
        row.appendChild(cell);
        recentOrdersBody.appendChild(row);
        return;
    }

    const recent = orders.slice(0, 5);
    if (recent.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 4;
        cell.className = 'empty-cell';
        cell.textContent = 'No orders received yet.';
        row.appendChild(cell);
        recentOrdersBody.appendChild(row);
        return;
    }

    for (const o of recent) {
        const row = document.createElement('tr');
        const c1 = document.createElement('td');
        c1.textContent = o.order_code;
        const c2 = document.createElement('td');
        c2.textContent = o.customer_name;
        const c3 = document.createElement('td');
        c3.className = 'price-text';
        c3.textContent = formatPrice(o.total_amount);
        const c4 = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = `badge badge-${o.status}`;
        badge.textContent = o.status;
        c4.appendChild(badge);
        row.append(c1, c2, c3, c4);
        recentOrdersBody.appendChild(row);
    }
}

function getFilteredMedicines() {
    const query = searchInput.value.trim().toLowerCase();
    const filter = statusFilter.value;
    const sort = sortSelect.value;

    const list = medicines.filter((med) => {
        const qty = Number(med.stock_qty ?? 0);
        if (filter === 'active' && !med.is_active) return false;
        if (filter === 'hidden' && med.is_active) return false;
        if (filter === 'low-stock' && (!stockAvailable || qty <= 0 || qty > 5)) return false;
        if (filter === 'out-of-stock' && (!stockAvailable || qty > 0)) return false;
        if (!query) return true;
        return (
            String(med.id).includes(query) ||
            String(med.name || '').toLowerCase().includes(query) ||
            String(med.description || '').toLowerCase().includes(query)
        );
    });

    if (sort === 'name-asc') list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    else if (sort === 'price-asc') list.sort((a, b) => Number(a.price) - Number(b.price));
    else if (sort === 'price-desc') list.sort((a, b) => Number(b.price) - Number(a.price));
    else list.sort((a, b) => Number(b.id) - Number(a.id));

    return list;
}

function updateBulkBar(filtered) {
    const count = selectedIds.size;
    bulkBar.classList.toggle('panel-hidden', count === 0);
    bulkCount.textContent = `${count} selected`;
    selectAllCheckbox.checked = filtered.length > 0 && filtered.every((m) => selectedIds.has(m.id));
}

function renderRecords() {
    const filtered = getFilteredMedicines();
    recordsTableBody.innerHTML = '';

    if (filtered.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 7;
        cell.className = 'empty-cell';
        cell.textContent = medicines.length === 0
            ? 'No medicines added yet. Click "+ Add Medicine" to start.'
            : 'No medicines match your search or filter.';
        row.appendChild(cell);
        recordsTableBody.appendChild(row);
        updateBulkBar(filtered);
        return;
    }

    for (const med of filtered) {
        const row = document.createElement('tr');

        const chkCell = document.createElement('td');
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = selectedIds.has(med.id);
        chk.setAttribute('aria-label', `Select ${med.name}`);
        chk.addEventListener('change', () => {
            if (chk.checked) selectedIds.add(med.id);
            else selectedIds.delete(med.id);
            updateBulkBar(filtered);
        });
        chkCell.appendChild(chk);

        const nameCell = document.createElement('td');
        const medWrap = document.createElement('div');
        medWrap.className = 'med-cell';
        if (med.image_path && /^https?:\/\//i.test(med.image_path)) {
            const img = document.createElement('img');
            img.src = med.image_path;
            img.alt = '';
            img.className = 'med-thumb';
            img.addEventListener('error', () => img.remove());
            medWrap.appendChild(img);
        }
        const info = document.createElement('div');
        const nm = document.createElement('span');
        nm.className = 'med-name';
        nm.textContent = med.name;
        const idTag = document.createElement('span');
        idTag.className = 'med-id';
        idTag.textContent = `#${med.id}`;
        info.append(nm, idTag);
        medWrap.appendChild(info);
        nameCell.appendChild(medWrap);

        const descCell = document.createElement('td');
        descCell.textContent = med.description;

        const priceCell = document.createElement('td');
        priceCell.className = 'price-text';
        priceCell.textContent = formatPrice(med.price);

        const stockCell = document.createElement('td');
        if (stockAvailable) {
            const qty = Math.max(0, Math.floor(Number(med.stock_qty || 0)));
            const ctrl = document.createElement('div');
            ctrl.className = 'stock-control';

            const minusBtn = document.createElement('button');
            minusBtn.type = 'button';
            minusBtn.className = 'stock-btn';
            minusBtn.textContent = '−';
            minusBtn.setAttribute('aria-label', `Decrease stock for ${med.name}`);
            minusBtn.disabled = qty <= 0;
            minusBtn.addEventListener('click', () => adjustStock(med, -1, ctrl));

            const qtySpan = document.createElement('span');
            qtySpan.className = `stock-val${qty === 0 ? ' is-out' : qty <= 5 ? ' is-low' : ''}`;
            qtySpan.textContent = String(qty);

            const plusBtn = document.createElement('button');
            plusBtn.type = 'button';
            plusBtn.className = 'stock-btn';
            plusBtn.textContent = '+';
            plusBtn.setAttribute('aria-label', `Increase stock for ${med.name}`);
            plusBtn.addEventListener('click', () => adjustStock(med, 1, ctrl));

            ctrl.append(minusBtn, qtySpan, plusBtn);
            stockCell.appendChild(ctrl);
        } else {
            stockCell.textContent = '—';
        }

        const statusCell = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = `badge ${med.is_active ? 'badge-active' : 'badge-hidden'}`;
        badge.textContent = med.is_active ? 'Active' : 'Hidden';
        statusCell.appendChild(badge);

        const actionCell = document.createElement('td');
        const group = document.createElement('div');
        group.className = 'action-group';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-ghost btn-xs';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => startEdit(med));

        const dupBtn = document.createElement('button');
        dupBtn.type = 'button';
        dupBtn.className = 'btn-ghost btn-xs';
        dupBtn.textContent = 'Copy';
        dupBtn.addEventListener('click', () => duplicateRecord(med));

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'btn-outline btn-xs';
        toggleBtn.textContent = med.is_active ? 'Hide' : 'Show';
        toggleBtn.addEventListener('click', () => toggleActive(med, toggleBtn));

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn-danger btn-xs';
        deleteBtn.textContent = 'Delete';
        deleteBtn.addEventListener('click', () => deleteRecord(med, deleteBtn));

        group.append(editBtn, dupBtn, toggleBtn, deleteBtn);
        actionCell.appendChild(group);

        row.append(chkCell, nameCell, descCell, priceCell, stockCell, statusCell, actionCell);
        recordsTableBody.appendChild(row);
    }

    updateBulkBar(filtered);
}

function renderOrders() {
    ordersTableBody.innerHTML = '';

    if (!ordersAvailable) {
        ordersSetupNotice.classList.remove('panel-hidden');
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 6;
        cell.className = 'empty-cell';
        cell.textContent = 'Orders table not found yet. Run accounts/supabase-setup.sql in Supabase to create it.';
        row.appendChild(cell);
        ordersTableBody.appendChild(row);
        return;
    }

    ordersSetupNotice.classList.add('panel-hidden');

    const filtered = getFilteredOrders();

    if (filtered.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 6;
        cell.className = 'empty-cell';
        cell.textContent = orders.length === 0 ? 'No customer orders yet.' : 'No orders match your filter.';
        row.appendChild(cell);
        ordersTableBody.appendChild(row);
        return;
    }

    for (const o of filtered) {
        const row = document.createElement('tr');

        const cOrder = document.createElement('td');
        const codeEl = document.createElement('strong');
        codeEl.textContent = o.order_code;
        const dateEl = document.createElement('span');
        dateEl.className = 'order-meta';
        dateEl.textContent = formatDate(o.created_at);
        cOrder.append(codeEl, dateEl);

        const cCust = document.createElement('td');
        const custEl = document.createElement('strong');
        custEl.textContent = o.customer_name;
        const phoneEl = document.createElement('span');
        phoneEl.className = 'order-meta';
        const phoneLink = document.createElement('a');
        phoneLink.href = `tel:${String(o.customer_phone || '').replace(/\s+/g, '')}`;
        phoneLink.textContent = o.customer_phone;
        phoneEl.appendChild(phoneLink);
        cCust.append(custEl, phoneEl);

        const cItems = document.createElement('td');
        const ul = document.createElement('ul');
        ul.className = 'order-items-mini';
        const items = Array.isArray(o.items) ? o.items : [];
        for (const it of items) {
            const li = document.createElement('li');
            const qty = Number(it.qty || 0);
            const price = Number(it.price || 0);
            li.textContent = `${it.name || 'Item'} × ${qty} (${formatPrice(price * qty)})`;
            ul.appendChild(li);
        }
        cItems.appendChild(ul);
        if (o.note) {
            const noteEl = document.createElement('span');
            noteEl.className = 'order-meta';
            noteEl.textContent = `Note: ${o.note}`;
            cItems.appendChild(noteEl);
        }

        const cFulfill = document.createElement('td');
        const typeEl = document.createElement('strong');
        typeEl.textContent = o.order_type === 'delivery' ? 'Home Delivery' : 'Store Pickup';
        cFulfill.appendChild(typeEl);
        if (o.order_type === 'delivery' && o.delivery_address) {
            const addrEl = document.createElement('span');
            addrEl.className = 'order-meta';
            addrEl.textContent = o.delivery_address;
            cFulfill.appendChild(addrEl);
        }

        const cTotal = document.createElement('td');
        cTotal.className = 'price-text';
        cTotal.textContent = formatPrice(o.total_amount);

        const cAct = document.createElement('td');
        const grp = document.createElement('div');
        grp.className = 'action-group';

        const sel = document.createElement('select');
        sel.className = 'status-select';
        sel.setAttribute('aria-label', `Status for ${o.order_code}`);
        for (const st of ORDER_STATUSES) {
            const opt = document.createElement('option');
            opt.value = st;
            opt.textContent = st.charAt(0).toUpperCase() + st.slice(1);
            opt.selected = o.status === st;
            sel.appendChild(opt);
        }
        sel.addEventListener('change', () => updateOrderStatus(o, sel.value));

        const cleanPhoneRaw = String(o.customer_phone || '').replace(/\D/g, '');
        if (cleanPhoneRaw.length >= 10) {
            const callBtn = document.createElement('a');
            callBtn.className = 'btn-primary btn-xs';
            callBtn.href = `tel:${cleanPhoneRaw.length === 10 ? `+91${cleanPhoneRaw}` : cleanPhoneRaw}`;
            callBtn.textContent = 'Call';
            callBtn.style.textDecoration = 'none';
            grp.append(sel, callBtn);
        } else {
            grp.append(sel);
        }

        const printBtn = document.createElement('button');
        printBtn.type = 'button';
        printBtn.className = 'btn-ghost btn-xs';
        printBtn.textContent = 'Print';
        printBtn.addEventListener('click', () => printSingleOrder(o));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-danger btn-xs';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => deleteOrder(o, delBtn));

        grp.append(printBtn, delBtn);
        cAct.appendChild(grp);

        row.append(cOrder, cCust, cItems, cFulfill, cTotal, cAct);
        ordersTableBody.appendChild(row);
    }
}

async function loadMedicines() {
    const { data, error } = await supabase
        .from('medicines')
        .select('*')
        .order('id', { ascending: false });

    if (error) {
        setStatus(`Failed to load medicines: ${error.message}`, 'error');
        recordsTableBody.innerHTML = '<tr><td colspan="7" class="empty-cell">Unable to load records.</td></tr>';
        return;
    }

    medicines = data || [];
    stockAvailable = medicines.length === 0
        ? stockAvailable
        : Object.prototype.hasOwnProperty.call(medicines[0], 'stock_qty');
    if (stockSetupNotice) {
        stockSetupNotice.classList.toggle('panel-hidden', stockAvailable);
    }
    selectedIds = new Set([...selectedIds].filter((id) => medicines.some((m) => m.id === id)));
    updateStats();
    renderRecords();
}

async function loadOrders() {
    const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        const msg = String(error.message || '').toLowerCase();
        const isMissingTable =
            error.code === '42P01' ||
            error.code === 'PGRST205' ||
            msg.includes('does not exist') ||
            msg.includes('could not find the table');

        orders = [];
        if (isMissingTable) {
            ordersAvailable = false;
            updateStats();
            renderOrders();
        } else {
            ordersAvailable = true;
            setStatus(`Failed to load orders: ${error.message}`, 'error');
            updateStats();
            ordersSetupNotice.classList.add('panel-hidden');
            ordersTableBody.innerHTML = '<tr><td colspan="6" class="empty-cell">Unable to load orders right now. Click Refresh to try again.</td></tr>';
        }
        return;
    }

    ordersAvailable = true;
    orders = data || [];
    updateStats();
    renderOrders();
}

async function loadAll() {
    setStatus('');
    await Promise.all([loadMedicines(), loadOrders()]);
    if (ordersAvailable) subscribeOrdersRealtime();
}

function startEdit(med) {
    clearSelectedImageFile();
    editingId = med.id;
    editingOriginalImage = med.image_path || null;
    medicineNameInput.value = med.name || '';
    medicineDescriptionInput.value = med.description || '';
    medicinePriceInput.value = med.price ?? '';
    medicineStockInput.value = stockAvailable ? String(Math.max(0, Math.floor(Number(med.stock_qty ?? 0)))) : '0';
    medicineImageInput.value = med.image_path || '';
    medicineActiveInput.checked = Boolean(med.is_active);
    formHeading.textContent = `Edit Medicine (#${med.id})`;
    submitRecordButton.textContent = 'Update Medicine';
    navFormLabel.textContent = 'Edit Medicine';
    updateImagePreview();
    duplicateWarning.classList.add('panel-hidden');
    showTab('form');
    medicineNameInput.focus();
}

function duplicateRecord(med) {
    resetForm();
    medicineNameInput.value = `${med.name} (Copy)`;
    medicineDescriptionInput.value = med.description || '';
    medicinePriceInput.value = med.price ?? '';
    medicineStockInput.value = stockAvailable ? String(Math.max(0, Math.floor(Number(med.stock_qty ?? 0)))) : '0';
    medicineImageInput.value = med.image_path || '';
    medicineActiveInput.checked = false;
    formHeading.textContent = 'Add Copy of Medicine';
    updateImagePreview();
    showTab('form');
    medicineNameInput.focus();
}

async function adjustStock(med, delta, ctrlEl) {
    const current = Math.max(0, Math.floor(Number(med.stock_qty || 0)));
    const nextQty = Math.max(0, current + delta);
    if (nextQty === current) return;

    const buttons = ctrlEl.querySelectorAll('button');
    buttons.forEach((b) => { b.disabled = true; });

    const { error } = await supabase
        .from('medicines')
        .update({ stock_qty: nextQty })
        .eq('id', med.id);

    if (error) {
        buttons.forEach((b) => { b.disabled = false; });
        showToast(`Stock update failed: ${error.message}`, 'error');
        return;
    }

    med.stock_qty = nextQty;
    updateStats();
    renderRecords();
}

async function toggleActive(med, btn) {
    btn.disabled = true;
    const nextState = !med.is_active;
    const { error } = await supabase.from('medicines').update({ is_active: nextState }).eq('id', med.id);
    btn.disabled = false;

    if (error) {
        showToast(`Update failed: ${error.message}`, 'error');
        return;
    }
    showToast(`"${med.name}" is now ${nextState ? 'Active' : 'Hidden'}.`, 'success');
    await loadMedicines();
}

async function deleteRecord(med, btn) {
    if (!confirm(`Delete "${med.name}" permanently?`)) return;
    btn.disabled = true;
    const { error } = await supabase.from('medicines').delete().eq('id', med.id);
    btn.disabled = false;

    if (error) {
        showToast(`Delete failed: ${error.message}`, 'error');
        return;
    }
    if (editingId === med.id) resetForm();
    selectedIds.delete(med.id);
    if (med.image_path) await removeStorageImageIfUnused(med.image_path, med.id);
    showToast(`Deleted "${med.name}".`, 'success');
    await loadMedicines();
}

async function bulkUpdateActive(isActive) {
    const ids = [...selectedIds];
    if (!ids.length) return;
    const { error } = await supabase.from('medicines').update({ is_active: isActive }).in('id', ids);
    if (error) {
        showToast(`Bulk update failed: ${error.message}`, 'error');
        return;
    }
    selectedIds.clear();
    showToast(`Updated ${ids.length} medicine(s) to ${isActive ? 'Active' : 'Hidden'}.`, 'success');
    await loadMedicines();
}

async function bulkDelete() {
    const ids = [...selectedIds];
    if (!ids.length) return;
    if (!confirm(`Delete ${ids.length} selected medicine(s) permanently?`)) return;
    const toRemoveImages = medicines
        .filter((m) => ids.includes(m.id) && m.image_path)
        .map((m) => m.image_path);
    const { error } = await supabase.from('medicines').delete().in('id', ids);
    if (error) {
        showToast(`Bulk delete failed: ${error.message}`, 'error');
        return;
    }
    const idSet = new Set(ids);
    const remainingUrls = new Set(medicines.filter((m) => !idSet.has(m.id) && m.image_path).map((m) => m.image_path));
    for (const url of new Set(toRemoveImages)) {
        if (!remainingUrls.has(url)) {
            const path = getStoragePathFromUrl(url);
            if (path) {
                const { error: rmErr } = await supabase.storage.from(STORAGE_BUCKET).remove([path]);
                if (rmErr) console.warn('Storage image cleanup skipped:', rmErr.message);
            }
        }
    }
    selectedIds.clear();
    showToast(`Deleted ${ids.length} medicine(s).`, 'success');
    await loadMedicines();
}

async function restockOrderItems(items) {
    if (!stockAvailable || !Array.isArray(items) || !items.length) return;
    let restockedCount = 0;
    for (const item of items) {
        const addQty = Math.floor(Number(item.qty || 0));
        if (addQty <= 0) continue;
        const med = medicines.find((m) => String(m.id) === String(item.id));
        if (!med) continue;
        const nextQty = Math.max(0, Math.floor(Number(med.stock_qty || 0))) + addQty;
        const { error } = await supabase.from('medicines').update({ stock_qty: nextQty }).eq('id', med.id);
        if (!error) {
            med.stock_qty = nextQty;
            restockedCount += 1;
        }
    }
    if (restockedCount > 0) {
        await loadMedicines();
    }
}

async function updateOrderStatus(order, status) {
    const prevStatus = order.status;
    const { error } = await supabase.from('orders').update({ status }).eq('id', order.id);
    if (error) {
        showToast(`Order update failed: ${error.message}`, 'error');
        await loadOrders();
        return;
    }

    if (status === 'cancelled' && prevStatus !== 'cancelled' && stockAvailable && Array.isArray(order.items) && order.items.length > 0) {
        const shouldRestock = confirm(`Order ${order.order_code} marked Cancelled.\nReturn the ordered quantities back to stock?`);
        if (shouldRestock) {
            await restockOrderItems(order.items);
            showToast(`Order ${order.order_code} cancelled and items restocked.`, 'success');
            await loadOrders();
            return;
        }
    }

    showToast(`Order ${order.order_code} marked ${status}.`, 'success');
    await loadOrders();
}

async function deleteOrder(order, btn) {
    if (!confirm(`Delete order ${order.order_code}?`)) return;
    btn.disabled = true;
    const { error } = await supabase.from('orders').delete().eq('id', order.id);
    btn.disabled = false;
    if (error) {
        showToast(`Delete failed: ${error.message}`, 'error');
        return;
    }
    showToast(`Deleted order ${order.order_code}.`, 'success');
    await loadOrders();
}

const printArea = document.getElementById('printArea');

function getFilteredOrders() {
    const q = orderSearchInput.value.trim().toLowerCase();
    const filter = orderStatusFilter.value;
    return orders.filter((o) => {
        if (filter !== 'all' && o.status !== filter) return false;
        if (!q) return true;
        return (
            String(o.order_code || '').toLowerCase().includes(q) ||
            String(o.customer_name || '').toLowerCase().includes(q) ||
            String(o.customer_phone || '').toLowerCase().includes(q)
        );
    });
}

function createPrintHeader(title, subtitle) {
    const header = document.createElement('div');
    header.className = 'print-header';

    const store = document.createElement('h1');
    store.textContent = 'Rajiv Medical Hall';

    const addr = document.createElement('p');
    addr.className = 'print-store-meta';
    addr.textContent = 'Near Police Station, Block Road, Bisrampur, Sordiha, Jharkhand • Ph: +91 62025 26393, +91 96614 83872';

    const heading = document.createElement('h2');
    heading.textContent = title;

    const sub = document.createElement('p');
    sub.className = 'print-sub';
    const stamp = new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    sub.textContent = `${subtitle} • Printed: ${stamp}`;

    header.append(store, addr, heading, sub);
    return header;
}

function triggerPrint(title, node) {
    if (!printArea) return;
    printArea.innerHTML = '';
    printArea.appendChild(node);

    const prevTitle = document.title;
    document.title = title;
    window.print();
    setTimeout(() => {
        document.title = prevTitle;
    }, 300);
}

function printMedicinesReport() {
    const rows = getFilteredMedicines();
    if (!rows.length) {
        showToast('No medicines to print.', 'error');
        return;
    }

    const wrap = document.createElement('div');
    const filterLabel = statusFilter.value === 'all' ? 'All statuses' : statusFilter.options[statusFilter.selectedIndex].text;
    wrap.appendChild(createPrintHeader('Medicines Catalog & Stock Report', `${rows.length} medicine(s) • ${filterLabel}`));

    const table = document.createElement('table');
    table.className = 'print-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['ID', 'Medicine Name', 'Description', 'Price', 'Stock', 'Status'].forEach((label) => {
        const th = document.createElement('th');
        th.textContent = label;
        headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const m of rows) {
        const tr = document.createElement('tr');
        const cells = [
            `#${m.id}`,
            m.name || '',
            m.description || '',
            formatPrice(m.price),
            stockAvailable ? String(Math.max(0, Math.floor(Number(m.stock_qty || 0)))) : '—',
            m.is_active ? 'Active' : 'Hidden'
        ];
        cells.forEach((val, idx) => {
            const td = document.createElement('td');
            td.textContent = val;
            if (idx === 3 || idx === 4) td.className = 'print-nowrap';
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);

    triggerPrint('Rajiv Medical Hall - Medicines List', wrap);
}

function printOrdersReport() {
    if (!ordersAvailable) {
        showToast('Orders table is not set up yet.', 'error');
        return;
    }
    const rows = getFilteredOrders();
    if (!rows.length) {
        showToast('No orders to print.', 'error');
        return;
    }

    const totalSum = rows.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const filterLabel = orderStatusFilter.value === 'all' ? 'All orders' : orderStatusFilter.options[orderStatusFilter.selectedIndex].text;

    const wrap = document.createElement('div');
    wrap.appendChild(createPrintHeader(
        'Customer Orders Report',
        `${rows.length} order(s) • ${filterLabel} • Total: ${formatPrice(totalSum)}`
    ));

    const table = document.createElement('table');
    table.className = 'print-table';

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['Order & Date', 'Customer', 'Items', 'Fulfillment', 'Total', 'Status'].forEach((label) => {
        const th = document.createElement('th');
        th.textContent = label;
        headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const o of rows) {
        const tr = document.createElement('tr');

        const c1 = document.createElement('td');
        c1.textContent = `${o.order_code}${o.created_at ? `\n${formatDate(o.created_at)}` : ''}`;
        c1.className = 'print-preline print-nowrap';

        const c2 = document.createElement('td');
        c2.textContent = `${o.customer_name || ''}\n${o.customer_phone || ''}`;
        c2.className = 'print-preline print-nowrap';

        const c3 = document.createElement('td');
        const items = Array.isArray(o.items) ? o.items : [];
        c3.textContent = items.map((it) => `${it.name || 'Item'} × ${Number(it.qty || 0)} (${formatPrice(Number(it.price || 0) * Number(it.qty || 0))})`).join('\n');
        if (o.note) c3.textContent += `\nNote: ${o.note}`;
        c3.className = 'print-preline';

        const c4 = document.createElement('td');
        c4.textContent = o.order_type === 'delivery'
            ? `Home Delivery${o.delivery_address ? `\n${o.delivery_address}` : ''}`
            : 'Store Pickup';
        c4.className = 'print-preline';

        const c5 = document.createElement('td');
        c5.textContent = formatPrice(o.total_amount);
        c5.className = 'print-nowrap';

        const c6 = document.createElement('td');
        c6.textContent = String(o.status || 'pending').replace(/^./, (ch) => ch.toUpperCase());
        c6.className = 'print-nowrap';

        tr.append(c1, c2, c3, c4, c5, c6);
        tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);

    triggerPrint('Rajiv Medical Hall - Orders Report', wrap);
}

function printSingleOrder(order) {
    const wrap = document.createElement('div');
    wrap.className = 'print-receipt';
    wrap.appendChild(createPrintHeader(`Order Slip: ${order.order_code}`, `Status: ${String(order.status || 'pending').toUpperCase()}`));

    const info = document.createElement('div');
    info.className = 'print-info-grid';
    const fields = [
        ['Customer', order.customer_name || '—'],
        ['Phone', order.customer_phone || '—'],
        ['Date', formatDate(order.created_at) || '—'],
        ['Type', order.order_type === 'delivery' ? 'Home Delivery' : 'Store Pickup']
    ];
    if (order.order_type === 'delivery' && order.delivery_address) {
        fields.push(['Address', order.delivery_address]);
    }
    if (order.note) {
        fields.push(['Note', order.note]);
    }
    for (const [k, v] of fields) {
        const row = document.createElement('p');
        const label = document.createElement('strong');
        label.textContent = `${k}: `;
        row.append(label, document.createTextNode(v));
        info.appendChild(row);
    }
    wrap.appendChild(info);

    const table = document.createElement('table');
    table.className = 'print-table';
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    ['Medicine', 'Price', 'Qty', 'Amount'].forEach((lbl) => {
        const th = document.createElement('th');
        th.textContent = lbl;
        hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    const items = Array.isArray(order.items) ? order.items : [];
    for (const it of items) {
        const tr = document.createElement('tr');
        const qty = Number(it.qty || 0);
        const price = Number(it.price || 0);
        [it.name || 'Item', formatPrice(price), String(qty), formatPrice(price * qty)].forEach((val, idx) => {
            const td = document.createElement('td');
            td.textContent = val;
            if (idx > 0) td.className = 'print-nowrap';
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);

    const total = document.createElement('p');
    total.className = 'print-grand-total';
    total.textContent = `Total Amount: ${formatPrice(order.total_amount)}  (Cash at store / COD)`;
    wrap.appendChild(total);

    const foot = document.createElement('p');
    foot.className = 'print-footer-note';
    foot.textContent = 'Thank you for choosing Rajiv Medical Hall — Your Health, Our Priority.';
    wrap.appendChild(foot);

    triggerPrint(`Order ${order.order_code} - Rajiv Medical Hall`, wrap);
}

// Wire events
loginButton.addEventListener('click', () => { window.location.href = './login.html'; });
logoutButton.addEventListener('click', async () => {
    unsubscribeOrdersRealtime();
    const { error } = await supabase.auth.signOut();
    if (error) { setStatus(`Logout failed: ${error.message}`, 'error'); return; }
    window.location.href = './login.html';
});

if (soundToggleBtn) {
    updateSoundButton();
    soundToggleBtn.addEventListener('click', () => {
        soundEnabled = !soundEnabled;
        try { localStorage.setItem('rmh_admin_sound', soundEnabled ? 'on' : 'off'); } catch {}
        updateSoundButton();
        if (soundEnabled) playNewOrderChime();
    });
}

tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
        if (btn.dataset.tab === 'form' && editingId === null) resetForm();
        showTab(btn.dataset.tab);
    });
});

document.getElementById('refreshAllBtn').addEventListener('click', async () => {
    await loadAll();
    showToast('Dashboard refreshed.', 'success');
});
document.getElementById('qaAddMed').addEventListener('click', () => { resetForm(); showTab('form'); medicineNameInput.focus(); });
document.getElementById('qaViewOrders').addEventListener('click', () => showTab('orders'));
document.getElementById('qaPrintMeds').addEventListener('click', printMedicinesReport);
document.getElementById('qaPrintOrders').addEventListener('click', printOrdersReport);
document.getElementById('newMedBtn').addEventListener('click', () => { resetForm(); showTab('form'); medicineNameInput.focus(); });
document.getElementById('printMedsBtn').addEventListener('click', printMedicinesReport);
document.getElementById('printOrdersBtn').addEventListener('click', printOrdersReport);

document.getElementById('refreshButton').addEventListener('click', async () => {
    await loadMedicines();
    showToast('Medicines refreshed.', 'success');
});
document.getElementById('refreshOrdersBtn').addEventListener('click', async () => {
    await loadOrders();
    showToast('Orders refreshed.', 'success');
});

searchInput.addEventListener('input', () => { selectedIds.clear(); renderRecords(); });
statusFilter.addEventListener('change', () => { selectedIds.clear(); renderRecords(); });
sortSelect.addEventListener('change', renderRecords);
orderSearchInput.addEventListener('input', renderOrders);
orderStatusFilter.addEventListener('change', renderOrders);

selectAllCheckbox.addEventListener('change', () => {
    const filtered = getFilteredMedicines();
    if (selectAllCheckbox.checked) filtered.forEach((m) => selectedIds.add(m.id));
    else filtered.forEach((m) => selectedIds.delete(m.id));
    renderRecords();
});

document.getElementById('bulkShowBtn').addEventListener('click', () => bulkUpdateActive(true));
document.getElementById('bulkHideBtn').addEventListener('click', () => bulkUpdateActive(false));
document.getElementById('bulkDeleteBtn').addEventListener('click', bulkDelete);
document.getElementById('bulkClearBtn').addEventListener('click', () => { selectedIds.clear(); renderRecords(); });

medicineImageFileInput.addEventListener('change', () => {
    const file = medicineImageFileInput.files && medicineImageFileInput.files[0];
    if (!file) {
        clearSelectedImageFile();
        updateImagePreview();
        return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        clearSelectedImageFile();
        updateImagePreview();
        showToast('Please select a JPG, PNG, or WebP image.', 'error');
        return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
        clearSelectedImageFile();
        updateImagePreview();
        showToast('Image is too large. Please choose a photo under 2 MB.', 'error');
        return;
    }
    selectedImageFile = file;
    updateImagePreview();
});

removeImageBtn.addEventListener('click', () => {
    clearSelectedImageFile();
    medicineImageInput.value = '';
    updateImagePreview();
});

medicineImageInput.addEventListener('input', () => {
    if (selectedImageFile) clearSelectedImageFile();
    updateImagePreview();
});
medicineNameInput.addEventListener('input', checkDuplicateName);
cancelEditButton.addEventListener('click', () => { resetForm(); showTab('medicines'); });

recordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = medicineNameInput.value.trim();
    const description = medicineDescriptionInput.value.trim();
    const rawPrice = medicinePriceInput.value.trim();
    const price = Number(rawPrice);
    const rawStock = medicineStockInput.value.trim();
    const stock_qty = rawStock === '' ? NaN : Number(rawStock);
    let image_path = medicineImageInput.value.trim() || null;
    const is_active = medicineActiveInput.checked;

    if (!name) {
        showToast('Please enter the medicine name.', 'error');
        medicineNameInput.focus();
        return;
    }

    if (!description) {
        showToast('Please enter a short description.', 'error');
        medicineDescriptionInput.focus();
        return;
    }

    if (rawPrice === '' || !Number.isFinite(price) || price < 0) {
        showToast('Please enter a valid price (0 or higher).', 'error');
        medicinePriceInput.focus();
        return;
    }

    if (stockAvailable && (!Number.isInteger(stock_qty) || stock_qty < 0)) {
        showToast('Please enter a valid stock quantity (whole number 0 or higher).', 'error');
        medicineStockInput.focus();
        return;
    }

    if (!selectedImageFile && image_path && !/^https?:\/\//i.test(image_path)) {
        showToast('Image URL must start with http:// or https://', 'error');
        medicineImageInput.focus();
        return;
    }

    submitRecordButton.disabled = true;

    let newlyUploadedUrl = null;
    if (selectedImageFile) {
        submitRecordButton.textContent = 'Uploading image...';
        const upload = await uploadMedicineImage(selectedImageFile);
        if (upload.error || !upload.url) {
            submitRecordButton.disabled = false;
            submitRecordButton.textContent = editingId !== null ? 'Update Medicine' : 'Save Medicine';
            const msg = upload.error ? upload.error.message : 'Could not get image URL.';
            showToast(`Image upload failed: ${msg}. Please check Supabase Storage setup.`, 'error');
            return;
        }
        image_path = upload.url;
        newlyUploadedUrl = upload.url;
    }

    submitRecordButton.textContent = editingId !== null ? 'Updating...' : 'Saving...';

    const payload = stockAvailable
        ? { name, description, price, stock_qty, image_path, is_active }
        : { name, description, price, image_path, is_active };
    const result = editingId !== null
        ? await supabase.from('medicines').update(payload).eq('id', editingId).select()
        : await supabase.from('medicines').insert([payload]).select();

    submitRecordButton.disabled = false;

    if (result.error) {
        if (newlyUploadedUrl) await removeStorageImageIfUnused(newlyUploadedUrl);
        submitRecordButton.textContent = editingId !== null ? 'Update Medicine' : 'Save Medicine';
        showToast(`Save failed: ${result.error.message}`, 'error');
        return;
    }

    const oldImage = editingOriginalImage;
    const savedId = editingId;
    const action = editingId !== null ? 'Updated' : 'Added';
    if (savedId !== null && oldImage && oldImage !== image_path) {
        await removeStorageImageIfUnused(oldImage, savedId);
    }
    resetForm();
    showTab('medicines');
    showToast(`${action} "${name}".`, 'success');
    await loadMedicines();
});

// Initialize session
const { data: { session } } = await supabase.auth.getSession();

if (session) {
    logoutButton.classList.remove('panel-hidden');
    loginButton.classList.add('panel-hidden');
    dashboardContent.classList.remove('panel-hidden');
    loggedOutSection.classList.add('panel-hidden');
    adminEmail.textContent = `Signed in: ${session.user.email || 'Admin'}`;
    await loadAll();
} else {
    logoutButton.classList.add('panel-hidden');
    loginButton.classList.remove('panel-hidden');
    dashboardContent.classList.add('panel-hidden');
    loggedOutSection.classList.remove('panel-hidden');
}

supabase.auth.onAuthStateChange(async (_event, nextSession) => {
    if (!nextSession) {
        unsubscribeOrdersRealtime();
        logoutButton.classList.add('panel-hidden');
        loginButton.classList.remove('panel-hidden');
        dashboardContent.classList.add('panel-hidden');
        loggedOutSection.classList.remove('panel-hidden');
    } else if (dashboardContent.classList.contains('panel-hidden')) {
        logoutButton.classList.remove('panel-hidden');
        loginButton.classList.add('panel-hidden');
        dashboardContent.classList.remove('panel-hidden');
        loggedOutSection.classList.add('panel-hidden');
        adminEmail.textContent = `Signed in: ${nextSession.user.email || 'Admin'}`;
        await loadAll();
    }
});
