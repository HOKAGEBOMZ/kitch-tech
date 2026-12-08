# KITCH-TECH

**Вариант 5:** интернет-магазин кухонной техники с подбором товаров по габаритам ниши.

Репозиторий: <https://github.com/HOKAGEBOMZ/kitch-tech>

Проект сохраняет исходную архитектуру: многостраничный **HTML5/CSS3/JavaScript**, сервер **FastAPI**, ORM **SQLAlchemy** и база **SQLite**. React и другие frontend-фреймворки не используются.

## Возможности

- 10 разделов каталога, 33 демонстрационных товара, реальные локальные изображения.
- Серверные фильтры по категории, цене, бренду, цвету, наличию и габаритам ниши.
- Поиск с отдельной страницей результатов, сортировка, общее число товаров и пагинация.
- Целочисленный остаток в штуках и атомарное списание при заказе.
- Регистрация и вход по JWT, email без учёта регистра, запрет входа в отключённый аккаунт.
- Гостевое избранное и корзина объединяются с аккаунтом при входе.
- Серверные избранное и корзина; корзина синхронизируется между браузерами.
- Оформление заказа с ценами из БД, объединением повторных позиций и проверкой количества 1–99.
- Личный кабинет: свои заказы, изменение их статуса, избранное и смена пароля.
- После смены пароля прежние JWT отклоняются благодаря `token_version`.
- Контактные заявки сохраняются в БД; интерфейс показывает ответ сервера.
- Время заказа хранится в UTC и отображается в зоне `Europe/Moscow`.
- Адаптивный каталог, мобильное меню разделов, список/плитка и галереи товаров.

### Правило скидки

Первая единица каждого товара считается по полной цене, **каждая следующая единица того же товара — со скидкой 30%**. Скидка не переносится между разными товарами. Округление выполняется для каждой позиции отдельно. Одинаковая функция расчёта используется в корзине и заказе.

## Структура проекта

```text
kitch-tech/
├── backend/
│   ├── auth.py
│   ├── config.py
│   ├── database.py
│   ├── main.py
│   ├── models.py
│   ├── schemas.py
│   ├── seed_data.py
│   └── requirements.txt
├── css/
│   └── style.css
├── js/
│   ├── script.js
│   └── algorithms.js
├── img/
├── index.html
├── search.html
├── product.html
├── cart.html
├── account.html
├── contacts.html
├── остальные HTML-страницы категорий
├── Dockerfile
├── compose.yaml
├── Caddyfile
├── .env.example
├── .gitignore
├── .dockerignore
└── REVIEW_ANSWERS.md
```

HTML находится в корне, стили — в `css/`, скрипты — в `js/`, сервер — в `backend/`. Именно эту структуру ожидают команды запуска и Dockerfile.

## Локальный запуск без Docker

Нужен Python 3.12. Команды выполняются из корня проекта.

### 1. Создайте локальные настройки

Windows PowerShell:

```powershell
copy .env.example .env
```

macOS / Linux:

```bash
cp .env.example .env
```

`.env` содержит локальные настройки и не отправляется в GitHub.

### 2. Установите зависимости

Windows:

```powershell
cd backend
py -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

macOS / Linux:

```bash
cd backend
python3 -m venv venv
./venv/bin/python -m pip install -r requirements.txt
```

Активировать виртуальное окружение не обязательно: ниже используется его Python напрямую.

### 3. Запустите FastAPI

Windows, из папки `backend`:

```powershell
.\venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

macOS / Linux:

```bash
./venv/bin/python -m uvicorn main:app --reload --port 8000
```

Откройте:

- сайт: <http://127.0.0.1:8000/>;
- каталог API: <http://127.0.0.1:8000/api/products>;
- Swagger: <http://127.0.0.1:8000/docs>.

Отдельный HTTP-сервер для HTML не нужен: FastAPI раздаёт страницы, `css`, `js` и `img`. Таблицы и демонстрационный каталог создаются автоматически в пустой базе `backend/kitchen_tech.db`. Для остановки нажмите `Ctrl+C`.

## Учётные записи

Тестовый аккаунт по умолчанию **отключён**: `CREATE_TEST_USER=false`. Пароль тестового аккаунта в README не публикуется.

Для проверки зарегистрируйте собственного пользователя через форму на сайте. Если для локальных автоматических тестов нужен заранее созданный аккаунт, задайте `TEST_USER_EMAIL` и `TEST_USER_PASSWORD` только в своём `.env` и включите `CREATE_TEST_USER`. На публичном стенде оставьте `CREATE_TEST_USER=false`.

Подтверждение email намеренно не используется. Регистрация создаёт учётную запись, а вход отдельно проверяет пароль и выдаёт JWT.

## Переменные окружения

| Переменная | Назначение |
|---|---|
| `SECRET_KEY` | Обязательный секрет подписи JWT; перед публикацией замените локальное значение. |
| `DATABASE_URL` | Адрес базы SQLAlchemy. Локально по умолчанию SQLite в `backend/`. |
| `ENVIRONMENT` | `development` или `production`; production не принимает ключ-пример. |
| `CORS_ORIGINS` | Разрешённые внешние адреса frontend через запятую. |
| `CREATE_TEST_USER` | Создание тестового пользователя; на стенде `false`. |
| `TEST_USER_EMAIL` | Email необязательного локального тестового пользователя. |
| `TEST_USER_PASSWORD` | Его пароль только в локальном `.env`; в БД сохраняется bcrypt-хеш. |
| `DOMAIN` | Домен для Compose/Caddy без `https://`. |

