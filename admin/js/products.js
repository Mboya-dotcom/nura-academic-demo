(function () {
  const { api, escapeHtml, money } = window.Store;
  const form = document.querySelector('[data-product-form]');
  const tbody = document.querySelector('[data-admin-products]');
  const message = document.querySelector('[data-product-message]');
  let products = [];

  async function loadCategories() {
    const { categories } = await api('/categories');
    form.elements.category.innerHTML = '<option value="">Choose category</option>' + categories.map(category =>
      `<option value="${escapeHtml(category._id)}">${escapeHtml(category.categoryName)}</option>`
    ).join('');
  }

  async function loadProducts() {
    try {
      const { products: items } = await api('/admin/products');
      products = items;
      renderProducts();
    } catch (error) {
      tbody.innerHTML = `<tr><td colspan="6">${escapeHtml(error.message)}</td></tr>`;
    }
  }

  function renderProducts() {
    const query = document.querySelector('[data-product-search]').value.toLowerCase();
    const rows = products.filter(product => `${product.productName} ${product.category?.categoryName}`.toLowerCase().includes(query));
    tbody.innerHTML = rows.length ? rows.map(product => `<tr>
      <td><div class="admin-product-name"><img class="admin-product-image" src="${escapeHtml(product.image)}" alt=""><span>${escapeHtml(product.productName)}</span></div></td>
      <td>${escapeHtml(product.category?.categoryName || '—')}</td><td>${money(product.price)}</td><td>${product.stock}</td>
      <td>${product.isActive ? 'Active' : 'Archived'}</td>
      <td><div class="inline-actions"><button class="button button-outline button-small" type="button" data-edit-product="${escapeHtml(product._id)}">Edit</button><button class="button button-outline button-small danger-button" type="button" data-archive-product="${escapeHtml(product._id)}" ${!product.isActive ? 'disabled' : ''}>Archive</button></div></td>
    </tr>`).join('') : '<tr><td colspan="6">No products match.</td></tr>';
  }

  function resetForm() {
    form.reset();
    form.elements.isNewArrival.checked = true;
    form.elements.isActive.checked = true;
    form.dataset.productId = '';
    document.querySelector('[data-product-form-title]').textContent = 'Add a product';
    message.textContent = '';
  }

  document.querySelector('[data-reset-product]').addEventListener('click', resetForm);
  document.querySelector('[data-product-search]').addEventListener('input', renderProducts);
  tbody.addEventListener('click', async event => {
    const edit = event.target.closest('[data-edit-product]');
    const archive = event.target.closest('[data-archive-product]');
    if (edit) {
      const product = products.find(item => item._id === edit.dataset.editProduct);
      if (!product) return;
      form.dataset.productId = product._id;
      form.elements.productName.value = product.productName;
      form.elements.price.value = product.price;
      form.elements.category.value = product.category?._id || '';
      form.elements.stock.value = product.stock;
      form.elements.description.value = product.description;
      form.elements.specifications.value = (product.specifications || []).map(item => `${item.name}: ${item.value}`).join('\n');
      form.elements.image.value = product.image.startsWith('http') ? product.image : '';
      form.elements.imageFile.value = '';
      form.elements.isFeatured.checked = product.isFeatured;
      form.elements.isNewArrival.checked = product.isNewArrival;
      form.elements.isActive.checked = product.isActive;
      document.querySelector('[data-product-form-title]').textContent = `Edit ${product.productName}`;
      form.scrollIntoView({ behavior: 'smooth' });
    } else if (archive && confirm('Archive this product? It will disappear from the storefront, while existing order records remain intact.')) {
      try {
        await api(`/admin/products/${encodeURIComponent(archive.dataset.archiveProduct)}`, { method: 'DELETE' });
        await loadProducts();
      } catch (error) {
        window.Store.toast(error.message, 'error');
      }
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    message.textContent = '';
    try {
      const data = new FormData(form);
      data.delete('imageFile');
      const file = form.elements.imageFile.files[0];
      if (file) data.append('imageFile', file);
      if (!form.elements.image.value.trim()) data.delete('image');
      if (!form.elements.specifications.value.trim()) data.delete('specifications');
      data.set('isFeatured', String(form.elements.isFeatured.checked));
      data.set('isNewArrival', String(form.elements.isNewArrival.checked));
      data.set('isActive', String(form.elements.isActive.checked));
      const id = form.dataset.productId;
      await api(id ? `/admin/products/${encodeURIComponent(id)}` : '/admin/products', {
        method: id ? 'PUT' : 'POST',
        body: data
      });
      resetForm();
      await loadProducts();
      window.Store.toast('Product saved.');
    } catch (error) {
      message.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });

  document.querySelector('[data-category-form]').addEventListener('submit', async event => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const messageTarget = document.querySelector('[data-category-message]');
    try {
      const body = Object.fromEntries(new FormData(formElement).entries());
      if (!body.description) delete body.description;
      await api('/categories', { method: 'POST', body });
      messageTarget.textContent = 'Category added.';
      messageTarget.className = 'form-message success';
      formElement.reset();
      await loadCategories();
    } catch (error) {
      messageTarget.textContent = error.message;
      messageTarget.className = 'form-message';
    }
  });

  Promise.all([loadCategories(), loadProducts()]).catch(error => {
    tbody.innerHTML = `<tr><td colspan="6">${escapeHtml(error.message)}</td></tr>`;
  });
})();
