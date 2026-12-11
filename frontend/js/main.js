(function () {
  const { api, getCart, escapeHtml, toast } = window.Store;
  const path = location.pathname;

  function header() {
    const active = path === '/' || path.endsWith('/index.html') ? 'home'
      : path.endsWith('/products.html') || path.endsWith('/product-details.html') ? 'shop' : '';
    return `<div class="announcement">Thoughtful goods, made for everyday living · Free delivery over KES <span data-free-shipping-threshold>5,000</span></div>
      <div class="container nav-inner">
        <a class="brand" href="/index.html" aria-label="Nura home"><span class="brand-mark">N</span><span>NURA</span></a>
        <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-nav" aria-label="Open navigation">☰</button>
        <nav class="main-nav" id="primary-nav" aria-label="Main navigation">
          <a href="/index.html" ${active === 'home' ? 'aria-current="page"' : ''}>Home</a>
          <a href="/products.html" ${active === 'shop' ? 'aria-current="page"' : ''}>Shop</a>
          <a href="/contact.html">Contact</a>
          <a href="/profile.html" class="mobile-account" data-account-link data-guest-label="My account">My account</a>
        </nav>
        <div class="nav-actions">
          <a class="account-nav" href="/profile.html" data-account-link data-guest-label="Account">Account</a>
          <a class="cart-link" href="/cart.html" aria-label="Shopping cart" data-shopping-bag hidden>Bag <span class="cart-count" data-cart-count>0</span></a>
        </div>
      </div>`;
  }

  function footer() {
    return `<div class="container">
      <div class="footer-grid">
        <div class="footer-about">
          <a class="brand" href="/index.html"><span class="brand-mark">N</span><span>NURA</span></a>
          <p>Everyday objects, chosen with care. A considered collection for the way we live now.</p>
        </div>
        <div><h2 class="footer-title">Explore</h2><div class="footer-links"><a href="/products.html">All products</a><a href="/products.html?sort=popular">Popular picks</a><a href="/products.html?latest=true">New arrivals</a></div></div>
        <div><h2 class="footer-title">Help</h2><div class="footer-links"><a href="/contact.html">Contact us</a><a href="/profile.html" data-account-link data-guest-label="Orders & account">Orders & account</a><a href="/cart.html" data-shopping-bag hidden>Shopping bag</a></div></div>
        <div data-social-links><h2 class="footer-title">Follow along</h2><div class="footer-links"><a data-social="instagram" hidden href="/contact.html" target="_blank" rel="noopener noreferrer">Instagram</a><a data-social="pinterest" hidden href="/contact.html" target="_blank" rel="noopener noreferrer">Pinterest</a></div></div>
      </div>
      <div class="footer-bottom"><span>© ${new Date().getFullYear()} Nura. All rights reserved.</span><span data-payment-disclosure>Secure checkout · M-Pesa · Card · Cash on delivery</span></div>
    </div>`;
  }

  function updateCartCount() {
    const count = getCart().reduce((sum, line) => sum + line.quantity, 0);
    document.querySelectorAll('[data-cart-count]').forEach(node => { node.textContent = String(count); });
  }

  document.querySelectorAll('[data-site-header]').forEach(node => {
    node.className = 'site-header';
    node.innerHTML = header();
  });
  document.querySelectorAll('[data-site-footer]').forEach(node => {
    node.className = 'site-footer';
    node.innerHTML = footer();
  });
  updateCartCount();
  window.addEventListener('cart:updated', updateCartCount);

  document.addEventListener('click', event => {
    const menuButton = event.target.closest('.menu-toggle');
    if (menuButton) {
      const nav = document.querySelector('#primary-nav');
      const expanded = menuButton.getAttribute('aria-expanded') === 'true';
      menuButton.setAttribute('aria-expanded', String(!expanded));
      nav.classList.toggle('open', !expanded);
    }
    const addButton = event.target.closest('[data-add-product]');
    if (addButton && !addButton.disabled) {
      const product = window.currentProducts?.find(item => item._id === addButton.dataset.addProduct);
      if (product) {
        addButton.disabled = true;
        window.Store.addToCart(product, 1).then(added => {
          if (added) toast(`${product.productName} added to your bag.`);
          else toast('Administrator accounts cannot add items to the bag.', 'error');
        }).catch(error => {
          toast(error.message, 'error');
        }).finally(() => {
          addButton.disabled = product.stock < 1 || window.Store.isAdmin();
        });
      }
    }
    if (event.target.closest('[data-logout]')) {
      api('/auth/logout', { method: 'POST' }).then(() => location.assign('/index.html')).catch(error => toast(error.message, 'error'));
    }
  });

  window.Store.getCurrentUser().then(user => {
    const dashboardPath = user?.role === 'admin' ? '/admin/dashboard.html' : '/profile.html';
    document.querySelectorAll('[data-account-link]').forEach(node => {
      node.href = user ? dashboardPath : '/profile.html';
      node.textContent = user ? 'Dashboard' : node.dataset.guestLabel;
    });
    document.querySelectorAll('[data-shopping-bag]').forEach(node => {
      node.hidden = user?.role === 'admin';
    });
    if (user) {
      document.querySelectorAll('.account-nav').forEach(node => { node.title = `Signed in as ${escapeHtml(user.fullName)}`; });
    }
    window.Store.applyCartPermissions();
  }).catch(error => {
    console.error(error);
  });
  document.addEventListener('user:resolved', () => window.Store.applyCartPermissions());

  api('/config').then(config => {
    document.querySelectorAll('[data-free-shipping-threshold]').forEach(node => {
      node.textContent = new Intl.NumberFormat('en-KE').format(config.freeShippingThreshold);
    });
    document.querySelectorAll('[data-payment-disclosure]').forEach(node => {
      node.textContent = config.demoPaymentsEnabled
        ? 'Demo payments · No real charges'
        : 'Secure checkout · M-Pesa · Card · Cash on delivery';
    });
    const socialUrls = { instagram: config.instagramUrl, pinterest: config.pinterestUrl };
    document.querySelectorAll('[data-social]').forEach(link => {
      const url = socialUrls[link.dataset.social];
      if (!url) return;
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') return;
      link.href = parsed.href;
      link.hidden = false;
    });
    document.querySelectorAll('[data-social-links]').forEach(container => {
      container.hidden = !container.querySelector('[data-social]:not([hidden])');
    });
    document.querySelectorAll('[data-social-contact]').forEach(container => {
      container.querySelectorAll('[data-social]').forEach(link => {
        const url = socialUrls[link.dataset.social];
        if (!url) return;
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:') return;
        link.href = parsed.href;
        link.hidden = false;
      });
      container.hidden = !container.querySelector('[data-social]:not([hidden])');
    });
  }).catch(error => console.error(error));

  document.querySelectorAll('[data-newsletter-form]').forEach(form => {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const message = form.querySelector('[data-form-message]');
      try {
        await api('/newsletter', { method: 'POST', body: { email: form.elements.email.value } });
        message.textContent = 'Thanks for joining. You are on the list.';
        message.className = 'form-message success';
        form.reset();
      } catch (error) {
        message.textContent = error.message;
        message.className = 'form-message';
      }
    });
  });
})();
