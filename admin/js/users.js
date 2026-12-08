(function () {
  const { api, escapeHtml } = window.Store;
  const tbody = document.querySelector('[data-admin-users]');
  const search = document.querySelector('[data-user-search]');
  const count = document.querySelector('[data-user-count]');
  let users = [];

  function render() {
    const query = search.value.toLowerCase();
    const matches = users.filter(user => `${user.fullName} ${user.email} ${user.phone}`.toLowerCase().includes(query));
    count.textContent = `${matches.length} customers`;
    tbody.innerHTML = matches.length ? matches.map(user => `<tr>
      <td>${escapeHtml(user.fullName)}</td><td>${escapeHtml(user.email)}</td><td>${escapeHtml(user.phone || '—')}</td>
      <td>${new Date(user.createdAt).toLocaleDateString()}</td><td><span class="status-pill ${user.isActive ? '' : 'cancelled'}">${user.isActive ? 'Active' : 'Disabled'}</span></td>
      <td><button class="button button-outline button-small" type="button" data-toggle-user="${escapeHtml(user._id)}" data-active="${String(user.isActive)}">${user.isActive ? 'Disable' : 'Enable'}</button></td>
    </tr>`).join('') : '<tr><td colspan="6">No customers match.</td></tr>';
  }

  async function load() {
    try {
      const result = await api('/admin/users');
      users = result.users;
      render();
    } catch (error) {
      tbody.innerHTML = `<tr><td colspan="6">${escapeHtml(error.message)}</td></tr>`;
    }
  }

  search.addEventListener('input', render);
  tbody.addEventListener('click', async event => {
    const button = event.target.closest('[data-toggle-user]');
    if (!button) return;
    button.disabled = true;
    try {
      await api(`/admin/users/${encodeURIComponent(button.dataset.toggleUser)}`, {
        method: 'PATCH',
        body: { isActive: button.dataset.active !== 'true' }
      });
      await load();
    } catch (error) {
      button.disabled = false;
      window.Store.toast(error.message, 'error');
    }
  });
  load();
})();
