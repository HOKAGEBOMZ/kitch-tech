import math
from pathlib import Path
from typing import List, Optional

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.staticfiles import StaticFiles
from jose import JWTError, jwt
from sqlalchemy import and_, func, inspect, or_, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

import auth
import models
import schemas
from config import (
    CORS_ORIGINS,
    CREATE_TEST_USER,
    PROJECT_ROOT,
    TEST_USER_EMAIL,
    TEST_USER_PASSWORD,
)
from database import SessionLocal, engine
from seed_data import DEMO_PRODUCTS


ORDER_STATUSES = ("В обработке", "Подтверждён", "Собирается", "В пути", "Доставлен", "Отменён")


def migrate_database():
    """Небольшие необратимые изменения схемы без удаления пользовательских данных."""
    models.Base.metadata.create_all(bind=engine)
    inspector = inspect(engine)
    additions = {
        "users": {"token_version": "INTEGER NOT NULL DEFAULT 0"},
        "order_items": {"line_total": "FLOAT NOT NULL DEFAULT 0"},
    }
    with engine.begin() as connection:
        for table, columns in additions.items():
            existing = {column["name"] for column in inspector.get_columns(table)}
            for name, definition in columns.items():
                if name not in existing:
                    connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {definition}"))
        connection.execute(text(
            "UPDATE order_items SET line_total = unit_price * quantity WHERE line_total = 0"
        ))


migrate_database()
app = FastAPI(title="KITCH-TECH API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/login")


def normalize_email(value: str) -> str:
    return value.strip().lower()


def round_money(value: float) -> int:
    """Тот же результат для положительных чисел, что и Math.round в JavaScript."""
    return int(math.floor(value + 0.5))


def discounted_line_total(price: float, quantity: int) -> int:
    return round_money(price + max(0, quantity - 1) * price * 0.7)


def resolve_image_path(raw_path: str) -> str:
    """Возвращает относительный URL существующего изображения."""
    candidate = Path(raw_path or "")
    if candidate.is_absolute() or ".." in candidate.parts:
        return ""
    if (PROJECT_ROOT / candidate).is_file():
        return candidate.as_posix()
    in_images = PROJECT_ROOT / "img" / candidate.name
    if in_images.is_file():
        return f"img/{candidate.name}"
    return ""


def serialize_product(product: models.Product) -> dict:
    image_path = resolve_image_path(product.img)
    path = Path(image_path)
    gallery = []
    if image_path:
        for number in (1, 2, 3):
            candidate = path.with_name(
                f"{path.stem.rsplit('-', 1)[0]}-{number}{path.suffix}"
            )
            if (PROJECT_ROOT / candidate).is_file():
                gallery.append(candidate.as_posix())
    if not gallery and image_path:
        gallery = [image_path]

    old_price = product.old_price or 0
    badge = ""
    if old_price > product.price >= 0:
        discount = int(math.floor((old_price - product.price) / old_price * 100 + 0.5))
        badge = f"-{discount}%"

    return {
        "id": product.id,
        "name": product.name,
        "price": product.price,
        "old_price": old_price,
        "brand": product.brand,
        "type": product.type,
        "color": product.color,
        "stock": product.stock,
        "img": image_path,
        "desc": product.desc,
        "badge": badge,
        "width": product.width,
        "height": product.height,
        "depth": product.depth,
        "gallery": gallery,
    }


