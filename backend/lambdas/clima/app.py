# -*- coding: utf-8 -*-
"""
Lambda: CLIMA Y RECOMENDACIÓN  (GET /clima?lat=..&lon=..)
==========================================================
QUÉ HACE
    Consulta Open-Meteo (API de clima GRATUITA, sin llave) con las
    coordenadas que el usuario marcó en el mapa y traduce el pronóstico
    a una recomendación clara: regar, no regar si llovió, poner sombra,
    proteger del frío. Reglas deterministas: nada de inventar cifras.

POR QUÉ EN EL SERVIDOR Y NO SOLO EN LA PÁGINA
    La misma recomendación alimenta la web Y el correo diario de
    recordatorios (Lambda de recordatorios importa esta lógica).
"""
import json
import urllib.parse
import urllib.request


def recomendacion(temp_max, lluvia_mm, prob_lluvia, viento_max):
    """La regla de oro en código: del número a la acción."""
    if lluvia_mm >= 5 or prob_lluvia >= 70:
        return "Hoy llueve o lloverá: NO riegues. Revisa que las macetas drenen bien."
    if temp_max >= 33:
        return "Calor fuerte: riega temprano, pon sombra a las hojas tiernas."
    if temp_max <= 8:
        return "Frío: protege las plantas sensibles y riega poco, nunca de noche."
    if viento_max >= 40:
        return "Viento fuerte: asegura tutores y macetas altas."
    return "Día amable: riega según tu alarma, probando la humedad con el dedo."


def consultar_clima(lat, lon):
    """Llama a Open-Meteo y devuelve el resumen de hoy ya interpretado."""
    parametros = urllib.parse.urlencode({
        "latitude": lat, "longitude": lon,
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,"
                 "precipitation_probability_max,wind_speed_10m_max",
        "timezone": "auto", "forecast_days": 3,
    })
    url = "https://api.open-meteo.com/v1/forecast?" + parametros
    with urllib.request.urlopen(url, timeout=10) as r:
        datos = json.loads(r.read().decode("utf-8"))
    d = datos["daily"]
    hoy = {
        "temp_max": d["temperature_2m_max"][0],
        "temp_min": d["temperature_2m_min"][0],
        "lluvia_mm": d["precipitation_sum"][0] or 0,
        "prob_lluvia": d["precipitation_probability_max"][0] or 0,
        "viento_max": d["wind_speed_10m_max"][0] or 0,
    }
    hoy["recomendacion"] = recomendacion(
        hoy["temp_max"], hoy["lluvia_mm"], hoy["prob_lluvia"], hoy["viento_max"])
    return hoy


def handler(event, context):
    params = event.get("queryStringParameters") or {}
    lat, lon = params.get("lat"), params.get("lon")
    if not lat or not lon:
        return {"statusCode": 400,
                "headers": {"Content-Type": "application/json"},
                "body": json.dumps({"error": "Faltan lat y lon (tu ubicación del mapa)."})}
    try:
        clima = consultar_clima(lat, lon)
    except Exception as error:  # la API externa falló: avisar, no inventar
        return {"statusCode": 502,
                "headers": {"Content-Type": "application/json"},
                "body": json.dumps({"error": "No pude consultar el clima.",
                                    "detalle": str(error)})}
    return {"statusCode": 200,
            "headers": {"Content-Type": "application/json"},
            "body": json.dumps(clima, ensure_ascii=False)}
