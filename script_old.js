// ============ PRICE ============
const UNIT_PRICE = 10000; // 10.000 VNĐ / sản phẩm

function formatPrice(amount) {
    return amount.toLocaleString('vi-VN') + ' VNĐ';
}

// ============ COOKIE HELPERS ============
// Cookie dùng để ghi nhớ thông tin khách hàng lâu dài (30 ngày), kể cả sau khi tắt trình duyệt
function setCookie(name, value, days) {
    const expires = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/`;
}

function getCookie(name) {
    const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : '';
}

function deleteCookie(name) {
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/`;
}

// ============ VALIDATE FORM ============
const contactForm = document.querySelector('#contactForm');
const nameInput = document.querySelector('#name');
const emailInput = document.querySelector('#email');
const phoneInput = document.querySelector('#phone');
const addressInput = document.querySelector('#address');
const messageInput = document.querySelector('#message');
const rememberMeCheckbox = document.querySelector('#rememberMe');

const errorName = document.querySelector('#errorName');
const errorEmail = document.querySelector('#errorEmail');
const errorPhone = document.querySelector('#errorPhone');
const errorAddress = document.querySelector('#errorAddress');
const errorMessage = document.querySelector('#errorMessage');

// Checkbox điều khiển modal đặt hàng (mở khi bấm "Đặt hàng" trong giỏ hàng)
const orderFormToggle = document.querySelector('#orderFormToggle');
const orderSummary = document.querySelector('#orderSummary');

// Hiển thị danh sách sản phẩm đã chọn, số lượng và tổng tiền trong form đặt hàng
function renderOrderSummary() {
    if (!orderSummary) return;
    const productIds = Object.keys(cartState);

    if (productIds.length === 0) {
        orderSummary.innerHTML = '<p class="order-summary-empty">Chưa có sản phẩm nào được chọn.</p>';
        return;
    }

    let totalQuantity = 0;
    const productItemsHtml = productIds.map(productId => {
        const quantity = cartState[productId];
        const displayName = productNames[productId] || productId;
        totalQuantity += quantity;
        return `
            <div class="order-summary-item">
                <span class="order-summary-item-name">${displayName}</span>
                <span class="order-summary-item-qty">x${quantity}</span>
            </div>`;
    }).join('');

    const totalAmount = totalQuantity * UNIT_PRICE;

    orderSummary.innerHTML = `
        <p class="order-summary-title">Sản phẩm đã chọn</p>
        ${productItemsHtml}
        <div class="order-summary-total">
            <span>Tổng số lượng</span>
            <span>${totalQuantity} sản phẩm</span>
        </div>
        <div class="order-summary-total">
            <span>Tổng tiền</span>
            <span>${formatPrice(totalAmount)}</span>
        </div>`;
}

// ============ NHÁP FORM ĐẶT HÀNG (sessionStorage) ============
// Lưu tạm nội dung đang gõ trong tab hiện tại, nếu lỡ đóng modal rồi mở lại sẽ không mất dữ liệu.
// Đóng hẳn tab trình duyệt thì dữ liệu này tự mất (đúng bản chất sessionStorage).
const DRAFT_STORAGE_KEY = 'machviet_order_draft';

function saveDraftToSession() {
    const draft = {
        name: nameInput.value,
        email: emailInput.value,
        phone: phoneInput.value,
        address: addressInput.value,
        message: messageInput ? messageInput.value : ''
    };
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
}

function loadDraftFromSession() {
    try {
        const saved = sessionStorage.getItem(DRAFT_STORAGE_KEY);
        return saved ? JSON.parse(saved) : null;
    } catch (e) {
        return null;
    }
}

function clearDraft() {
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
}

// Khôi phục dữ liệu form khi tải trang: ưu tiên cookie (ghi nhớ dài hạn) trước,
// sau đó ghi đè bằng bản nháp trong session (vì bản nháp mới hơn)
function restoreFormData() {
    const savedName = getCookie('machviet_name');
    const savedPhone = getCookie('machviet_phone');
    const savedAddress = getCookie('machviet_address');

    if (savedName) nameInput.value = savedName;
    if (savedPhone) phoneInput.value = savedPhone;
    if (savedAddress) addressInput.value = savedAddress;
    if (rememberMeCheckbox && (savedName || savedPhone || savedAddress)) {
        rememberMeCheckbox.checked = true;
    }

    const draft = loadDraftFromSession();
    if (draft) {
        if (draft.name) nameInput.value = draft.name;
        if (draft.email) emailInput.value = draft.email;
        if (draft.phone) phoneInput.value = draft.phone;
        if (draft.address) addressInput.value = draft.address;
        if (draft.message && messageInput) messageInput.value = draft.message;
    }
}

// Mỗi khi người dùng gõ vào ô nào, tự động lưu nháp
[nameInput, emailInput, phoneInput, addressInput, messageInput].forEach(input => {
    if (input) input.addEventListener('input', saveDraftToSession);
});

