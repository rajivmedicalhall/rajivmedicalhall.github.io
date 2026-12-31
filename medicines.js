import { supabase } from './accounts/supabase.js';

const CART_KEY = 'rmh_cart';
const ORDER_STEPS = ['pending', 'confirmed', 'ready', 'completed'];

// Storefront elements
const grid = document.getElementById('medicinesGrid');
const searchInput = document.getElementById('medicineSearch');
const sortSelect = document.getElementById('medicineSort');
const countMessage = document.getElementById('medicinesCount');
const stateMessage = document.getElementById('medicinesState');
const storeToast = document.getElementById('storeToast');

// Cart drawer elements
const cartFab = document.getElementById('cartFab');
const cartFabCount = document.getElementById('cartFabCount');
const cartBackdrop = document.getElementById('cartBackdrop');
const cartDrawer = document.getElementById('cartDrawer');
const cartCloseBtn = document.getElementById('cartCloseBtn');
const cartActiveView = document.getElementById('cartActiveView');
const cartItemsEl = document.getElementById('cartItems');
const cartSubtotalRow = document.getElementById('cartSubtotalRow');
const cartSubtotalEl = document.getElementById('cartSubtotal');
const checkoutForm = document.getElementById('checkoutForm');
const orderTypeSelect = document.getElementById('orderType');
const deliveryAddrGroup = document.getElementById('deliveryAddressGroup');
const orderNameInput = document.getElementById('orderName');
const orderPhoneInput = document.getElementById('orderPhone');
const orderAddressInput = document.getElementById('orderAddress');
const orderNoteInput = document.getElementById('orderNote');
const placeOrderBtn = document.getElementById('placeOrderBtn');
const orderStatusEl = document.getElementById('orderStatus');
const clearCartBtn = document.getElementById('clearCartBtn');

// Order confirmation elements
const orderConfirmation = document.getElementById('orderConfirmation');
const orderConfirmCode = document.getElementById('orderConfirmCode');
const copyOrderCodeBtn = document.getElementById('copyOrderCodeBtn');
const orderConfirmMsg = document.getElementById('orderConfirmMsg');
const orderConfirmSummary = document.getElementById('orderConfirmSummary');
const orderConfirmTrackBtn = document.getElementById('orderConfirmTrackBtn');
const orderConfirmCloseBtn = document.getElementById('orderConfirmCloseBtn');

// Track order elements
const trackOrderSection = document.getElementById('track-order');
const trackOrderForm = document.getElementById('trackOrderForm');
const trackCodeInput = document.getElementById('trackCode');
const trackPhoneInput = document.getElementById('trackPhone');
const trackOrderBtn = document.getElementById('trackOrderBtn');
const trackStatusEl = document.getElementById('trackStatus');
const trackResultEl = document.getElementById('trackResult');

let allMedicines = [];
let hasLoaded = false;
let loadError = false;
let currentLang = 'en';
let cart = [];
let lastPlacedOrder = null;
let lastTrackedOrder = null;
let toastTimer = null;

try {
    const savedLang = localStorage.getItem('rmh_lang');
    if (savedLang === 'en' || savedLang === 'hi') currentLang = savedLang;
    const savedCart = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    if (Array.isArray(savedCart)) {
        cart = savedCart
            .filter((i) => i && i.id !== undefined && i.id !== null && Number(i.qty) > 0)
            .map((i) => ({
                id: i.id,
                name: String(i.name || ''),
                price: Number.isFinite(Number(i.price)) ? Math.max(0, Number(i.price)) : 0,
                qty: Math.floor(Number(i.qty))
            }))
            .filter((i) => i.qty > 0);
    }
} catch {}

