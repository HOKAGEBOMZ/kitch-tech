'use strict';

const API_BASE = window.location.port === '8765'
    ? 'http://127.0.0.1:8000/api'
    : `${window.location.origin}/api`;

const CATEGORY_PAGES = {
    'Духовые шкафы': 'duhovki.html',
    'Холодильники': 'holodilniki.html',
    'Варочные панели': 'varochnye-paneli.html',
    'Посудомоечные машины': 'posudomoyki.html',
    'Вытяжки': 'vytyazhki.html',
    'Микроволновые печи': 'mikrovolnovki.html',
    'Тостеры': 'tostery.html',
    'Электрические чайники': 'chainiki.html',
    'Кофемашины': 'kofemashiny.html',
    'Блендеры': 'blendery.html'
};
const ORDER_STATUSES = ['В обработке', 'Подтверждён', 'Собирается', 'В пути', 'Доставлен', 'Отменён'];
const productCache = new Map();
let favorites = [];
let cart = { items: [], total: 0, count: 0 };
let authModal;
let isLoginMode = true;

const byId = id => document.getElementById(id);
const hasToken = () => Boolean(localStorage.getItem('kitchen_token'));
const formatPrice = value => `${Number(value || 0).toLocaleString('ru-RU')} ₽`;
const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
})[char]);
const getStorage = key => {
    try { return JSON.parse(localStorage.getItem(key) || '[]'); }
    catch (error) { return []; }
};
const setStorage = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const lineTotal = (price, quantity) => Math.round(price + Math.max(0, quantity - 1) * price * 0.7);
const getMainImg = product => product.gallery?.[0] || product.img || '';
const cartQuantity = productId => cart.items.find(item => item.product.id === productId)?.quantity || 0;
const isFavorite = productId => favorites.some(product => product.id === productId);

function showToast(text) {
    let container = byId('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'toast-message';
    toast.textContent = text;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('visible'));
    setTimeout(() => {
        toast.classList.remove('visible');
        setTimeout(() => toast.remove(), 200);
    }, 3000);
}

async function getErrorMessage(response, fallback) {
    try {
        const data = await response.json();
        if (typeof data.detail === 'string') return data.detail;
        if (Array.isArray(data.detail) && data.detail.length) {
            return data.detail.map(item => item.msg).join('; ');
        }
    } catch (error) { /* Ответ без JSON. */ }
    return fallback;
}

async function authFetch(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = localStorage.getItem('kitchen_token');
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
    if (response.status === 401) {
        localStorage.removeItem('kitchen_token');
        favorites = [];
        cart = { items: [], total: 0, count: 0 };
        updateAuthUI();
    }
    return response;
}

async function fetchProductPage(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        if (Array.isArray(value)) value.forEach(item => query.append(key, item));
        else query.set(key, String(value));
    });
    const response = await fetch(`${API_BASE}/products?${query}`);
    if (!response.ok) throw new Error(await getErrorMessage(response, 'Не удалось загрузить каталог'));
    const data = await response.json();
    data.items.forEach(product => productCache.set(product.id, product));
    return data;
}

async function getProduct(productId) {
    if (productCache.has(productId)) return productCache.get(productId);
    const response = await fetch(`${API_BASE}/products/${productId}`);
    if (!response.ok) throw new Error(await getErrorMessage(response, 'Товар не найден'));
    const product = await response.json();
    productCache.set(product.id, product);
    return product;
}

function stockLabel(product) {
    return product.stock > 0 ? `В наличии: ${product.stock} шт.` : 'Нет в наличии';
}

function generateGalleryHTML(product) {
    const images = (product.gallery?.length ? product.gallery : [product.img]).filter(Boolean);
    if (!images.length) return '<div class="product-card__gallery gallery-empty">Нет фотографии</div>';
    const imagesHtml = images.map((image, index) => `
        <img src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}${images.length > 1 ? `, фото ${index + 1}` : ''}"
             class="gallery-img ${index === 0 ? 'active' : ''}" data-index="${index}" loading="lazy">`).join('');
    const controls = images.length > 1 ? `
        <button class="gallery-btn gallery-btn--prev" type="button" aria-label="Предыдущее фото">‹</button>
        <button class="gallery-btn gallery-btn--next" type="button" aria-label="Следующее фото">›</button>
        <div class="product-card__dots">${images.map((_, index) =>
            `<button type="button" class="dot ${index === 0 ? 'active' : ''}" data-index="${index}" aria-label="Фото ${index + 1}"></button>`
        ).join('')}</div>` : '';
    return `<div class="product-card__gallery">${imagesHtml}${controls}</div>`;
}

function productCardHTML(product) {
    const favorite = isFavorite(product.id);
    return `
        ${product.badge ? `<span class="product-card__badge">${escapeHtml(product.badge)}</span>` : ''}
        ${generateGalleryHTML(product)}
        <div class="product-card__body">
            <h3 class="product-card__title"><a href="product.html?id=${product.id}">${escapeHtml(product.name)}</a></h3>
            <div class="product-card__prices">
                <span class="product-card__price">${formatPrice(product.price)}</span>
                ${product.old_price > product.price ? `<span class="product-card__old-price">${formatPrice(product.old_price)}</span>` : ''}
            </div>
            <div class="product-card__stock-row">
                <span class="product-card__stock ${product.stock > 0 ? '' : 'out-of-stock'}">${stockLabel(product)}</span>
                <button class="btn-heart ${favorite ? 'active' : ''}" type="button" data-product-id="${product.id}"
                        aria-label="${favorite ? 'Удалить из избранного' : 'Добавить в избранное'}" aria-pressed="${favorite}">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="${favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                </button>
            </div>
        </div>
        <div class="product-card__btn-container" data-id="${product.id}"></div>`;
}

function createProductCard(product) {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.dataset.id = product.id;
    card.innerHTML = productCardHTML(product);
    updateCardCartUI(card.querySelector('.product-card__btn-container'), product.id);
    return card;
}

function updateCardCartUI(container, productId) {
    if (!container) return;
    const product = productCache.get(productId);
    const quantity = cartQuantity(productId);
    if (quantity) {
        const atMaximum = quantity >= 99 || (product && quantity >= product.stock);
        container.innerHTML = `
            <div class="card-cart-controls">
                <button class="card-qty-btn minus" data-card-action="minus" data-id="${productId}" type="button" aria-label="Уменьшить количество">−</button>
                <span class="card-qty-value">${quantity}</span>
                <button class="card-qty-btn plus" data-card-action="plus" data-id="${productId}" type="button" aria-label="Увеличить количество" ${atMaximum ? 'disabled' : ''}>+</button>
            </div>`;
    } else if (product && product.stock <= 0) {
        container.innerHTML = '<button class="btn btn--outline" type="button" disabled>Нет в наличии</button>';
    } else {
        container.innerHTML = `<button class="btn btn--primary" data-add-to-cart="${productId}" type="button">В корзину</button>`;
    }
}

