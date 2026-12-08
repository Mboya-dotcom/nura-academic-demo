(function () {
  const { api } = window.Store;
  const form = document.querySelector('[data-contact-form]');
  const message = form.querySelector('[data-contact-message]');

  api('/config').then(config => {
    if (config.businessLocation) document.querySelector('[data-contact-location]').textContent = config.businessLocation;
    if (config.supportEmail) {
      const email = document.querySelector('[data-support-email]');
      email.textContent = config.supportEmail;
      email.href = `mailto:${encodeURIComponent(config.supportEmail)}`;
    }
    if (config.supportPhone) {
      const phone = document.querySelector('[data-support-phone]');
      phone.textContent = config.supportPhone;
      phone.href = `tel:${config.supportPhone.replace(/[^\d+]/g, '')}`;
    }
  }).catch(error => window.Store.toast(error.message, 'error'));

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      const body = Object.fromEntries(new FormData(form).entries());
      const result = await api('/contact', { method: 'POST', body });
      message.textContent = result.message;
      message.className = 'form-message success';
      form.reset();
    } catch (error) {
      message.textContent = error.message;
      message.className = 'form-message';
    } finally {
      button.disabled = false;
    }
  });
})();