const copy = {
    en: {
        loading: 'Loading medicines...',
        empty: 'No medicines are listed yet. Please check back soon or call the store.',
        noMatch: 'No medicines matched your search.',
        clearSearch: 'Clear Search',
        error: 'Unable to load medicines right now. Please try again or call us.',
        retry: 'Try Again',
        count: (shown, total) => shown === total
            ? `${total} medicine${total === 1 ? '' : 's'} available`
            : `Showing ${shown} of ${total} medicines`,
        available: 'In Store',
        inStock: (n) => `${n} in stock`,
        lowStock: (n) => `Only ${n} left!`,
        outOfStock: 'Out of Stock',
        maxStockToast: (name, n) => `Only ${n} left in stock for ${name}`,
        add: 'Add to Cart',
        addedToast: (name) => `${name} added to cart`,
        viewCart: 'View Cart',
        decQty: (name) => `Decrease quantity of ${name}`,
        incQty: (name) => `Increase quantity of ${name}`,
        cartEmpty: 'Your cart is empty. Add medicines from the list to place an order.',
        errName: 'Please enter your name.',
        errPhone: 'Please enter a valid 10-digit mobile number.',
        errAddr: 'Please enter your delivery address.',
        placing: 'Placing order...',
        orderPlacedNote: 'Your order has been received! Save your Order ID to track status. Pay cash at the store or on delivery.',
        orderSetupMissing: 'Online ordering is being set up right now. Please call the store to order.',
        orderFailed: (msg) => `Could not place order: ${msg}`,
        copied: 'Copied!',
        copy: 'Copy',
        totalLabel: 'Total',
        pickup: 'Store Pickup',
        delivery: 'Home Delivery',
        trackErrCode: 'Please enter your Order ID (e.g. RMH-123456).',
        trackErrPhone: 'Please enter the 10-digit mobile number used for the order.',
        trackChecking: 'Checking status...',
        trackNotFound: 'No matching order found. Please check your Order ID and mobile number.',
        trackSetupMissing: 'Order tracking is being set up right now. Please call the store for an update.',
        trackErrGeneric: 'Unable to check order status right now. Please try again.',
        trackRefresh: 'Refresh Status',
        trackCancelled: 'This order was cancelled. Please call the store if you have questions.',
        trackNote: 'Note',
        statuses: {
            pending: 'Pending',
            confirmed: 'Confirmed',
            ready: 'Ready',
            completed: 'Completed',
            cancelled: 'Cancelled'
        }
    },
    hi: {
        loading: 'दवाइयाँ लोड हो रही हैं...',
        empty: 'अभी कोई दवाई सूचीबद्ध नहीं है। कृपया बाद में देखें या स्टोर पर कॉल करें।',
        noMatch: 'आपकी खोज से कोई दवाई नहीं मिली।',
        clearSearch: 'खोज साफ करें',
        error: 'अभी दवाइयाँ लोड नहीं हो सकीं। कृपया दोबारा कोशिश करें या कॉल करें।',
        retry: 'दोबारा कोशिश करें',
        count: (shown, total) => shown === total
            ? `${total} दवाइयाँ उपलब्ध`
            : `${total} में से ${shown} दवाइयाँ`,
        available: 'स्टोर में उपलब्ध',
        inStock: (n) => `${n} स्टॉक में`,
        lowStock: (n) => `सिर्फ ${n} बचे हैं!`,
        outOfStock: 'स्टॉक समाप्त',
        maxStockToast: (name, n) => `${name} के सिर्फ ${n} पैक उपलब्ध हैं`,
        add: 'कार्ट में जोड़ें',
        addedToast: (name) => `${name} कार्ट में जोड़ा गया`,
        viewCart: 'कार्ट देखें',
        decQty: (name) => `${name} की मात्रा घटाएं`,
        incQty: (name) => `${name} की मात्रा बढ़ाएं`,
        cartEmpty: 'आपका कार्ट खाली है। ऑर्डर करने के लिए सूची से दवाइयाँ जोड़ें।',
        errName: 'कृपया अपना नाम लिखें।',
        errPhone: 'कृपया सही 10 अंकों का मोबाइल नंबर भरें।',
        errAddr: 'कृपया डिलीवरी का पता भरें।',
        placing: 'ऑर्डर दर्ज किया जा रहा है...',
        orderPlacedNote: 'आपका ऑर्डर मिल गया है! स्थिति देखने के लिए अपना ऑर्डर आईडी संभाल कर रखें। भुगतान स्टोर पर या डिलीवरी के समय नकद।',
        orderSetupMissing: 'ऑनलाइन ऑर्डर सेवा अभी सेट हो रही है। कृपया ऑर्डर के लिए स्टोर पर कॉल करें।',
        orderFailed: (msg) => `ऑर्डर नहीं हो सका: ${msg}`,
        copied: 'कॉपी हो गया!',
        copy: 'कॉपी',
        totalLabel: 'कुल राशि',
        pickup: 'स्टोर से लें',
        delivery: 'होम डिलीवरी',
        trackErrCode: 'कृपया अपना ऑर्डर आईडी डालें (जैसे RMH-123456)।',
        trackErrPhone: 'कृपया ऑर्डर में दिया गया 10 अंकों का मोबाइल नंबर भरें।',
        trackChecking: 'स्थिति देखी जा रही है...',
        trackNotFound: 'कोई मिलता-जुलता ऑर्डर नहीं मिला। कृपया ऑर्डर आईडी और मोबाइल नंबर दोबारा जांचें।',
        trackSetupMissing: 'ऑर्डर ट्रैकिंग अभी सेट हो रही है। जानकारी के लिए स्टोर पर कॉल करें।',
        trackErrGeneric: 'अभी ऑर्डर स्थिति नहीं देखी जा सकी। कृपया दोबारा कोशिश करें।',
        trackRefresh: 'ताज़ा करें',
        trackCancelled: 'यह ऑर्डर रद्द कर दिया गया था। किसी भी सवाल के लिए स्टोर पर कॉल करें।',
        trackNote: 'नोट',
        statuses: {
            pending: 'प्रतीक्षा में',
            confirmed: 'पुष्टि हो गई',
            ready: 'तैयार है',
            completed: 'पूरा हुआ',
            cancelled: 'रद्द'
        }
    }
};

