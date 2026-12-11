(function () {
  const { api, escapeHtml, money } = window.Store;
  const root = document.querySelector('[data-order-status]');
  const params = new URLSearchParams(location.search);
  const orderId = params.get('orderId');
  const demoPayment = params.get('demoPayment') === 'true';
  if (!orderId) {
    root.innerHTML = '<h1>Order status unavailable</h1><p class="muted">Sign in to view your recent orders.</p><a class="button" href="/profile.html">Go to my account</a>';
    return;
  }

  let attempts = 0;
  async function loadOrder() {
    try {
      const { order } = await api(`/orders/${encodeURIComponent(orderId)}`);
      const paid = order.paymentStatus === 'paid';
      const cod = order.paymentMethod === 'cod';
      const paymentError = params.get('paymentError');
      root.innerHTML = `<span class="eyebrow">${paid || cod ? 'Thank you' : 'Order received'}</span>
        <h1>${paid ? 'Payment confirmed.' : cod ? 'Your order is placed.' : 'Payment pending.'}</h1>
        <p>${paid ? demoPayment ? 'Demo payment completed. No real payment was taken.' : 'Your payment was confirmed.' : cod ? 'Your cash-on-delivery order has been recorded. Payment remains due on delivery.' : 'We are waiting for confirmation from the payment provider. This page updates as soon as we receive it.'}</p>
        <div class="order-card">
          <div class="order-card-head"><strong>Order ${escapeHtml(order._id.slice(-8).toUpperCase())}</strong><span class="status-pill ${escapeHtml(order.orderStatus)}">${escapeHtml(order.orderStatus)}</span></div>
          ${order.products.map(item => `<div class="summary-row"><span>${escapeHtml(item.productName)} × ${item.quantity}</span><strong>${money(item.unitPrice * item.quantity)}</strong></div>`).join('')}
          <div class="summary-row"><span>Delivery</span><strong>${money(order.shippingFee)}</strong></div>
          <div class="summary-row summary-total"><span>Total</span><strong>${money(order.totalAmount)}</strong></div>
          <p class="form-note">Payment method: ${escapeHtml(order.paymentMethod)} · Payment status: ${escapeHtml(order.paymentStatus)}</p>
        </div>
        ${paymentError && !paid ? `<p class="form-message">${escapeHtml(paymentError)}</p>` : ''}
        ${!paid && !cod && order.orderStatus === 'pending' && ['pending', 'failed'].includes(order.paymentStatus) ? '<button class="button" type="button" data-retry-payment>Retry payment</button>' : ''}
        <p class="form-note"><a class="text-link" href="/profile.html">View order history</a> · <a class="text-link" href="/products.html">Continue shopping</a></p>`;

      const retry = root.querySelector('[data-retry-payment]');
      if (retry) {
        retry.addEventListener('click', async () => {
          retry.disabled = true;
          retry.textContent = 'Processing payment…';
          try {
            const result = await api('/payments', { method: 'POST', body: { orderId } });
            if (result.demo) {
              location.assign(`/order-success.html?orderId=${encodeURIComponent(orderId)}&demoPayment=true`);
              return;
            }
            if (result.checkoutUrl) location.assign(result.checkoutUrl);
            else {
              retry.textContent = 'M-Pesa prompt sent — check your phone';
              retry.disabled = true;
              attempts = 0;
              window.setTimeout(loadOrder, 5000);
            }
          } catch (error) {
            retry.disabled = false;
            retry.textContent = 'Retry payment';
            const message = document.createElement('p');
            message.className = 'form-message';
            message.textContent = error.message;
            retry.after(message);
          }
        });
      }
      if (!paid && !cod && order.paymentStatus === 'pending' && attempts < 12) {
        attempts += 1;
        window.setTimeout(loadOrder, 5000);
      }
    } catch (error) {
      root.innerHTML = `<h1>We could not load your order.</h1><p>${escapeHtml(error.message)}</p><a class="button" href="/profile.html">Go to my account</a>`;
    }
  }
  loadOrder();
})();
