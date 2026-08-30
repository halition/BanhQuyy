/* =========================================================================
   MẠCH VIỆT - script.js
   - Giỏ hàng: CRUD trên MockAPI qua fetch bất đồng bộ (thay cho localStorage)
   - Thông tin khách: vẫn dùng Cookie (nhớ lâu) + sessionStorage (nháp form)
   ========================================================================= */

/* ============ 1. CẤU HÌNH API ============ */
// Thay bằng endpoint MockAPI của bạn (không có dấu / ở cuối).
const API_BASE = 'https://6a9430d20e895b145e5f5143.mockapi.io/api/v1';

const ENDPOINT = {
  cart: `${API_BASE}/cart`,
  orders: `${API_BASE}/orders`,
};

// MockAPI bản miễn phí chỉ cho 2 resource, đã ưu tiên cho cart và orders.
// Danh mục sản phẩm là dữ liệu tĩnh, không có thao tác CRUD nên khai báo thẳng ở đây.
const PRODUCTS = [
  { slug: 'matcha', name: 'Matcha Bùi Thơm', price: 10000 },
  { slug: 'choco', name: 'Choco Chip Nồng Nàn', price: 10000 },
  { slug: 'muoibien', name: 'Muối Biển Thảo Mộc', price: 10000 },
];

/* ============ 2. TRẠNG THÁI ============ */
// Bản sao của resource /cart trên server. Server mới là nguồn sự thật,
// biến này chỉ dùng để vẽ giao diện.
let cart = [];

/* ============ 3. LỚP GỌI API ============ */
/**
 * Bọc fetch thêm một lớp: tự parse JSON và tự ném lỗi khi status khác 2xx.
 * Lưu ý: fetch KHÔNG tự ném lỗi khi server trả 404/500, phải tự kiểm tra res.ok.
 */
