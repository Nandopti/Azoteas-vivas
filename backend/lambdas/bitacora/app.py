# -*- coding: utf-8 -*-
"""
Lambda: BITÁCORA  (GET /bitacora  y  POST /bitacora)
=====================================================
QUÉ HACE
    Guarda y lee los registros del huerto de cada usuario (sembré, regué,
    coseché...) con su fecha. Es la memoria de la app: con esto los
    recordatorios saben qué hiciste y cuándo.

DÓNDE GUARDA
    Amazon DynamoDB, tabla definida en template.yaml. Cada registro lleva
    el ID del usuario que viene en el token de Cognito, así nadie ve la
    bitácora de otro. El nombre de la tabla llega por variable de entorno
    (TABLE_NAME), nunca escrito a mano en el código.
"""
import json
import os
import uuid
from datetime import datetime, timezone

import boto3  # SDK de AWS para Python; ya viene en el runtime de Lambda

# Cliente de DynamoDB creado una vez (Lambda reutiliza el contenedor).
dynamodb = boto3.resource("dynamodb")
tabla = dynamodb.Table(os.environ["TABLE_NAME"])


def respuesta(codigo, cuerpo):
    return {
        "statusCode": codigo,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(cuerpo, ensure_ascii=False),
    }


def id_usuario(event):
    """Saca el ID del usuario del token que API Gateway ya validó.
    Cognito pone el identificador único en el campo 'sub' del JWT."""
    try:
        claims = event["requestContext"]["authorizer"]["jwt"]["claims"]
        return claims["sub"]
    except (KeyError, TypeError):
        return None


def handler(event, context):
    usuario = id_usuario(event)
    if not usuario:
        return respuesta(401, {"error": "Falta iniciar sesión con Google."})

    metodo = event.get("requestContext", {}).get("http", {}).get("method", "GET")

    if metodo == "POST":
        # --- Guardar un registro nuevo ---
        try:
            datos = json.loads(event.get("body") or "{}")
        except json.JSONDecodeError:
            return respuesta(400, {"error": "El cuerpo debe ser JSON válido."})
        registro = {
            "usuario": usuario,                       # clave de partición
            "fecha_id": datetime.now(timezone.utc).isoformat() + "#" + uuid.uuid4().hex[:8],
            "cultivo": datos.get("cultivo", ""),
            "accion": datos.get("accion", ""),
            "nota": datos.get("nota", ""),
            # La foto NO va aquí: va a Amazon S3 y aquí solo su URL.
            "foto_url": datos.get("foto_url", ""),
        }
        tabla.put_item(Item=registro)
        return respuesta(201, {"ok": True, "registro": registro})

    # --- GET: leer los registros del usuario, del más nuevo al más viejo ---
    resultado = tabla.query(
        KeyConditionExpression=boto3.dynamodb.conditions.Key("usuario").eq(usuario),
        ScanIndexForward=False,  # orden descendente por fecha
        Limit=100,
    )
    return respuesta(200, {"registros": resultado.get("Items", [])})