function formatPrice(value) {
    const num = Number(value);
    return Number.isFinite(num) ? `₹${num.toFixed(num % 1 === 0 ? 0 : 2)}` : '₹0';
}

function formatDate(iso) {
    if (!iso) return '';
    try {
        return new Date(iso).toLocaleString(currentLang === 'hi' ? 'hi-IN' : 'en-IN', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return '';
    }
}

function normalizePhone(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
    return digits;
}

function normalizeOrderCode(raw) {
    const cleaned = String(raw || '').trim().toUpperCase();
    if (/^\d{6}$/.test(cleaned)) return `RMH-${cleaned}`;
    return cleaned;
}

function isMissingRpcError(error) {
    if (!error) return false;
    const msg = String(error.message || '').toLowerCase();
    return (
        error.code === 'PGRST202' ||
        error.code === '42883' ||
        msg.includes('could not find the function') ||
        (msg.includes('function') && msg.includes('does not exist'))
    );
}

function saveCart() {
    try {
        localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {}
}

function showToast(text, withCartAction = false) {
    if (!storeToast) return;
    const t = copy[currentLang] || copy.en;
    storeToast.textContent = '';

    const msg = document.createElement('span');
    msg.textContent = text;
    storeToast.appendChild(msg);

    if (withCartAction) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'toast-action-btn';
        btn.textContent = t.viewCart;
        btn.addEventListener('click', () => {
            storeToast.classList.remove('show');
            openCart();
        });
        storeToast.appendChild(btn);
    }

    storeToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        storeToast.classList.remove('show');
    }, 2800);
}

function getCartQty(id) {
    const found = cart.find((i) => String(i.id) === String(id));
    return found ? found.qty : 0;
}