Сгенерировать новый секретный ключ:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

## Docker: локальная проверка

Из корня проекта:

```bash
cp .env.example .env
docker build -t kitch-tech .
docker run --rm --name kitch-tech -p 8000:8000 \
  --env-file .env \
  -e DATABASE_URL=sqlite:////app/data/kitchen_tech.db \
  -v kitch_data:/app/data \
  kitch-tech
```

В Windows замените `cp` на `copy .env.example .env`. Явный `DATABASE_URL` в команде `docker run` нужен, чтобы база попала в Docker-том, а не в рабочую папку контейнера.

Проверка: <http://127.0.0.1:8000/api/health> должен вернуть `{"status":"ok"}`.

## VPS, домен и HTTPS

1. Направьте `A`-запись домена на публичный IP VPS и откройте TCP `80`, `443` (для HTTP/3 также UDP `443`).
2. Скопируйте проект на сервер без `.env`, базы, `venv` и кэшей.
3. Создайте `.env`, укажите реальный `DOMAIN`, новый случайный `SECRET_KEY` и `CREATE_TEST_USER=false`.
4. Запустите:

   ```bash
   docker compose up -d --build
   docker compose ps
   ```

Compose сам задаёт production-режим и SQLite в `/app/data`. Caddy получает и продлевает HTTPS-сертификат. Обновление стенда выполняется повторной командой `docker compose up -d --build` после копирования нового кода.

Полезные команды:

```bash
docker compose logs -f app
docker compose logs -f web
docker compose down
```

Не используйте `docker compose down -v`, если нужно сохранить базу: `-v` удаляет тома.

## База данных и миграции

- `users`: email, bcrypt-хеш, активность, `token_version`.
- `products`: цена, старая цена, бренд, категория, цвет, `stock`, изображение, описание и габариты.
- `orders`: владелец, сумма, статус, получатель, телефон, адрес, UTC-время.
- `order_items`: снимок названия и цены, количество, `line_total`.
- `favorites`: уникальная пара пользователь–товар.
- `cart_items`: серверная позиция корзины; пара пользователь–товар уникальна.
- `contact_messages`: имя, email, текст и время заявки.

При старте `create_all` создаёт отсутствующие таблицы. Небольшая миграция добавляет `users.token_version` и `order_items.line_total` в существующую базу без удаления пользовательских данных. База не включается в репозиторий и архив.

## Основные API-маршруты

| Метод и адрес | Действие | JWT |
|---|---|---|
| `GET /api/products` | Фильтры, поиск, сортировка, `total/pages`, пагинация | Нет |
| `GET /api/products/{id}` | Один товар | Нет |
| `POST /api/register` | Регистрация | Нет |
| `POST /api/login` | Вход и получение JWT | Нет |
| `GET /api/users/me` | Профиль | Да |
| `POST /api/users/me/password` | Смена пароля и отзыв прежних токенов | Да |
| `GET/POST/DELETE /api/favorites...` | Избранное | Да |
| `GET /api/cart` | Серверная корзина с актуальными ценами | Да |
| `POST /api/cart/items` | Добавить/увеличить позицию | Да |
| `PATCH/DELETE /api/cart/items/{id}` | Изменить/удалить позицию | Да |
| `POST /api/cart/merge` | Объединить гостевую корзину | Да |
| `DELETE /api/cart` | Очистить корзину | Да |
| `POST /api/orders` | Заказ из серверной корзины или переданных позиций | Да |
| `GET /api/orders/me` | Только свои заказы | Да |
| `GET /api/orders/{id}` | Свой заказ; чужой возвращает 404 | Да |
| `PATCH /api/orders/{id}/status` | Изменить статус своего заказа | Да |
| `POST /api/contacts` | Сохранить контактную заявку | Нет |
| `GET /api/health` | Проверка приложения и БД | Нет |

Параметры `GET /api/products`: `category`, `min_price`, `max_price`, повторяющиеся `brand` и `color`, `in_stock`, `max_width`, `max_height`, `max_depth`, `search`, `sort`, `page`, `limit` (1–100). Для ниши обязательны все три размера; ноль допустим.

## Безопасность и данные

Пароли хранятся только в виде bcrypt-хешей. Запросы выполняются через параметризованные выражения SQLAlchemy. Владение заказом, активность пользователя, количество, остатки, телефон и итоговая сумма проверяются на сервере. Данные товаров экранируются перед вставкой в HTML.

`.env`, SQLite-базы, `venv`, IDE-настройки и кэши исключены через `.gitignore` и `.dockerignore`.

Ключи доступа, пароли и строки подключения к базе в отчет не включаются

Ответы на вопросы ревью и алгоритмические задачи: [REVIEW_ANSWERS.md](REVIEW_ANSWERS.md). Функции `filterByNiche` и `quoteOrder`: [js/algorithms.js](js/algorithms.js).