function refreshProductCards() {
    document.querySelectorAll('.product-card[data-id]').forEach(card => {
        const id = Number(card.dataset.id);
        updateCardCartUI(card.querySelector('.product-card__btn-container'), id);
        const heart = card.querySelector('.btn-heart');
        if (heart) {
            const active = isFavorite(id);
            heart.classList.toggle('active', active);
            heart.setAttribute('aria-pressed', String(active));
            heart.setAttribute('aria-label', active ? 'Удалить из избранного' : 'Добавить в избранное');
            heart.querySelector('svg')?.setAttribute('fill', active ? 'currentColor' : 'none');
        }
    });
    document.querySelectorAll('#product-detail .btn-heart[data-product-id]').forEach(button => {
        updateFavoriteButtons(Number(button.dataset.productId));
    });
}

function updateBadges() {
    document.querySelectorAll('a[href="cart.html"]').forEach(link => {
        let badge = link.querySelector('.cart-badge');
        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'cart-badge';
            link.appendChild(badge);
        }
        badge.textContent = cart.count;
        badge.hidden = cart.count === 0;
    });
}

function updateAuthUI() {
    document.querySelectorAll('.profile-link span').forEach(span => {
        span.textContent = hasToken() ? 'Кабинет' : 'Профиль';
    });
}

function saveGuestCart() {
    if (hasToken()) return;
    setStorage('kitchen_cart', cart.items.map(item => ({ id: item.product.id, qty: item.quantity })));
}

function rebuildGuestCart(lines) {
    const items = [];
    lines.forEach(line => {
        const product = productCache.get(Number(line.id));
        if (!product || product.stock <= 0) return;
        const quantity = Math.min(99, product.stock, Math.max(1, Number(line.qty) || 1));
        items.push({ product, quantity, line_total: lineTotal(product.price, quantity) });
    });
    cart = {
        items,
        total: items.reduce((sum, item) => sum + item.line_total, 0),
        count: items.reduce((sum, item) => sum + item.quantity, 0)
    };
    saveGuestCart();
}

async function loadInitialData() {
    try {
        await fetchProductPage({ limit: 100 });
        if (hasToken()) {
            const [favoritesResponse, cartResponse] = await Promise.all([
                authFetch('/favorites'), authFetch('/cart')
            ]);
            if (favoritesResponse.ok) favorites = await favoritesResponse.json();
            if (cartResponse.ok) cart = await cartResponse.json();
        } else {
            favorites = getStorage('kitchen_favs').filter(item => productCache.has(item.id));
            rebuildGuestCart(getStorage('kitchen_cart'));
        }
    } catch (error) {
        console.error(error);
        showToast(error.message);
    }
    updateBadges();
    updateAuthUI();
}

async function mergeGuestDataAfterLogin() {
    const guestFavoriteIds = favorites.map(product => product.id);
    const guestCartItems = cart.items.map(item => ({ product_id: item.product.id, quantity: item.quantity }));
    const favoriteResponses = await Promise.all(guestFavoriteIds.map(id => authFetch(`/favorites/${id}`, { method: 'POST' })));
    if (favoriteResponses.some(response => !response.ok)) throw new Error('Не удалось объединить гостевое избранное');
    if (guestCartItems.length) {
        const mergeResponse = await authFetch('/cart/merge', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: guestCartItems })
        });
        if (!mergeResponse.ok) throw new Error('Не удалось объединить гостевую корзину');
    }
    const [favoritesResponse, cartResponse] = await Promise.all([authFetch('/favorites'), authFetch('/cart')]);
    if (!favoritesResponse.ok || !cartResponse.ok) throw new Error('Не удалось синхронизировать данные аккаунта');
    favorites = await favoritesResponse.json();
    cart = await cartResponse.json();
    localStorage.removeItem('kitchen_favs');
    localStorage.removeItem('kitchen_cart');
    updateBadges();
    refreshProductCards();
}

function openAuthModal() {
    if (!authModal) return;
    byId('auth-error').textContent = '';
    authModal.classList.add('active');
    authModal.setAttribute('aria-hidden', 'false');
    byId('auth-email')?.focus();
}

function closeAuthModal() {
    authModal?.classList.remove('active');
    authModal?.setAttribute('aria-hidden', 'true');
}

function setAuthMode(loginMode) {
    isLoginMode = loginMode;
    byId('auth-title').textContent = loginMode ? 'Вход в аккаунт' : 'Регистрация';
    byId('auth-submit-btn').textContent = loginMode ? 'Войти' : 'Зарегистрироваться';
    byId('auth-switch-text').textContent = loginMode ? 'Нет аккаунта?' : 'Уже есть аккаунт?';
    byId('auth-switch-link').textContent = loginMode ? 'Зарегистрироваться' : 'Войти';
    byId('auth-password').autocomplete = loginMode ? 'current-password' : 'new-password';
    byId('auth-form').reset();
    byId('auth-error').textContent = '';
}