function getMedStock(med) {
    if (!med || med.stock_qty === null || med.stock_qty === undefined) return null;
    const n = Number(med.stock_qty);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

function addToCart(med) {
    const t = copy[currentLang] || copy.en;
    const stock = getMedStock(med);
    const existing = cart.find((i) => String(i.id) === String(med.id));
    const nextQty = existing ? existing.qty + 1 : 1;

    if (stock !== null && nextQty > stock) {
        showToast(stock <= 0 ? `${med.name}: ${t.outOfStock}` : t.maxStockToast(med.name, stock), false);
        return;
    }

    if (existing) existing.qty += 1;
    else cart.push({ id: med.id, name: med.name, price: Number(med.price) || 0, qty: 1 });
    saveCart();
    showCartActiveView();
    renderMedicines();
    renderCart();
    focusMedControl(med.id);
    showToast(t.addedToast(med.name), true);
}

function updateQty(id, delta, refocusTarget = null) {
    const t = copy[currentLang] || copy.en;
    const idx = cart.findIndex((i) => String(i.id) === String(id));
    if (idx === -1) return;

    if (delta > 0) {
        const live = allMedicines.find((m) => String(m.id) === String(id));
        const stock = getMedStock(live);
        if (stock !== null && cart[idx].qty + delta > stock) {
            showToast(t.maxStockToast(cart[idx].name, stock), false);
            return;
        }
    }

    cart[idx].qty += delta;
    if (cart[idx].qty <= 0) cart.splice(idx, 1);
    saveCart();
    showCartActiveView();
    renderMedicines();
    renderCart();
    if (refocusTarget === 'grid') focusMedControl(id);
}

function focusMedControl(id) {
    const el = grid.querySelector(`[data-med-id="${CSS.escape(String(id))}"] button:not(:disabled)`);
    if (el) el.focus({ preventScroll: true });
}

function syncCartWithCatalog() {
    const activeMap = new Map(allMedicines.map((m) => [String(m.id), m]));
    cart = cart
        .filter((i) => {
            const live = activeMap.get(String(i.id));
            if (!live) return false;
            const stock = getMedStock(live);
            return stock === null || stock > 0;
        })
        .map((i) => {
            const live = activeMap.get(String(i.id));
            const stock = getMedStock(live);
            const qty = stock === null ? i.qty : Math.min(i.qty, stock);
            return { id: live.id, name: live.name, price: Number(live.price) || 0, qty };
        });
    saveCart();
}

function showCartActiveView() {
    orderConfirmation.classList.add('hidden');
    cartActiveView.classList.remove('hidden');
}

function openCart() {
    cartDrawer.removeAttribute('inert');
    cartDrawer.classList.add('open');
    cartBackdrop.classList.add('open');
    cartDrawer.setAttribute('aria-hidden', 'false');
    cartFab.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    cartCloseBtn.focus({ preventScroll: true });
}

function closeCart(restoreFocus = true) {
    cartDrawer.classList.remove('open');
    cartBackdrop.classList.remove('open');
    cartDrawer.setAttribute('aria-hidden', 'true');
    cartDrawer.setAttribute('inert', '');
    cartFab.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    if (orderConfirmation && !orderConfirmation.classList.contains('hidden')) {
        showCartActiveView();
        renderCart();
    }
    if (restoreFocus) cartFab.focus({ preventScroll: true });
}

function getFilteredMedicines() {
    const q = (searchInput.value || '').trim().toLowerCase();
    const list = q
        ? allMedicines.filter((m) =>
            String(m.name || '').toLowerCase().includes(q) ||
            String(m.description || '').toLowerCase().includes(q)
        )
        : [...allMedicines];

    const sort = sortSelect ? sortSelect.value : 'name-asc';
    if (sort === 'price-asc') list.sort((a, b) => Number(a.price) - Number(b.price));
    else if (sort === 'price-desc') list.sort((a, b) => Number(b.price) - Number(a.price));
    else list.sort((a, b) => String(a.name).localeCompare(String(b.name)));

    return list;
}

function renderMedicines() {
    const t = copy[currentLang] || copy.en;
    stateMessage.textContent = '';

    if (!hasLoaded) {
        grid.innerHTML = '';
        countMessage.textContent = '';
        stateMessage.textContent = t.loading;
        stateMessage.className = 'medicines-state';
        return;
    }

    if (loadError) {
        grid.innerHTML = '';
        countMessage.textContent = '';
        stateMessage.className = 'medicines-state error';
        const p = document.createElement('p');
        p.textContent = t.error;
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'btn-outline btn-med-add';
        retryBtn.textContent = t.retry;
        retryBtn.addEventListener('click', fetchMedicines);
        stateMessage.append(p, retryBtn);
        return;
    }

    const list = getFilteredMedicines();
    grid.innerHTML = '';

    if (list.length === 0) {
        countMessage.textContent = '';
        stateMessage.className = 'medicines-state';
        const p = document.createElement('p');
        p.textContent = allMedicines.length === 0 ? t.empty : t.noMatch;
        stateMessage.appendChild(p);
        if (allMedicines.length > 0 && searchInput.value.trim()) {
            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'btn-outline btn-med-add';
            clearBtn.textContent = t.clearSearch;
            clearBtn.addEventListener('click', () => {
                searchInput.value = '';
                renderMedicines();
                searchInput.focus();
            });
            stateMessage.appendChild(clearBtn);
        }
        return;
    }

    countMessage.textContent = t.count(list.length, allMedicines.length);
    stateMessage.className = 'medicines-state';

    for (const med of list) {
        const card = document.createElement('article');
        card.className = 'card medicine-card';
        card.dataset.medId = String(med.id);

        if (med.image_path && /^https?:\/\//i.test(med.image_path)) {
            const img = document.createElement('img');
            img.src = med.image_path;
            img.alt = med.name;
            img.className = 'medicine-img';
            img.loading = 'lazy';
            img.addEventListener('error', () => img.remove());
            card.appendChild(img);
        }

        const top = document.createElement('div');
        top.className = 'medicine-card-top';

        const title = document.createElement('h3');
        title.textContent = med.name;

        const price = document.createElement('span');
        price.className = 'medicine-price';
        price.textContent = formatPrice(med.price);

        top.append(title, price);

        const desc = document.createElement('p');
        desc.textContent = med.description || '';

        const bottom = document.createElement('div');
        bottom.className = 'medicine-card-bottom';

        const stock = getMedStock(med);
        const tag = document.createElement('span');
        if (stock === null) {
            tag.className = 'medicine-badge';
            tag.textContent = t.available;
        } else if (stock === 0) {
            tag.className = 'medicine-badge badge-out';
            tag.textContent = t.outOfStock;
            card.classList.add('out-of-stock');
        } else if (stock <= 5) {
            tag.className = 'medicine-badge badge-low';
            tag.textContent = t.lowStock(stock);
        } else {
            tag.className = 'medicine-badge';
            tag.textContent = t.inStock(stock);
        }

        const qty = getCartQty(med.id);
        let control;
        if (stock === 0) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-med-add btn-out-of-stock';
            btn.textContent = t.outOfStock;
            btn.disabled = true;
            control = btn;
        } else if (qty === 0) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-primary btn-med-add';
            btn.textContent = t.add;
            btn.addEventListener('click', () => addToCart(med));
            control = btn;
        } else {
            const stepper = document.createElement('div');
            stepper.className = 'qty-stepper';
            const minus = document.createElement('button');
            minus.type = 'button';
            minus.textContent = '−';
            minus.setAttribute('aria-label', t.decQty(med.name));
            minus.addEventListener('click', () => updateQty(med.id, -1, 'grid'));
            const num = document.createElement('span');
            num.textContent = String(qty);
            const plus = document.createElement('button');
            plus.type = 'button';
            plus.textContent = '+';
            plus.setAttribute('aria-label', t.incQty(med.name));
            if (stock !== null && qty >= stock) plus.disabled = true;
            plus.addEventListener('click', () => updateQty(med.id, 1, 'grid'));
            stepper.append(minus, num, plus);
            control = stepper;
        }

        bottom.append(tag, control);
        card.append(top, desc, bottom);
        grid.appendChild(card);
    }
}