if (contactForm) {
    contactForm.addEventListener('submit', function (event) {
        event.preventDefault();
        clearAllErrors();

        const name = nameInput.value.trim();
        const email = emailInput.value.trim();
        const phone = phoneInput.value.trim();
        const address = addressInput.value.trim();

        if (!name || !email || !phone || !address) {
            showGeneralMessage('Vui lòng điền đầy đủ thông tin!', '#c0392b');
            if (!name) showFieldError(errorName, nameInput, 'Vui lòng nhập họ tên');
            if (!email) showFieldError(errorEmail, emailInput, 'Vui lòng nhập email');
            if (!phone) showFieldError(errorPhone, phoneInput, 'Vui lòng nhập số điện thoại');
            if (!address) showFieldError(errorAddress, addressInput, 'Vui lòng nhập địa chỉ');
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showFieldError(errorEmail, emailInput, 'Email không đúng định dạng!');
            return;
        }

        // Số điện thoại Việt Nam: bắt đầu bằng 0, đủ 10 chữ số
        if (!/^0[0-9]{9}$/.test(phone)) {
            showFieldError(errorPhone, phoneInput, 'Số điện thoại không hợp lệ!');
            return;
        }

        showGeneralMessage('Đặt hàng thành công! Vui lòng để ý điện thoại trong 24h tới!', '#27ae60');

        // Đặt hàng xong -> làm trống giỏ hàng
        cartState = {};
        saveCartToStorage();
        updateCartBadge();
        renderCart();
        renderOrderSummary();

        // Đóng modal sau một chút để người dùng kịp thấy thông báo thành công
        setTimeout(() => {
            if (orderFormToggle) orderFormToggle.checked = false;
            clearAllErrors();
        }, 1800);
    });
}

function showFieldError(errorElement, inputElement, message) {
    if (errorElement) {
        errorElement.textContent = message;
        errorElement.style.color = '#c0392b';
    }
    if (inputElement) inputElement.classList.add('input-error');
}

function showGeneralMessage(message, color) {
    if (errorMessage) {
        errorMessage.textContent = message;
        errorMessage.style.color = color;
    }
}

function clearAllErrors() {
    [errorName, errorEmail, errorPhone, errorAddress, errorMessage].forEach(el => { if (el) el.textContent = ''; });
    [nameInput, emailInput, phoneInput, addressInput].forEach(input => { if (input) input.classList.remove('input-error'); });
}

// ============ BỘ ĐẾM SỐ LƯỢNG TRÊN THẺ SẢN PHẨM (trong detail panel) ============
document.querySelectorAll('.qty-control').forEach(control => {
    const minusBtn = control.querySelector('.qty-minus');
    const plusBtn = control.querySelector('.qty-plus');
    const valueSpan = control.querySelector('.qty-value');

    if (minusBtn && valueSpan) {
        minusBtn.onclick = () => valueSpan.textContent = Math.max(0, +valueSpan.textContent - 1);
    }
    if (plusBtn && valueSpan) {
        plusBtn.onclick = () => valueSpan.textContent = +valueSpan.textContent + 1;
    }
});

// ============ GIỎ HÀNG (localStorage) ============
// Giỏ hàng được lưu lại trên máy, dù người dùng tắt trình duyệt hoặc quay lại vào ngày khác vẫn còn.
const CART_STORAGE_KEY = 'machviet_cart';

function saveCartToStorage() {
    try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartState));
    } catch (e) {
        // localStorage có thể bị chặn (chế độ ẩn danh, hết dung lượng...) -> bỏ qua, không chặn trải nghiệm
    }
}

function loadCartFromStorage() {
    try {
        const saved = localStorage.getItem(CART_STORAGE_KEY);
        return saved ? JSON.parse(saved) : {};
    } catch (e) {
        return {};
    }
}

const cartToggle = document.querySelector('#cartToggle');
const cartPanelBody = document.querySelector('#cartPanelBody');
const cartOrderBtn = document.querySelector('#cartOrderBtn');
const cartBadge = document.querySelector('#cartBadge');
const cartTotalPrice = document.querySelector('#cartTotalPrice');
const addToCartButtons = document.querySelectorAll('.add-to-cart-btn');

const productNames = {
    matcha: 'Matcha Bùi Thơm',
    choco: 'Choco Chip Nồng Nàn',
    muoibien: 'Muối Biển Thảo Mộc'
};

let cartState = loadCartFromStorage();

// Cập nhật số lượng trên icon giỏ hàng và tổng tiền ở chân giỏ hàng
function updateCartBadge() {
    let totalQuantity = 0;
    Object.values(cartState).forEach(quantity => totalQuantity += quantity);

    if (cartBadge) cartBadge.textContent = totalQuantity;
    if (cartTotalPrice) cartTotalPrice.textContent = formatPrice(totalQuantity * UNIT_PRICE);
}

