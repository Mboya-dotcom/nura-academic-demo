(function () {
  const cartKey = 'nura-store-cart';
  let currentUserPromise;
  let currentUser;
  let userResolved = false;

  async function api(path, options) {
    const config = { credentials: 'include', ...options, headers: { ...(options?.headers || {}) } };
    if (config.body && !(config.body instanceof FormData) && typeof config.body !== 'string') {
      config.headers['Content-Type'] = 'application/json';
      config.body = JSON.stringify(config.body);
    }
    const response = await fetch(path.startsWith('/api/') ? path : `/api${path}`, config);
    if (response.status === 204) return null;
    const type = response.headers.get('content-type') || '';
    const payload = type.includes('application/json') ? await response.json() : null;
    if (!response.ok) {
      const error = new Error(payload?.error || `Request failed (${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function getCurrentUser() {
    if (!currentUserPromise) {
      currentUserPromise = api('/users/profile').then(({ user }) => {
        currentUser = user;
        userResolved = true;
        document.dispatchEvent(new CustomEvent('user:resolved'));
        return user;
      }).catch(error => {
        if (error.status === 401) {
          currentUser = null;
          userResolved = true;
          document.dispatchEvent(new CustomEvent('user:resolved'));
          return null;
        }
        currentUserPromise = null;
        throw error;
      });
    }
    return currentUserPromise;
  }

  function isAdmin() {
    return userResolved && currentUser?.role === 'admin';
  }

  function getCart() {
    try {
      const saved = JSON.parse(localStorage.getItem(cartKey) || '[]');
      if (!Array.isArray(saved)) return [];
      return saved.filter(line => line && typeof line.productId === 'string' && Number.isInteger(line.quantity) && line.quantity > 0);
    } catch {
      return [];
    }
  }

  function saveCart(cart) {
    localStorage.setItem(cartKey, JSON.stringify(cart));
    window.dispatchEvent(new CustomEvent('cart:updated'));
  }

  async function addToCart(product, quantity) {
    const user = await getCurrentUser();
    if (user?.role === 'admin') return false;

    const cart = getCart();
    const existing = cart.find(line => line.productId === product._id);
    const nextQuantity = Math.min(product.stock, (existing?.quantity || 0) + quantity);
    if (existing) existing.quantity = nextQuantity;
    else if (nextQuantity > 0) cart.push({
      productId: product._id,
      quantity: nextQuantity,
      productName: product.productName,
      image: product.image,
      unitPrice: product.price,
      stock: product.stock
    });
    saveCart(cart);
    return true;
  }

  function applyCartPermissions(root = document) {
    if (!userResolved) return;
    root.querySelectorAll('[data-add-product], [data-detail-add]').forEach(button => {
      const outOfStock = button.dataset.outOfStock === 'true';
      button.disabled = outOfStock || isAdmin();
      if (isAdmin()) {
        button.setAttribute('aria-label', 'Administrator accounts cannot add items to the bag');
      } else {
        button.setAttribute('aria-label', outOfStock ? 'Out of stock' : 'Add to cart');
      }
    });
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function money(amount) {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency: 'KES', maximumFractionDigits: 2 }).format(Number(amount) || 0);
  }

  function toast(message, type) {
    let region = document.querySelector('.toast-region');
    if (!region) {
      region = document.createElement('div');
      region.className = 'toast-region';
      region.setAttribute('aria-live', 'polite');
      document.body.append(region);
    }
    const item = document.createElement('div');
    item.className = `toast${type === 'error' ? ' error' : ''}`;
    item.textContent = message;
    region.append(item);
    window.setTimeout(() => item.remove(), 3500);
  }

  function productCard(product) {
    const category = product.category?.categoryName || '';
    const rating = product.ratings?.count
      ? `<span class="rating" aria-label="${Number(product.ratings.average).toFixed(1)} out of 5 stars">★ ${Number(product.ratings.average).toFixed(1)}</span>`
      : '';
    const disabled = product.stock < 1 ? 'disabled aria-label="Out of stock"' : 'aria-label="Add to cart"';
    const badge = product.stock < 1 ? 'Sold out' : product.isNewArrival ? 'New' : '';
    return `<article class="product-card">
      <div class="product-image-wrap">
        <a href="/product-details.html?id=${encodeURIComponent(product._id)}" aria-label="View ${escapeHtml(product.productName)}">
          <img class="product-image" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.productName)}" loading="lazy">
        </a>
        ${badge ? `<span class="product-badge">${badge}</span>` : ''}
      </div>
      <div class="product-card-body">
        <span class="product-category">${escapeHtml(category)}</span>
        <h3 class="product-title"><a href="/product-details.html?id=${encodeURIComponent(product._id)}">${escapeHtml(product.productName)}</a></h3>
        <div class="product-card-bottom">
          <span class="price">${money(product.price)}</span>
          ${rating}
          <button class="add-cart" type="button" data-add-product="${escapeHtml(product._id)}" data-out-of-stock="${product.stock < 1}" ${disabled}>+</button>
        </div>
      </div>
    </article>`;
  }

  window.Store = { api, getCurrentUser, isAdmin, getCart, saveCart, addToCart, applyCartPermissions, escapeHtml, money, toast, productCard };
})();
