(function () {
  const form = document.querySelector('[data-auth-form]');
  const message = form.querySelector('[data-auth-message]');
  const returnParam = new URLSearchParams(location.search).get('returnTo');

  function safeReturnPath(value) {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/profile.html';
    try {
      const url = new URL(value, location.origin);
      return url.origin === location.origin ? `${url.pathname}${url.search}${url.hash}` : '/profile.html';
    } catch {
      return '/profile.html';
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    message.textContent = '';
    const body = Object.fromEntries(new FormData(form).entries());
    const route = form.dataset.mode === 'register' ? '/auth/register' : '/auth/login';
    try {
      const { user } = await window.Store.api(route, { method: 'POST', body });
      location.assign(user.role === 'admin' ? '/admin/dashboard.html' : safeReturnPath(returnParam));
    } catch (error) {
      message.textContent = error.message;
      submit.disabled = false;
    }
  });
})();
