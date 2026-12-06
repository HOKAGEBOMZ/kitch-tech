# KITCH-TECH

**Вариант 5:** магазин кухонной техники с подбором товаров по габаритам встраивания.

Проект объединяет практические работы 1–4: статические страницы и адаптивный интерфейс, JavaScript и внешний API курсов валют, FastAPI с SQLite, регистрацию, избранное, корзину, оформление заказов и личный кабинет.

## Опубликованная версия

- Сайт: <https://kitch-tech.ru>.
- Автоматическая документация API: <https://kitch-tech.ru/docs>.

## Что реализовано

- 10 разделов каталога и 33 товара с фотографиями и характеристиками.
- Поиск, сортировка и фильтры по цене, бренду, цвету, наличию и габаритам.
- Регистрация и вход по JWT; пароли хранятся только как bcrypt-хеши.
- Избранные товары и заказы привязаны к текущему пользователю на сервере.
- Оформление заказа с серверным расчётом стоимости и сохранением состава заказа.
- Личный кабинет с профилем, историей заказов и избранным.
- Настройки вынесены в `.env`; предусмотрены Docker, сохранение SQLite в томе и HTTPS через Caddy.

## Технологии

HTML5, CSS3, JavaScript, FastAPI, SQLAlchemy, SQLite, Pydantic, bcrypt, python-jose, Docker, Caddy.

## Тестовая учётная запись

Если в `.env` установлено `CREATE_TEST_USER=true`, при первом запуске создаётся пользователь:

- **Email:** `demo@kitch-tech.local`
- **Пароль:** `Demo12345!`

Можно также зарегистрировать нового пользователя через форму на сайте. Файл базы с тестовыми пользователями в репозиторий не включается.

## Локальный запуск без Docker

Нужен Python 3.12. Выполняйте команды из корня проекта.

### 1. Создайте файл настроек

Windows:

```powershell
copy .env.example .env
```

macOS / Linux:

```bash
cp .env.example .env
```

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

Активировать виртуальное окружение не требуется: команды используют его Python напрямую.

### 3. Запустите приложение

Windows (из папки `backend`):

```powershell
.\venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

macOS / Linux:

```bash
./venv/bin/python -m uvicorn main:app --reload --port 8000
```

Откройте:

- сайт: <http://127.0.0.1:8000/>;
- API товаров: <http://127.0.0.1:8000/api/products>;
- документация API: <http://127.0.0.1:8000/docs>.

Отдельный сервер для HTML больше не нужен. База `backend/kitchen_tech.db` и таблицы создаются автоматически. Для остановки нажмите `Ctrl+C`.

## Переменные окружения

| Переменная | Назначение |
|---|---|
| `SECRET_KEY` | Секрет подписи JWT. Обязательна; перед публикацией замените локальное значение. |
| `DATABASE_URL` | Адрес базы SQLAlchemy. По умолчанию используется SQLite в папке `backend`. |
| `ENVIRONMENT` | `development` или `production`. В production запрещён локальный ключ-пример. |
| `CORS_ORIGINS` | Разрешённые адреса фронтенда через запятую. При совместном запуске CORS не требуется. |
| `CREATE_TEST_USER` | Создавать ли тестового пользователя при запуске: `true` или `false`. |
| `TEST_USER_EMAIL` | Email тестового пользователя. |
| `TEST_USER_PASSWORD` | Пароль тестового пользователя; в базу попадает только его хеш. |
| `DOMAIN` | Домен для Docker Compose и Caddy, без `https://`. |

Настоящий `.env`, базы данных, `venv` и кэши исключены через `.gitignore` и `.dockerignore`.

Сгенерировать новый секретный ключ:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

## Запуск в Docker с проверкой на локальном компьютере

Нужны Docker и поддержка `docker compose`.

```bash
cp .env.example .env
docker build -t kitch-tech .
docker run --rm --name kitch-tech -p 8000:8000 --env-file .env -v kitch_data:/app/data kitch-tech
```

Windows использует `copy .env.example .env` вместо `cp`.

Откройте <http://127.0.0.1:8000/>. Данные сохраняются в Docker-томе `kitch_data`, поэтому пересоздание контейнера не удаляет пользователей и заказы.

## Публикация в интернете и HTTPS

Для реального адреса необходимы VPS с публичным IP и домен. Файлы проекта сами по себе не публикуют локальный сайт.

1. Установите Docker и Docker Compose на VPS.
2. В DNS домена создайте запись `A`, направленную на публичный IP сервера.
3. Откройте на сервере TCP-порты `80` и `443`; для HTTP/3 также UDP `443`.
4. Скопируйте проект на сервер без `.env`, `venv`, базы и кэшей.
5. Создайте настройки:

   ```bash
   cp .env.example .env
   nano .env
   ```

6. В `.env` укажите:

   ```dotenv
   DOMAIN=ваш-домен.ru
   SECRET_KEY=новый-длинный-случайный-ключ
   CREATE_TEST_USER=true
   TEST_USER_EMAIL=demo@kitch-tech.local
   TEST_USER_PASSWORD=Demo12345!
   ```

   `ENVIRONMENT=production` и адрес SQLite в `/app/data` Docker Compose задаёт автоматически.

7. Запустите приложение и Caddy:

   ```bash
   docker compose up -d --build
   docker compose ps
   ```

8. Проверьте `https://ваш-домен.ru`. Caddy автоматически получает и продлевает бесплатный сертификат. Перенаправление HTTP → HTTPS также выполняется автоматически.

Перед сдачей замените здесь адрес-пример на фактический:

**Публичный адрес проекта:** `https://shop.example.com` — пример, требует замены после публикации.

Полезные команды:

```bash
docker compose logs -f app       # журнал backend
docker compose logs -f web       # выдача сертификата и HTTPS
docker compose down              # остановка без удаления базы
docker compose up -d --build     # обновление после изменения кода
```

Не выполняйте `docker compose down -v`, если нужно сохранить базу: флаг `-v` удаляет тома.

## Структура базы данных

- `users`: `id`, `email`, `hashed_password`, `is_active`.
- `products`: `id`, название, цена и старая цена, бренд, тип, цвет, наличие, изображение, описание, бейдж, ширина, высота и глубина.
- `orders`: `id`, `user_id`, сумма, статус, получатель, телефон, адрес и дата создания.
- `order_items`: `id`, `order_id`, `product_id`, название на момент заказа, цена за единицу и количество.
- `favorites`: `id`, `user_id`, `product_id`, дата добавления; пара пользователь–товар уникальна.

Связи: пользователь имеет много заказов и избранных товаров; заказ содержит много позиций; каждая позиция ссылается на товар. Все запросы выполняются через SQLAlchemy без ручной склейки SQL-строк.

## Основные API-маршруты

| Метод и адрес | Действие | Авторизация |
|---|---|---|
| `GET /api/products` | Список товаров | Не требуется |
| `GET /api/products/{id}` | Один товар | Не требуется |
| `POST /api/register` | Регистрация | Не требуется |
| `POST /api/login` | Получение JWT | Не требуется |
| `GET /api/users/me` | Текущий профиль | Требуется |
| `GET /api/favorites` | Список избранного | Требуется |
| `POST /api/favorites/{id}` | Добавить в избранное | Требуется |
| `DELETE /api/favorites/{id}` | Удалить из избранного | Требуется |
| `POST /api/orders` | Создать заказ | Требуется |
| `GET /api/orders/me` | Свои заказы | Требуется |
| `GET /api/health` | Проверка контейнера | Не требуется |
