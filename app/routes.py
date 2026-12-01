import json
from fastapi import APIRouter, HTTPException
from app.models import Parada
from app.database import obtener_cliente

router = APIRouter(prefix="/paradas", tags=["Paradas"])


@router.post("")
def crear_parada(parada: Parada):
    cliente = obtener_cliente()
    clave = f"parada:{parada.id}"
    if cliente.exists(clave):
        raise HTTPException(status_code=409, detail="La parada ya existe")
    cliente.set(clave, parada.model_dump_json())
    return {"mensaje": "Parada creada", "id": parada.id, "parada": parada}


@router.get("")
def listar_paradas():
    cliente = obtener_cliente()
    claves = cliente.scan_iter(match="parada:*")
    paradas = []
    for clave in claves:
        datos = cliente.get(clave)
        if datos:
            paradas.append(json.loads(datos))
    return {"total": len(paradas), "paradas": paradas}


@router.get("/{parada_id}")
def obtener_parada(parada_id: str):
    cliente = obtener_cliente()
    clave = f"parada:{parada_id}"
    datos = cliente.get(clave)
    if not datos:
        raise HTTPException(status_code=404, detail="Parada no encontrada")
    return json.loads(datos)


@router.put("/{parada_id}")
def actualizar_parada(parada_id: str, parada: Parada):
    cliente = obtener_cliente()
    clave = f"parada:{parada_id}"
    if not cliente.exists(clave):
        raise HTTPException(status_code=404, detail="Parada no encontrada")
    parada.id = parada_id
    cliente.set(clave, parada.model_dump_json())
    return {"mensaje": "Parada actualizada", "parada": parada}


@router.delete("/{parada_id}")
def eliminar_parada(parada_id: str):
    cliente = obtener_cliente()
    clave = f"parada:{parada_id}"
    if not cliente.exists(clave):
        raise HTTPException(status_code=404, detail="Parada no encontrada")
    cliente.delete(clave)
    return {"mensaje": "Parada eliminada", "id": parada_id}
