from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from jose import JWTError, jwt
from typing import List
from pathlib import Path

import models, schemas, auth
from config import (
    CORS_ORIGINS,
    CREATE_TEST_USER,
    PROJECT_ROOT,
    TEST_USER_EMAIL,
    TEST_USER_PASSWORD,
)
from database import SessionLocal, engine

# Создаем таблицы в базе данных при запуске
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="KITCH-TECH API")

# Разрешаем запросы с фронтенда (CORS)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Зависимость для получения сессии базы данных
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/login")


def serialize_product(product: models.Product) -> dict:
    """Передаёт на клиент все характеристики и существующие фотографии товара."""
    data = {
        "id": product.id,
        "name": product.name,
        "price": product.price,
        "old_price": product.old_price,
        "brand": product.brand,
        "type": product.type,
        "color": product.color,
        "stock": product.stock,
        "img": product.img,
        "desc": product.desc,
        "badge": product.badge,
        "width": product.width,
        "height": product.height,
        "depth": product.depth,
    }

    image_path = Path(product.img)
    gallery = []
    for number in (1, 2, 3):
        candidate = image_path.with_name(f"{image_path.stem.rsplit('-', 1)[0]}-{number}{image_path.suffix}")
        if (PROJECT_ROOT / candidate).is_file():
            gallery.append(candidate.as_posix())
    data["gallery"] = gallery or [product.img]
    return data