function initAuth() {
    authModal = byId('auth-modal');
    authModal?.setAttribute('aria-hidden', 'true');
    document.querySelectorAll('.profile-link').forEach(link => link.addEventListener('click', event => {
        event.preventDefault();
        if (hasToken()) window.location.href = 'account.html';
        else openAuthModal();
    }));
    document.querySelector('.auth-close')?.addEventListener('click', closeAuthModal);
    authModal?.addEventListener('click', event => { if (event.target === authModal) closeAuthModal(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') closeAuthModal(); });
    byId('auth-switch-link')?.addEventListener('click', event => {
        event.preventDefault();
        setAuthMode(!isLoginMode);
    });
    byId('auth-form')?.addEventListener('submit', async event => {
        event.preventDefault();
        const email = byId('auth-email').value.trim();
        const password = byId('auth-password').value;
        const submit = byId('auth-submit-btn');
        const errorBlock = byId('auth-error');
        submit.disabled = true;
        submit.textContent = 'Загрузка...';
        errorBlock.textContent = '';
        try {
            if (!isLoginMode) {
                const response = await fetch(`${API_BASE}/register`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                if (!response.ok) throw new Error(await getErrorMessage(response, 'Не удалось зарегистрироваться'));
                setAuthMode(true);
                byId('auth-email').value = email.toLowerCase();
                errorBlock.textContent = 'Регистрация успешна. Теперь введите пароль и войдите.';
                return;
            }

            const formData = new URLSearchParams({ username: email, password });
            const response = await fetch(`${API_BASE}/login`, {
                method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formData
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Неверный email или пароль'));
            const data = await response.json();
            localStorage.setItem('kitchen_token', data.access_token);
            try {
                await mergeGuestDataAfterLogin();
            } catch (syncError) {
                localStorage.removeItem('kitchen_token');
                updateAuthUI();
                throw syncError;
            }
            updateAuthUI();
            closeAuthModal();
            showToast('Вход выполнен. Гостевые данные объединены с аккаунтом.');
            renderCartPage();
            await initAccountPage();
        } catch (error) {
            errorBlock.textContent = error.message;
        } finally {
            submit.disabled = false;
            submit.textContent = isLoginMode ? 'Войти' : 'Зарегистрироваться';
        }
    });
}

function renderHomePromos() {
    const slider = byId('products-slider');
    if (!slider) return;
    const products = [...productCache.values()]
        .filter(product => product.old_price > product.price)
        .slice(0, 6);
    slider.innerHTML = '';
    products.forEach(product => slider.appendChild(createProductCard(product)));
}

async function renderProductDetail() {
    const container = byId('product-detail');
    if (!container) return;
    const productId = Number(new URLSearchParams(window.location.search).get('id'));
    try {
        const product = await getProduct(productId);
        const favorite = isFavorite(product.id);
        document.title = `${product.name} — KITCH-TECH`;
        byId('pd-breadcrumb-title').textContent = product.name;
        const categoryLink = byId('pd-category-link');
        categoryLink.textContent = product.type;
        categoryLink.href = CATEGORY_PAGES[product.type] || 'index.html#catalog';
        container.innerHTML = `
            <div class="product-detail__img-wrap">${generateGalleryHTML(product)}</div>
            <div class="product-detail__info">
                <h1 class="product-detail__title">${escapeHtml(product.name)}</h1>
                <div class="product-detail__prices">
                    <span class="product-detail__price">${formatPrice(product.price)}</span>
                    ${product.old_price > product.price ? `<span class="product-card__old-price">${formatPrice(product.old_price)}</span>` : ''}
                    ${product.badge ? `<span class="product-card__badge product-detail__badge">${escapeHtml(product.badge)}</span>` : ''}
                </div>
                <div class="product-card__stock ${product.stock > 0 ? '' : 'out-of-stock'}">${stockLabel(product)}</div>
                <p class="product-detail__desc">${escapeHtml(product.desc || 'Описание товара.')}</p>
                <h2 class="filter-title">Характеристики</h2>
                <table class="specs-table"><tbody>
                    <tr><th scope="row">Тип</th><td>${escapeHtml(product.type)}</td></tr>
                    <tr><th scope="row">Бренд</th><td>${escapeHtml(product.brand)}</td></tr>
                    <tr><th scope="row">Цвет</th><td>${escapeHtml(product.color)}</td></tr>
                    <tr><th scope="row">Ширина</th><td>${product.width ?? '—'}${product.width != null ? ' см' : ''}</td></tr>
                    <tr><th scope="row">Высота</th><td>${product.height ?? '—'}${product.height != null ? ' см' : ''}</td></tr>
                    <tr><th scope="row">Глубина</th><td>${product.depth ?? '—'}${product.depth != null ? ' см' : ''}</td></tr>
                </tbody></table>
                <div class="product-detail__actions">
                    <div class="product-card__btn-container" data-id="${product.id}"></div>
                    <button class="btn-heart ${favorite ? 'active' : ''}" type="button" data-product-id="${product.id}"
                            aria-label="${favorite ? 'Удалить из избранного' : 'Добавить в избранное'}" aria-pressed="${favorite}">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="${favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                    </button>
                </div>
            </div>`;
        updateCardCartUI(container.querySelector('.product-card__btn-container'), product.id);
    } catch (error) {
        container.innerHTML = `<div class="account-empty"><h1>Товар не найден</h1><p>${escapeHtml(error.message)}</p><a href="index.html#catalog" class="btn btn--primary">Вернуться в каталог</a></div>`;
    }
}

function updateFavoriteButtons(productId) {
    const active = isFavorite(productId);
    document.querySelectorAll(`.btn-heart[data-product-id="${productId}"]`).forEach(button => {
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
        button.setAttribute('aria-label', active ? 'Удалить из избранного' : 'Добавить в избранное');
        button.querySelector('svg')?.setAttribute('fill', active ? 'currentColor' : 'none');
    });
}

async function toggleFavorite(productId, button) {
    const product = await getProduct(productId);
    const removing = isFavorite(productId);
    button.disabled = true;
    try {
        if (hasToken()) {
            const response = await authFetch(`/favorites/${productId}`, { method: removing ? 'DELETE' : 'POST' });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Не удалось изменить избранное'));
        }
        if (removing) favorites = favorites.filter(item => item.id !== productId);
        else if (!isFavorite(productId)) favorites.push(product);
        if (!hasToken()) setStorage('kitchen_favs', favorites);
        updateFavoriteButtons(productId);
        if (byId('account-favorites')) renderAccountFavorites();
        showToast(removing ? 'Удалено из избранного' : 'Добавлено в избранное');
    } catch (error) {
        showToast(error.message);
    } finally {
        button.disabled = false;
    }
}

function initGlobalClicks() {
    document.addEventListener('click', async event => {
        const dot = event.target.closest('.product-card__dots .dot');
        const arrow = event.target.closest('.gallery-btn');
        if (dot || arrow) {
            event.preventDefault();
            const gallery = (dot || arrow).closest('.product-card__gallery');
            const images = [...gallery.querySelectorAll('.gallery-img')];
            const dots = [...gallery.querySelectorAll('.dot')];
            let index = images.findIndex(image => image.classList.contains('active'));
            if (dot) index = Number(dot.dataset.index);
            else index = (index + (arrow.classList.contains('gallery-btn--next') ? 1 : -1) + images.length) % images.length;
            images.forEach((image, i) => image.classList.toggle('active', i === index));
            dots.forEach((item, i) => item.classList.toggle('active', i === index));
            return;
        }
        const heart = event.target.closest('.btn-heart[data-product-id]');
        if (heart) {
            event.preventDefault();
            await toggleFavorite(Number(heart.dataset.productId), heart);
            return;
        }
        const add = event.target.closest('[data-add-to-cart]');
        if (add) {
            event.preventDefault();
            await addToCart(Number(add.dataset.addToCart));
            return;
        }
        const action = event.target.closest('[data-card-action]');
        if (action) {
            event.preventDefault();
            const id = Number(action.dataset.id);
            const delta = action.dataset.cardAction === 'plus' ? 1 : -1;
            await setCartQuantity(id, cartQuantity(id) + delta);
            return;
        }
        const card = event.target.closest('.product-card[data-id]');
        if (card && !event.target.closest('a,button,input,select,textarea')) {
            window.location.href = `product.html?id=${card.dataset.id}`;
        }
    });
}

function highlightMatch(text, query) {
    const safeText = escapeHtml(text);
    const safeQuery = escapeHtml(query);
    if (!safeQuery) return safeText;
    const regexSafe = safeQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safeText.replace(new RegExp(`(${regexSafe})`, 'gi'), '<mark>$1</mark>');
}

function performSearch(query) {
    const trimmed = query.trim();
    if (trimmed) window.location.href = `search.html?search=${encodeURIComponent(trimmed)}`;
}

function initSearch() {
    const input = document.querySelector('.header__search input');
    if (!input) return;
    input.setAttribute('aria-label', 'Поиск по каталогу');
    input.setAttribute('autocomplete', 'off');
    const box = document.createElement('div');
    box.className = 'search-suggestions';
    input.parentElement.appendChild(box);
    let suggestions = [];
    let activeIndex = -1;
    let timer;

    function close() {
        box.classList.remove('open');
        activeIndex = -1;
    }
    function render(query) {
        const q = query.trim();
        if (q.length < 2) { box.innerHTML = ''; close(); return; }
        const lower = q.toLowerCase();
        const matches = [...productCache.values()].filter(product =>
            `${product.name} ${product.brand} ${product.type}`.toLowerCase().includes(lower)
        ).slice(0, 6);
        const items = matches.map(product => `
            <a href="product.html?id=${product.id}" class="suggestion-item">
                <img src="${escapeHtml(getMainImg(product))}" alt="" class="suggestion-img">
                <span class="suggestion-info"><span class="suggestion-name">${highlightMatch(product.name, q)}</span>
                <span class="suggestion-meta">${escapeHtml(product.type)} · <strong>${formatPrice(product.price)}</strong></span></span>
            </a>`).join('');
        const empty = matches.length ? '' : `<div class="suggestion-empty">Ничего не найдено по запросу «${escapeHtml(q)}»</div>`;
        box.innerHTML = `${items}${empty}<button type="button" class="suggestion-footer">Показать все результаты для «${escapeHtml(q)}»</button>`;
        box.classList.add('open');
        suggestions = [...box.querySelectorAll('.suggestion-item')];
        box.querySelector('.suggestion-footer').addEventListener('click', () => performSearch(q));
        activeIndex = -1;
    }
    input.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => render(input.value), 150);
    });
    input.addEventListener('keydown', event => {
        if (event.key === 'Escape') { close(); return; }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (!suggestions.length) return;
            event.preventDefault();
            activeIndex = event.key === 'ArrowDown'
                ? (activeIndex + 1) % suggestions.length
                : (activeIndex <= 0 ? suggestions.length - 1 : activeIndex - 1);
            suggestions.forEach((item, index) => item.classList.toggle('active', index === activeIndex));
        }
        if (event.key === 'Enter') {
            event.preventDefault();
            if (activeIndex >= 0 && suggestions[activeIndex]) window.location.href = suggestions[activeIndex].href;
            else performSearch(input.value);
        }
    });
    document.addEventListener('click', event => { if (!input.parentElement.contains(event.target)) close(); });
}

async function initCatalog() {
    const grid = byId('product-grid');
    const title = byId('category-title');
    if (!grid || !title) return;
    const sidebar = document.querySelector('.sidebar');
    const params = new URLSearchParams(window.location.search);
    const search = title.dataset.category === '' ? (params.get('search') || '').trim() : '';
    const category = title.dataset.category === '' ? '' : title.textContent.trim();
    let sort = 'popular';
    let page = 1;
    let responseData = { items: [], total: 0, pages: 0 };
    const searchInput = document.querySelector('.header__search input');
    if (searchInput && search) searchInput.value = search;
    if (search) {
        title.textContent = `Результаты поиска: «${search}»`;
        document.title = `${search} — поиск — KITCH-TECH`;
        const breadcrumb = byId('breadcrumb-category');
        if (breadcrumb) breadcrumb.textContent = 'Поиск';
    }

    grid.innerHTML = '<p class="catalog-message">Загрузка товаров...</p>';
    let base;
    try {
        base = await fetchProductPage({ category, search, limit: 100 });
    } catch (error) {
        grid.innerHTML = `<p class="catalog-message">${escapeHtml(error.message)}</p>`;
        return;
    }
    const brands = [...new Set(base.items.map(product => product.brand))].sort((a, b) => a.localeCompare(b, 'ru'));
    const colors = [...new Set(base.items.map(product => product.color))].sort((a, b) => a.localeCompare(b, 'ru'));
    const options = (values, className) => values.map(value => `
        <label class="checkbox-label"><input type="checkbox" class="${className}" value="${escapeHtml(value)}"> ${escapeHtml(value)}</label>`).join('');
    sidebar.innerHTML = `
        <form id="catalog-filter-form">
            <div class="filter-block"><h2 class="filter-title">Цена, ₽</h2><div class="price-inputs">
                <input type="number" min="0" id="price-min" class="filter-input" aria-label="Минимальная цена" placeholder="от">
                <span>—</span><input type="number" min="0" id="price-max" class="filter-input" aria-label="Максимальная цена" placeholder="до">
            </div></div>
            <div class="filter-block"><h2 class="filter-title">Бренд</h2>${options(brands, 'filter-brand') || '<p>Нет вариантов</p>'}</div>
            <div class="filter-block"><h2 class="filter-title">Цвет</h2>${options(colors, 'filter-color') || '<p>Нет вариантов</p>'}</div>
            <div class="filter-block"><h2 class="filter-title">Габариты ниши, см</h2>
                <p class="filter-subtitle">Укажите все три максимума. Ноль допустим.</p>
                <label class="filter-subtitle" for="filter-width">Ширина</label><input type="number" min="0" step="0.1" id="filter-width" class="filter-input-full">
                <label class="filter-subtitle" for="filter-height">Высота</label><input type="number" min="0" step="0.1" id="filter-height" class="filter-input-full">
                <label class="filter-subtitle" for="filter-depth">Глубина</label><input type="number" min="0" step="0.1" id="filter-depth" class="filter-input-full">
            </div>
            <div class="filter-block"><h2 class="filter-title">Наличие</h2><label class="checkbox-label"><input type="checkbox" id="filter-stock"> Только в наличии</label></div>
            <p id="catalog-filter-error" class="checkout-error" role="alert"></p>
            <button class="btn btn--primary" id="apply-filters" type="submit">Применить</button>
            <button class="btn btn--outline" id="reset-filters" type="button">Сбросить</button>
        </form>`;

    const totalBlock = document.createElement('div');
    totalBlock.className = 'catalog-total';
    grid.before(totalBlock);
    const pagination = document.createElement('nav');
    pagination.className = 'catalog-pagination';
    pagination.setAttribute('aria-label', 'Страницы каталога');
    grid.after(pagination);

    function numericValue(id) {
        const raw = byId(id).value.trim();
        return raw === '' ? null : Number(raw);
    }
    function filterParams() {
        const width = numericValue('filter-width');
        const height = numericValue('filter-height');
        const depth = numericValue('filter-depth');
        const dimensions = [width, height, depth];
        if (dimensions.some(value => value !== null) && dimensions.some(value => value === null)) {
            throw new Error('Для подбора по нише заполните ширину, высоту и глубину');
        }
        return {
            category, search, sort, page, limit: 12,
            min_price: numericValue('price-min'), max_price: numericValue('price-max'),
            brand: [...sidebar.querySelectorAll('.filter-brand:checked')].map(input => input.value),
            color: [...sidebar.querySelectorAll('.filter-color:checked')].map(input => input.value),
            in_stock: byId('filter-stock').checked ? true : null,
            max_width: width, max_height: height, max_depth: depth
        };
    }
    function renderPagination() {
        pagination.innerHTML = '';
        if (responseData.pages <= 1) return;
        for (let number = 1; number <= responseData.pages; number++) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = number;
            button.className = number === responseData.page ? 'active' : '';
            button.setAttribute('aria-label', `Страница ${number}`);
            if (number === responseData.page) button.setAttribute('aria-current', 'page');
            button.addEventListener('click', async () => { page = number; await load(); });
            pagination.appendChild(button);
        }
    }
    function renderProducts() {
        grid.innerHTML = '';
        if (!responseData.items.length) {
            grid.innerHTML = '<p class="catalog-message">По выбранным условиям товаров не найдено.</p>';
        } else {
            responseData.items.forEach(product => grid.appendChild(createProductCard(product)));
        }
        totalBlock.textContent = `Найдено товаров: ${responseData.total}`;
        renderPagination();
    }
    async function load() {
        grid.setAttribute('aria-busy', 'true');
        byId('catalog-filter-error').textContent = '';
        try {
            responseData = await fetchProductPage(filterParams());
            renderProducts();
        } catch (error) {
            byId('catalog-filter-error').textContent = error.message;
        } finally {
            grid.setAttribute('aria-busy', 'false');
        }
    }
    byId('catalog-filter-form').addEventListener('submit', async event => {
        event.preventDefault(); page = 1; await load();
    });
    byId('reset-filters').addEventListener('click', async () => {
        byId('catalog-filter-form').reset();
        page = 1; sort = 'popular';
        byId('sort-label').textContent = 'По популярности';
        document.querySelectorAll('#sort-options li').forEach((option, index) => option.classList.toggle('active', index === 0));
        await load();
    });
    document.querySelectorAll('#sort-options li').forEach(option => option.addEventListener('click', async () => {
        document.querySelectorAll('#sort-options li').forEach(item => item.classList.remove('active'));
        option.classList.add('active');
        sort = option.dataset.value;
        byId('sort-label').textContent = option.textContent;
        document.querySelector('.sort-wrapper').classList.remove('open');
        page = 1;
        await load();
    }));
    byId('sort-trigger')?.addEventListener('click', () => document.querySelector('.sort-wrapper').classList.toggle('open'));
    document.querySelectorAll('.view-btn').forEach(button => button.addEventListener('click', () => {
        document.querySelectorAll('.view-btn').forEach(item => item.classList.remove('active'));
        button.classList.add('active');
        grid.classList.toggle('list-view', button.dataset.view === 'list');
        grid.classList.toggle('grid-view', button.dataset.view !== 'list');
    }));
    await load();
}

function refreshCartViews() {
    updateBadges();
    refreshProductCards();
    const detailButton = document.querySelector('#product-detail .product-card__btn-container');
    if (detailButton) updateCardCartUI(detailButton, Number(detailButton.dataset.id));
    renderCartPage();
}

async function addToCart(productId) {
    try {
        const product = await getProduct(productId);
        if (product.stock <= 0) { showToast('Товара нет в наличии'); return; }
        if (hasToken()) {
            const response = await authFetch('/cart/items', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ product_id: productId, quantity: 1 })
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Не удалось добавить товар'));
            cart = await response.json();
        } else {
            const lines = cart.items.map(item => ({ id: item.product.id, qty: item.quantity }));
            const existing = lines.find(line => line.id === productId);
            if (existing) existing.qty = Math.min(99, product.stock, existing.qty + 1);
            else lines.push({ id: productId, qty: 1 });
            rebuildGuestCart(lines);
        }
        refreshCartViews();
        showToast('Товар добавлен в корзину');
    } catch (error) { showToast(error.message); }
}

