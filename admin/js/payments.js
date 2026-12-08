(async function () {
  const { api, escapeHtml, money } = window.Store;
  const tbody = document.querySelector('[data-admin-payments]');
  try {
    const { payments } = await api('/admin/payments');
    tbody.innerHTML = payments.length ? payments.map(payment => `<tr>
      <td>${new Date(payment.createdAt).toLocaleString()}</td>
      <td>${escapeHtml(payment.userId?.fullName || 'Customer')}</td>
      <td>${escapeHtml(payment.orderId?._id?.toString().slice(-8).toUpperCase() || '—')}</td>
      <td>${escapeHtml(payment.paymentMethod)}</td>
      <td>${escapeHtml(payment.transactionReference || '—')}</td>
      <td>${money(payment.amount)}</td>
      <td><span class="status-pill ${escapeHtml(payment.paymentStatus)}">${escapeHtml(payment.paymentStatus)}</span></td>
    </tr>`).join('') : '<tr><td colspan="7">No payment attempts yet.</td></tr>';
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan="7">${escapeHtml(error.message)}</td></tr>`;
  }
})();