async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    throw new Error(`${options.method || 'GET'} ${url} thất bại (${res.status})`);
  }

  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const api = {
  getCart: () => request(ENDPOINT.cart),
  addItem: (item) => request(ENDPOINT.cart, { method: 'POST', body: JSON.stringify(item) }),
  updateItem: (id, data) => request(`${ENDPOINT.cart}/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  removeItem: (id) => request(`${ENDPOINT.cart}/${id}`, { method: 'DELETE' }),
  createOrder: (order) => request(ENDPOINT.orders, { method: 'POST', body: JSON.stringify(order) }),
};

/* ============ 4. TIỆN ÍCH ============ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function formatPrice(amount) {
  return Number(amount).toLocaleString('vi-VN') + ' VNĐ';
}

const findProduct = (slug) => PRODUCTS.find((p) => p.slug === slug);

/* ============ 5. COOKIE (ghi nhớ khách hàng 30 ngày) ============ */
function setCookie(name, value, days) {
  const expires = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/`;
}

function getCookie(name) {
  const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : '';
}

/* ============ 6. NHÁP FORM (sessionStorage) ============ */
// Giữ nội dung đang gõ trong tab hiện tại. Đóng tab là mất, đúng bản chất sessionStorage.
const DRAFT_KEY = 'machviet_order_draft';
const FORM_FIELDS = ['name', 'email', 'phone', 'address', 'message'];

function saveDraft() {
  const draft = {};
  FORM_FIELDS.forEach((id) => {
    const el = $(`#${id}`);
    if (el) draft[id] = el.value;
  });
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

function clearDraft() {
  sessionStorage.removeItem(DRAFT_KEY);
}

function restoreFormData() {
  // Cookie trước (dữ liệu cũ, dài hạn)
  const fromCookie = {
    name: getCookie('machviet_name'),
    phone: getCookie('machviet_phone'),
    address: getCookie('machviet_address'),
  };
  Object.entries(fromCookie).forEach(([id, value]) => {
    if (value && $(`#${id}`)) $(`#${id}`).value = value;
  });

  // Nháp session sau (mới hơn nên ghi đè cookie)
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    if (draft) {
      FORM_FIELDS.forEach((id) => {
        if (draft[id] && $(`#${id}`)) $(`#${id}`).value = draft[id];
      });
    }
  } catch (e) {
    // Nháp hỏng thì bỏ qua, không chặn trải nghiệm
  }
}

/* ============ 7. TOAST ============ */
let toastTimer = null;
function showToast(message) {
  const toast = $('#toastNotification');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

/* ============ 8. VẼ GIỎ HÀNG ============ */
const TRASH_ICON = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polyline points="3 6 5 6 21 6"></polyline>
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
    <path d="M10 11v6"></path><path d="M14 11v6"></path>
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
  </svg>`;

function updateCartBadge() {
  // Number(...) || 0 phòng trường hợp server có bản ghi thiếu field, tránh hiện NaN
  const totalQty = cart.reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
  const totalPrice = cart.reduce((sum, i) => sum + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);

  if ($('#cartBadge')) $('#cartBadge').textContent = totalQty;
  if ($('#cartTotalPrice')) $('#cartTotalPrice').textContent = formatPrice(totalPrice);
}

function renderCart() {
  const body = $('#cartPanelBody');
  if (!body) return;

  updateCartBadge();

  if (cart.length === 0) {
    body.innerHTML = '<p class="cart-empty">Giỏ hàng đang trống. Hãy chọn số lượng sản phẩm bạn thích!</p>';
    return;
  }

  body.innerHTML = cart
    .map(
      (item) => `
      <div class="cart-item" data-id="${item.id}">
        <span class="cart-item-name">${item.name}</span>
        <div class="qty-control">
          <button class="qty-btn cart-qty-minus" aria-label="Giảm số lượng">-</button>
          <span class="qty-value">${item.qty}</span>
          <button class="qty-btn cart-qty-plus" aria-label="Tăng số lượng">+</button>
        </div>
        <button class="cart-item-delete" aria-label="Xóa sản phẩm khỏi giỏ hàng">${TRASH_ICON}</button>
      </div>`
    )
    .join('');
}

/* ============ 9. CRUD GIỎ HÀNG ============ */

/** READ - nạp giỏ hàng từ server khi mở trang */
async function loadCart() {
  try {
    const data = await api.getCart();
    // Bỏ qua bản ghi rác (thiếu qty hoặc price) để giao diện không vỡ
    cart = (Array.isArray(data) ? data : []).filter((i) => i && i.slug && i.qty != null);
  } catch (err) {
    console.error(err);
    cart = [];
    showToast('Không tải được giỏ hàng');
  }
  renderCart();
}

/** CREATE hoặc UPDATE - thêm sản phẩm, đã có thì cộng dồn số lượng */
async function addToCart(slug, quantity) {
  const product = findProduct(slug);
  if (!product || quantity < 1) return;

  const existing = cart.find((i) => i.slug === slug);

  try {
    if (existing) {
      // PUT là idempotent: gửi lại nguyên bản ghi với qty mới, không tạo dòng trùng.
      const updated = await api.updateItem(existing.id, {
        ...existing,
        qty: Number(existing.qty) + quantity,
      });
      Object.assign(existing, updated);
    } else {
      const created = await api.addItem({
        slug: product.slug,
        name: product.name,
        price: product.price,
        qty: quantity,
      });
      cart.push(created); // dùng dữ liệu server trả về, không tự bịa id
    }
    renderCart();
    showToast('Thêm vào giỏ hàng thành công');
  } catch (err) {
    console.error(err);
    showToast('Thêm vào giỏ hàng thất bại');
  }
}

/** UPDATE - đổi số lượng ngay trong giỏ, về 0 thì xóa luôn */
async function changeCartQty(id, delta) {
  const item = cart.find((i) => String(i.id) === String(id));
  if (!item) return;

  const nextQty = Number(item.qty) + delta;
  if (nextQty < 1) return removeFromCart(id);

  try {
    const updated = await api.updateItem(id, { ...item, qty: nextQty });
    Object.assign(item, updated);
    renderCart();
  } catch (err) {
    console.error(err);
    showToast('Cập nhật số lượng thất bại');
  }
}

/** DELETE - xóa một sản phẩm */
async function removeFromCart(id) {
  try {
    await api.removeItem(id);
    cart = cart.filter((i) => String(i.id) !== String(id));
    renderCart();
    showToast('Đã xóa sản phẩm khỏi giỏ hàng');
  } catch (err) {
    console.error(err);
    showToast('Xóa sản phẩm thất bại');
  }
}

/** DELETE toàn bộ - dùng sau khi đặt hàng thành công */
async function clearCart() {
  // allSettled: một dòng xóa lỗi cũng không chặn các dòng còn lại.
  await Promise.allSettled(cart.map((i) => api.removeItem(i.id)));
  cart = [];
  renderCart();
}

/* ============ 10. BỘ ĐẾM SỐ LƯỢNG TRÊN THẺ SẢN PHẨM ============ */
function initProductQtyControls() {
  $$('.feature-card .qty-control').forEach((control) => {
    const valueSpan = $('.qty-value', control);

    $('.qty-minus', control)?.addEventListener('click', () => {
      valueSpan.textContent = Math.max(0, Number(valueSpan.textContent) - 1);
    });
    $('.qty-plus', control)?.addEventListener('click', () => {
      valueSpan.textContent = Number(valueSpan.textContent) + 1;
    });
  });

  $$('.add-to-cart-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const group = btn.closest('.qty-control-group');
      const control = $('.qty-control', group);
      const valueSpan = $('.qty-value', control);
      const slug = control?.dataset.product;
      const quantity = Number(valueSpan?.textContent) || 0;

      if (!slug) return;
      if (quantity === 0) return showToast('Vui lòng chọn số lượng trước');

      btn.disabled = true;
      await addToCart(slug, quantity);
      valueSpan.textContent = '0';
      btn.disabled = false;
    });
  });
}

/* ============ 11. SỰ KIỆN TRONG PANEL GIỎ HÀNG ============ */
function initCartPanelEvents() {
  const body = $('#cartPanelBody');
  if (!body) return;

  // Nội dung giỏ được vẽ lại sau mỗi thao tác, nên bắt sự kiện ở phần tử cha
  // thay vì gắn listener cho từng nút (ủy quyền sự kiện).
  body.addEventListener('click', (e) => {
    const row = e.target.closest('.cart-item');
    if (!row) return;
    const id = row.dataset.id;

    if (e.target.closest('.cart-item-delete')) return removeFromCart(id);
    if (e.target.closest('.cart-qty-plus')) return changeCartQty(id, 1);
    if (e.target.closest('.cart-qty-minus')) return changeCartQty(id, -1);
  });
}

/* ============ 12. TÓM TẮT ĐƠN HÀNG ============ */
function renderOrderSummary() {
  const box = $('#orderSummary');
  if (!box) return;

  if (cart.length === 0) {
    box.innerHTML = '<p class="order-summary-empty">Chưa có sản phẩm nào được chọn.</p>';
    return;
  }

  const totalQty = cart.reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
  const totalAmount = cart.reduce((sum, i) => sum + Number(i.qty) * Number(i.price), 0);

  box.innerHTML = `
    <p class="order-summary-title">Sản phẩm đã chọn</p>
    ${cart
      .map(
        (i) => `
      <div class="order-summary-item">
        <span class="order-summary-item-name">${i.name}</span>
        <span class="order-summary-item-qty">x${i.qty}</span>
      </div>`
      )
      .join('')}
    <div class="order-summary-total"><span>Tổng số lượng</span><span>${totalQty} sản phẩm</span></div>
    <div class="order-summary-total"><span>Tổng tiền</span><span>${formatPrice(totalAmount)}</span></div>`;
}

/* ============ 13. VALIDATE FORM ============ */
function showFieldError(errorEl, inputEl, message) {
  if (errorEl) errorEl.textContent = message;
  if (inputEl) inputEl.classList.add('input-error');
}

function showGeneralMessage(message, color) {
  const el = $('#errorMessage');
  if (!el) return;
  el.textContent = message;
  el.style.color = color;
}

function clearAllErrors() {
  ['#errorName', '#errorEmail', '#errorPhone', '#errorAddress', '#errorMessage'].forEach((s) => {
    if ($(s)) $(s).textContent = '';
  });
  ['#name', '#email', '#phone', '#address'].forEach((s) => {
    if ($(s)) $(s).classList.remove('input-error');
  });
}

function validateForm() {
  clearAllErrors();

  const name = $('#name').value.trim();
  const email = $('#email').value.trim();
  const phone = $('#phone').value.trim();
  const address = $('#address').value.trim();

  if (!name || !email || !phone || !address) {
    showGeneralMessage('Vui lòng điền đầy đủ thông tin!', '#c0392b');
    if (!name) showFieldError($('#errorName'), $('#name'), 'Vui lòng nhập họ tên');
    if (!email) showFieldError($('#errorEmail'), $('#email'), 'Vui lòng nhập email');
    if (!phone) showFieldError($('#errorPhone'), $('#phone'), 'Vui lòng nhập số điện thoại');
    if (!address) showFieldError($('#errorAddress'), $('#address'), 'Vui lòng nhập địa chỉ');
    return null;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showFieldError($('#errorEmail'), $('#email'), 'Email không đúng định dạng!');
    return null;
  }

  // Số điện thoại Việt Nam: bắt đầu bằng 0, đủ 10 chữ số
  if (!/^0[0-9]{9}$/.test(phone)) {
    showFieldError($('#errorPhone'), $('#phone'), 'Số điện thoại không hợp lệ!');
    return null;
  }

  return { name, email, phone, address, message: $('#message')?.value.trim() || '' };
}

/* ============ 14. LUỒNG ĐẶT HÀNG ============ */
function initOrderFlow() {
  // Bấm "Đặt hàng" trong giỏ -> đóng giỏ, mở modal
  $('#cartOrderBtn')?.addEventListener('click', () => {
    if (cart.length === 0) return showToast('Giỏ hàng đang trống');
    renderOrderSummary();
    if ($('#cartToggle')) $('#cartToggle').checked = false;
    if ($('#orderFormToggle')) $('#orderFormToggle').checked = true;
  });

  // Gõ tới đâu lưu nháp tới đó
  FORM_FIELDS.forEach((id) => $(`#${id}`)?.addEventListener('input', saveDraft));

  $('#contactForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const data = validateForm();
    if (!data) return;

    if (cart.length === 0) {
      showGeneralMessage('Giỏ hàng đang trống!', '#c0392b');
      return;
    }

    const submitBtn = $('#contactForm button[type="submit"]');
    submitBtn.disabled = true;
    showGeneralMessage('Đang gửi đơn hàng...', '#5c3a21');

    try {
      await api.createOrder({
        ...data,
        items: cart.map(({ slug, name, price, qty }) => ({ slug, name, price, qty })),
        total: cart.reduce((sum, i) => sum + Number(i.qty) * Number(i.price), 0),
        createdAt: new Date().toISOString(),
      });

      // Ghi nhớ khách hàng cho lần sau
      setCookie('machviet_name', data.name, 30);
      setCookie('machviet_phone', data.phone, 30);
      setCookie('machviet_address', data.address, 30);

      await clearCart();
      renderOrderSummary();
      clearDraft();
      $('#contactForm').reset();
      restoreFormData(); // điền lại từ cookie cho lần đặt sau

      showGeneralMessage('Đặt hàng thành công! Vui lòng để ý điện thoại trong 24h tới!', '#27ae60');
      showToast('Đặt hàng thành công');

      setTimeout(() => {
        if ($('#orderFormToggle')) $('#orderFormToggle').checked = false;
        clearAllErrors();
      }, 1800);
    } catch (err) {
      console.error(err);
      showGeneralMessage('Gửi đơn hàng thất bại, vui lòng thử lại.', '#c0392b');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

/* ============ 15. NÚT LÊN ĐẦU TRANG ============ */
function initScrollTop() {
  const btn = $('#scrollTopBtn');
  if (!btn) return;

  const toggle = () => {
    btn.style.display = window.scrollY > 300 ? 'flex' : 'none';
  };

  window.addEventListener('scroll', toggle);
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  toggle();
}

/* ============ 16. KHỞI ĐỘNG ============ */
document.addEventListener('DOMContentLoaded', () => {
  initProductQtyControls();
  initCartPanelEvents();
  initOrderFlow();
  initScrollTop();
  restoreFormData();

  loadCart(); // bất đồng bộ: trang hiện ra ngay, giỏ hàng điền vào sau
});