function renderCart() {
    const t = copy[currentLang] || copy.en;
    const totalCount = cart.reduce((s, i) => s + i.qty, 0);
    const totalAmount = cart.reduce((s, i) => s + i.price * i.qty, 0);

    cartFabCount.textContent = String(totalCount);
    cartFab.classList.toggle('has-items', totalCount > 0);
    cartSubtotalEl.textContent = formatPrice(totalAmount);

    cartItemsEl.innerHTML = '';

    if (cart.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'cart-empty';
        empty.textContent = t.cartEmpty;
        cartItemsEl.appendChild(empty);
        cartSubtotalRow.classList.add('hidden');
        checkoutForm.classList.add('hidden');
        clearCartBtn.classList.add('hidden');
        return;
    }

    cartSubtotalRow.classList.remove('hidden');
    checkoutForm.classList.remove('hidden');
    clearCartBtn.classList.remove('hidden');

    for (const item of cart) {
        const row = document.createElement('div');
        row.className = 'cart-item';

        const info = document.createElement('div');
        info.className = 'cart-item-info';
        const nm = document.createElement('strong');
        nm.textContent = item.name;
        const sub = document.createElement('span');
        sub.textContent = `${formatPrice(item.price)} × ${item.qty} = ${formatPrice(item.price * item.qty)}`;
        info.append(nm, sub);

        const stepper = document.createElement('div');
        stepper.className = 'qty-stepper';
        const minus = document.createElement('button');
        minus.type = 'button';
        minus.textContent = '−';
        minus.setAttribute('aria-label', t.decQty(item.name));
        minus.addEventListener('click', () => updateQty(item.id, -1));
        const num = document.createElement('span');
        num.textContent = String(item.qty);
        const plus = document.createElement('button');
        plus.type = 'button';
        plus.textContent = '+';
        plus.setAttribute('aria-label', t.incQty(item.name));
        const live = allMedicines.find((m) => String(m.id) === String(item.id));
        const stock = getMedStock(live);
        if (stock !== null && item.qty >= stock) plus.disabled = true;
        plus.addEventListener('click', () => updateQty(item.id, 1));
        stepper.append(minus, num, plus);

        row.append(info, stepper);
        cartItemsEl.appendChild(row);
    }
}

