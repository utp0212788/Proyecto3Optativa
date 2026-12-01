# Rutas Puebla — Sprint 1 (FastAPI + Redis Cloud + Leaflet)

API REST y frontend web para administrar paradas de transporte público de la ciudad de Puebla usando **FastAPI**, **Redis Cloud** y **Leaflet**.

## Instalación

1. Crear y activar entorno virtual:
   - **Windows (PowerShell):**
     ```powershell
     python -m venv venv
     .\venv\Scripts\Activate.ps1
     ```
   - **Linux / macOS:**
     ```bash
     python3 -m venv venv
     source venv/bin/activate
     ```

2. Instalar dependencias:
   ```bash
   pip install -r requirements.txt
   ```

3. Configurar `.env` con la URL de conexión de **Redis Cloud**:
   ```env
   REDIS_URL=redis://default:TU_PASSWORD@TU_HOST:TU_PUERTO
   ```

## Ejecución

```bash
uvicorn app.main:app --reload
```

- **Aplicación web + Mapa:** http://127.0.0.1:8000/
- **Estado de conexión Redis:** http://127.0.0.1:8000/estado
- **Documentación Swagger:** http://127.0.0.1:8000/docs