async function setCartQuantity(productId, quantity) {
    try {
        if (hasToken()) {
            const response = await authFetch(quantity > 0 ? `/cart/items/${productId}` : `/cart/items/${productId}`, {
                method: quantity > 0 ? 'PATCH' : 'DELETE',
                headers: quantity > 0 ? { 'Content-Type': 'application/json' } : {},
                body: quantity > 0 ? JSON.stringify({ quantity }) : undefined
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Не удалось изменить корзину'));
            cart = await response.json();
        } else {
            const lines = cart.items.map(item => ({ id: item.product.id, qty: item.quantity }))
                .filter(item => item.id !== productId);
            if (quantity > 0) lines.push({ id: productId, qty: Math.min(quantity, 99) });
            rebuildGuestCart(lines);
        }
        refreshCartViews();
    } catch (error) { showToast(error.message); }
}

function renderCartPage() {
    const container = byId('cart-container');
    if (!container) return;
    const compareSection = byId('compare-section');
    if (!cart.items.length) {
        container.innerHTML = `<div class="account-empty"><p>Ваша корзина пока пуста.</p><a href="index.html#catalog" class="btn btn--primary">Перейти к покупкам</a></div>`;
        if (compareSection) compareSection.style.display = 'none';
        return;
    }
    container.innerHTML = `
        <div class="cart-discount-note">Акция: первая единица каждого товара — по полной цене, каждая следующая — со скидкой 30%.</div>
        <div class="cart-list">${cart.items.map(item => {
            const product = item.product;
            return `<article class="cart-item">
                <img src="${escapeHtml(getMainImg(product))}" alt="${escapeHtml(product.name)}" class="cart-item__img">
                <div class="cart-item__info"><h2 class="cart-item__title"><a href="product.html?id=${product.id}">${escapeHtml(product.name)}</a></h2>
                    <div class="cart-item__price">${formatPrice(product.price)} за первую единицу</div>
                    <small>${stockLabel(product)}</small></div>
                <div class="cart-item__controls">
                    <button class="qty-btn" data-action="minus" data-id="${product.id}" type="button" aria-label="Уменьшить">−</button>
                    <span class="qty-value">${item.quantity}</span>
                    <button class="qty-btn" data-action="plus" data-id="${product.id}" type="button" aria-label="Увеличить" ${item.quantity >= 99 || item.quantity >= product.stock ? 'disabled' : ''}>+</button>
                </div>
                <div class="cart-item__total">${formatPrice(item.line_total)}</div>
                <button class="btn-remove" data-action="remove" data-id="${product.id}" type="button" aria-label="Удалить ${escapeHtml(product.name)}">×</button>
            </article>`;
        }).join('')}</div>
        <div class="cart-summary"><div class="cart-summary__total">Итого: <strong>${formatPrice(cart.total)}</strong></div>
            <button class="btn btn--outline" id="clear-cart-btn" type="button">Очистить</button></div>
        <section class="checkout-section" aria-labelledby="checkout-title"><h2 id="checkout-title">Оформление заказа</h2>
            <p class="checkout-note" id="checkout-auth-note">${hasToken() ? 'Цены и остатки будут повторно проверены на сервере.' : 'Для оформления заказа необходимо войти или зарегистрироваться.'}</p>
            <form id="checkout-form" class="checkout-form" novalidate>
                <div class="form-group"><label for="customer-name">Имя получателя</label><input id="customer-name" class="filter-input-full" autocomplete="name"><span class="error-message" id="checkout-error-name"></span></div>
                <div class="form-group"><label for="customer-phone">Телефон</label><input id="customer-phone" type="tel" class="filter-input-full" autocomplete="tel" placeholder="+7 999 123-45-67"><span class="error-message" id="checkout-error-phone"></span></div>
                <div class="form-group checkout-form__address"><label for="customer-address">Адрес доставки</label><textarea id="customer-address" class="filter-input-full" rows="3" autocomplete="street-address"></textarea><span class="error-message" id="checkout-error-address"></span></div>
                <div class="checkout-form__footer"><strong>К оплате: ${formatPrice(cart.total)}</strong><button type="submit" class="btn btn--primary" id="checkout-submit">Подтвердить заказ</button></div>
                <p class="checkout-error" id="checkout-error" role="alert"></p>
            </form></section>`;

    if (compareSection && byId('compare-container')) {
        compareSection.style.display = 'block';
        byId('compare-container').innerHTML = `<div class="table-responsive"><table class="compare-table"><thead><tr><th>Товар</th><th>Тип</th><th>Цена</th><th>Габариты (Ш×В×Г)</th><th>Остаток</th></tr></thead><tbody>${cart.items.map(item => {
            const product = item.product;
            return `<tr><td><a href="product.html?id=${product.id}">${escapeHtml(product.name)}</a></td><td>${escapeHtml(product.type)}</td><td>${formatPrice(product.price)}</td><td>${product.width ?? '—'} × ${product.height ?? '—'} × ${product.depth ?? '—'} см</td><td>${product.stock} шт.</td></tr>`;
        }).join('')}</tbody></table></div>`;
    }
    byId('clear-cart-btn').addEventListener('click', clearCart);
    setupCheckoutForm();
}

async function clearCart() {
    if (!window.confirm('Очистить корзину?')) return;
    try {
        if (hasToken()) {
            const response = await authFetch('/cart', { method: 'DELETE' });
            if (!response.ok) throw new Error('Не удалось очистить корзину');
            cart = await response.json();
        } else rebuildGuestCart([]);
        refreshCartViews();
    } catch (error) { showToast(error.message); }
}

function setupCheckoutForm() {
    byId('checkout-form')?.addEventListener('submit', async event => {
        event.preventDefault();
        if (!hasToken()) { openAuthModal(); return; }
        const name = byId('customer-name');
        const phone = byId('customer-phone');
        const address = byId('customer-address');
        const digits = phone.value.replace(/\D/g, '');
        const fields = [
            [name, 'checkout-error-name', name.value.trim().length >= 2, 'Введите имя получателя'],
            [phone, 'checkout-error-phone', /^[+0-9()\-\s]+$/.test(phone.value.trim()) && digits.length >= 10 && digits.length <= 15, 'Введите телефон: от 10 до 15 цифр'],
            [address, 'checkout-error-address', address.value.trim().length >= 5, 'Укажите адрес доставки']
        ];
        let valid = true;
        fields.forEach(([input, errorId, passed, message]) => {
            byId(errorId).textContent = passed ? '' : message;
            input.classList.toggle('invalid', !passed);
            if (!passed) valid = false;
        });
        if (!valid) return;
        const submit = byId('checkout-submit');
        submit.disabled = true;
        byId('checkout-error').textContent = '';
        try {
            const response = await authFetch('/orders', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ customer_name: name.value.trim(), phone: phone.value.trim(), address: address.value.trim() })
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Не удалось создать заказ'));
            const order = await response.json();
            cart = { items: [], total: 0, count: 0 };
            productCache.clear();
            updateBadges();
            byId('compare-section').style.display = 'none';
            byId('cart-container').innerHTML = `<div class="order-success"><h2>Заказ № ${order.id} оформлен</h2><p>Сумма заказа: <strong>${formatPrice(order.total_price)}</strong></p><p>Статус и состав заказа доступны в личном кабинете.</p><a href="account.html" class="btn btn--primary">Перейти к заказам</a></div>`;
        } catch (error) {
            byId('checkout-error').textContent = error.message;
        } finally {
            submit.disabled = false;
        }
    });
}

function initCartActions() {
    byId('cart-container')?.addEventListener('click', async event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        const id = Number(button.dataset.id);
        const current = cartQuantity(id);
        if (button.dataset.action === 'remove') await setCartQuantity(id, 0);
        if (button.dataset.action === 'minus') await setCartQuantity(id, current - 1);
        if (button.dataset.action === 'plus') await setCartQuantity(id, current + 1);
    });
}


