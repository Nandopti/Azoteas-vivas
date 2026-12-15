# -*- coding: utf-8 -*-
"""
Lambda: RECORDATORIOS POR CORREO  (la dispara EventBridge Scheduler)
=====================================================================
QUÉ HACE
    Cada mañana, EventBridge Scheduler despierta esta Lambda. Ella lee de
    DynamoDB los usuarios con recordatorios activos, consulta el clima de
    su área (Open-Meteo) y les manda un correo con Amazon SES:
    "hoy riega", "hoy no riegues, llovió", "pon sombra", etc.

OJO CON SES
    SES empieza en modo SANDBOX: solo envía a correos verificados en la
    consola. Para enviar a cualquier usuario hay que pedir acceso de
    producción (ver README). El correo remitente llega por variable de
    entorno (SES_FROM) y debe estar verificado.
"""
import json
import os
import urllib.parse
import urllib.request

import boto3

dynamodb = boto3.resource("dynamodb")
tabla = dynamodb.Table(os.environ["TABLE_NAME"])
ses = boto3.client("ses")
REMITENTE = os.environ["SES_FROM"]  # correo verificado en SES


def recomendacion(temp_max, lluvia_mm, prob_lluvia):
    """Mismas reglas que la Lambda de clima: una sola verdad."""
    if lluvia_mm >= 5 or prob_lluvia >= 70:
        return "Hoy NO riegues: llovió o lloverá. Revisa el drenaje de tus macetas."
    if temp_max >= 33:
        return "Hoy riega temprano y pon sombra a las hojas tiernas: viene calor fuerte."
    if temp_max <= 8:
        return "Hoy protege tus plantas del frío y riega poco."
    return "Hoy toca revisar la humedad con el dedo y regar si está seca."


def clima_de(lat, lon):
    parametros = urllib.parse.urlencode({
        "latitude": lat, "longitude": lon,
        "daily": "temperature_2m_max,precipitation_sum,precipitation_probability_max",
        "timezone": "auto", "forecast_days": 1,
    })
    url = "https://api.open-meteo.com/v1/forecast?" + parametros
    with urllib.request.urlopen(url, timeout=10) as r:
        d = json.loads(r.read().decode("utf-8"))["daily"]
    return d["temperature_2m_max"][0], d["precipitation_sum"][0] or 0, \
        d["precipitation_probability_max"][0] or 0


def handler(event, context):
    # Usuarios con recordatorio activo: registros tipo "perfil" en DynamoDB
    # con correo, lat y lon guardados cuando marcaron su ubicación.
    perfiles = tabla.scan(
        FilterExpression=boto3.dynamodb.conditions.Attr("tipo").eq("perfil")
    ).get("Items", [])

    enviados = 0
    for perfil in perfiles:
        correo, lat, lon = perfil.get("correo"), perfil.get("lat"), perfil.get("lon")
        if not (correo and lat and lon):
            continue  # perfil incompleto: se salta, no se inventa nada
        try:
            temp_max, lluvia, prob = clima_de(lat, lon)
            texto = recomendacion(temp_max, lluvia, prob)
            ses.send_email(
                Source=REMITENTE,
                Destination={"ToAddresses": [correo]},
                Message={
                    "Subject": {"Data": "Azotea Viva: tu huerto hoy 🌱",
                                "Charset": "UTF-8"},
                    "Body": {"Text": {"Data": texto +
                             "\n\n— Azotea Viva, tu huerto casero óptimo.",
                             "Charset": "UTF-8"}},
                },
            )
            enviados += 1
        except Exception as error:
            # Un correo que falla no debe tumbar los demás; queda en logs
            # de CloudWatch para que lo veas (observabilidad).
            print(f"Error con {correo}: {error}")

    print(f"Recordatorios enviados: {enviados} de {len(perfiles)} perfiles")
    return {"enviados": enviados}
