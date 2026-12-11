(async function () {
  const { api, getCurrentUser, getCart, saveCart, escapeHtml, money, toast } = window.Store;
  const root = document.querySelector('[data-cart-root]');
  let config = { shippingFee: 350, freeShippingThreshold: 5000 };
  let lines = getCart();

  async function refreshProducts() {
    const results = await Promise.all(lines.map(async line => {
      try {
        const { product } = await api(`/products/${encodeURIComponent(line.productId)}`);
        return {
          ...line,
          quantity: Math.min(line.quantity, product.stock),
          productName: product.productName,
          image: product.image,
          unitPrice: product.price,
          stock: product.stock,
          available: product.stock > 0
        };
      } catch (error) {
        if (error.status === 404) return { ...line, available: false };
        throw error;
      }
    }));
    lines = results;
  }

  function render() {
    const availableLines = lines.filter(line => line.available);
    if (!lines.length) {
      root.innerHTML = '<div class="empty-state"><h2>Your bag is taking a little break.</h2><p class="muted">Find something thoughtful for your everyday.</p><a class="button" href="/products.html">Explore the collection</a></div>';
      return;
    }

    const subtotal = availableLines.reduce((sum, line) => sum + line.unitPrice * Math.min(line.quantity, line.stock), 0);
    const shipping = subtotal >= config.freeShippingThreshold ? 0 : config.shippingFee;
    root.innerHTML = `<div class="cart-layout">
      <div class="cart-lines">
        ${lines.map(line => `<article class="cart-line">
          ${line.available ? `<img src="${escapeHtml(line.image)}" alt="${escapeHtml(line.productName)}">` : '<div class="skeleton" role="img" aria-label="Unavailable product"></div>'}
          <div>
            <h3>${escapeHtml(line.productName || 'Unavailable item')}</h3>
            <p>${line.available ? money(line.unitPrice) : 'This item is no longer available.'}</p>
            <div class="cart-line-actions">
              <button type="button" data-quantity-change="-1" data-product-id="${escapeHtml(line.productId)}" aria-label="Decrease quantity" ${line.quantity <= 1 || !line.available ? 'disabled' : ''}>−</button>
              <span>${line.quantity}</span>
              <button type="button" data-quantity-change="1" data-product-id="${escapeHtml(line.productId)}" aria-label="Increase quantity" ${!line.available || line.quantity >= line.stock ? 'disabled' : ''}>+</button>
              <button class="remove-link" type="button" data-remove-product="${escapeHtml(line.productId)}">Remove</button>
            </div>
          </div>
          <strong class="price">${line.available ? money(line.unitPrice * line.quantity) : '—'}</strong>
        </article>`).join('')}
        <div class="inline-actions"><a class="text-link" href="/products.html">← Continue shopping</a><button class="button button-outline button-small" type="button" data-clear-cart>Clear bag</button></div>
      </div>
      <aside class="cart-summary">
        <h2>Order summary</h2>
        <div class="summary-row"><span>Subtotal</span><strong>${money(subtotal)}</strong></div>
        <div class="summary-row"><span>Delivery</span><strong>${shipping ? money(shipping) : 'Complimentary'}</strong></div>
        <div class="summary-row summary-total"><span>Estimated total</span><strong>${money(subtotal + shipping)}</strong></div>
        <p class="form-note">Final prices and stock are confirmed securely at checkout.</p>
        <a class="button" href="/checkout.html" ${availableLines.length ? '' : 'aria-disabled="true"'}>Continue to checkout</a>
      </aside>
    </div>`;
  }

  root.addEventListener('click', event => {
    const remove = event.target.closest('[data-remove-product]');
    const change = event.target.closest('[data-quantity-change]');
    if (remove) {
      lines = lines.filter(line => line.productId !== remove.dataset.removeProduct);
      saveCart(lines);
      render();
    } else if (change) {
      const line = lines.find(item => item.productId === change.dataset.productId);
      if (line) {
        line.quantity = Math.min(line.stock, line.quantity + Number(change.dataset.quantityChange));
        line.quantity = Math.max(1, line.quantity);
        saveCart(lines);
        render();
      }
    } else if (event.target.closest('[data-clear-cart]')) {
      lines = [];
      saveCart(lines);
      render();
      toast('Your bag has been cleared.');
    }
  });

  try {
    const user = await getCurrentUser();
    if (user?.role === 'admin') {
      location.replace('/admin/dashboard.html');
      return;
    }
    [config] = await Promise.all([api('/config')]);
    await refreshProducts();
    saveCart(lines.filter(line => line.available));
    lines = lines.filter(line => line.available);
    render();
  } catch (error) {
    root.innerHTML = `<div class="empty-state"><h2>We could not load your bag.</h2><p>${escapeHtml(error.message)}</p><a class="button button-outline" href="/cart.html">Try again</a></div>`;
  }
})();
