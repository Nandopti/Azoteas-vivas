# -*- coding: utf-8 -*-
"""
Lambda: CALCULADORA DE RIEGO  (POST /riego)
============================================
QUÉ HACE
    Recibe cultivo, tamaño de maceta, sol y etapa, y devuelve cuánta agua
    echar, cada cuántos días y los pasos para regar bien. Es la misma
    lógica de la calculadora de la página, pero en el servidor: así la
    recomendación es igual en web, correo y cualquier cliente futuro.

QUIÉN LA LLAMA
    API Gateway (HTTP API), solo con token válido de Cognito.
    No toca base de datos: es cálculo puro, por eso su rol IAM es mínimo.
"""
import json

# Datos base por cultivo: agua típica por riego (ml en maceta de 15 L)
# y frecuencia en días. Salen de las guías de la enciclopedia (frontend).
CULTIVOS = {
    "jitomate": {"nombre": "Jitomate cherry", "ml": 700, "cada_dias": 2},
    "chile":    {"nombre": "Chile",           "ml": 500, "cada_dias": 2},
    "lechuga":  {"nombre": "Lechuga",         "ml": 400, "cada_dias": 1},
    "rabano":   {"nombre": "Rábano",          "ml": 350, "cada_dias": 1},
    "zanahoria":{"nombre": "Zanahoria",       "ml": 450, "cada_dias": 2},
    "albahaca": {"nombre": "Albahaca",        "ml": 400, "cada_dias": 1},
}
# Si el cultivo no está en la tabla, usamos un valor medio orientativo.
POR_DEFECTO = {"nombre": "Tu cultivo", "ml": 500, "cada_dias": 2}


def respuesta(codigo, cuerpo):
    """Formato que API Gateway espera de una Lambda HTTP."""
    return {
        "statusCode": codigo,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(cuerpo, ensure_ascii=False),
    }


def handler(event, context):
    """Punto de entrada: AWS Lambda llama esta función en cada petición."""
    try:
        datos = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return respuesta(400, {"error": "El cuerpo debe ser JSON válido."})

    cultivo = CULTIVOS.get(datos.get("cultivo", ""), POR_DEFECTO)
    maceta_l = float(datos.get("maceta_litros", 15))     # tamaño de maceta
    sol = datos.get("sol", "medio")                       # poco|medio|mucho
    etapa = datos.get("etapa", "crecimiento")             # germinacion|crecimiento|fruto

    # --- El cálculo, paso a paso (esto es lo que debes poder explicar) ---
    # 1) Escala el agua según el tamaño de la maceta (base: 15 litros).
    ml = cultivo["ml"] * (maceta_l / 15)
    # 2) Más sol = más evaporación = un poco más de agua.
    ml *= {"poco": 0.8, "medio": 1.0, "mucho": 1.25}.get(sol, 1.0)
    # 3) Etapa: semilla recién sembrada, humedad suave; en fruto, más agua.
    ml *= {"germinacion": 0.5, "crecimiento": 1.0, "fruto": 1.2}.get(etapa, 1.0)
    ml = int(round(ml / 50) * 50)  # redondea a múltiplos de 50 ml (práctico)

    return respuesta(200, {
        "cultivo": cultivo["nombre"],
        "agua_ml_por_riego": ml,
        "cada_dias": cultivo["cada_dias"],
        "pasos": [
            "Prueba con el dedo: si a 3 cm la tierra está húmeda, espera.",
            f"Echa unos {ml} ml despacio, en la base, sin mojar las hojas.",
            "Espera a que salga un poco de agua por el drenaje y vacía el plato.",
            f"Repite cada {cultivo['cada_dias']} día(s), mejor en la mañana.",
        ],
        "nota": "Orientativo: el clima de tu área manda. Revisa la pestaña Clima.",
    })
