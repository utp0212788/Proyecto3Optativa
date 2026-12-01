import os
import redis
from dotenv import load_dotenv

load_dotenv()

REDIS_URL = os.getenv("REDIS_URL")

redis_client = (
    redis.from_url(REDIS_URL, decode_responses=True)
    if REDIS_URL
    else None
)


def obtener_cliente():
    if redis_client is None:
        raise RuntimeError(
            "No se encontró la variable REDIS_URL en el archivo .env"
        )
    return redis_client


def probar_conexion() -> bool:
    try:
        cliente = obtener_cliente()
        return bool(cliente.ping())
    except Exception:
        return False
