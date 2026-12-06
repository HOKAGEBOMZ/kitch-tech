document.addEventListener('DOMContentLoaded', async function () {

    // ==========================================
    // ГЛОБАЛЬНАЯ БАЗА ТОВАРОВ (Загружается с сервера)
    // ==========================================
    // Отдельный локальный сервер страниц использует API на порту 8000.
    // В Docker и на хостинге API доступен на том же домене, что и сайт.
    const API_BASE = window.location.port === '8765'
        ? 'http://127.0.0.1:8000/api'
        : `${window.location.origin}/api`;
    let allProducts = [];

    // Функция для запроса товаров у Python-сервера
    async function loadProductsFromServer() {
        try {
            const response = await fetch(`${API_BASE}/products`);
            if (!response.ok) throw new Error('Ошибка при загрузке');
            allProducts = await response.json();
            console.log('Товары успешно загружены с сервера:', allProducts.length);
        } catch (error) {
            console.error('Не удалось загрузить товары:', error);
            showToast('Ошибка сети. Не удалось загрузить каталог.');
        }
    }
    

    const getMainImg = (product) => {
        if (product.gallery && product.gallery.length > 0) return product.gallery[0];
        return product.img || '';
    };

    // ==========================================
    // ГЕНЕРАЦИЯ HTML ГАЛЕРЕИ
    // ==========================================
    function generateGalleryHTML(product) {
        const images = product.gallery || (product.img ? [product.img] : []);
        if (images.length === 0) return '';

        let imgsHtml = images.map((img, i) => `<img src="${img}" alt="${product.name}" class="gallery-img ${i === 0 ? 'active' : ''}" data-index="${i}">`).join('');

        let dotsHtml = images.map((_, i) => `<span class="dot ${i === 0 ? 'active' : ''}" data-index="${i}"></span>`).join('');

        const arrowsHtml = images.length > 1 ? `
            <button class="gallery-btn gallery-btn--prev" type="button" aria-label="Предыдущее фото">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"></polyline></svg>
            </button>
            <button class="gallery-btn gallery-btn--next" type="button" aria-label="Следующее фото">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>
            </button>
        ` : '';

        const dotsContainer = images.length > 1 ? `<div class="product-card__dots">${dotsHtml}</div>` : '';

        return `
            <div class="product-card__gallery">
                ${imgsHtml}
                ${arrowsHtml}
                ${dotsContainer}
            </div>
        `;
    }

    // ==========================================
    // ХРАНИЛИЩЕ
    // ==========================================
    const getStorage = (key) => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; } };
    const setStorage = (key, data) => localStorage.setItem(key, JSON.stringify(data));
    const escapeHtml = (value) => String(value ?? '').replace(/[&<>'"]/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    })[char]);

    function updateBadges() {
        const cartTotal = getStorage('kitchen_cart').reduce((s, i) => s + i.qty, 0);
        document.querySelectorAll('a[href="cart.html"]').forEach(el => {
            el.style.position = 'relative';
            let badge = el.querySelector('.cart-badge');
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'cart-badge';
                badge.style.cssText = 'position:absolute;top:2px;right:50%;transform:translateX(20px);background:#FFD600;color:#0B0752;font-size:10px;font-weight:700;min-width:16px;height:16px;border-radius:8px;display:flex;align-items:center;justify-content:center;padding:0 4px;';
                el.appendChild(badge);
            }
            if (cartTotal > 0) { badge.textContent = cartTotal; badge.style.display = 'flex'; }
            else { badge.style.display = 'none'; }
        });
    }

    function showToast(text) {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            container.style.cssText = 'position:fixed;bottom:90px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:8px;pointer-events:none;';
            document.body.appendChild(container);
        }
        const toast = document.createElement('div');
        toast.textContent = text;
        toast.style.cssText = 'background:#0B0752;color:#fff;padding:12px 20px;border-radius:12px;font-family:Montserrat,sans-serif;font-size:13px;font-weight:500;box-shadow:0 10px 25px rgba(0,0,0,0.2);opacity:0;transform:translateY(20px);transition:all 0.3s ease;max-width:300px;';
        container.appendChild(toast);
        requestAnimationFrame(() => { toast.style.opacity = '1'; toast.style.transform = 'translateY(0)'; });
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(20px)';
            setTimeout(() => toast.remove(), 300);
        }, 2400);
    }
    async function getErrorMessage(response, fallback) {
        try {
            const data = await response.json();
            if (typeof data.detail === 'string') return data.detail;
            if (Array.isArray(data.detail) && data.detail.length) {
                return data.detail[0].msg || fallback;
            }
        } catch (error) {
            // Ответ без JSON: показываем понятное сообщение ниже.
        }
        return fallback;
    }

    async function authFetch(path, options = {}) {
        const token = localStorage.getItem('kitchen_token');
        const headers = { ...(options.headers || {}) };
        if (token) headers.Authorization = `Bearer ${token}`;
        const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
        if (response.status === 401) {
            localStorage.removeItem('kitchen_token');
            updateAuthUI();
        }
        return response;
    }

    async function syncFavoritesFromServer() {
        if (!localStorage.getItem('kitchen_token')) return;
        try {
            const response = await authFetch('/favorites');
            if (response.ok) setStorage('kitchen_favs', await response.json());
        } catch (error) {
            console.error('Не удалось загрузить избранное:', error);
        }
    }

    // Сначала получаем данные, затем инициализируем все блоки страницы.
    await loadProductsFromServer();
    await syncFavoritesFromServer();

    // ==========================================
    // ПАСХАЛКИ В ПОДВАЛЕ (КОПИРОВАНИЕ, РИКРОЛЛ, МОДАЛКИ)
    // ==========================================

    // 1. Копирование телефонов и почты
    document.querySelectorAll('a[href^="tel:"], a[href^="mailto:"]').forEach(link => {
        // Меняем курсор и добавляем title, чтобы было понятно, что можно кликнуть
        link.style.cursor = 'pointer';
        link.title = 'Нажмите, чтобы скопировать';

        link.addEventListener('click', function (e) {
            e.preventDefault();
            const textToCopy = this.textContent.trim();

            if (navigator.clipboard && window.isSecureContext) {
                navigator.clipboard.writeText(textToCopy).then(() => {
                    showToast(`Скопировано: ${textToCopy}`);
                }).catch(() => {
                    showToast('Не удалось скопировать');
                });
            } else {
                // Фоллбэк для старых браузеров
                const textArea = document.createElement("textarea");
                textArea.value = textToCopy;
                textArea.style.position = "absolute";
                textArea.style.left = "-999999px";
                document.body.prepend(textArea);
                textArea.select();
                try {
                    document.execCommand('copy');
                    showToast(`Скопировано: ${textToCopy}`);
                } catch (error) {
                    showToast('Не удалось скопировать');
                } finally {
                    textArea.remove();
                }
            }
        });
    });

    // 2. Телеграм - RuTube
    document.querySelectorAll('.social-btn').forEach(btn => {
        btn.href = 'https://rutube.ru/video/19936b03156acfd10a9b0cfd63c6a89b/';
        btn.target = '_blank';
        btn.title = 'Наш Telegram';
    });

    // 3. Шуточная политика конфиденциальности
    const privacyLink = document.querySelector('.footer__privacy');
    if (privacyLink) {
        privacyLink.addEventListener('click', function (e) {
            e.preventDefault();

            // Создаем модалку динамически
            const overlay = document.createElement('div');
            overlay.className = 'privacy-modal-overlay';

            overlay.innerHTML = `
                <div class="privacy-modal">
                    <button class="privacy-close" aria-label="Закрыть">&times;</button>
                    <h2>Политический манифест конфиденциальности (шуточный)</h2>
                    
                    <h3 style="font-size: 16px; margin: 15px 0 10px; color: var(--brand-purple);">1. Какие данные мы собираем:</h3>
                    <ul>
                        <li>Всё, что вы вводите, всё, на что вы смотрите, и то, о чем вы думаете в присутствии включенной камеры телефона.</li>
                        <li>Историю ваших поисковых запросов в 3 часа ночи («почему горит ухо», «как стать миллиардером за 5 минут», «почему коты смотрят в стену»).</li>
                        <li>Список ваших бывших и скриншоты переписок, которые вы давно обещали удалить.</li>
                    </ul>

                    <h3 style="font-size: 16px; margin: 15px 0 10px; color: var(--brand-purple);">2. Как мы используем ваши данные:</h3>
                    <ul>
                        <li>Чтобы показывать вам рекламу именно того товара, о котором вы только что подумали (да, мы телепаты, но тсс...).</li>
                        <li>Чтобы продать их первому встречному рекламному агентству, которое предложит нам за них скидку на пиццу.</li>
                        <li>Чтобы тихо посмеяться в офисе над вашими музыкальными плейлистами.</li>
                    </ul>

                    <h3 style="font-size: 16px; margin: 15px 0 10px; color: var(--brand-purple);">3. С кем мы делимся вашей информацией:</h3>
                    <ul>
                        <li>С вашими родственниками (шутка, они и так всё про вас знают).</li>
                        <li>С маркетинговыми роботами, правительственными спутниками и случайными хакерами из интернета.</li>
                    </ul>

                    <h3 style="font-size: 16px; margin: 15px 0 10px; color: var(--brand-purple);">4. Ваши права:</h3>
                    <ul>
                        <li>Вы имеете полное право прочитать этот документ от корки до корки (хотя мы сами его не читали).</li>
                        <li>Вы можете нажать кнопку «Принять», не глядя, как это делают 99,9% населения Земли.</li>
                    </ul>
                    
                    <button class="btn btn--primary" style="margin-top: 20px;" id="accept-privacy">Принять (не глядя)</button>
                </div>
            `;

            document.body.appendChild(overlay);

            // Небольшая задержка для срабатывания CSS анимации
            setTimeout(() => overlay.classList.add('open'), 10);

            // Закрытие
            const closeModal = () => {
                overlay.classList.remove('open');
                setTimeout(() => overlay.remove(), 300);
            };

            overlay.querySelector('.privacy-close').addEventListener('click', closeModal);
            overlay.querySelector('#accept-privacy').addEventListener('click', closeModal);
            overlay.addEventListener('click', (event) => {
                if (event.target === overlay) closeModal();
            });
        });
    }

    const corpLink = document.querySelector('.footer__corp-link');
    if (corpLink) {
        // УКАЖИТЕ ПУТЬ К ВАШЕМУ ЗВУКУ ЗДЕСЬ:
        const easterEggAudio = new Audio('img/vine-boom.mp3');

        corpLink.addEventListener('click', function (e) {
            e.preventDefault();

            // 1. Играем звук
            easterEggAudio.currentTime = 0;
            easterEggAudio.play().catch(err => console.log('Ошибка воспроизведения:', err));

            // 2. Создаем картинку (БЕЗ инлайн-стилей)
            const imgOverlay = document.createElement('div');
            imgOverlay.className = 'corp-easter-egg';

            // УКАЖИТЕ ПУТЬ К ВАШЕЙ КАРТИНКЕ ЗДЕСЬ:
            imgOverlay.innerHTML = '<img src="img/johnny.jpg" alt="Сюрприз">';

            document.body.appendChild(imgOverlay);

            // 3. Прячем текст
            corpLink.style.opacity = '0';
            corpLink.style.pointerEvents = 'none';

            // 4. Показываем картинку
            setTimeout(() => imgOverlay.classList.add('show'), 10);

            // 5. Через 1 секунду всё убираем
            setTimeout(() => {
                easterEggAudio.pause();
                easterEggAudio.currentTime = 0;

                imgOverlay.classList.remove('show');
                setTimeout(() => imgOverlay.remove(), 300);

                corpLink.style.opacity = '1';
                corpLink.style.pointerEvents = 'auto';
            }, 1000);
        });
    }

    function findProductByName(name) {
        if (!name) return null;
        const n = name.toLowerCase().trim();
        return allProducts.find(p => p.name === name) || allProducts.find(p => p.name.toLowerCase().includes(n) || n.includes(p.name.toLowerCase()));
    }

    function updateCardCartUI(container, productId) {
        const cart = getStorage('kitchen_cart');
        const item = cart.find(i => i.id === productId);
        if (item) {
            container.innerHTML = `
                <div class="card-cart-controls">
                    <button class="card-qty-btn minus" data-card-action="minus" data-id="${productId}">−</button>
                    <span class="card-qty-value">${item.qty}</span>
                    <button class="card-qty-btn plus" data-card-action="plus" data-id="${productId}">+</button>
                </div>`;
        } else {
            container.innerHTML = `<button class="btn btn--primary" data-add-to-cart="${productId}">В корзину</button>`;
        }
    }

    updateBadges();
    document.querySelectorAll('a[href="catalog.html"]').forEach(a => a.setAttribute('href', 'index.html'));
    document.querySelectorAll('a[href="compare.html"]').forEach(a => a.setAttribute('href', 'cart.html'));

    // ==========================================
    // АВТОРИЗАЦИЯ (Вход и Регистрация)
    // ==========================================
    const authModal = document.getElementById('auth-modal');
    const authForm = document.getElementById('auth-form');
    const authTitle = document.getElementById('auth-title');
    const authSubmitBtn = document.getElementById('auth-submit-btn');
    const authSwitchLink = document.getElementById('auth-switch-link');
    const authSwitchText = document.getElementById('auth-switch-text');
    const authError = document.getElementById('auth-error');

    let isLoginMode = true; // По умолчанию открывается Вход

    // Функция для обновления интерфейса (если пользователь вошел)
    function updateAuthUI() {
        const token = localStorage.getItem('kitchen_token');
        document.querySelectorAll('.profile-link span').forEach(span => {
            span.textContent = token ? 'Кабинет' : 'Профиль';
        });
    }
    updateAuthUI(); // Проверяем статус при загрузке страницы

    // Открытие окна при клике на "Профиль"
    document.querySelectorAll('.profile-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const token = localStorage.getItem('kitchen_token');

            if (token) {
                window.location.href = 'account.html';
                return;
            }

            // Если не вошел - открываем окно
            if (authError) authError.textContent = '';
            if (authModal) authModal.classList.add('active');
        });
    });

    // Закрытие окна
    if (authModal) {
        document.querySelector('.auth-close').addEventListener('click', () => {
            authModal.classList.remove('active');
        });

        // Переключение режимов "Вход" <-> "Регистрация"
        authSwitchLink.addEventListener('click', (e) => {
            e.preventDefault();
            isLoginMode = !isLoginMode;

            authTitle.textContent = isLoginMode ? 'Вход в аккаунт' : 'Регистрация';
            authSubmitBtn.textContent = isLoginMode ? 'Войти' : 'Зарегистрироваться';
            authSwitchText.textContent = isLoginMode ? 'Нет аккаунта?' : 'Уже есть аккаунт?';
            authSwitchLink.textContent = isLoginMode ? 'Зарегистрироваться' : 'Войти';

            authForm.reset(); // Очищаем поля при переключении
            if (authError) authError.textContent = '';
        });

        // Отправка формы
        authForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('auth-email').value.trim();
            const password = document.getElementById('auth-password').value;
            if (authError) authError.textContent = '';

            authSubmitBtn.disabled = true;
            authSubmitBtn.textContent = 'Загрузка...';

            try {
                if (isLoginMode) {
                    const formData = new URLSearchParams();
                    formData.append('username', email);
                    formData.append('password', password);

                    const response = await fetch(`${API_BASE}/login`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: formData
                    });

                    if (!response.ok) {
                        throw new Error(await getErrorMessage(response, 'Неверный email или пароль'));
                    }

                    const data = await response.json();
                    localStorage.setItem('kitchen_token', data.access_token);
                    await syncFavoritesFromServer();
                    showToast('Успешный вход!');
                    authModal.classList.remove('active');
                    updateAuthUI();
                    if (document.getElementById('account-page')) window.location.reload();
                    if (document.getElementById('cart-container')) renderCartPage();

                } else {
                    const response = await fetch(`${API_BASE}/register`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ email, password })
                    });

                    if (!response.ok) {
                        throw new Error(await getErrorMessage(response, 'Не удалось выполнить регистрацию'));
                    }

                    showToast('Регистрация успешна! Теперь войдите.');
                    authSwitchLink.click();
                }
            } catch (error) {
                if (authError) authError.textContent = error.message;
                else showToast(error.message);
            } finally {
                authSubmitBtn.disabled = false;
                authSubmitBtn.textContent = isLoginMode ? 'Войти' : 'Зарегистрироваться';
            }
        });
    }

    // Восстановление карточек на главной после загрузки товаров
    (() => {
        document.querySelectorAll('.product-card').forEach(card => {
            if (card.dataset.id) return;
            const titleEl = card.querySelector('.product-card__title');
            if (!titleEl) return;
            const product = findProductByName(titleEl.textContent.trim());
            if (!product) return;
            card.dataset.id = product.id;
            const titleLink = titleEl.closest('a') || titleEl.querySelector('a');
            if (titleLink) titleLink.href = `product.html?id=${product.id}`;

            const imgWrap = card.querySelector('.product-card__img') || card.querySelector('.product-card__gallery-placeholder');
            if (imgWrap && product.gallery) {
                imgWrap.outerHTML = generateGalleryHTML(product);
            }

        const isFav = getStorage('kitchen_favs').some(f => f.id === product.id);
        if (isFav) {
            const heart = card.querySelector('.btn-heart');
            if (heart) {
                heart.classList.add('active');
                const svg = heart.querySelector('svg');
                if (svg) svg.setAttribute('fill', 'currentColor');
            }
        }

        const btnContainer = card.querySelector('.product-card__btn-container');
        if (btnContainer) {
            updateCardCartUI(btnContainer, product.id);
            }
        });
    })();

    // Страница товара
    const productDetail = document.getElementById('product-detail');

    if (productDetail) {
        (() => {
            const urlParams = new URLSearchParams(window.location.search);
            const productId = parseInt(urlParams.get('id'));
            const product = allProducts.find(p => p.id === productId);

            if (product) {
                document.title = `${product.name} — KITCH-TECH`;
                document.getElementById('pd-breadcrumb-title').textContent = product.name;

                const catLink = document.getElementById('pd-category-link');
                if (catLink) {
                    catLink.textContent = product.type;
                    const catPage = product.type === 'Духовые шкафы' ? 'duhovki.html' : product.type === 'Холодильники' ? 'holodilniki.html' : product.type === 'Варочные панели' ? 'varochnye-paneli.html' : product.type === 'Посудомоечные машины' ? 'posudomoyki.html' : product.type === 'Вытяжки' ? 'vytyazhki.html' : product.type === 'Микроволновые печи' ? 'mikrovolnovki.html' : product.type === 'Тостеры' ? 'tostery.html' : product.type === 'Электрические чайники' ? 'chainiki.html' : product.type === 'Кофемашины' ? 'kofemashiny.html' : 'blendery.html';
                    catLink.href = catPage;
                }

                const oldPriceHtml = product.old_price ? `<span class="product-card__old-price" style="font-size: 18px;">${product.old_price.toLocaleString('ru-RU')} ₽</span>` : '';
                const stockClass = product.stock ? 'product-card__stock' : 'product-card__stock out-of-stock';
                const stockText = product.stock ? 'В наличии' : 'Нет в наличии';

                productDetail.innerHTML = `
                    <div class="product-detail__img-wrap">${generateGalleryHTML(product)}</div>
                    <div class="product-detail__info">
                        <h1 class="product-detail__title">${product.name}</h1>
                        <div class="product-detail__prices">
                            <span class="product-detail__price">${product.price.toLocaleString('ru-RU')} ₽</span>
                            ${oldPriceHtml}
                        </div>
                        <div class="${stockClass}" style="font-size: 15px; margin-bottom: 20px;">${stockText}</div>
                        <div class="product-detail__desc">${product.desc || 'Описание товара.'}</div>
                        <h3 class="filter-title" style="margin-top: 20px;">Характеристики</h3>
                        <table class="specs-table">
                            <tr><td>Тип</td><td>${product.type}</td></tr>
                            <tr><td>Бренд</td><td>${product.brand}</td></tr>
                            <tr><td>Цвет</td><td>${product.color}</td></tr>
                            <tr><td>Ширина</td><td>${product.width != null ? `${product.width} см` : '—'}</td></tr>
                            <tr><td>Высота</td><td>${product.height != null ? `${product.height} см` : '—'}</td></tr>
                            <tr><td>Глубина</td><td>${product.depth != null ? `${product.depth} см` : '—'}</td></tr>
                        </table>
                        <div class="product-detail__actions">
                            <div class="product-card__btn-container" data-id="${product.id}" style="flex: 1;"></div>
                        </div>
                    </div>`;

                const btnContainer = productDetail.querySelector('.product-card__btn-container');
                updateCardCartUI(btnContainer, product.id);

            } else {
                productDetail.innerHTML = '<h2>Товар не найден</h2><a href="index.html">Вернуться на главную</a>';
            }
        })();
    }

    // ==========================================
    // ФИЛЬТРЫ "ЕЩЁ" / "СКРЫТЬ"
    // ==========================================
    document.querySelectorAll('.filter-more-link').forEach(link => {
        const block = link.closest('.filter-block');
        if (!block) return;
        const hiddenItems = block.querySelectorAll('.checkbox-label.hidden-filter');
        if (hiddenItems.length === 0) { link.style.display = 'none'; return; }
        let isExpanded = false;
        link.addEventListener('click', function (e) {
            e.preventDefault();
            isExpanded = !isExpanded;
            if (isExpanded) {
                hiddenItems.forEach(item => item.classList.remove('hidden-filter'));
                this.textContent = 'Скрыть';
            } else {
                hiddenItems.forEach(item => item.classList.add('hidden-filter'));
                this.textContent = 'Ещё';
            }
        });
    });

    // ==========================================
    // ГЛОБАЛЬНЫЕ ОБРАБОТЧИКИ
    // ==========================================
    document.addEventListener('click', async function (e) {
        // 1. Галерея (точки)
        const dot = e.target.closest('.product-card__dots .dot');
        if (dot) {
            e.preventDefault();
            const galleryContainer = dot.closest('.product-card, .product-detail__img-wrap');
            if (galleryContainer) {
                const index = parseInt(dot.dataset.index);
                const imgs = galleryContainer.querySelectorAll('.gallery-img');
                const dots = galleryContainer.querySelectorAll('.dot');
                imgs.forEach((img, i) => img.classList.toggle('active', i === index));
                dots.forEach((d, i) => d.classList.toggle('active', i === index));
            }
            return;
        }

        // 2. Галерея (стрелки)
        const galleryBtn = e.target.closest('.gallery-btn');
        if (galleryBtn) {
            e.preventDefault();
            const galleryContainer = galleryBtn.closest('.product-card__gallery');
            const cardContainer = galleryBtn.closest('.product-card, .product-detail__img-wrap');
            if (galleryContainer && cardContainer) {
                const imgs = galleryContainer.querySelectorAll('.gallery-img');
                let currentIndex = Array.from(imgs).findIndex(img => img.classList.contains('active'));
                const isNext = galleryBtn.classList.contains('gallery-btn--next');
                if (isNext) currentIndex = (currentIndex + 1) % imgs.length;
                else currentIndex = (currentIndex - 1 + imgs.length) % imgs.length;
                imgs.forEach((img, i) => img.classList.toggle('active', i === currentIndex));
                const dots = cardContainer.querySelectorAll('.dot');
                dots.forEach((d, i) => d.classList.toggle('active', i === currentIndex));
            }
            return;
        }

        // 3. СЕРДЕЧКО (Избранное)
        const heartBtn = e.target.closest('.btn-heart');
        if (heartBtn) {
            e.preventDefault();
            let productId = null;
            const btnContainer = heartBtn.closest('.product-card__btn-container');
            const card = heartBtn.closest('.product-card');

            if (btnContainer && btnContainer.dataset.id) productId = parseInt(btnContainer.dataset.id);
            else if (card && card.dataset.id) productId = parseInt(card.dataset.id);
            else {
                const titleEl = (card || document).querySelector('.product-card__title') || document.querySelector('.product-detail__title');
                if (titleEl) {
                    const p = findProductByName(titleEl.textContent.trim());
                    if (p) productId = p.id;
                }
            }

            if (productId) {
                const product = allProducts.find(p => p.id === productId);
                if (!product) return;

                let favs = getStorage('kitchen_favs');
                const idx = favs.findIndex(f => f.id === product.id);
                const isRemoving = idx >= 0;
                const token = localStorage.getItem('kitchen_token');

                if (token) {
                    heartBtn.disabled = true;
                    try {
                        const response = await authFetch(`/favorites/${productId}`, {
                            method: isRemoving ? 'DELETE' : 'POST'
                        });
                        if (!response.ok) {
                            throw new Error(await getErrorMessage(response, 'Не удалось изменить избранное'));
                        }
                    } catch (error) {
                        showToast(error.message);
                        heartBtn.disabled = false;
                        return;
                    }
                    heartBtn.disabled = false;
                }

                if (isRemoving) {
                    favs.splice(idx, 1);
                    heartBtn.classList.remove('active');
                    heartBtn.querySelector('svg').setAttribute('fill', 'none');
                    showToast('Удалено из избранного');
                } else {
                    favs.push(product);
                    heartBtn.classList.add('active');
                    heartBtn.querySelector('svg').setAttribute('fill', 'currentColor');
                    showToast('Добавлено в избранное');
                }
                setStorage('kitchen_favs', favs);
                if (document.getElementById('account-favorites') && isRemoving) {
                    renderAccountFavorites();
                }
            }
            return;
        }

        // 4. Кнопка "В корзину"
        const addBtn = e.target.closest('[data-add-to-cart]');
        if (addBtn) {
            const id = parseInt(addBtn.dataset.addToCart);
            const product = allProducts.find(p => p.id === id);
            if (product) {
                let cart = getStorage('kitchen_cart');
                const existing = cart.find(item => item.id === id);
                if (existing) existing.qty += 1;
                else cart.push({ id: product.id, name: product.name, price: product.price, img: getMainImg(product), qty: 1 });
                setStorage('kitchen_cart', cart);
                updateBadges();
                const container = addBtn.parentElement;
                updateCardCartUI(container, id);
            }
            return;
        }

        // 5. Кнопки + и - внутри карточки
        const cardActionBtn = e.target.closest('[data-card-action]');
        if (cardActionBtn) {
            const id = parseInt(cardActionBtn.dataset.id);
            const action = cardActionBtn.dataset.cardAction;
            let cart = getStorage('kitchen_cart');
            const itemIndex = cart.findIndex(i => i.id === id);
            if (itemIndex > -1) {
                if (action === 'plus') cart[itemIndex].qty += 1;
                if (action === 'minus') {
                    cart[itemIndex].qty -= 1;
                    if (cart[itemIndex].qty <= 0) cart.splice(itemIndex, 1);
                }
                setStorage('kitchen_cart', cart);
                updateBadges();
                const container = cardActionBtn.closest('.product-card__btn-container') || cardActionBtn.parentElement.parentElement;
                updateCardCartUI(container, id);
            }
            return;
        }

        // 6. Клик по карточке (переход на страницу товара)
        const productCard = e.target.closest('.product-card');
        if (productCard && productCard.dataset.id) {
            if (e.target.closest('button') || e.target.closest('a') || e.target.closest('.gallery-btn') || e.target.closest('.dot') || e.target.closest('.product-card__btn-container')) {
                return;
            }
            window.location.href = `product.html?id=${productCard.dataset.id}`;
        }
    });

    // ==========================================
    // ПОИСК — ГЛОБАЛЬНЫЙ + ПОДСКАЗКИ
    // ==========================================
    const searchInput = document.querySelector('.header__search input');
    const productGrid = document.getElementById('product-grid');

    if (searchInput) {
        // --- Создаём контейнер для подсказок ---
        const suggestionsBox = document.createElement('div');
        suggestionsBox.className = 'search-suggestions';
        searchInput.parentElement.appendChild(suggestionsBox);

        let visibleSuggestions = [];
        let activeIndex = -1;
        let searchDebounce;

        // Подсветка совпадений в названии
        function highlightMatch(text, query) {
            if (!query) return text;
            const safe = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`(${safe})`, 'gi');
            return text.replace(regex, '<mark>$1</mark>');
        }

        // Переход к результатам полного поиска
        function performSearch(query) {
            suggestionsBox.classList.remove('open');
            if (!query) return;

            const onCategoryPage = document.getElementById('product-grid') && document.getElementById('category-title');

            if (onCategoryPage) {
                // Мы в каталоге — обновляем поиск на лету
                searchInput.value = query;
                searchInput.dispatchEvent(new Event('input'));
            } else {
                // Главная / прочие — переходим в каталог с поиском
                window.location.href = `duhovki.html?search=${encodeURIComponent(query)}`;
            }
        }

        // Рендер подсказок
        function renderSuggestions(query) {
            const q = (query || '').trim();
            if (q.length < 2) {
                suggestionsBox.classList.remove('open');
                suggestionsBox.innerHTML = '';
                visibleSuggestions = [];
                activeIndex = -1;
                return;
            }

            const lower = q.toLowerCase();
            const matches = allProducts.filter(p =>
                p.name.toLowerCase().includes(lower) ||
                p.brand.toLowerCase().includes(lower) ||
                p.type.toLowerCase().includes(lower)
            ).slice(0, 6);

            if (matches.length === 0) {
                suggestionsBox.innerHTML = `<div class="suggestion-empty">Ничего не найдено по запросу «${q}»</div>`;
                suggestionsBox.classList.add('open');
                visibleSuggestions = [];
                activeIndex = -1;
                return;
            }

            const itemsHtml = matches.map(p => `
                <a href="product.html?id=${p.id}" class="suggestion-item" data-id="${p.id}">
                    <img src="${getMainImg(p)}" alt="" class="suggestion-img" onerror="this.style.display='none'">
                    <div class="suggestion-info">
                        <div class="suggestion-name">${highlightMatch(p.name, q)}</div>
                        <div class="suggestion-meta">${p.type} · <strong>${p.price.toLocaleString('ru-RU')} ₽</strong></div>
                    </div>
                </a>
            `).join('');

            const footerHtml = `
                <div class="suggestion-footer" data-search-all="${q.replace(/"/g, '&quot;')}">
                    Показать все результаты для «${q}»
                </div>
            `;

            suggestionsBox.innerHTML = itemsHtml + footerHtml;
            suggestionsBox.classList.add('open');
            visibleSuggestions = Array.from(suggestionsBox.querySelectorAll('.suggestion-item'));
            activeIndex = -1;
        }

        // Обновляем выделенную подсказку
        function updateActiveSuggestion() {
            visibleSuggestions.forEach((el, i) => el.classList.toggle('active', i === activeIndex));
            if (activeIndex >= 0 && visibleSuggestions[activeIndex]) {
                visibleSuggestions[activeIndex].scrollIntoView({ block: 'nearest' });
            }
        }

        // --- Ввод в поиск ---
        searchInput.addEventListener('input', function () {
            clearTimeout(searchDebounce);
            const val = this.value;
            searchDebounce = setTimeout(() => renderSuggestions(val), 180);
        });

        // --- Фокус — показать подсказки, если уже есть запрос ---
        searchInput.addEventListener('focus', function () {
            if (this.value.trim().length >= 2) {
                renderSuggestions(this.value.trim());
            }
        });

        // --- Клик по подсказке (mousedown — раньше blur, надёжнее) ---
        suggestionsBox.addEventListener('mousedown', function (e) {
            const item = e.target.closest('.suggestion-item');
            const footer = e.target.closest('.suggestion-footer');

            if (item) {
                e.preventDefault();
                window.location.href = item.getAttribute('href');
                return;
            }
            if (footer) {
                e.preventDefault();
                performSearch(footer.dataset.searchAll || '');
                return;
            }
        });

        // --- Клавиатура: стрелки, Enter, Escape ---
        searchInput.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                suggestionsBox.classList.remove('open');
                activeIndex = -1;
                return;
            }

            const isOpen = suggestionsBox.classList.contains('open');

            if (isOpen && e.key === 'ArrowDown') {
                e.preventDefault();
                if (visibleSuggestions.length === 0) return;
                activeIndex = (activeIndex + 1) % visibleSuggestions.length;
                updateActiveSuggestion();
                return;
            }

            if (isOpen && e.key === 'ArrowUp') {
                e.preventDefault();
                if (visibleSuggestions.length === 0) return;
                activeIndex = activeIndex <= 0
                    ? visibleSuggestions.length - 1
                    : activeIndex - 1;
                updateActiveSuggestion();
                return;
            }

            if (e.key === 'Enter') {
                if (isOpen && activeIndex >= 0 && visibleSuggestions[activeIndex]) {
                    e.preventDefault();
                    window.location.href = visibleSuggestions[activeIndex].getAttribute('href');
                    return;
                }
                // Если нет выбранной подсказки — обычный поиск
                const q = this.value.trim();
                if (q) {
                    e.preventDefault();
                    performSearch(q);
                }
            }
        });

        // --- Клик вне поиска — закрыть подсказки ---
        document.addEventListener('click', function (e) {
            if (!searchInput.parentElement.contains(e.target)) {
                suggestionsBox.classList.remove('open');
                activeIndex = -1;
            }
        });
    }

    // ==========================================
    // КАТАЛОГ (Фильтрация, Сортировка, Поиск по всем товарам)
    // ==========================================
    if (productGrid) {
        const categoryTitle = document.getElementById('category-title');
        if (!categoryTitle) return;
        const currentCategory = categoryTitle.textContent.trim();
        const categoryProducts = allProducts.filter(p => p.type === currentCategory);

        const applyBtn = document.getElementById('apply-filters');
        const resetBtn = document.getElementById('reset-filters');
        const sortTrigger = document.getElementById('sort-trigger');
        const sortOptions = document.querySelectorAll('#sort-options li');
        const sortLabel = document.getElementById('sort-label');
        let currentSort = 'popular';
        let searchQuery = '';

        // Утилита: обновляем заголовок/крошки под режим поиска
        function updateSearchUI(rawQuery) {
            const trimmed = rawQuery.trim();
            const breadcrumbEl = document.getElementById('breadcrumb-category');

            if (trimmed) {
                if (!categoryTitle.dataset.originalText) {
                    categoryTitle.dataset.originalText = currentCategory;
                }
                categoryTitle.textContent = `Результаты поиска: «${trimmed}»`;

                if (breadcrumbEl) {
                    if (!breadcrumbEl.dataset.originalText) {
                        breadcrumbEl.dataset.originalText = currentCategory;
                    }
                    breadcrumbEl.textContent = 'Поиск';
                }
            } else {
                if (categoryTitle.dataset.originalText) {
                    categoryTitle.textContent = categoryTitle.dataset.originalText;
                } else {
                    categoryTitle.textContent = currentCategory;
                }
                if (breadcrumbEl) {
                    breadcrumbEl.textContent = breadcrumbEl.dataset.originalText || currentCategory;
                }
            }
        }

        // Проверяем поисковый запрос в URL
        const urlParams = new URLSearchParams(window.location.search);
        const searchParam = urlParams.get('search');
        if (searchParam && searchInput) {
            searchInput.value = searchParam;
            searchQuery = searchParam.toLowerCase();
            updateSearchUI(searchParam);
        }

        // Живой поиск
        if (searchInput) {
            let searchTimeout;
            searchInput.addEventListener('input', function () {
                clearTimeout(searchTimeout);
                searchTimeout = setTimeout(() => {
                    searchQuery = this.value.trim().toLowerCase();
                    updateSearchUI(this.value);
                    applyFiltersAndSort();
                }, 300);
            });
        }

        document.querySelectorAll('.show-all-filters').forEach(link => {
            const sidebar = link.closest('.sidebar');
            if (!sidebar) return;
            const hiddenItems = sidebar.querySelectorAll('.checkbox-label.hidden-filter');
            if (hiddenItems.length === 0) { link.style.display = 'none'; return; }
            link.addEventListener('click', function () {
                const expanded = this.dataset.expanded === 'true';
                hiddenItems.forEach(item => item.classList.toggle('hidden-filter', expanded));
                this.textContent = expanded ? 'Показать все фильтры' : 'Скрыть фильтры';
                this.dataset.expanded = String(!expanded);
            });
        });

        if (sortTrigger) {
            sortTrigger.addEventListener('click', () => document.querySelector('.sort-wrapper').classList.toggle('open'));
            sortOptions.forEach(opt => opt.addEventListener('click', function () {
                sortOptions.forEach(o => o.classList.remove('active'));
                this.classList.add('active');
                sortLabel.textContent = this.textContent;
                currentSort = this.dataset.value;
                document.querySelector('.sort-wrapper').classList.remove('open');
                applyFiltersAndSort();
            }));
        }

        document.querySelectorAll('.view-btn').forEach(btn => {
            btn.addEventListener('click', function () {
                document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
                this.classList.add('active');
                if (this.dataset.view === 'list') {
                    productGrid.classList.remove('grid-view');
                    productGrid.classList.add('list-view');
                } else {
                    productGrid.classList.remove('list-view');
                    productGrid.classList.add('grid-view');
                }
            });
        });

        function applyFiltersAndSort() {
            // Если есть поисковый запрос — ищем по ВСЕМ товарам,
            // иначе — только по текущей категории
            const baseProducts = searchQuery ? allProducts : categoryProducts;
            let filtered = [...baseProducts];

            const minPrice = parseFloat(document.getElementById('price-min')?.value) || 0;
            const maxPrice = parseFloat(document.getElementById('price-max')?.value) || Infinity;
            filtered = filtered.filter(p => p.price >= minPrice && p.price <= maxPrice);

            const selectedBrands = Array.from(document.querySelectorAll('.filter-brand:checked')).map(cb => cb.value);
            if (selectedBrands.length > 0) filtered = filtered.filter(p => selectedBrands.includes(p.brand));

            const selectedColors = Array.from(document.querySelectorAll('.filter-color:checked')).map(cb => cb.value);
            if (selectedColors.length > 0) filtered = filtered.filter(p => selectedColors.includes(p.color));

            const widthEl = document.getElementById('filter-width');
            const heightEl = document.getElementById('filter-height');
            const depthEl = document.getElementById('filter-depth');
            const maxWidth = widthEl ? (parseFloat(widthEl.value) || Infinity) : Infinity;
            const maxHeight = heightEl ? (parseFloat(heightEl.value) || Infinity) : Infinity;
            const maxDepth = depthEl ? (parseFloat(depthEl.value) || Infinity) : Infinity;
            if (maxWidth !== Infinity || maxHeight !== Infinity || maxDepth !== Infinity) {
                filtered = filtered.filter(p => (p.width ?? 0) <= maxWidth && (p.height ?? 0) <= maxHeight && (p.depth ?? 0) <= maxDepth);
            }

            const selectedVolumes = Array.from(document.querySelectorAll('.filter-volume:checked')).map(cb => cb.value);
            if (selectedVolumes.length > 0) {
                filtered = filtered.filter(p => {
                    if (p.volume == null) return false;
                    return selectedVolumes.some(v => {
                        if (v === '50') return p.volume <= 50;
                        if (v === '60') return p.volume > 50 && p.volume <= 60;
                        if (v === '70') return p.volume > 60;
                        return false;
                    });
                });
            }

            const selectedControls = Array.from(document.querySelectorAll('.filter-control:checked')).map(cb => cb.value);
            if (selectedControls.length > 0) filtered = filtered.filter(p => p.control && selectedControls.includes(p.control));

            const onlyInStock = document.getElementById('filter-stock');
            if (onlyInStock && onlyInStock.checked) filtered = filtered.filter(p => p.stock === true);

            // Поиск
            if (searchQuery) {
                filtered = filtered.filter(p =>
                    p.name.toLowerCase().includes(searchQuery) ||
                    p.brand.toLowerCase().includes(searchQuery) ||
                    p.type.toLowerCase().includes(searchQuery)
                );
            }

            if (currentSort === 'price-asc') filtered.sort((a, b) => a.price - b.price);
            else if (currentSort === 'price-desc') filtered.sort((a, b) => b.price - a.price);

            renderCategoryProducts(filtered);
        }

        function renderCategoryProducts(items) {
            productGrid.innerHTML = '';
            if (items.length === 0) {
                productGrid.innerHTML = '<p style="padding:40px;color:#888;grid-column:1/-1;text-align:center;">По вашему запросу товаров не найдено.</p>';
                return;
            }
            const favs = getStorage('kitchen_favs');

            items.forEach(product => {
                const stockClass = product.stock ? 'product-card__stock' : 'product-card__stock out-of-stock';
                const stockText = product.stock ? 'В наличии' : 'Нет в наличии';
                const oldPriceHtml = product.old_price ? `<span class="product-card__old-price">${product.old_price.toLocaleString('ru-RU')} ₽</span>` : '';
                const badgeHtml = product.badge ? `<span class="product-card__badge">${product.badge}</span>` : '';
                const isFav = favs.some(f => f.id === product.id);

                const card = document.createElement('article');
                card.className = 'product-card';
                card.dataset.id = product.id;
                card.innerHTML = `
                    ${badgeHtml}
                    ${generateGalleryHTML(product)}
                    <div style="flex:1;display:flex;flex-direction:column;">
                        <h3 class="product-card__title"><a href="product.html?id=${product.id}">${product.name}</a></h3>
                        <div class="product-card__prices">
                            <span class="product-card__price">${product.price.toLocaleString('ru-RU')} ₽</span>
                            ${oldPriceHtml}
                        </div>
                        <div class="product-card__stock-row">
                            <span class="${stockClass}">${stockText}</span>
                            <button class="btn-heart ${isFav ? 'active' : ''}">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                            </button>
                        </div>
                    </div>
                    <div class="product-card__btn-container" data-id="${product.id}"></div>
                `;
                productGrid.appendChild(card);

                const btnContainer = card.querySelector('.product-card__btn-container');
                updateCartUIForCard(btnContainer, product.id);
            });
        }

        function updateCartUIForCard(container, productId) {
            const cart = getStorage('kitchen_cart');
            const item = cart.find(i => i.id === productId);
            if (item) {
                container.innerHTML = `
                    <div class="card-cart-controls">
                        <button class="card-qty-btn minus" data-card-action="minus" data-id="${productId}">−</button>
                        <span class="card-qty-value">${item.qty}</span>
                        <button class="card-qty-btn plus" data-card-action="plus" data-id="${productId}">+</button>
                    </div>`;
            } else {
                container.innerHTML = `<button class="btn btn--primary" data-add-to-cart="${productId}">В корзину</button>`;
            }
        }

        if (applyBtn) applyBtn.addEventListener('click', applyFiltersAndSort);
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                document.querySelectorAll('.filter-input, .filter-input-full').forEach(input => input.value = '');
                document.querySelectorAll('.filter-brand, .filter-color, .filter-volume, .filter-control').forEach(cb => cb.checked = false);
                document.getElementById('filter-stock').checked = false;

                if (searchInput) { searchInput.value = ''; searchQuery = ''; }
                updateSearchUI('');

                currentSort = 'popular';
                sortLabel.textContent = 'По популярности';
                sortOptions.forEach(opt => opt.classList.remove('active'));
                sortOptions[0].classList.add('active');
                applyFiltersAndSort();
            });
        }
        applyFiltersAndSort();
    }

    // ==========================================
    // КОРЗИНА И СРАВНЕНИЕ (cart.html)
    // ==========================================
    const cartContainer = document.getElementById('cart-container');
    const compareSection = document.getElementById('compare-section');
    const compareContainer = document.getElementById('compare-container');

    function renderCartPage() {
        if (!cartContainer) return;
        const cartItems = getStorage('kitchen_cart');

        if (cartItems.length === 0) {
            cartContainer.innerHTML = `
                <div style="text-align: center; padding: 40px; background: #F4F4F9; border-radius: var(--radius-lg);">
                    <p style="color: var(--text-muted); font-size: 16px;">Ваша корзина пока пуста</p>
                    <a href="index.html" class="btn btn--primary" style="display: inline-block; width: auto; padding: 10px 25px; margin-top: 15px;">Перейти к покупкам</a>
                </div>`;
            if (compareSection) compareSection.style.display = 'none';
        } else {
            let totalPrice = 0;
            let html = `<div class="cart-list">`;
            cartItems.forEach(item => {
                totalPrice += item.price * item.qty;
                html += `
                    <div class="cart-item">
                        <img src="${item.img}" alt="${item.name}" class="cart-item__img">
                        <div class="cart-item__info">
                            <h3 class="cart-item__title"><a href="product.html?id=${item.id}">${item.name}</a></h3>
                            <div class="cart-item__price">${item.price.toLocaleString('ru-RU')} ₽</div>
                        </div>
                        <div class="cart-item__controls">
                            <button class="qty-btn" data-action="minus" data-id="${item.id}">−</button>
                            <span class="qty-value">${item.qty}</span>
                            <button class="qty-btn" data-action="plus" data-id="${item.id}">+</button>
                        </div>
                        <div class="cart-item__total">${(item.price * item.qty).toLocaleString('ru-RU')} ₽</div>
                        <button class="btn-remove" data-action="remove" data-id="${item.id}" title="Удалить">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                        </button>
                    </div>`;
            });
            html += `</div>
                <div class="cart-summary">
                    <div class="cart-summary__total">Итого: <strong>${totalPrice.toLocaleString('ru-RU')} ₽</strong></div>
                    <div style="display:flex; gap: 15px;">
                        <button class="btn btn--outline" id="clear-cart-btn" style="width: auto; padding: 12px 20px;">Очистить</button>
                    </div>
                </div>
                <section class="checkout-section" aria-labelledby="checkout-title">
                    <h2 id="checkout-title">Оформление заказа</h2>
                    <p class="checkout-note" id="checkout-auth-note"></p>
                    <form id="checkout-form" class="checkout-form" novalidate>
                        <div class="form-group">
                            <label for="customer-name">Имя получателя</label>
                            <input id="customer-name" class="filter-input-full" autocomplete="name" placeholder="Иван Иванов">
                            <span class="error-message" id="checkout-error-name"></span>
                        </div>
                        <div class="form-group">
                            <label for="customer-phone">Телефон</label>
                            <input id="customer-phone" type="tel" class="filter-input-full" autocomplete="tel" placeholder="+7 999 123-45-67">
                            <span class="error-message" id="checkout-error-phone"></span>
                        </div>
                        <div class="form-group checkout-form__address">
                            <label for="customer-address">Адрес доставки</label>
                            <textarea id="customer-address" class="filter-input-full" rows="3" autocomplete="street-address" placeholder="Город, улица, дом, квартира"></textarea>
                            <span class="error-message" id="checkout-error-address"></span>
                        </div>
                        <div class="checkout-form__footer">
                            <strong>К оплате: ${totalPrice.toLocaleString('ru-RU')} ₽</strong>
                            <button type="submit" class="btn btn--primary" id="checkout-submit">Подтвердить заказ</button>
                        </div>
                        <p class="checkout-error" id="checkout-error" role="alert"></p>
                    </form>
                </section>`;
            cartContainer.innerHTML = html;

            if (compareSection && compareContainer) {
                compareSection.style.display = 'block';
                let html = `<div class="table-responsive"><table class="compare-table"><thead><tr><th>Товар</th><th>Тип</th><th>Цена</th><th>Габариты (Ш×В×Г)</th><th>Объем / Управление</th></tr></thead><tbody>`;
                cartItems.forEach(item => {
                    const fullProduct = allProducts.find(p => p.id === item.id) || item;
                    html += `
                        <tr>
                            <td><div class="compare-product"><img src="${item.img}" alt="${item.name}"><span><a href="product.html?id=${item.id}">${item.name}</a></span></div></td>
                            <td>${fullProduct.type || '-'}</td>
                            <td><strong>${item.price.toLocaleString('ru-RU')} ₽</strong></td>
                            <td>${fullProduct.width || '-'} × ${fullProduct.height || '-'} × ${fullProduct.depth || '-'} см</td>
                            <td>${fullProduct.volume ? fullProduct.volume + ' л' : '-'} ${fullProduct.control ? '/ ' + fullProduct.control : ''}</td>
                        </tr>`;
                });
                html += `</tbody></table></div>`;
                compareContainer.innerHTML = html;
            }
        }

        const clearCartBtn = document.getElementById('clear-cart-btn');
        if (clearCartBtn) {
            clearCartBtn.addEventListener('click', () => {
                if (confirm('Вы уверены, что хотите очистить корзину?')) {
                    setStorage('kitchen_cart', []);
                    updateBadges();
                    renderCartPage();
                    showToast('Корзина очищена');
                }
            });
        }
        setupCheckoutForm();
    }

    function setupCheckoutForm() {
        const form = document.getElementById('checkout-form');
        if (!form) return;

        const note = document.getElementById('checkout-auth-note');
        const isAuthorized = Boolean(localStorage.getItem('kitchen_token'));
        if (note) {
            note.textContent = isAuthorized
                ? 'Проверьте данные получателя. Сумма будет повторно рассчитана на сервере.'
                : 'Для оформления заказа необходимо войти или зарегистрироваться.';
        }

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const token = localStorage.getItem('kitchen_token');
            if (!token) {
                if (authModal) authModal.classList.add('active');
                return;
            }

            const nameInput = document.getElementById('customer-name');
            const phoneInput = document.getElementById('customer-phone');
            const addressInput = document.getElementById('customer-address');
            const fields = [
                {
                    input: nameInput,
                    error: document.getElementById('checkout-error-name'),
                    valid: nameInput.value.trim().length >= 2,
                    message: 'Введите имя получателя'
                },
                {
                    input: phoneInput,
                    error: document.getElementById('checkout-error-phone'),
                    valid: phoneInput.value.replace(/\D/g, '').length >= 10,
                    message: 'Введите корректный номер телефона'
                },
                {
                    input: addressInput,
                    error: document.getElementById('checkout-error-address'),
                    valid: addressInput.value.trim().length >= 5,
                    message: 'Укажите адрес доставки'
                }
            ];

            let isValid = true;
            fields.forEach(({ input, error, valid, message }) => {
                error.textContent = valid ? '' : message;
                input.classList.toggle('invalid', !valid);
                if (!valid) isValid = false;
            });
            if (!isValid) return;

            const submitButton = document.getElementById('checkout-submit');
            const generalError = document.getElementById('checkout-error');
            generalError.textContent = '';
            submitButton.disabled = true;
            submitButton.textContent = 'Отправка...';

            try {
                const cartItems = getStorage('kitchen_cart');
                const response = await authFetch('/orders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        customer_name: nameInput.value.trim(),
                        phone: phoneInput.value.trim(),
                        address: addressInput.value.trim(),
                        items: cartItems.map(item => ({ product_id: item.id, quantity: item.qty }))
                    })
                });
                if (!response.ok) {
                    throw new Error(await getErrorMessage(response, 'Не удалось создать заказ'));
                }

                const order = await response.json();
                setStorage('kitchen_cart', []);
                updateBadges();
                if (compareSection) compareSection.style.display = 'none';
                cartContainer.innerHTML = `
                    <div class="order-success">
                        <h2>Заказ № ${order.id} оформлен</h2>
                        <p>Сумма заказа: <strong>${order.total_price.toLocaleString('ru-RU')} ₽</strong></p>
                        <p>Статус и состав заказа доступны в личном кабинете.</p>
                        <a href="account.html" class="btn btn--primary">Перейти к заказам</a>
                    </div>`;
                showToast('Заказ успешно создан');
            } catch (error) {
                generalError.textContent = error.message;
            } finally {
                submitButton.disabled = false;
                submitButton.textContent = 'Подтвердить заказ';
            }
        });
    }

    if (cartContainer) {
        cartContainer.addEventListener('click', function (e) {
            const btn = e.target.closest('button');
            if (!btn) return;
            const id = parseInt(btn.dataset.id);
            const action = btn.dataset.action;
            if (!id || !action) return;

            let cart = getStorage('kitchen_cart');
            const itemIndex = cart.findIndex(i => i.id === id);

            if (itemIndex > -1) {
                if (action === 'plus') cart[itemIndex].qty += 1;
                if (action === 'minus') {
                    cart[itemIndex].qty -= 1;
                    if (cart[itemIndex].qty <= 0) cart.splice(itemIndex, 1);
                }
                if (action === 'remove') {
                    cart.splice(itemIndex, 1);
                    showToast('Товар удален из корзины');
                }
                setStorage('kitchen_cart', cart);
                updateBadges();
                renderCartPage();
            }
        });
    }

    if (document.getElementById('cart-container')) {
        renderCartPage();
    }

    // ==========================================
    // ЛИЧНЫЙ КАБИНЕТ: ПРОФИЛЬ, ЗАКАЗЫ, ИЗБРАННОЕ
    // ==========================================
    const accountPage = document.getElementById('account-page');

    function renderAccountOrders(orders) {
        const container = document.getElementById('account-orders');
        if (!container) return;
        if (!orders.length) {
            container.innerHTML = `
                <div class="account-empty">
                    <p>У вас пока нет заказов.</p>
                    <a href="index.html" class="btn btn--primary">Выбрать технику</a>
                </div>`;
            return;
        }

        container.innerHTML = orders.map(order => {
            const date = new Date(order.created_at).toLocaleString('ru-RU', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });
            const items = order.items.map(item => `
                <li>
                    <a href="product.html?id=${item.product_id}">${escapeHtml(item.product_name)}</a>
                    <span>${item.quantity} × ${item.unit_price.toLocaleString('ru-RU')} ₽</span>
                </li>`).join('');
            return `
                <article class="order-card">
                    <header class="order-card__header">
                        <div><strong>Заказ № ${order.id}</strong><span>${date}</span></div>
                        <span class="order-status">${escapeHtml(order.status)}</span>
                    </header>
                    <ul class="order-card__items">${items}</ul>
                    <div class="order-card__delivery">
                        <span>${escapeHtml(order.customer_name)} · ${escapeHtml(order.phone)}</span>
                        <span>${escapeHtml(order.address)}</span>
                    </div>
                    <div class="order-card__total">Итого: <strong>${order.total_price.toLocaleString('ru-RU')} ₽</strong></div>
                </article>`;
        }).join('');
    }

    function renderAccountFavorites() {
        const container = document.getElementById('account-favorites');
        if (!container) return;
        const favorites = getStorage('kitchen_favs');
        if (!favorites.length) {
            container.innerHTML = `
                <div class="account-empty">
                    <p>Избранных товаров пока нет. Нажмите на сердечко в карточке товара.</p>
                    <a href="index.html" class="btn btn--outline">Перейти в каталог</a>
                </div>`;
            return;
        }

        container.innerHTML = '';
        favorites.forEach(product => {
            const card = document.createElement('article');
            card.className = 'product-card';
            card.dataset.id = product.id;
            card.innerHTML = `
                ${generateGalleryHTML(product)}
                <h3 class="product-card__title"><a href="product.html?id=${product.id}">${escapeHtml(product.name)}</a></h3>
                <div class="product-card__prices"><span class="product-card__price">${product.price.toLocaleString('ru-RU')} ₽</span></div>
                <div class="product-card__stock-row">
                    <span class="product-card__stock">${product.stock ? 'В наличии' : 'Нет в наличии'}</span>
                    <button class="btn-heart active" aria-label="Удалить из избранного">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                    </button>
                </div>
                <div class="product-card__btn-container" data-id="${product.id}"></div>`;
            container.appendChild(card);
            updateCardCartUI(card.querySelector('.product-card__btn-container'), product.id);
        });
    }

    async function initAccountPage() {
        if (!accountPage) return;
        const guestBlock = document.getElementById('account-guest');
        const contentBlock = document.getElementById('account-content');
        const errorBlock = document.getElementById('account-error');
        const logoutButton = document.getElementById('account-logout-btn');

        const showGuest = () => {
            guestBlock.hidden = false;
            contentBlock.hidden = true;
            logoutButton.hidden = true;
        };

        document.getElementById('account-login-btn')?.addEventListener('click', () => {
            if (authModal) authModal.classList.add('active');
        });
        document.getElementById('account-logout-btn')?.addEventListener('click', () => {
            localStorage.removeItem('kitchen_token');
            setStorage('kitchen_favs', []);
            updateAuthUI();
            showGuest();
            showToast('Вы вышли из аккаунта');
        });

        if (!localStorage.getItem('kitchen_token')) {
            showGuest();
            return;
        }

        guestBlock.hidden = true;
        contentBlock.hidden = false;
        logoutButton.hidden = false;
        renderAccountFavorites();

        try {
            const [profileResponse, ordersResponse] = await Promise.all([
                authFetch('/users/me'),
                authFetch('/orders/me')
            ]);
            if (!profileResponse.ok || !ordersResponse.ok) {
                if (profileResponse.status === 401 || ordersResponse.status === 401) {
                    showGuest();
                    return;
                }
                throw new Error('Не удалось загрузить данные аккаунта');
            }
            const profile = await profileResponse.json();
            const orders = await ordersResponse.json();
            document.getElementById('account-email').textContent = profile.email;
            renderAccountOrders(orders);
            errorBlock.textContent = '';
        } catch (error) {
            errorBlock.textContent = `${error.message}. Обновите страницу или попробуйте позже.`;
        }
    }

    await initAccountPage();

    // ==========================================
    // СЛАЙДЕРЫ И БАННЕР
    // ==========================================
    function initSlider(sliderId, prevBtnId, nextBtnId, scrollAmount) {
        const slider = document.getElementById(sliderId);
        const prevBtn = document.getElementById(prevBtnId);
        const nextBtn = document.getElementById(nextBtnId);
        if (!slider || !prevBtn || !nextBtn) return;
        const update = () => {
            const max = slider.scrollWidth - slider.clientWidth;
            prevBtn.disabled = slider.scrollLeft <= 5;
            nextBtn.disabled = Math.ceil(slider.scrollLeft) >= max - 5;
        };
        prevBtn.addEventListener('click', () => slider.scrollBy({ left: -scrollAmount, behavior: 'smooth' }));
        nextBtn.addEventListener('click', () => slider.scrollBy({ left: scrollAmount, behavior: 'smooth' }));
        slider.addEventListener('scroll', update);
        window.addEventListener('resize', update);
        update();
    }
    initSlider('categories-slider', 'prev-cat', 'next-cat', 400);
    initSlider('products-slider', 'prev-prod', 'next-prod', 350);

    const track = document.getElementById('banner-track');
    const prevBanner = document.getElementById('prev-banner');
    const nextBanner = document.getElementById('next-banner');
    const dots = document.querySelectorAll('.banner-dot');
    let currentIndex = 0;
    const totalSlides = dots.length;
    if (track && prevBanner && nextBanner && totalSlides > 0) {
        function updateBanner() {
            track.style.transform = `translateX(-${currentIndex * 100}%)`;
            dots.forEach((dot, index) => dot.classList.toggle('active', index === currentIndex));
        }
        nextBanner.addEventListener('click', () => { currentIndex = (currentIndex + 1) % totalSlides; updateBanner(); });
        prevBanner.addEventListener('click', () => { currentIndex = (currentIndex - 1 + totalSlides) % totalSlides; updateBanner(); });
        dots.forEach((dot, index) => dot.addEventListener('click', () => { currentIndex = index; updateBanner(); }));
        setInterval(() => { currentIndex = (currentIndex + 1) % totalSlides; updateBanner(); }, 5000);
    }

    // Дропдаун каталога
    const dropdownBtn = document.getElementById('catalog-dropdown-btn');
    const dropdownMenu = document.getElementById('catalog-dropdown-menu');
    if (dropdownBtn && dropdownMenu) {
        const container = dropdownBtn.closest('.dropdown');
        dropdownBtn.addEventListener('click', (e) => { e.preventDefault(); container.classList.toggle('open'); });
        document.addEventListener('click', (e) => { if (!container.contains(e.target)) container.classList.remove('open'); });
    }

    // API Валют
    const currencyWidget = document.getElementById('currency-widget');
    if (currencyWidget) {
        const loader = currencyWidget.querySelector('.currency-loader');
        const content = currencyWidget.querySelector('.currency-content');
        const valueDisplay = currencyWidget.querySelector('#currency-value');
        const btns = currencyWidget.querySelectorAll('.currency-btn');
        const rates = { USD: null, EUR: null };
        (async function loadCurrency() {
            try {
                const res = await fetch('https://www.cbr-xml-daily.ru/daily_json.js');
                if (!res.ok) throw new Error();
                const data = await res.json();
                rates.USD = data.Valute.USD.Value.toFixed(2);
                rates.EUR = data.Valute.EUR.Value.toFixed(2);
                loader.style.display = 'none';
                content.style.display = 'flex';
                valueDisplay.textContent = `${rates.USD} ₽`;
                btns.forEach(btn => btn.addEventListener('click', function () {
                    btns.forEach(b => b.classList.remove('active'));
                    this.classList.add('active');
                    valueDisplay.textContent = `${rates[this.dataset.currency]} ₽`;
                }));
            } catch (e) {
                loader.style.display = 'none';
                currencyWidget.classList.add('error');
                currencyWidget.innerHTML = '<strong>Ошибка:</strong> Не удалось загрузить курс валют.';
            }
        })();
    }

    // Форма контактов
    const feedbackForm = document.getElementById('feedback-form');
    if (feedbackForm) {
        feedbackForm.addEventListener('submit', function (e) {
            e.preventDefault();
            let isValid = true;
            const nameInput = document.getElementById('user-name');
            const emailInput = document.getElementById('user-email');
            const msgInput = document.getElementById('user-message');
            const errorName = document.getElementById('error-name');
            const errorEmail = document.getElementById('error-email');
            const errorMsg = document.getElementById('error-message');

            if (nameInput.value.trim().length < 2) {
                errorName.textContent = 'Введите имя (минимум 2 символа)';
                nameInput.classList.add('invalid');
                isValid = false;
            } else { errorName.textContent = ''; nameInput.classList.remove('invalid'); }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(emailInput.value.trim())) {
                errorEmail.textContent = 'Введите корректный email';
                emailInput.classList.add('invalid');
                isValid = false;
            } else { errorEmail.textContent = ''; emailInput.classList.remove('invalid'); }

            if (msgInput.value.trim().length < 10) {
                errorMsg.textContent = 'Сообщение слишком короткое (минимум 10 символов)';
                msgInput.classList.add('invalid');
                isValid = false;
            } else { errorMsg.textContent = ''; msgInput.classList.remove('invalid'); }

            if (isValid) {
                showToast('Форма успешно отправлена!');
                feedbackForm.reset();
            }
        });
    }

});
