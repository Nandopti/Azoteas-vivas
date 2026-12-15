/* ============================================================================
   config.js — LA ÚNICA configuración que debes tocar
   ============================================================================
   Aquí van los datos que AWS te da DESPUÉS de desplegar el backend
   (backend/template.yaml con SAM) y crear el login de Google.
   Mientras los valores digan PEGAR_AQUI..., la página corre en MODO DEMO:
   todo funciona y se guarda en tu navegador (localStorage), sin backend.
   Ningún valor de aquí es secreto: son URLs e IDs públicos de tu app.

   👉 GUÍA PASO A PASO: DESPLIEGUE-MANUAL.md (en la raíz del proyecto).
      Los tres valores de abajo salen en el PASO 6 de esa guía, cuando
      "sam deploy" termina y te imprime las salidas (Outputs).
   ============================================================================ */
window.AZOTEA_CONFIG = {
  // ⚠️ PEGAR AQUÍ (Paso 6 de DESPLIEGUE-MANUAL.md):
  // URL de tu API (la imprime "sam deploy" como salida ApiUrl).
  // Ejemplo: "https://abc123.execute-api.us-east-1.amazonaws.com"
  API_URL: "PEGAR_AQUI_LA_URL_DE_API_GATEWAY",

  // ⚠️ PEGAR AQUÍ (Paso 6):
  // Dominio de Cognito (salida CognitoDomain de sam deploy).
  // Ejemplo: "azotea-viva-123456789.auth.us-east-1.amazoncognito.com"
  COGNITO_DOMAIN: "PEGAR_AQUI_EL_DOMINIO_DE_COGNITO",

  // ⚠️ PEGAR AQUÍ (Paso 6):
  // ID de cliente de la app web en Cognito (salida CognitoClientId).
  COGNITO_CLIENT_ID: "PEGAR_AQUI_EL_CLIENT_ID_DE_COGNITO",

  // A dónde regresa Cognito tras el login con Google.
  // Debe coincidir EXACTO con la URL registrada en Cognito y en Google.
  // No lo toques: se calcula solo desde la URL donde esté la página.
  REDIRECT_URI: window.location.origin + window.location.pathname
};

/* ¿Ya hay backend? Solo si pegaste una URL real de API. */
window.AZOTEA_MODO_DEMO = window.AZOTEA_CONFIG.API_URL.indexOf("PEGAR_AQUI") === 0;