function showOrderConfirmation(order) {
    const t = copy[currentLang] || copy.en;
    orderConfirmCode.textContent = order.order_code;
    copyOrderCodeBtn.textContent = t.copy;
    orderConfirmMsg.textContent = t.orderPlacedNote;
    orderConfirmSummary.innerHTML = '';

    const typeLine = document.createElement('p');
    typeLine.className = 'confirm-type';
    typeLine.textContent = order.order_type === 'delivery' ? t.delivery : t.pickup;

    const list = document.createElement('ul');
    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
        const li = document.createElement('li');
        li.textContent = `${item.name} × ${item.qty} — ${formatPrice(Number(item.price) * Number(item.qty))}`;
        list.appendChild(li);
    }

    const totalRow = document.createElement('p');
    totalRow.className = 'confirm-total';
    totalRow.textContent = `${t.totalLabel}: ${formatPrice(order.total_amount)}`;

    orderConfirmSummary.append(typeLine, list, totalRow);

    cartActiveView.classList.add('hidden');
    clearCartBtn.classList.add('hidden');
    orderConfirmation.classList.remove('hidden');
    orderConfirmTrackBtn.focus({ preventScroll: true });
}

async function handleCheckout(e) {
    e.preventDefault();
    const t = copy[currentLang] || copy.en;

    const customer_name = orderNameInput.value.trim();
    const customer_phone = normalizePhone(orderPhoneInput.value);
    const order_type = orderTypeSelect.value === 'delivery' ? 'delivery' : 'pickup';
    const delivery_address = orderAddressInput.value.trim();
    const note = orderNoteInput.value.trim();

    if (!customer_name) {
        orderStatusEl.textContent = t.errName;
        orderStatusEl.className = 'form-status error';
        orderNameInput.focus();
        return;
    }

    if (!/^\d{10}$/.test(customer_phone)) {
        orderStatusEl.textContent = t.errPhone;
        orderStatusEl.className = 'form-status error';
        orderPhoneInput.focus();
        return;
    }

    if (order_type === 'delivery' && !delivery_address) {
        orderStatusEl.textContent = t.errAddr;
        orderStatusEl.className = 'form-status error';
        orderAddressInput.focus();
        return;
    }

    if (cart.length === 0) return;

    placeOrderBtn.disabled = true;
    orderStatusEl.textContent = t.placing;
    orderStatusEl.className = 'form-status';

    const { data, error } = await supabase.rpc('place_order', {
        p_customer_name: customer_name,
        p_customer_phone: customer_phone,
        p_order_type: order_type,
        p_delivery_address: order_type === 'delivery' ? delivery_address : null,
        p_note: note || null,
        p_items: cart.map(({ id, qty }) => ({ id, qty }))
    });

    placeOrderBtn.disabled = false;

    if (error || !data) {
        if (isMissingRpcError(error)) {
            orderStatusEl.textContent = t.orderSetupMissing;
        } else {
            const msg = error?.message || 'Unknown error';
            orderStatusEl.textContent = t.orderFailed(msg);
            if (/no longer available|out of stock|left in stock/i.test(msg)) {
                fetchMedicines();
            }
        }
        orderStatusEl.className = 'form-status error';
        return;
    }

    lastPlacedOrder = { order_code: data.order_code, phone: customer_phone };
    orderStatusEl.textContent = '';
    orderStatusEl.className = 'form-status';

    cart = [];
    saveCart();
    checkoutForm.reset();
    deliveryAddrGroup.classList.add('hidden');
    showOrderConfirmation(data);
    // Refresh live stock counts right away so customer sees updated remaining stock
    fetchMedicines();
}

