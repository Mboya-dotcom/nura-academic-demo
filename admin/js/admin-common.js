(function () {
  const { api, escapeHtml } = window.Store;
  api('/users/profile').then(({ user }) => {
    if (user.role !== 'admin') {
      location.replace(`/login.html?returnTo=${encodeURIComponent(location.pathname)}`);
      return;
    }
    document.documentElement.dataset.adminReady = 'true';
  }).catch(error => {
    const target = document.querySelector('[data-admin-error]');
    if (target) target.innerHTML = `<div class="admin-error"><p>${escapeHtml(error.message)}</p><a class="button button-small" href="/login.html?returnTo=${encodeURIComponent(location.pathname)}">Sign in as administrator</a></div>`;
    else console.error(error);
  });

  document.querySelectorAll('[data-admin-logout]').forEach(button => {
    button.addEventListener('click', async () => {
      try {
        await api('/auth/logout', { method: 'POST' });
        location.assign('/login.html');
      } catch (error) {
        window.Store.toast(error.message, 'error');
      }
    });
  });
})();