let accountOrders = [];

function formatOrderDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Дата не указана';
    const formatted = new Intl.DateTimeFormat('ru-RU', {
        timeZone: 'Europe/Moscow',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit'
    }).format(date);
    return `${formatted} (Москва, UTC+3)`;
}

function renderAccountOrders() {
    const container = byId('account-orders');
    if (!container) return;
    if (!accountOrders.length) {
        container.innerHTML = '<div class="account-empty"><p>У вас пока нет заказов.</p><a href="index.html#catalog" class="btn btn--primary">Перейти в каталог</a></div>';
        return;
    }
    container.innerHTML = accountOrders.map(order => `
        <article class="order-card" data-order-id="${order.id}">
            <div class="order-card__header">
                <div><strong>Заказ № ${order.id}</strong><span>${escapeHtml(formatOrderDate(order.created_at))}</span></div>
                <span class="order-status">${escapeHtml(order.status)}</span>
            </div>
            <ul class="order-card__items">${order.items.map(item => `
                <li><a href="product.html?id=${item.product_id}">${escapeHtml(item.product_name)}</a>
                    <span>${item.quantity} шт. · ${formatPrice(item.line_total)}</span></li>`).join('')}</ul>
            <div class="order-card__delivery">
                <span>Получатель: ${escapeHtml(order.customer_name)}</span>
                <span>Телефон: ${escapeHtml(order.phone)}</span>
                <span>Адрес: ${escapeHtml(order.address)}</span>
            </div>
            <div class="order-card__total">Итого: <strong>${formatPrice(order.total_price)}</strong></div>
            <div class="order-status-control">
                <label for="order-status-${order.id}">Статус заказа</label>
                <select id="order-status-${order.id}" class="filter-input-full order-status-select" data-order-id="${order.id}">
                    ${ORDER_STATUSES.map(status => `<option value="${escapeHtml(status)}" ${status === order.status ? 'selected' : ''}>${escapeHtml(status)}</option>`).join('')}
                </select>
            </div>
        </article>`).join('');
}

