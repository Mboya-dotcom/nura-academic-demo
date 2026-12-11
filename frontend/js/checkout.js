(async function () {
  const { api, getCurrentUser, getCart, saveCart, escapeHtml, money } = window.Store;
  const root = document.querySelector('[data-checkout-root]');
  let user;
  try {
    user = await getCurrentUser();
  } catch (error) {
    root.innerHTML = `<div class="empty-state"><h2>Secure checkout is unavailable.</h2><p>${escapeHtml(error.message)}</p><a class="button button-outline" href="/checkout.html">Try again</a></div>`;
    return;
  }
  if (user?.role === 'admin') {
    location.replace('/admin/dashboard.html');
    return;
  }

  const cart = getCart();
  if (!cart.length) {
    root.innerHTML = '<div class="empty-state"><h2>Your bag is empty.</h2><a class="button" href="/products.html">Browse products</a></div>';
    return;
  }

  if (!user) {
    const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
    root.innerHTML = `<div class="empty-state"><h2>Sign in to continue.</h2><p class="muted">Your bag will be here when you return.</p><a class="button" href="/login.html?returnTo=${returnTo}">Sign in</a><p class="form-note">New to Nura? <a class="text-link" href="/register.html?returnTo=${returnTo}">Create an account</a></p></div>`;
    return;
  }

  let config;
  try {
    config = await api('/config');
  } catch (error) {
    root.innerHTML = `<div class="empty-state"><h2>Secure checkout is unavailable.</h2><p>${escapeHtml(error.message)}</p><a class="button button-outline" href="/checkout.html">Try again</a></div>`;
    return;
  }

  let currentLines;
  try {
    currentLines = await Promise.all(cart.map(async line => {
      const { product } = await api(`/products/${encodeURIComponent(line.productId)}`);
      return { ...line, productName: product.productName, image: product.image, unitPrice: product.price, stock: product.stock };
    }));
    const invalid = currentLines.find(line => line.quantity > line.stock);
    if (invalid) throw new Error(`${invalid.productName} has only ${invalid.stock} available. Update your bag before checking out.`);
  } catch (error) {
    root.innerHTML = `<div class="empty-state"><h2>Please review your bag.</h2><p>${escapeHtml(error.message)}</p><a class="button" href="/cart.html">Return to bag</a></div>`;
    return;
  }

  const subtotal = currentLines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const shipping = subtotal >= config.freeShippingThreshold ? 0 : config.shippingFee;
  root.innerHTML = `<form class="checkout-layout" data-checkout-form>
    <div>
      <section class="checkout-section">
        <h2>Delivery details</h2>
        <div class="form-grid">
          <div class="form-field"><label for="fullName">Full name</label><input id="fullName" name="fullName" autocomplete="name" minlength="2" maxlength="100" value="${escapeHtml(user.fullName)}" required></div>
          <div class="form-field"><label for="email">Email address</label><input id="email" name="email" type="email" autocomplete="email" value="${escapeHtml(user.email)}" required></div>
          <div class="form-field"><label for="phone">Phone number</label><input id="phone" name="phone" type="tel" autocomplete="tel" minlength="7" maxlength="30" value="${escapeHtml(user.phone || '')}" required></div>
          <div class="form-field"><label for="city">City / town</label><input id="city" name="city" autocomplete="address-level2" minlength="2" maxlength="100" required></div>
          <div class="form-field full"><label for="address">Delivery address</label><input id="address" name="address" autocomplete="street-address" minlength="5" maxlength="300" value="${escapeHtml(user.address || '')}" required></div>
          <div class="form-field"><label for="postalCode">Postal code <span class="muted">(optional)</span></label><input id="postalCode" name="postalCode" autocomplete="postal-code" maxlength="30"></div>
          <div class="form-field"><label for="country">Country</label><input id="country" name="country" autocomplete="country-name" value="Kenya" minlength="2" maxlength="100" required></div>
        </div>
      </section>
      <section class="checkout-section">
        <h2>Payment method</h2>
        ${config.demoPaymentsEnabled ? '<p class="form-note demo-payment-notice">Demo payment mode is active. Card and M-Pesa choices are simulated; no provider is contacted and no money is charged.</p>' : ''}
        <div class="payment-options">
          <label class="payment-option"><input type="radio" name="paymentMethod" value="mpesa" required><span><strong>${config.demoPaymentsEnabled ? 'M-Pesa (demo)' : 'M-Pesa'}</strong><small>${config.demoPaymentsEnabled ? 'Simulated payment; no phone prompt or charge is sent.' : 'Approve a secure payment prompt on your phone.'}</small></span></label>
          <label class="payment-option"><input type="radio" name="paymentMethod" value="card"><span><strong>${config.demoPaymentsEnabled ? 'Card (demo)' : 'Card'}</strong><small>${config.demoPaymentsEnabled ? 'Simulated payment; no card details or charge are processed.' : 'Secure card checkout hosted by Stripe. Card details never reach this store.'}</small></span></label>
          <label class="payment-option"><input type="radio" name="paymentMethod" value="cod"><span><strong>Cash on delivery</strong><small>Pay when your order arrives.</small></span></label>
        </div>
      </section>
      <p class="form-message" data-checkout-message role="alert"></p>
      <button class="button" type="submit">Place order · ${money(subtotal + shipping)}</button>
    </div>
    <aside class="cart-summary">
      <h2>Your order</h2>
      ${currentLines.map(line => `<div class="summary-row"><span>${escapeHtml(line.productName)} × ${line.quantity}</span><strong>${money(line.unitPrice * line.quantity)}</strong></div>`).join('')}
      <div class="summary-row"><span>Subtotal</span><strong>${money(subtotal)}</strong></div>
      <div class="summary-row"><span>Delivery</span><strong>${shipping ? money(shipping) : 'Complimentary'}</strong></div>
      <div class="summary-row summary-total"><span>Total</span><strong>${money(subtotal + shipping)}</strong></div>
      <p class="form-note">The server verifies product prices, stock, and delivery charges before placing your order.</p>
    </aside>
  </form>`;

  const form = root.querySelector('[data-checkout-form]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = form.querySelector('[data-checkout-message]');
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    message.textContent = '';
    const address = Object.fromEntries(new FormData(form).entries());
    const paymentMethod = address.paymentMethod;
    delete address.paymentMethod;
    try {
      const { order } = await api('/orders', {
        method: 'POST',
        body: { products: cart.map(line => ({ productId: line.productId, quantity: line.quantity })), shippingAddress: address, paymentMethod }
      });
      saveCart([]);
      if (paymentMethod === 'cod') {
        location.assign(`/order-success.html?orderId=${encodeURIComponent(order._id)}`);
        return;
      }
      try {
        const payment = await api('/payments', { method: 'POST', body: { orderId: order._id } });
        if (payment.demo) {
          location.assign(`/order-success.html?orderId=${encodeURIComponent(order._id)}&demoPayment=true`);
          return;
        }
        if (payment.checkoutUrl) {
          location.assign(payment.checkoutUrl);
          return;
        }
        location.assign(`/order-success.html?orderId=${encodeURIComponent(order._id)}&mpesa=started`);
      } catch (error) {
        location.assign(`/order-success.html?orderId=${encodeURIComponent(order._id)}&paymentError=${encodeURIComponent(error.message)}`);
      }
    } catch (error) {
      message.textContent = error.message;
      button.disabled = false;
    }
  });
})();