function renderTrackResult(order) {
    const t = copy[currentLang] || copy.en;
    lastTrackedOrder = order;
    trackResultEl.innerHTML = '';
    trackResultEl.classList.remove('hidden');

    const head = document.createElement('div');
    head.className = 'track-result-head';

    const headLeft = document.createElement('div');
    const codeStrong = document.createElement('strong');
    codeStrong.textContent = order.order_code;
    const meta = document.createElement('span');
    meta.className = 'track-meta';
    const typeLabel = order.order_type === 'delivery' ? t.delivery : t.pickup;
    meta.textContent = `${order.customer_name} • ${typeLabel}${order.created_at ? ` • ${formatDate(order.created_at)}` : ''}`;
    headLeft.append(codeStrong, meta);

    const statusBadge = document.createElement('span');
    const stKey = ORDER_STEPS.includes(order.status) || order.status === 'cancelled' ? order.status : 'pending';
    statusBadge.className = `track-badge track-badge-${stKey}`;
    statusBadge.textContent = t.statuses[stKey] || stKey;

    head.append(headLeft, statusBadge);
    trackResultEl.appendChild(head);

    if (stKey === 'cancelled') {
        const cancelMsg = document.createElement('p');
        cancelMsg.className = 'track-cancelled-msg';
        cancelMsg.textContent = t.trackCancelled;
        trackResultEl.appendChild(cancelMsg);
    } else {
        const activeIdx = ORDER_STEPS.indexOf(stKey);
        const stepsWrap = document.createElement('ol');
        stepsWrap.className = 'track-steps';
        ORDER_STEPS.forEach((step, idx) => {
            const li = document.createElement('li');
            li.className = idx <= activeIdx ? 'done' : '';
            if (idx === activeIdx) li.classList.add('current');
            const dot = document.createElement('span');
            dot.className = 'step-dot';
            dot.textContent = idx <= activeIdx ? '✓' : String(idx + 1);
            const label = document.createElement('span');
            label.className = 'step-label';
            label.textContent = t.statuses[step];
            li.append(dot, label);
            stepsWrap.appendChild(li);
        });
        trackResultEl.appendChild(stepsWrap);
    }

    const summary = document.createElement('div');
    summary.className = 'confirm-summary';
    const list = document.createElement('ul');
    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
        const li = document.createElement('li');
        li.textContent = `${item.name} × ${item.qty} — ${formatPrice(Number(item.price) * Number(item.qty))}`;
        list.appendChild(li);
    }
    const totalRow = document.createElement('p');
    totalRow.className = 'confirm-total';
    totalRow.textContent = `${t.totalLabel}: ${formatPrice(order.total_amount)}`;
    summary.append(list, totalRow);
    if (order.note) {
        const noteP = document.createElement('p');
        noteP.className = 'track-note';
        noteP.textContent = `${t.trackNote}: ${order.note}`;
        summary.appendChild(noteP);
    }
    trackResultEl.appendChild(summary);

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'btn-outline btn-med-add track-refresh-btn';
    refreshBtn.textContent = t.trackRefresh;
    refreshBtn.addEventListener('click', () => runTrackOrder(order.order_code, trackPhoneInput.value));
    trackResultEl.appendChild(refreshBtn);
}

