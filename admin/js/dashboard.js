(async function () {
  const { api, escapeHtml, money } = window.Store;
  const metrics = document.querySelector('[data-metrics]');
  try {
    const { analytics } = await api('/admin/analytics');
    metrics.innerHTML = `
      <article class="metric-card"><span>Total sales (paid)</span><strong>${money(analytics.totalSales)}</strong></article>
      <article class="metric-card"><span>Total orders</span><strong>${analytics.totalOrders}</strong></article>
      <article class="metric-card"><span>Customers</span><strong>${analytics.totalCustomers}</strong></article>
      <article class="metric-card"><span>Available products</span><strong>${analytics.availableProducts}</strong></article>`;
    const orders = document.querySelector('[data-recent-orders]');
    orders.innerHTML = analytics.recentOrders.length ? analytics.recentOrders.map(order => `
      <tr><td><a href="/admin/orders.html">${escapeHtml(order._id.slice(-8).toUpperCase())}</a></td>
      <td>${escapeHtml(order.userId?.fullName || 'Customer')}</td><td>${money(order.totalAmount)}</td>
      <td><span class="status-pill ${escapeHtml(order.orderStatus)}">${escapeHtml(order.orderStatus)}</span></td></tr>`).join('') : '<tr><td colspan="4">No orders yet.</td></tr>';

    document.querySelector('[data-recent-payments]').innerHTML = analytics.recentPayments.length
      ? analytics.recentPayments.map(payment => `<tr><td>${escapeHtml(payment.userId?.fullName || 'Customer')}</td><td>${escapeHtml(payment.paymentMethod)}</td><td>${money(payment.amount)}</td><td><span class="status-pill ${escapeHtml(payment.paymentStatus)}">${escapeHtml(payment.paymentStatus)}</span></td></tr>`).join('')
      : '<tr><td colspan="4">No transactions yet.</td></tr>';

    const { products } = await api('/admin/products');
    const lowStock = products.filter(product => product.stock <= analytics.lowStockThreshold && product.isActive);
    document.querySelector('[data-low-stock]').innerHTML = `<p>${analytics.lowStockProducts} active products have ${analytics.lowStockThreshold} or fewer units.</p>
      ${lowStock.length ? `<ul>${lowStock.slice(0, 8).map(product => `<li>${escapeHtml(product.productName)} — ${product.stock} left</li>`).join('')}</ul>` : '<p class="muted">No products currently need attention.</p>'}
      <a class="text-link" href="/admin/products.html">Manage products</a>`;
  } catch (error) {
    metrics.innerHTML = `<p class="admin-error">${escapeHtml(error.message)}</p>`;
  }
})();
