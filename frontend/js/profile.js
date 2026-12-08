(async function () {
  const { api, escapeHtml, money } = window.Store;
  const root = document.querySelector('[data-profile-root]');
  try {
    const [{ user }, { orders }] = await Promise.all([api('/users/profile'), api('/orders')]);
    root.innerHTML = `<div class="profile-grid">
      <section>
        <form class="form-shell" data-profile-form>
          <h2>Personal details</h2>
          <div class="form-field"><label for="fullName">Full name</label><input id="fullName" name="fullName" value="${escapeHtml(user.fullName)}" minlength="2" maxlength="100" required></div>
          <div class="form-field"><label for="phone">Phone</label><input id="phone" name="phone" value="${escapeHtml(user.phone || '')}" maxlength="30"></div>
          <div class="form-field"><label for="address">Address</label><input id="address" name="address" value="${escapeHtml(user.address || '')}" maxlength="300"></div>
          <p class="form-note">${escapeHtml(user.email)}</p>
          <p class="form-message" data-profile-message aria-live="polite"></p>
          <button class="button" type="submit">Save details</button>
        </form>
        <form class="form-shell" data-password-form>
          <h2>Update password</h2>
          <div class="form-field"><label for="currentPassword">Current password</label><input id="currentPassword" name="currentPassword" type="password" autocomplete="current-password" required></div>
          <div class="form-field"><label for="newPassword">New password</label><input id="newPassword" name="newPassword" type="password" minlength="10" autocomplete="new-password" required></div>
          <p class="form-message" data-password-message aria-live="polite"></p>
          <button class="button button-outline" type="submit">Update password</button>
        </form>
        <button class="button button-outline" type="button" data-logout>Sign out</button>
      </section>
      <section>
        <div class="section-heading"><div><span class="eyebrow">Your purchases</span><h2>Order history</h2></div></div>
        <div class="order-list" data-order-list>
          ${orders.length ? orders.map(order => `<article class="order-card">
            <div class="order-card-head"><strong>Order ${escapeHtml(order._id.slice(-8).toUpperCase())}</strong><span class="status-pill ${escapeHtml(order.orderStatus)}">${escapeHtml(order.orderStatus)}</span></div>
            <p class="muted">${new Date(order.createdAt).toLocaleDateString()} · ${order.products.length} ${order.products.length === 1 ? 'item' : 'items'} · ${money(order.totalAmount)}</p>
            <p class="form-note">Payment: ${escapeHtml(order.paymentMethod)} / ${escapeHtml(order.paymentStatus)}</p>
            ${order.orderStatus === 'pending' ? `<div class="inline-actions"><a class="text-link" href="/order-success.html?orderId=${encodeURIComponent(order._id)}">View status / pay</a>${order.paymentMethod === 'cod' && order.paymentStatus === 'pending' || ['card', 'mpesa'].includes(order.paymentMethod) && order.paymentStatus === 'failed' ? `<button type="button" class="button button-outline button-small danger-button" data-cancel-order="${escapeHtml(order._id)}">Cancel</button>` : ''}</div>` : ''}
          </article>`).join('') : '<p class="muted">Your orders will appear here.</p>'}
        </div>
      </section>
    </div>`;

    root.querySelector('[data-profile-form]').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const message = form.querySelector('[data-profile-message]');
      try {
        await api('/users/profile', { method: 'PUT', body: Object.fromEntries(new FormData(form).entries()) });
        message.textContent = 'Your details have been saved.';
        message.className = 'form-message success';
      } catch (error) {
        message.textContent = error.message;
      }
    });

    root.querySelector('[data-password-form]').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const message = form.querySelector('[data-password-message]');
      try {
        await api('/users/profile/password', {
          method: 'PUT',
          body: Object.fromEntries(new FormData(form).entries())
        });
        message.textContent = 'Password updated.';
        message.className = 'form-message success';
        form.reset();
      } catch (error) {
        message.textContent = error.message;
      }
    });

    root.addEventListener('click', async event => {
      const button = event.target.closest('[data-cancel-order]');
      if (!button) return;
      button.disabled = true;
      try {
        await api(`/orders/${encodeURIComponent(button.dataset.cancelOrder)}/cancel`, { method: 'PATCH' });
        location.reload();
      } catch (error) {
        button.disabled = false;
        window.Store.toast(error.message, 'error');
      }
    });
  } catch (error) {
    root.innerHTML = error.status === 401
      ? `<div class="empty-state"><h2>Sign in to view your account.</h2><p>${escapeHtml(error.message)}</p><a class="button" href="/login.html?returnTo=%2Fprofile.html">Sign in</a></div>`
      : `<div class="empty-state"><h2>Your account could not be loaded.</h2><p>${escapeHtml(error.message)}</p><a class="button button-outline" href="/profile.html">Try again</a></div>`;
  }
})();
