(function () {
  const { api, escapeHtml, productCard } = window.Store;
  const form = document.querySelector('[data-catalog-form]');
  const list = document.querySelector('[data-product-list]');
  const count = document.querySelector('[data-result-count]');
  const pagination = document.querySelector('[data-pagination]');
  const params = new URLSearchParams(location.search);
  const pageSize = 12;
  let page = Number(params.get('page')) || 1;
  let currentPage = 1;
  let totalPages = 1;

  form.elements.search.value = params.get('search') || '';
  form.elements.sort.value = params.get('sort') || (params.get('sort') === 'popular' ? 'popular' : 'newest');
  form.elements.availability.value = params.get('availability') || '';

  async function loadCategories() {
    try {
      const { categories } = await api('/categories');
      const chosen = params.get('category') || '';
      form.elements.category.innerHTML = '<option value="">All categories</option>' + categories.map(category =>
        `<option value="${escapeHtml(category.slug)}">${escapeHtml(category.categoryName)}</option>`
      ).join('');
      form.elements.category.value = chosen;
    } catch (error) {
      window.Store.toast(error.message, 'error');
    }
  }

  async function loadProducts() {
    list.innerHTML = '<p class="loading">Finding your next favourite…</p>';
    const query = new URLSearchParams({
      search: form.elements.search.value.trim(),
      category: form.elements.category.value,
      sort: form.elements.sort.value,
      availability: form.elements.availability.value,
      page: String(page),
      limit: String(pageSize)
    });
    if (params.get('latest') === 'true') query.set('latest', 'true');
    try {
      const result = await api(`/products?${query}`);
      currentPage = result.page;
      totalPages = result.pages;
      window.currentProducts = result.products;
      list.innerHTML = result.products.length ? result.products.map(productCard).join('') : '<div class="empty-state"><h2>No products found</h2><p class="muted">Try another search or category.</p></div>';
      count.textContent = `${result.total} ${result.total === 1 ? 'item' : 'items'}`;
      pagination.innerHTML = Array.from({ length: totalPages }, (_, index) => {
        const number = index + 1;
        return `<button type="button" data-page="${number}" ${number === currentPage ? 'aria-current="page"' : ''}>${number}</button>`;
      }).join('');
    } catch (error) {
      list.innerHTML = `<p class="form-message">${escapeHtml(error.message)}</p>`;
    }
  }

  form.addEventListener('input', event => {
    if (event.target.name === 'search') {
      page = 1;
      loadProducts();
    }
  });
  form.addEventListener('change', () => { page = 1; loadProducts(); });
  pagination.addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (!button) return;
    page = Number(button.dataset.page);
    loadProducts();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  loadCategories().then(loadProducts);
})();