function renderAccountFavorites() {
    const container = byId('account-favorites');
    if (!container) return;
    container.innerHTML = '';
    if (!favorites.length) {
        container.innerHTML = '<p class="account-loading">Список избранного пуст. Нажмите на сердце в карточке товара.</p>';
        return;
    }
    favorites.forEach(product => {
        productCache.set(product.id, product);
        container.appendChild(createProductCard(product));
    });
}

function showAccountGuest(message = '') {
    if (!byId('account-page')) return;
    byId('account-guest').hidden = false;
    byId('account-content').hidden = true;
    byId('account-email').textContent = '';
    byId('account-logout-btn').hidden = true;
    const sessionMessage = byId('account-session-message');
    if (sessionMessage) sessionMessage.textContent = message;
}

async function initAccountPage() {
    const page = byId('account-page');
    if (!page) return;

    if (!page.dataset.listenersReady) {
        page.dataset.listenersReady = 'true';
        byId('account-login-btn')?.addEventListener('click', openAuthModal);
        byId('account-logout-btn')?.addEventListener('click', () => {
            localStorage.removeItem('kitchen_token');
            favorites = [];
            cart = { items: [], total: 0, count: 0 };
            accountOrders = [];
            updateAuthUI();
            updateBadges();
            showAccountGuest('Вы вышли из аккаунта.');
        });
        byId('account-orders')?.addEventListener('change', async event => {
            const select = event.target.closest('.order-status-select');
            if (!select) return;
            const orderId = Number(select.dataset.orderId);
            select.disabled = true;
            try {
                const response = await authFetch(`/orders/${orderId}/status`, {
                    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: select.value })
                });
                if (!response.ok) throw new Error(await getErrorMessage(response, 'Не удалось изменить статус'));
                const updated = await response.json();
                accountOrders = accountOrders.map(order => order.id === orderId ? updated : order);
                renderAccountOrders();
                showToast('Статус заказа обновлён');
            } catch (error) {
                byId('account-error').textContent = error.message;
                select.disabled = false;
            }
        });
        byId('password-change-form')?.addEventListener('submit', async event => {
            event.preventDefault();
            const oldPassword = byId('old-password');
            const newPassword = byId('new-password');
            const confirmation = byId('confirm-password');
            const statusBlock = byId('password-change-status');
            statusBlock.className = 'form-status';
            statusBlock.textContent = '';
            if (newPassword.value.length < 6) {
                statusBlock.classList.add('error');
                statusBlock.textContent = 'Новый пароль должен содержать не менее 6 символов';
                return;
            }
            if (newPassword.value !== confirmation.value) {
                statusBlock.classList.add('error');
                statusBlock.textContent = 'Новые пароли не совпадают';
                return;
            }
            const submit = byId('password-change-submit');
            submit.disabled = true;
            try {
                const response = await authFetch('/users/me/password', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ old_password: oldPassword.value, new_password: newPassword.value })
                });
                if (!response.ok) throw new Error(await getErrorMessage(response, 'Не удалось изменить пароль'));
                const result = await response.json();
                localStorage.removeItem('kitchen_token');
                favorites = [];
                cart = { items: [], total: 0, count: 0 };
                accountOrders = [];
                event.target.reset();
                updateAuthUI();
                updateBadges();
                showAccountGuest(result.message);
                openAuthModal();
            } catch (error) {
                statusBlock.classList.add('error');
                statusBlock.textContent = error.message;
            } finally {
                submit.disabled = false;
            }
        });
    }

    if (!hasToken()) {
        showAccountGuest();
        return;
    }
    byId('account-guest').hidden = true;
    byId('account-content').hidden = false;
    byId('account-logout-btn').hidden = false;
    byId('account-error').textContent = '';
    try {
        const [profileResponse, ordersResponse] = await Promise.all([
            authFetch('/users/me'), authFetch('/orders/me')
        ]);
        if (!profileResponse.ok || !ordersResponse.ok) {
            if (profileResponse.status === 401 || ordersResponse.status === 401) {
                showAccountGuest('Сессия истекла. Войдите повторно.');
                return;
            }
            throw new Error('Не удалось загрузить данные личного кабинета');
        }
        const profile = await profileResponse.json();
        accountOrders = await ordersResponse.json();
        byId('account-email').textContent = profile.email;
        renderAccountOrders();
        renderAccountFavorites();
    } catch (error) {
        byId('account-error').textContent = error.message;
    }
}

