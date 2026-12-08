(function () {
  const { api, escapeHtml, money } = window.Store;
  const tbody = document.querySelector('[data-admin-orders]');
  const count = document.querySelector('[data-order-count]');

  async function loadOrders() {
    tbody.innerHTML = '<tr><td colspan="7">Loading orders…</td></tr>';
    try {
      const { orders } = await api('/admin/orders');
      count.textContent = `${orders.length} recent orders`;
      tbody.innerHTML = orders.length ? orders.map(order => {
        let nextStatuses = [];
        if (order.orderStatus === 'pending' && order.paymentMethod === 'cod' && order.paymentStatus === 'pending') {
          nextStatuses = ['processing', 'cancelled'];
        } else if (order.orderStatus === 'pending' && ['card', 'mpesa'].includes(order.paymentMethod) && order.paymentStatus === 'failed') {
          nextStatuses = ['cancelled'];
        } else if (order.orderStatus === 'processing' && order.paymentMethod === 'cod' && order.paymentStatus === 'pending') {
          nextStatuses = ['shipped', 'cancelled'];
        } else if (order.orderStatus === 'processing' && order.paymentStatus === 'paid') {
          nextStatuses = ['shipped'];
        } else if (order.orderStatus === 'shipped') {
          nextStatuses = ['delivered'];
        }
        return `<tr>
          <td>${escapeHtml(order._id.slice(-8).toUpperCase())}<br><small>${new Date(order.createdAt).toLocaleDateString()}</small></td>
          <td>${escapeHtml(order.userId?.fullName || 'Customer')}<br><small>${escapeHtml(order.userId?.email || '')}</small></td>
          <td class="admin-order-products">${order.products.map(item => `${escapeHtml(item.productName)} × ${item.quantity}`).join('<br>')}</td>
          <td>${money(order.totalAmount)}</td>
          <td>${escapeHtml(order.paymentMethod)}<br><span class="status-pill ${escapeHtml(order.paymentStatus)}">${escapeHtml(order.paymentStatus)}</span></td>
          <td><span class="status-pill ${escapeHtml(order.orderStatus)}">${escapeHtml(order.orderStatus)}</span></td>
          <td>${nextStatuses.length ? `<div class="inline-actions"><select class="select" data-next-status="${escapeHtml(order._id)}">${nextStatuses.map(status => `<option value="${status}">${status}</option>`).join('')}</select><button class="button button-small" type="button" data-update-order="${escapeHtml(order._id)}">Update</button></div>` : order.paymentMethod === 'cod' && order.orderStatus === 'delivered' && order.paymentStatus === 'pending' ? `<button class="button button-outline button-small" type="button" data-cash-collected="${escapeHtml(order._id)}">Mark cash received</button>` : '—'}</td>
        </tr>`;
      }).join('') : '<tr><td colspan="7">No orders yet.</td></tr>';
    } catch (error) {
      tbody.innerHTML = `<tr><td colspan="7">${escapeHtml(error.message)}</td></tr>`;
    }
  }

  document.querySelector('[data-refresh-orders]').addEventListener('click', loadOrders);
  tbody.addEventListener('click', async event => {
    const update = event.target.closest('[data-update-order]');
    const cash = event.target.closest('[data-cash-collected]');
    try {
      if (update) {
        const select = tbody.querySelector(`[data-next-status="${update.dataset.updateOrder}"]`);
        await api(`/admin/orders/${encodeURIComponent(update.dataset.updateOrder)}/status`, { method: 'PATCH', body: { orderStatus: select.value } });
      } else if (cash) {
        await api(`/admin/orders/${encodeURIComponent(cash.dataset.cashCollected)}/cash-collected`, { method: 'PATCH' });
      } else return;
      await loadOrders();
    } catch (error) {
      window.Store.toast(error.message, 'error');
    }
  });

  loadOrders();
})();
