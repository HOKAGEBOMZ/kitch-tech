import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent

# Локальные настройки читаются из .env, который не попадает в архив и Docker-образ.
load_dotenv(PROJECT_ROOT / ".env")

ENVIRONMENT = os.getenv("ENVIRONMENT", "development").strip().lower()
SECRET_KEY = os.getenv("SECRET_KEY", "").strip()
LOCAL_SECRET_KEY = "local-only-change-this-secret-key"

if not SECRET_KEY:
    raise RuntimeError("Не задан SECRET_KEY. Скопируйте .env.example в .env.")
if ENVIRONMENT == "production" and SECRET_KEY == LOCAL_SECRET_KEY:
    raise RuntimeError("Для публикации замените SECRET_KEY в файле .env.")

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./kitchen_tech.db").strip()
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://127.0.0.1:8765,http://localhost:8765"
    ).split(",")
    if origin.strip()
]

CREATE_TEST_USER = os.getenv("CREATE_TEST_USER", "false").lower() == "true"
TEST_USER_EMAIL = os.getenv("TEST_USER_EMAIL", "").strip()
TEST_USER_PASSWORD = os.getenv("TEST_USER_PASSWORD", "")

if CREATE_TEST_USER and (not TEST_USER_EMAIL or not TEST_USER_PASSWORD):
    raise RuntimeError("Для тестового пользователя задайте TEST_USER_EMAIL и TEST_USER_PASSWORD.")