function renderCart() {
    if (!cartPanelBody) return;
    cartPanelBody.innerHTML = '';
    const productIds = Object.keys(cartState);

    if (productIds.length === 0) {
        cartPanelBody.innerHTML = '<p class="cart-empty">Giỏ hàng đang trống. Hãy chọn số lượng sản phẩm bạn thích!</p>';
        return;
    }

    productIds.forEach(productId => {
        const quantity = cartState[productId];
        const displayName = productNames[productId] || productId;

        const cartItem = document.createElement('div');
        cartItem.className = 'cart-item';
        cartItem.innerHTML = `
            <span class="cart-item-name">${displayName}</span>
            <div class="qty-control" data-cart-product="${productId}">
                <button class="qty-btn qty-minus" aria-label="Giảm số lượng">-</button>
                <span class="qty-value">${quantity}</span>
                <button class="qty-btn qty-plus" aria-label="Tăng số lượng">+</button>
            </div>
            <button class="cart-item-delete" data-cart-delete="${productId}" aria-label="Xóa sản phẩm khỏi giỏ hàng">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                    <path d="M10 11v6"></path>
                    <path d="M14 11v6"></path>
                    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
                </svg>
            </button>`;
        cartPanelBody.appendChild(cartItem);
    });

    attachQuantityEventsInCart();
    attachDeleteEventsInCart();
}

function attachQuantityEventsInCart() {
    cartPanelBody.querySelectorAll('.qty-control').forEach(control => {
        const productId = control.getAttribute('data-cart-product');
        const minusBtn = control.querySelector('.qty-minus');
        const plusBtn = control.querySelector('.qty-plus');
        const valueSpan = control.querySelector('.qty-value');

        minusBtn.onclick = () => {
            cartState[productId] -= 1;
            if (cartState[productId] <= 0) delete cartState[productId];
            saveCartToStorage();
            updateCartBadge();
            renderCart();
        };

        plusBtn.onclick = () => {
            cartState[productId] += 1;
            valueSpan.textContent = cartState[productId];
            saveCartToStorage();
            updateCartBadge();
        };
    });
}

// Gán sự kiện cho nút xóa (thùng rác) trên từng sản phẩm trong giỏ hàng
function attachDeleteEventsInCart() {
    cartPanelBody.querySelectorAll('.cart-item-delete').forEach(btn => {
        const productId = btn.getAttribute('data-cart-delete');
        btn.onclick = () => {
            delete cartState[productId];
            saveCartToStorage();
            updateCartBadge();
            renderCart();
            showToast('Đã xóa sản phẩm khỏi giỏ hàng');
        };
    });
}

addToCartButtons.forEach(btn => {
    btn.onclick = () => {
        const group = btn.closest('.qty-control-group');
        const control = group?.querySelector('.qty-control');
        const valueSpan = control?.querySelector('.qty-value');
        const productId = control?.getAttribute('data-product');

        if (!control || !valueSpan || !productId) return;

        const selectedQuantity = +valueSpan.textContent || 0;
        if (selectedQuantity === 0) {
            alert('Vui lòng chọn số lượng trước khi thêm vào giỏ hàng!');
            return;
        }

        cartState[productId] = (cartState[productId] || 0) + selectedQuantity;
        valueSpan.textContent = '0';

        saveCartToStorage();
        updateCartBadge();
        renderCart();
        showToast('Thêm vào giỏ hàng thành công');
    };
});

// Bấm "Đặt hàng" trong giỏ hàng -> đóng giỏ hàng, mở form đặt hàng dạng modal
if (cartOrderBtn) {
    cartOrderBtn.onclick = () => {
        if (Object.keys(cartState).length === 0) {
            alert('Giỏ hàng đang trống, vui lòng chọn sản phẩm trước khi đặt hàng!');
            return;
        }
        renderOrderSummary();
        if (cartToggle) cartToggle.checked = false;
        if (orderFormToggle) orderFormToggle.checked = true;
    };
}

// ============ TOAST THÔNG BÁO & SCROLL ============
const toastNotification = document.querySelector('#toastNotification');
let toastTimeout = null;

function showToast(message) {
    if (!toastNotification) return;
    toastNotification.textContent = message;
    toastNotification.classList.add('show');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toastNotification.classList.remove('show'), 2000);
}

const scrollTopBtn = document.querySelector('#scrollTopBtn');
if (scrollTopBtn) {
    window.addEventListener('scroll', () => {
        scrollTopBtn.style.display = window.scrollY > 300 ? 'flex' : 'none';
    });
    scrollTopBtn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============ KHỞI TẠO KHI TẢI TRANG ============
// Khôi phục giỏ hàng đã lưu (localStorage) và thông tin form đã lưu (cookie + sessionStorage)
updateCartBadge();
renderCart();
restoreFormData();