function initContactForm() {
    const form = byId('feedback-form');
    if (!form) return;
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const name = byId('user-name');
        const email = byId('user-email');
        const message = byId('user-message');
        const fields = [
            [name, 'error-name', name.value.trim().length >= 2, 'Введите имя (не менее 2 символов)'],
            [email, 'error-email', email.validity.valid && email.value.trim() !== '', 'Введите корректный email'],
            [message, 'error-message', message.value.trim().length >= 10, 'Введите сообщение (не менее 10 символов)']
        ];
        let valid = true;
        fields.forEach(([input, errorId, passed, text]) => {
            byId(errorId).textContent = passed ? '' : text;
            input.classList.toggle('invalid', !passed);
            if (!passed) valid = false;
        });
        const statusBlock = byId('feedback-status');
        statusBlock.className = 'form-status';
        statusBlock.textContent = '';
        if (!valid) return;
        const submit = form.querySelector('button[type="submit"]');
        submit.disabled = true;
        submit.textContent = 'Отправка...';
        try {
            const response = await fetch(`${API_BASE}/contacts`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: name.value.trim(), email: email.value.trim(), message: message.value.trim() })
            });
            if (!response.ok) throw new Error(await getErrorMessage(response, 'Заявка не сохранена. Попробуйте ещё раз.'));
            const result = await response.json();
            statusBlock.classList.add('success');
            statusBlock.textContent = result.message;
            form.reset();
        } catch (error) {
            statusBlock.classList.add('error');
            statusBlock.textContent = error.message;
        } finally {
            submit.disabled = false;
            submit.textContent = 'Отправить';
        }
    });
}


