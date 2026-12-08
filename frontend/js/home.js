(async function () {
  const { api, escapeHtml, productCard } = window.Store;
  const renderProducts = async (target, query) => {
    try {
      const { products } = await api(`/products?${query}`);
      window.currentProducts = [...(window.currentProducts || []), ...products];
      target.innerHTML = products.length ? products.map(productCard).join('') : '<p class="muted">More pieces are on the way.</p>';
    } catch (error) {
      target.innerHTML = `<p class="form-message">${escapeHtml(error.message)}</p>`;
    }
  };

  const featured = document.querySelector('[data-featured-products]');
  const latest = document.querySelector('[data-latest-products]');
  const categoriesTarget = document.querySelector('[data-home-categories]');
  const reviewsTarget = document.querySelector('[data-customer-reviews]');
  await Promise.all([
    renderProducts(featured, 'featured=true&limit=4&sort=popular'),
    renderProducts(latest, 'latest=true&limit=4&sort=newest'),
    (async () => {
      try {
        const { categories } = await api('/categories');
        categoriesTarget.innerHTML = categories.length ? categories.slice(0, 3).map(category => `
          <a class="category-card" href="/products.html?category=${encodeURIComponent(category.slug)}">
            <img src="${escapeHtml(category.image || '')}" alt="" loading="lazy">
            <h3>${escapeHtml(category.categoryName)}</h3><span>Explore the edit →</span>
          </a>`).join('') : '<p class="muted">Collections are being prepared.</p>';
      } catch (error) {
        categoriesTarget.innerHTML = `<p class="form-message">${escapeHtml(error.message)}</p>`;
      }
    })(),
    (async () => {
      try {
        const { reviews } = await api('/reviews/latest');
        reviewsTarget.innerHTML = reviews.length ? reviews.map(review => `
          <article class="review-card">
            <div class="review-stars" aria-label="${review.rating} out of 5 stars">${'★'.repeat(review.rating)}${'☆'.repeat(5 - review.rating)}</div>
            <blockquote>“${escapeHtml(review.comment)}”</blockquote>
            <div class="review-author">${escapeHtml(review.reviewerName)} · ${escapeHtml(review.productId?.productName || 'Nura customer')}</div>
          </article>`).join('') : '<p class="muted">Customer reviews will appear here after verified orders are delivered.</p>';
      } catch (error) {
        reviewsTarget.innerHTML = `<p class="form-message">${escapeHtml(error.message)}</p>`;
      }
    })()
  ]);
})();
