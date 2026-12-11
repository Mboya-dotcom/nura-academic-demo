(async function () {
  const { api, escapeHtml, money, toast, productCard } = window.Store;
  const id = new URLSearchParams(location.search).get('id');
  const target = document.querySelector('[data-product-detail]');
  const reviewsTarget = document.querySelector('[data-product-reviews]');
  const form = document.querySelector('[data-review-form]');
  if (!id) {
    target.innerHTML = '<div class="empty-state"><h1>Product not found</h1><a class="button" href="/products.html">Return to the collection</a></div>';
    return;
  }

  function showReviews(reviews) {
    reviewsTarget.innerHTML = reviews.length ? reviews.map(review => `
      <article class="review-item">
        <div class="review-stars" aria-label="${review.rating} out of 5 stars">${'★'.repeat(review.rating)}${'☆'.repeat(5 - review.rating)}</div>
        <strong>${escapeHtml(review.reviewerName)}</strong>
        <p>${escapeHtml(review.comment)}</p>
      </article>`).join('') : '<p class="muted">No verified reviews yet. Customers can review after delivery.</p>';
  }

  try {
    const { product, related, reviews } = await api(`/products/${encodeURIComponent(id)}`);
    document.title = `${product.productName} — Nura`;
    window.currentProducts = [product, ...related];
    target.innerHTML = `
      <div class="detail-layout">
        <img class="detail-image" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.productName)}">
        <div class="detail-info">
          <span class="eyebrow">${escapeHtml(product.category?.categoryName || 'Nura collection')}</span>
          <h1>${escapeHtml(product.productName)}</h1>
          <p class="product-rating">${product.ratings?.count ? `★ ${Number(product.ratings.average).toFixed(1)} · ${product.ratings.count} verified ${product.ratings.count === 1 ? 'review' : 'reviews'}` : 'New to the collection'}</p>
          <div class="detail-price">${money(product.price)}</div>
          <p class="detail-description">${escapeHtml(product.description)}</p>
          <p class="muted">${product.stock > 0 ? `${product.stock} available` : 'Currently out of stock'}</p>
          <div class="detail-actions">
            <div class="quantity-control" aria-label="Quantity">
              <button type="button" data-quantity-down aria-label="Decrease quantity">−</button>
              <output data-quantity>1</output>
              <button type="button" data-quantity-up aria-label="Increase quantity">+</button>
            </div>
            <button class="button" type="button" data-detail-add data-out-of-stock="${product.stock < 1}" aria-label="${product.stock < 1 ? 'Out of stock' : 'Add to cart'}" ${product.stock < 1 ? 'disabled' : ''}>Add to bag</button>
          </div>
          <ul class="spec-list">${product.specifications?.length
            ? product.specifications.map(item => `<li><strong>${escapeHtml(item.name)}:</strong> ${escapeHtml(item.value)}</li>`).join('')
            : '<li>Carefully selected by Nura</li>'}
            <li>Secure payment and delivery across Kenya</li><li>Stock available: ${product.stock}</li></ul>
        </div>
      </div>`;
    document.querySelector('[data-related-products]').innerHTML = related.length ? related.map(productCard).join('') : '<p class="muted">More pieces are on the way.</p>';
    window.Store.applyCartPermissions(target);
    window.Store.applyCartPermissions(document.querySelector('[data-related-products]'));
    showReviews(reviews);

    let quantity = 1;
    const output = target.querySelector('[data-quantity]');
    target.querySelector('[data-quantity-down]').addEventListener('click', () => { quantity = Math.max(1, quantity - 1); output.value = String(quantity); output.textContent = String(quantity); });
    target.querySelector('[data-quantity-up]').addEventListener('click', () => { quantity = Math.min(product.stock, quantity + 1); output.value = String(quantity); output.textContent = String(quantity); });
    target.querySelector('[data-detail-add]').addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const added = await window.Store.addToCart(product, quantity);
        if (added) toast(`${product.productName} added to your bag.`);
        else toast('Administrator accounts cannot add items to the bag.', 'error');
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        button.disabled = product.stock < 1 || window.Store.isAdmin();
      }
    });

    try {
      await api('/users/profile');
      form.classList.remove('hidden');
    } catch {
      form.classList.add('hidden');
    }
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const message = form.querySelector('[data-review-message]');
      try {
        const result = await api(`/products/${encodeURIComponent(id)}/reviews`, {
          method: 'POST',
          body: { rating: Number(form.elements.rating.value), comment: form.elements.comment.value }
        });
        showReviews([result.review, ...reviews]);
        message.textContent = 'Thank you for sharing your verified review.';
        message.className = 'form-message success';
        form.reset();
      } catch (error) {
        message.textContent = error.message;
      }
    });
  } catch (error) {
    target.innerHTML = `<div class="empty-state"><h1>We could not load this product</h1><p>${escapeHtml(error.message)}</p><a class="button" href="/products.html">Browse the collection</a></div>`;
  }
})();