async function runTrackOrder(rawCode, rawPhone) {
    const t = copy[currentLang] || copy.en;
    const code = normalizeOrderCode(rawCode);
    const phone = normalizePhone(rawPhone);

    if (!code) {
        trackStatusEl.textContent = t.trackErrCode;
        trackStatusEl.className = 'form-status error';
        trackCodeInput.focus();
        return;
    }

    if (!/^\d{10}$/.test(phone)) {
        trackStatusEl.textContent = t.trackErrPhone;
        trackStatusEl.className = 'form-status error';
        trackPhoneInput.focus();
        return;
    }

    trackOrderBtn.disabled = true;
    trackStatusEl.textContent = t.trackChecking;
    trackStatusEl.className = 'form-status';

    const { data, error } = await supabase.rpc('track_order', {
        p_order_code: code,
        p_customer_phone: phone
    });

    trackOrderBtn.disabled = false;

    if (error) {
        trackResultEl.classList.add('hidden');
        lastTrackedOrder = null;
        trackStatusEl.textContent = isMissingRpcError(error) ? t.trackSetupMissing : t.trackErrGeneric;
        trackStatusEl.className = 'form-status error';
        return;
    }

    if (!data) {
        trackResultEl.classList.add('hidden');
        lastTrackedOrder = null;
        trackStatusEl.textContent = t.trackNotFound;
        trackStatusEl.className = 'form-status error';
        return;
    }

    trackStatusEl.textContent = '';
    trackStatusEl.className = 'form-status';
    renderTrackResult(data);
}

async function fetchMedicines() {
    hasLoaded = false;
    loadError = false;
    renderMedicines();

    let { data, error } = await supabase
        .from('medicines')
        .select('id, name, description, price, image_path, stock_qty')
        .eq('is_active', true)
        .order('name', { ascending: true });

    // Graceful fallback if stock_qty column has not been added via SQL yet
    if (error && (error.code === '42703' || String(error.message || '').toLowerCase().includes('stock_qty'))) {
        const retry = await supabase
            .from('medicines')
            .select('id, name, description, price, image_path')
            .eq('is_active', true)
            .order('name', { ascending: true });
        data = retry.data;
        error = retry.error;
    }

    hasLoaded = true;
    if (error) {
        loadError = true;
        console.warn('Failed to load medicines:', error.message);
    } else {
        loadError = false;
        allMedicines = data || [];
        syncCartWithCatalog();
    }
    renderMedicines();
    renderCart();
}

// Events
searchInput.addEventListener('input', renderMedicines);
if (sortSelect) sortSelect.addEventListener('change', renderMedicines);
cartFab.addEventListener('click', openCart);
cartCloseBtn.addEventListener('click', () => closeCart(true));
cartBackdrop.addEventListener('click', () => closeCart(true));
orderConfirmCloseBtn.addEventListener('click', () => closeCart(true));

copyOrderCodeBtn.addEventListener('click', async () => {
    const t = copy[currentLang] || copy.en;
    const code = orderConfirmCode.textContent;
    try {
        await navigator.clipboard.writeText(code);
        copyOrderCodeBtn.textContent = t.copied;
        setTimeout(() => { copyOrderCodeBtn.textContent = (copy[currentLang] || copy.en).copy; }, 1800);
    } catch {}
});

orderConfirmTrackBtn.addEventListener('click', () => {
    const info = lastPlacedOrder;
    closeCart(false);
    if (info) {
        trackCodeInput.value = info.order_code;
        trackPhoneInput.value = info.phone;
        runTrackOrder(info.order_code, info.phone);
    }
    if (trackOrderSection) {
        trackOrderSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
});

clearCartBtn.addEventListener('click', () => {
    cart = [];
    saveCart();
    renderMedicines();
    renderCart();
});

orderTypeSelect.addEventListener('change', () => {
    deliveryAddrGroup.classList.toggle('hidden', orderTypeSelect.value !== 'delivery');
});

checkoutForm.addEventListener('submit', handleCheckout);

trackOrderForm.addEventListener('submit', (e) => {
    e.preventDefault();
    runTrackOrder(trackCodeInput.value, trackPhoneInput.value);
});

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && cartDrawer.classList.contains('open')) closeCart(true);
});

window.addEventListener('rmh:langchange', (e) => {
    if (e.detail === 'en' || e.detail === 'hi') {
        currentLang = e.detail;
        if (orderStatusEl.classList.contains('error')) {
            orderStatusEl.textContent = '';
            orderStatusEl.className = 'form-status';
        }
        if (trackStatusEl.classList.contains('error')) {
            trackStatusEl.textContent = '';
            trackStatusEl.className = 'form-status';
        }
        renderMedicines();
        renderCart();
        if (lastTrackedOrder && !trackResultEl.classList.contains('hidden')) {
            renderTrackResult(lastTrackedOrder);
        }
    }
});

renderCart();
fetchMedicines();