def get_current_user(
    token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> models.User:
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Сессия недействительна. Войдите повторно",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, auth.SECRET_KEY, algorithms=[auth.ALGORITHM])
        user_id = int(payload.get("sub", ""))
        token_version = int(payload.get("tv", -1))
    except (JWTError, TypeError, ValueError):
        raise credentials_error

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if (
        not user
        or not user.is_active
        or token_version != (user.token_version or 0)
    ):
        raise credentials_error
    return user


def seed_db():
    db = SessionLocal()
    try:
        if db.query(models.Product).count() == 0:
            db.add_all(models.Product(**data) for data in DEMO_PRODUCTS)
            db.commit()

        if CREATE_TEST_USER:
            email = normalize_email(TEST_USER_EMAIL)
            test_user = db.query(models.User).filter(
                func.lower(models.User.email) == email
            ).first()
            if not test_user:
                db.add(models.User(
                    email=email,
                    hashed_password=auth.get_password_hash(TEST_USER_PASSWORD),
                ))
                db.commit()
    finally:
        db.close()


@app.on_event("startup")
def startup():
    seed_db()


@app.get("/api/products", response_model=schemas.ProductListResponse)
def get_products(
    category: Optional[str] = None,
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    brand: Optional[List[str]] = Query(default=None),
    color: Optional[List[str]] = Query(default=None),
    in_stock: Optional[bool] = None,
    max_width: Optional[float] = Query(default=None, ge=0),
    max_height: Optional[float] = Query(default=None, ge=0),
    max_depth: Optional[float] = Query(default=None, ge=0),
    search: Optional[str] = Query(default=None, max_length=200),
    sort: str = "popular",
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=24, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(models.Product)
    if category:
        query = query.filter(models.Product.type == category.strip())
    if min_price is not None:
        query = query.filter(models.Product.price >= min_price)
    if max_price is not None:
        query = query.filter(models.Product.price <= max_price)
    if brand:
        query = query.filter(models.Product.brand.in_(brand))
    if color:
        query = query.filter(models.Product.color.in_(color))
    if in_stock is True:
        query = query.filter(models.Product.stock > 0)
    elif in_stock is False:
        query = query.filter(models.Product.stock <= 0)

    niche = (max_width, max_height, max_depth)
    if any(value is not None for value in niche):
        if any(value is None for value in niche):
            raise HTTPException(status_code=422, detail="Укажите ширину, высоту и глубину ниши")
        query = query.filter(
            models.Product.width.is_not(None),
            models.Product.height.is_not(None),
            models.Product.depth.is_not(None),
            models.Product.width <= max_width,
            models.Product.height <= max_height,
            models.Product.depth <= max_depth,
        )

    if search and search.strip():
        pattern = f"%{search.strip().lower()}%"
        query = query.filter(or_(
            func.lower(models.Product.name).like(pattern),
            func.lower(models.Product.brand).like(pattern),
            func.lower(models.Product.type).like(pattern),
        ))

    total = query.count()
    if sort == "price-asc":
        query = query.order_by(models.Product.price.asc(), models.Product.id)
    elif sort == "price-desc":
        query = query.order_by(models.Product.price.desc(), models.Product.id)
    else:
        query = query.order_by(models.Product.id)

    pages = math.ceil(total / limit) if total else 0
    products = query.offset((page - 1) * limit).limit(limit).all()
    return {
        "items": [serialize_product(product) for product in products],
        "total": total,
        "page": page,
        "pages": pages,
        "limit": limit,
    }


@app.get("/api/products/{product_id}", response_model=schemas.ProductResponse)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Товар не найден")
    return serialize_product(product)


@app.post("/api/register", response_model=schemas.UserResponse, status_code=201)
def register_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
    email = normalize_email(str(user.email))
    existing = db.query(models.User).filter(func.lower(models.User.email) == email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email уже зарегистрирован")
    new_user = models.User(
        email=email,
        hashed_password=auth.get_password_hash(user.password),
    )
    db.add(new_user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Email уже зарегистрирован")
    db.refresh(new_user)
    return new_user


@app.post("/api/login", response_model=schemas.Token)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    email = normalize_email(form_data.username)
    user = db.query(models.User).filter(func.lower(models.User.email) == email).first()
    if not user or not auth.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Аккаунт отключён. Обратитесь к администратору")
    access_token = auth.create_access_token({
        "sub": str(user.id),
        "tv": user.token_version or 0,
    })
    return {"access_token": access_token, "token_type": "bearer"}


@app.get("/api/users/me", response_model=schemas.UserResponse)
def get_profile(user: models.User = Depends(get_current_user)):
    return user


@app.post("/api/users/me/password")
def change_password(
    data: schemas.PasswordChange,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not auth.verify_password(data.old_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Неверный текущий пароль")
    user.hashed_password = auth.get_password_hash(data.new_password)
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    return {"message": "Пароль изменён. Войдите с новым паролем"}


def aggregate_quantities(items) -> dict[int, int]:
    quantities = {}
    order = []
    for item in items:
        product_id = item.product_id
        if product_id not in quantities:
            order.append(product_id)
            quantities[product_id] = 0
        quantities[product_id] += item.quantity
    for product_id in order:
        if not 1 <= quantities[product_id] <= 99:
            raise HTTPException(status_code=400, detail="Количество одного товара должно быть от 1 до 99")
    return {product_id: quantities[product_id] for product_id in order}


def load_products_for_quantities(db: Session, quantities: dict[int, int]) -> dict[int, models.Product]:
    products = db.query(models.Product).filter(models.Product.id.in_(quantities)).all()
    by_id = {product.id: product for product in products}
    for product_id in quantities:
        if product_id not in by_id:
            raise HTTPException(status_code=404, detail=f"Товар {product_id} не найден")
    return by_id


def decrease_stock(db: Session, product_id: int, quantity: int):
    result = db.execute(
        update(models.Product)
        .where(and_(models.Product.id == product_id, models.Product.stock >= quantity))
        .values(stock=models.Product.stock - quantity)
    )
    if result.rowcount != 1:
        raise HTTPException(status_code=409, detail="Недостаточно товара на складе. Обновите корзину")


@app.post("/api/orders", response_model=schemas.OrderResponse, status_code=201)
def create_order(
    order: schemas.OrderCreate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if order.items is None:
        cart_rows = db.query(models.CartItem).filter(models.CartItem.user_id == user.id).all()
        items = [type("CartLine", (), {"product_id": row.product_id, "quantity": row.quantity}) for row in cart_rows]
    else:
        items = order.items
    if not items:
        raise HTTPException(status_code=400, detail="Корзина пуста")

    quantities = aggregate_quantities(items)
    products = load_products_for_quantities(db, quantities)
    new_order = models.Order(
        user_id=user.id,
        total_price=0,
        customer_name=order.customer_name.strip(),
        phone=order.phone.strip(),
        address=order.address.strip(),
    )
    db.add(new_order)
    db.flush()

    total_price = 0
    for product_id, quantity in quantities.items():
        product = products[product_id]
        decrease_stock(db, product_id, quantity)
        line_total = discounted_line_total(product.price, quantity)
        total_price += line_total
        db.add(models.OrderItem(
            order_id=new_order.id,
            product_id=product.id,
            product_name=product.name,
            unit_price=product.price,
            line_total=line_total,
            quantity=quantity,
        ))
    new_order.total_price = total_price

    if order.items is None:
        db.query(models.CartItem).filter(models.CartItem.user_id == user.id).delete()
    db.commit()
    return db.query(models.Order).options(joinedload(models.Order.items)).filter(
        models.Order.id == new_order.id
    ).one()


@app.get("/api/orders/me", response_model=List[schemas.OrderResponse])
def get_my_orders(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(models.Order).options(joinedload(models.Order.items)).filter(
        models.Order.user_id == user.id
    ).order_by(models.Order.created_at.desc()).all()


def get_owned_order(order_id: int, user: models.User, db: Session) -> models.Order:
    order = db.query(models.Order).options(joinedload(models.Order.items)).filter(
        models.Order.id == order_id,
        models.Order.user_id == user.id,
    ).first()
    if not order:
        raise HTTPException(status_code=404, detail="Заказ не найден")
    return order


@app.get("/api/orders/{order_id}", response_model=schemas.OrderResponse)
def get_order(order_id: int, user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_owned_order(order_id, user, db)


@app.patch("/api/orders/{order_id}/status", response_model=schemas.OrderResponse)
def change_order_status(
    order_id: int,
    data: schemas.OrderStatusUpdate,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.status not in ORDER_STATUSES:
        raise HTTPException(status_code=400, detail="Неизвестный статус заказа")
    order = get_owned_order(order_id, user, db)
    old_status = order.status
    if old_status == data.status:
        return order

    if data.status == "Отменён" and old_status != "Отменён":
        for item in order.items:
            db.execute(update(models.Product).where(models.Product.id == item.product_id).values(
                stock=models.Product.stock + item.quantity
            ))
    elif old_status == "Отменён" and data.status != "Отменён":
        for item in order.items:
            decrease_stock(db, item.product_id, item.quantity)

    order.status = data.status
    db.commit()
    return get_owned_order(order_id, user, db)


@app.get("/api/favorites", response_model=List[schemas.ProductResponse])
def get_favorites(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    favorites = db.query(models.Favorite).options(joinedload(models.Favorite.product)).filter(
        models.Favorite.user_id == user.id
    ).order_by(models.Favorite.created_at.desc()).all()
    return [serialize_product(favorite.product) for favorite in favorites]


@app.post("/api/favorites/{product_id}")
def add_favorite(
    product_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not db.query(models.Product).filter(models.Product.id == product_id).first():
        raise HTTPException(status_code=404, detail="Товар не найден")
    favorite = db.query(models.Favorite).filter(
        models.Favorite.user_id == user.id,
        models.Favorite.product_id == product_id,
    ).first()
    if not favorite:
        db.add(models.Favorite(user_id=user.id, product_id=product_id))
        try:
            db.commit()
        except IntegrityError:
            # Другой одновременный запрос уже добавил ту же пару — это успех, а не 500.
            db.rollback()
    return {"message": "Товар добавлен в избранное"}


@app.delete("/api/favorites/{product_id}")
def remove_favorite(
    product_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(models.Favorite).filter(
        models.Favorite.user_id == user.id,
        models.Favorite.product_id == product_id,
    ).delete()
    db.commit()
    return {"message": "Товар удалён из избранного"}


def serialize_cart(db: Session, user_id: int) -> dict:
    rows = db.query(models.CartItem).options(joinedload(models.CartItem.product)).filter(
        models.CartItem.user_id == user_id
    ).order_by(models.CartItem.id).all()
    items = []
    total = 0
    count = 0
    for row in rows:
        line_total = discounted_line_total(row.product.price, row.quantity)
        total += line_total
        count += row.quantity
        items.append({
            "product": serialize_product(row.product),
            "quantity": row.quantity,
            "line_total": line_total,
        })
    return {"items": items, "total": total, "count": count}


@app.get("/api/cart", response_model=schemas.CartResponse)
def get_cart(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return serialize_cart(db, user.id)


@app.post("/api/cart/items", response_model=schemas.CartResponse)
def add_cart_item(
    data: schemas.CartAdd,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = db.query(models.Product).filter(models.Product.id == data.product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Товар не найден")
    row = db.query(models.CartItem).filter(
        models.CartItem.user_id == user.id,
        models.CartItem.product_id == data.product_id,
    ).first()
    new_quantity = data.quantity + (row.quantity if row else 0)
    if new_quantity > 99:
        raise HTTPException(status_code=400, detail="Максимальное количество одного товара — 99")
    if new_quantity > product.stock:
        raise HTTPException(status_code=409, detail=f"На складе доступно: {product.stock} шт.")
    if row:
        row.quantity = new_quantity
    else:
        db.add(models.CartItem(user_id=user.id, product_id=data.product_id, quantity=data.quantity))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Корзина изменилась. Повторите действие")
    return serialize_cart(db, user.id)


@app.patch("/api/cart/items/{product_id}", response_model=schemas.CartResponse)
def set_cart_quantity(
    product_id: int,
    data: schemas.CartQuantity,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.query(models.CartItem).filter(
        models.CartItem.user_id == user.id,
        models.CartItem.product_id == product_id,
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Товара нет в корзине")
    if data.quantity > row.product.stock:
        raise HTTPException(status_code=409, detail=f"На складе доступно: {row.product.stock} шт.")
    row.quantity = data.quantity
    db.commit()
    return serialize_cart(db, user.id)


@app.delete("/api/cart/items/{product_id}", response_model=schemas.CartResponse)
def delete_cart_item(
    product_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(models.CartItem).filter(
        models.CartItem.user_id == user.id,
        models.CartItem.product_id == product_id,
    ).delete()
    db.commit()
    return serialize_cart(db, user.id)


@app.delete("/api/cart", response_model=schemas.CartResponse)
def clear_cart(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(models.CartItem).filter(models.CartItem.user_id == user.id).delete()
    db.commit()
    return serialize_cart(db, user.id)


@app.post("/api/cart/merge", response_model=schemas.CartResponse)
def merge_cart(
    data: schemas.CartMerge,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quantities = aggregate_quantities(data.items) if data.items else {}
    for product_id, quantity in quantities.items():
        product = db.query(models.Product).filter(models.Product.id == product_id).first()
        if not product or product.stock <= 0:
            continue
        row = db.query(models.CartItem).filter(
            models.CartItem.user_id == user.id,
            models.CartItem.product_id == product_id,
        ).first()
        merged = min(99, product.stock, quantity + (row.quantity if row else 0))
        if row:
            row.quantity = merged
        else:
            db.add(models.CartItem(user_id=user.id, product_id=product_id, quantity=merged))
    db.commit()
    return serialize_cart(db, user.id)


@app.post("/api/contacts", response_model=schemas.ContactResponse, status_code=201)
def create_contact_message(data: schemas.ContactCreate, db: Session = Depends(get_db)):
    row = models.ContactMessage(
        name=data.name.strip(),
        email=normalize_email(str(data.email)),
        message=data.message.strip(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "message": f"Заявка № {row.id} сохранена. Мы свяжемся с вами по указанной почте."}


@app.get("/api/health", include_in_schema=False)
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


for directory in ("css", "js", "img"):
    app.mount(f"/{directory}", StaticFiles(directory=PROJECT_ROOT / directory), name=directory)


@app.get("/", include_in_schema=False)
def serve_index():
    return FileResponse(PROJECT_ROOT / "index.html")


@app.get("/{page_name}", include_in_schema=False)
def serve_html_page(page_name: str):
    page_path = PROJECT_ROOT / page_name
    if Path(page_name).name != page_name or page_path.suffix != ".html" or not page_path.is_file():
        raise HTTPException(status_code=404, detail="Страница не найдена")
    return FileResponse(page_path)