function initNavigation() {
    const dropdownButton = byId('catalog-dropdown-btn');
    const dropdown = dropdownButton?.closest('.dropdown');
    if (dropdownButton && dropdown) {
        dropdownButton.setAttribute('aria-expanded', 'false');
        dropdownButton.setAttribute('aria-controls', 'catalog-dropdown-menu');
        dropdownButton.addEventListener('click', event => {
            event.preventDefault();
            const open = dropdown.classList.toggle('open');
            dropdownButton.setAttribute('aria-expanded', String(open));
        });
        document.addEventListener('click', event => {
            if (!dropdown.contains(event.target)) {
                dropdown.classList.remove('open');
                dropdownButton.setAttribute('aria-expanded', 'false');
            }
        });
    }

    const mobileCatalogLink = [...document.querySelectorAll('.mobile-nav__item')]
        .find(link => link.querySelector('span')?.textContent.trim() === 'Каталог');
    if (!mobileCatalogLink) return;
    const panel = document.createElement('div');
    panel.id = 'mobile-catalog-panel';
    panel.className = 'mobile-catalog-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Каталог товаров');
    panel.innerHTML = `
        <div class="mobile-catalog-panel__header"><strong>Каталог товаров</strong>
            <button type="button" class="mobile-catalog-close" aria-label="Закрыть каталог">×</button></div>
        <nav class="mobile-catalog-panel__links">${Object.entries(CATEGORY_PAGES)
            .map(([category, href]) => `<a href="${href}">${escapeHtml(category)}</a>`).join('')}</nav>`;
    document.body.appendChild(panel);
    mobileCatalogLink.classList.add('mobile-catalog-link');
    mobileCatalogLink.setAttribute('aria-controls', panel.id);
    mobileCatalogLink.setAttribute('aria-expanded', 'false');

    const close = () => {
        panel.hidden = true;
        document.body.classList.remove('mobile-catalog-open');
        mobileCatalogLink.setAttribute('aria-expanded', 'false');
    };
    mobileCatalogLink.addEventListener('click', event => {
        event.preventDefault();
        const willOpen = panel.hidden;
        panel.hidden = !willOpen;
        document.body.classList.toggle('mobile-catalog-open', willOpen);
        mobileCatalogLink.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) panel.querySelector('.mobile-catalog-close').focus();
    });
    panel.querySelector('.mobile-catalog-close').addEventListener('click', close);
    panel.querySelectorAll('a').forEach(link => link.addEventListener('click', close));
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        close();
        if (dropdown && dropdownButton) {
            dropdown.classList.remove('open');
            dropdownButton.setAttribute('aria-expanded', 'false');
        }
    });
}

function initSlider(sliderId, previousId, nextId) {
    const slider = byId(sliderId);
    const previous = byId(previousId);
    const next = byId(nextId);
    if (!slider || !previous || !next) return;
    const update = () => {
        const maximum = Math.max(0, slider.scrollWidth - slider.clientWidth);
        previous.disabled = slider.scrollLeft <= 5;
        next.disabled = slider.scrollLeft >= maximum - 5;
    };
    const amount = () => Math.max(220, slider.clientWidth * 0.8);
    previous.addEventListener('click', () => slider.scrollBy({ left: -amount(), behavior: 'smooth' }));
    next.addEventListener('click', () => slider.scrollBy({ left: amount(), behavior: 'smooth' }));
    slider.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
}

function initBanner() {
    const track = byId('banner-track');
    if (!track) return;
    const slides = [...track.children];
    const dots = [...document.querySelectorAll('.banner-dot')];
    let index = 0;
    const show = newIndex => {
        index = (newIndex + slides.length) % slides.length;
        track.style.transform = `translateX(-${index * 100}%)`;
        dots.forEach((dot, dotIndex) => {
            dot.classList.toggle('active', dotIndex === index);
            dot.setAttribute('aria-current', dotIndex === index ? 'true' : 'false');
        });
    };
    byId('prev-banner')?.addEventListener('click', () => show(index - 1));
    byId('next-banner')?.addEventListener('click', () => show(index + 1));
    dots.forEach((dot, dotIndex) => {
        dot.setAttribute('role', 'button');
        dot.setAttribute('tabindex', '0');
        dot.setAttribute('aria-label', `Слайд ${dotIndex + 1}`);
        dot.addEventListener('click', () => show(dotIndex));
        dot.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                show(dotIndex);
            }
        });
    });
    show(0);
}

function initFooter() {
    document.querySelectorAll('.footer__privacy').forEach(link => link.addEventListener('click', event => {
        event.preventDefault();
        const overlay = document.createElement('div');
        overlay.className = 'privacy-modal-overlay';
        overlay.innerHTML = `
            <section class="privacy-modal" role="dialog" aria-modal="true" aria-labelledby="privacy-title">
                <button class="privacy-close" type="button" aria-label="Закрыть">×</button>
                <h2 id="privacy-title">Политика конфиденциальности</h2>
                <p>KITCH-TECH использует email и пароль только для работы аккаунта. Пароль хранится в виде bcrypt-хеша.</p>
                <p>Данные получателя нужны для оформления и отображения заказа. Контактные заявки сохраняются, чтобы магазин мог ответить на обращение.</p>
                <p>JWT-сессия хранится в localStorage текущего браузера. Не используйте общий компьютер для входа в личный кабинет.</p>
            </section>`;
        document.body.appendChild(overlay);
        const close = () => overlay.remove();
        overlay.querySelector('.privacy-close').addEventListener('click', close);
        overlay.addEventListener('click', clickEvent => { if (clickEvent.target === overlay) close(); });
        document.addEventListener('keydown', function onEscape(keyEvent) {
            if (keyEvent.key === 'Escape') {
                close();
                document.removeEventListener('keydown', onEscape);
            }
        });
        requestAnimationFrame(() => overlay.classList.add('open'));
        overlay.querySelector('.privacy-close').focus();
    }));
    document.querySelectorAll('.footer__corp-link').forEach(link => {
        link.href = 'mailto:info@kitch-tech.ru?subject=Корпоративный%20запрос';
    });
}

async function initCurrency() {
    const widget = byId('currency-widget');
    if (!widget) return;
    const loader = widget.querySelector('.currency-loader');
    const content = widget.querySelector('.currency-content');
    const valueDisplay = byId('currency-value');
    try {
        const response = await fetch('https://www.cbr-xml-daily.ru/daily_json.js');
        if (!response.ok) throw new Error('Сервис курсов недоступен');
        const data = await response.json();
        const rates = Object.fromEntries(['USD', 'EUR'].map(code => [code, data.Valute[code].Value]));
        const show = code => {
            valueDisplay.textContent = `${rates[code].toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽`;
        };
        widget.querySelectorAll('.currency-btn').forEach(button => button.addEventListener('click', () => {
            widget.querySelectorAll('.currency-btn').forEach(item => item.classList.remove('active'));
            button.classList.add('active');
            show(button.dataset.currency);
        }));
        loader.style.display = 'none';
        content.style.display = '';
        widget.title = `Дата курса: ${data.Date}`;
        show('USD');
    } catch (error) {
        widget.classList.add('error');
        loader.textContent = 'Не удалось загрузить курс валют. Каталог продолжает работать.';
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    initAuth();
    initGlobalClicks();
    initNavigation();
    initFooter();
    initCartActions();
    initContactForm();
    await loadInitialData();
    renderHomePromos();
    await renderProductDetail();
    initSearch();
    await initCatalog();
    renderCartPage();
    await initAccountPage();
    initSlider('categories-slider', 'prev-cat', 'next-cat');
    initSlider('products-slider', 'prev-prod', 'next-prod');
    initBanner();
    initCurrency();
});