def get_current_user(
    token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> models.User:
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Войдите в аккаунт повторно",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, auth.SECRET_KEY, algorithms=[auth.ALGORITHM])
        email = payload.get("sub")
        if not email:
            raise credentials_error
    except JWTError:
        raise credentials_error

    user = db.query(models.User).filter(models.User.email == email).first()
    if not user or not user.is_active:
        raise credentials_error
    return user

# --- Заполнение базы тестовыми данными ---
@app.on_event("startup")
def seed_db():
    db = SessionLocal()
    if db.query(models.Product).count() == 0:
        demo_products = [
            # Духовые шкафы
            models.Product(name="Встраиваемый духовой шкаф Midea MO713103GB", price=31578, old_price=57000, brand="Midea", type="Духовые шкафы", width=59.5, height=59.5, depth=56, stock=True, color="Черный", img="img/Midea_MO713103GB-1.jpg", badge="-4%", desc="Идеальное решение для современной кухни."),
            models.Product(name="Электрический духовой шкаф Weissgauff EOV 312 SW", price=23926, old_price=30126, brand="Weissgauff", type="Духовые шкафы", width=60, height=60, depth=60, stock=True, color="Белый", img="img/Weissgauff_EOV_312_SW-1.jpg", badge="-20%", desc="9 режимов приготовления."),
            models.Product(name="Электрический встраиваемый духовой шкаф Homsair OEM606BK", price=35670, brand="HOMSair", type="Духовые шкафы", width=56, height=60, depth=55, stock=False, color="Черный", img="img/Homsair_OEM606BK-1.jpg", desc="Вместительный шкаф с сенсорным управлением."),
            models.Product(name="Духовой шкаф Bosch Serie 4 HBF113BA1R", price=48990, brand="Bosch", type="Духовые шкафы", width=59.4, height=59.5, depth=54.8, stock=True, color="Серебристый", img="img/Bosch_HBF113BA1R-1.jpg", desc="Надежный шкаф с 3D-конвекцией."),
            models.Product(name="Духовой шкаф Siemens iQ500 HB578GBS0R", price=65000, old_price=72000, brand="Siemens", type="Духовые шкафы", width=59.5, height=59.5, depth=55, stock=True, color="Черный", img="img/Siemens_HB578GBS0R-1.jpg", badge="-10%", desc="Премиальный шкаф с функцией пиролиза."),
            # Холодильники
            models.Product(name="Холодильник двухкамерный Indesit ITR 4180 W", price=23890, old_price=33890, brand="Indesit", type="Холодильники", width=60, height=185, depth=64, stock=True, color="Белый", img="img/Indesit_ITR_4180_W-1.jpg", badge="-30%", desc="Классический двухкамерный холодильник."),
            models.Product(name="Холодильник Liebherr CNel 4313", price=75900, brand="Liebherr", type="Холодильники", width=60, height=186, depth=65.7, stock=True, color="Серебристый", img="img/Liebherr_CNel_4313-1.jpg", desc="Холодильник с системой NoFrost."),
            models.Product(name="Холодильник Samsung RB30A30N0SA", price=32990, old_price=45000, brand="Samsung", type="Холодильники", width=59.5, height=170, depth=64.5, stock=True, color="Серебристый", img="img/Samsung_RB30A30N0SA-1.jpg", badge="-15%", desc="Энергоэффективный холодильник."),
            models.Product(name="Холодильник Indesit ITR 4180 S", price=25900, brand="Indesit", type="Холодильники", width=60, height=185, depth=64, stock=False, color="Серебристый", img="img/Indesit_ITR_4180_S-1.jpg", desc="Двухкамерный холодильник."),
            # Варочные панели
            models.Product(name="Газовая варочная панель Midea MG643TGB", price=29990, old_price=33000, brand="Midea", type="Варочные панели", width=60, height=8, depth=51, stock=True, color="Черный", img="img/Midea_MG643TGB-1.jpg", badge="-10%", desc="Газовая панель с чугунными решетками."),
            models.Product(name="Электрическая варочная панель Krona Sana 60 BL", price=15990, brand="Krona", type="Варочные панели", width=60, height=6, depth=52, stock=True, color="Черный", img="img/Krona_Sana_60_BL-1.jpg", desc="Стеклокерамическая панель."),
            models.Product(name="Индукционная варочная панель Bosch PUE611BB1E", price=45900, old_price=52000, brand="Bosch", type="Варочные панели", width=59.2, height=5.1, depth=52.2, stock=True, color="Черный", img="img/Bosch_PUE611BB1E-1.jpg", badge="-12%", desc="Индукционная панель с PowerBoost."),
            # Посудомоечные машины
            models.Product(name="Посудомоечная машина HOMSair DW47M", price=19990, old_price=26000, brand="HOMSair", type="Посудомоечные машины", width=60, height=85, depth=60, stock=True, color="Серебристый", img="img/HOMSair_DW47M-1.jpg", badge="-15%", desc="Вместительная посудомойка на 12 комплектов."),
            models.Product(name="Посудомоечная машина Samsung DW60A5050BB", price=42990, brand="Samsung", type="Посудомоечные машины", width=59.8, height=81.5, depth=55.5, stock=True, color="Черный", img="img/Samsung_DW60A5050BB-1.jpg", desc="Посудомоечная машина с лучшей сушкой."),
            models.Product(name="Посудомоечная машина Bosch SMS25AW01R", price=36900, old_price=40000, brand="Bosch", type="Посудомоечные машины", width=60, height=84.5, depth=60, stock=True, color="Белый", img="img/Bosch_SMS25AW01R-1.jpg", badge="-8%", desc="Серия Bosch Serie 2."),
            # Вытяжки
            models.Product(name="Встраиваемая вытяжка Midea MH60I301B", price=7200, brand="Midea", type="Вытяжки", width=52, height=21, depth=30, stock=True, color="Черный", img="img/Midea_MH60I301B-1.jpg", desc="Современное устройство для очистки воздуха."),
            models.Product(name="Вытяжка купольная Elica ADELE IX/A/60", price=35000, brand="Elica", type="Вытяжки", width=60, height=115, depth=50, stock=True, color="Серебристый", img="img/Elica_ADELE_IXA60-1.jpg", desc="Купольная вытяжка из нержавеющей стали."),
            models.Product(name="Вытяжка наклонная Krona LIVA 600 white s", price=18500, old_price=22000, brand="Krona", type="Вытяжки", width=60, height=45, depth=45, stock=True, color="Белый", img="img/Krona_LIVA_600_white_s-1.jpg", badge="-16%", desc="Наклонная вытяжка."),
            # Микроволновки
            models.Product(name="Микроволновая печь Krona Quantum 44 BL/IX", price=8126, old_price=10126, brand="Krona", type="Микроволновые печи", width=59.5, height=38.8, depth=39, stock=True, color="Серебристый", img="img/Krona_Quantum_44-1.jpg", badge="-20%", desc="Стильная микроволновая печь QUANTUM."),
            models.Product(name="Микроволновая печь LG MH2044DB", price=7500, brand="LG", type="Микроволновые печи", width=45.5, height=32, depth=25.2, stock=True, color="Черный", img="img/LG_MH2044DB-1.jpg", desc="Компактная печь с грилем."),
            models.Product(name="Микроволновая печь Samsung ME83KRW-1/BW", price=6200, old_price=7000, brand="Samsung", type="Микроволновые печи", width=48.9, height=27.5, depth=35.6, stock=True, color="Белый", img="img/Samsung_ME83KRW-1-1.jpg", badge="-10%", desc="С биокерамическим покрытием."),
            # Тостеры
            models.Product(name="Тостер Philips HD2581/00", price=3500, brand="Philips", type="Тостеры", width=27.5, height=18.8, depth=15.6, stock=True, color="Белый", img="img/Philips_HD2581_00-1.jpg", desc="Мощность 830 Вт."),
            models.Product(name="Тостер Zigmund & Shtain ZTS-8605", price=5500, brand="Zigmund", type="Тостеры", width=30, height=20, depth=18, stock=True, color="Черный", img="img/Zigmund_ZTS-8605-1.jpg", desc="С функцией разморозки и подогрева."),
            models.Product(name="Тостер Bosch TAT3A014", price=4200, brand="Bosch", type="Тостеры", width=31, height=19, depth=16, stock=True, color="Красный", img="img/Bosch_TAT3A014-1.jpg", desc="Компактный тостер в красном корпусе."),
            # Чайники
            models.Product(name="Электрический чайник Maunfeld Mgk-616dbk", price=3500, brand="Maunfeld", type="Электрические чайники", width=19.2, height=22.5, depth=26.8, stock=True, color="Черный", img="img/Maunfeld_Mgk-616dbk-1.jpg", desc="Из нержавеющей стали, 1.7 литра."),
            models.Product(name="Чайник Krona Digitaler Glas Licht KRWK05", price=2500, brand="Krona", type="Электрические чайники", width=23.9, height=22.2, depth=15.8, stock=True, color="Черный", img="img/Krona_KRWK05-1.jpg", desc="Стеклянный чайник с подсветкой."),
            models.Product(name="Чайник Polaris PWK 1725CGLD", price=3100, brand="Polaris", type="Электрические чайники", width=22, height=25, depth=18, stock=True, color="Серебристый", img="img/Polaris_PWK_1725CGLD-1.jpg", desc="С Wi-Fi управлением."),
            # Кофемашины
            models.Product(name="Кофемашина Polaris PACM 2055AC", price=45000, brand="Polaris", type="Кофемашины", width=24, height=44, depth=34, stock=True, color="Серебристый", img="img/Polaris_PACM_2055AC-1.jpg", desc="Давление 20 бар."),
            models.Product(name="Кофеварка Redmond RCM-1510", price=32000, brand="Redmond", type="Кофемашины", width=26.2, height=33, depth=18.6, stock=True, color="Черный", img="img/Redmond_RCM-1510-1.jpg", desc="Капельная кофеварка с таймером."),
            models.Product(name="Кофемашина Siemens TI303203RW", price=68000, brand="Siemens", type="Кофемашины", width=24.7, height=37.8, depth=42, stock=True, color="Черный", img="img/Siemens_TI303203RW-1.jpg", desc="Керамическая кофемолка, 15 бар."),
            # Блендеры
            models.Product(name="Погружной блендер Red Solution RHB-2987", price=3500, brand="Red", type="Блендеры", width=15, height=25, depth=26, stock=True, color="Черный", img="img/Red_Solution_RHB-2987-1.jpg", desc="С мощным мотором и набором насадок."),
            models.Product(name="Блендер погружной Polaris PHB 0715A", price=4200, brand="Polaris", type="Блендеры", width=15, height=40, depth=15, stock=True, color="Белый", img="img/Polaris_PHB_0715A-1.jpg", desc="С металлическим валом."),
            models.Product(name="Блендер Bosch MSM2610B", price=3800, brand="Bosch", type="Блендеры", width=15, height=38, depth=15, stock=True, color="Белый", img="img/Bosch_MSM2610B-1.jpg", desc="600 Вт, с мерным стаканом."),
        ]
        db.add_all(demo_products)
        db.commit()

    if CREATE_TEST_USER:
        test_user = db.query(models.User).filter(models.User.email == TEST_USER_EMAIL).first()
        if not test_user:
            db.add(models.User(
                email=TEST_USER_EMAIL,
                hashed_password=auth.get_password_hash(TEST_USER_PASSWORD),
            ))
            db.commit()
    db.close()

# ==========================================
# ЭНДПОИНТЫ (ОБРАБОТЧИКИ)
# ==========================================

# 1. Получить список всех товаров
@app.get("/api/products", response_model=List[schemas.ProductResponse])
def get_products(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    products = db.query(models.Product).offset(skip).limit(limit).all()
    return [serialize_product(product) for product in products]

# 2. Получить один товар по ID
@app.get("/api/products/{product_id}", response_model=schemas.ProductResponse)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Товар не найден")
    return serialize_product(product)

# 3. Регистрация
@app.post("/api/register", response_model=schemas.UserResponse)
def register_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
    db_user = db.query(models.User).filter(models.User.email == user.email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email уже зарегистрирован")
    
    hashed_pwd = auth.get_password_hash(user.password)
    new_user = models.User(email=user.email, hashed_password=hashed_pwd)
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

# 4. Вход (получение токена)
@app.post("/api/login", response_model=schemas.Token)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == form_data.username).first()
    if not user or not auth.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    
    access_token = auth.create_access_token(data={"sub": user.email})
    return {"access_token": access_token, "token_type": "bearer"}

# 5. Данные текущего пользователя
@app.get("/api/users/me", response_model=schemas.UserResponse)
def get_profile(user: models.User = Depends(get_current_user)):
    return user


# 6. Создание заказа с серверным расчётом стоимости
@app.post("/api/orders", response_model=schemas.OrderResponse)
def create_order(
    order: schemas.OrderCreate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product_ids = [item.product_id for item in order.items]
    products = db.query(models.Product).filter(models.Product.id.in_(product_ids)).all()
    products_by_id = {product.id: product for product in products}

    total_price = 0.0
    for item in order.items:
        product = products_by_id.get(item.product_id)
        if not product:
            raise HTTPException(status_code=404, detail=f"Товар {item.product_id} не найден")
        if not product.stock:
            raise HTTPException(status_code=400, detail=f"Товар «{product.name}» отсутствует в наличии")
        total_price += product.price * item.quantity

    new_order = models.Order(
        user_id=user.id,
        total_price=total_price,
        customer_name=order.customer_name.strip(),
        phone=order.phone.strip(),
        address=order.address.strip(),
    )
    db.add(new_order)
    db.flush()

    for item in order.items:
        product = products_by_id[item.product_id]
        db.add(models.OrderItem(
            order_id=new_order.id,
            product_id=product.id,
            product_name=product.name,
            unit_price=product.price,
            quantity=item.quantity,
        ))

    db.commit()
    db.refresh(new_order)
    return new_order


# 7. Заказы текущего пользователя
@app.get("/api/orders/me", response_model=List[schemas.OrderResponse])
def get_my_orders(
    user: models.User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return (
        db.query(models.Order)
        .filter(models.Order.user_id == user.id)
        .order_by(models.Order.created_at.desc())
        .all()
    )


# 8. Избранные товары текущего пользователя
@app.get("/api/favorites", response_model=List[schemas.ProductResponse])
def get_favorites(
    user: models.User = Depends(get_current_user), db: Session = Depends(get_db)
):
    favorites = (
        db.query(models.Favorite)
        .filter(models.Favorite.user_id == user.id)
        .order_by(models.Favorite.created_at.desc())
        .all()
    )
    return [serialize_product(favorite.product) for favorite in favorites]


@app.post("/api/favorites/{product_id}")
def add_favorite(
    product_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Товар не найден")

    favorite = (
        db.query(models.Favorite)
        .filter(
            models.Favorite.user_id == user.id,
            models.Favorite.product_id == product_id,
        )
        .first()
    )
    if not favorite:
        db.add(models.Favorite(user_id=user.id, product_id=product_id))
        db.commit()
    return {"message": "Товар добавлен в избранное"}


@app.delete("/api/favorites/{product_id}")
def remove_favorite(
    product_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    favorite = (
        db.query(models.Favorite)
        .filter(
            models.Favorite.user_id == user.id,
            models.Favorite.product_id == product_id,
        )
        .first()
    )
    if favorite:
        db.delete(favorite)
        db.commit()
    return {"message": "Товар удалён из избранного"}


@app.get("/api/health", include_in_schema=False)
def health_check():
    return {"status": "ok"}


# В production FastAPI раздаёт и API, и статические файлы из одного контейнера.
# Папки backend, файлы .env и Dockerfile наружу не открываются.
for directory in ("css", "js", "img"):
    app.mount(
        f"/{directory}",
        StaticFiles(directory=PROJECT_ROOT / directory),
        name=directory,
    )


@app.get("/", include_in_schema=False)
def serve_index():
    return FileResponse(PROJECT_ROOT / "index.html")


@app.get("/{page_name}", include_in_schema=False)
def serve_html_page(page_name: str):
    page_path = PROJECT_ROOT / page_name
    if Path(page_name).name != page_name or page_path.suffix != ".html" or not page_path.is_file():
        raise HTTPException(status_code=404, detail="Страница не найдена")
    return FileResponse(page_path)