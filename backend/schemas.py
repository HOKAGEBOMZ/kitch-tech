import re
from datetime import datetime, timezone
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_serializer, field_validator


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=72)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Пароль не должен превышать 72 байта в кодировке UTF-8")
        return value


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str


class Token(BaseModel):
    access_token: str
    token_type: str


class PasswordChange(BaseModel):
    old_password: str
    new_password: str = Field(min_length=6, max_length=72)

    @field_validator("new_password")
    @classmethod
    def new_password_fits_bcrypt(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Пароль не должен превышать 72 байта в кодировке UTF-8")
        return value


class ProductBase(BaseModel):
    name: str
    price: float
    old_price: Optional[float] = 0
    brand: str
    type: str
    color: str
    stock: int
    img: str
    desc: str
    badge: Optional[str] = ""
    width: Optional[float] = None
    height: Optional[float] = None
    depth: Optional[float] = None


class ProductResponse(ProductBase):
    id: int
    gallery: List[str] = Field(default_factory=list)


class ProductListResponse(BaseModel):
    items: List[ProductResponse]
    total: int
    page: int
    pages: int
    limit: int


class OrderItemCreate(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=99)


class OrderCreate(BaseModel):
    customer_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=5, max_length=30)
    address: str = Field(min_length=5, max_length=300)
    items: Optional[List[OrderItemCreate]] = Field(default=None, max_length=100)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        value = value.strip()
        digits = re.sub(r"\D", "", value)
        if not re.fullmatch(r"[+0-9()\-\s]+", value) or not 10 <= len(digits) <= 15:
            raise ValueError("Введите телефон с кодом страны: от 10 до 15 цифр")
        return value


class OrderItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    product_id: int
    product_name: str
    unit_price: float
    line_total: float
    quantity: int


class OrderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    total_price: float
    status: str
    customer_name: str
    phone: str
    address: str
    created_at: datetime
    items: List[OrderItemResponse]

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()


class OrderStatusUpdate(BaseModel):
    status: str


class CartAdd(BaseModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=99)


class CartQuantity(BaseModel):
    quantity: int = Field(ge=1, le=99)


class CartMerge(BaseModel):
    items: List[OrderItemCreate] = Field(default_factory=list, max_length=100)


class CartItemResponse(BaseModel):
    product: ProductResponse
    quantity: int
    line_total: int


class CartResponse(BaseModel):
    items: List[CartItemResponse]
    total: int
    count: int


class ContactCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    message: str = Field(min_length=10, max_length=3000)

    @field_validator("name", "message")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Поле не должно быть пустым")
        return value

    @field_validator("email")
    @classmethod
    def normalize_contact_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class ContactResponse(BaseModel):
    id: int
    message: str
