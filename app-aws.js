/* ============================================================================
   app-aws.js — Pestañas, modo demo y conexión con AWS
   ============================================================================
   QUÉ HACE ESTE ARCHIVO, EN ORDEN:
   1. PESTAÑAS: muestra una sola sección a la vez (nada de hoja con scroll).
   2. MODO DEMO: si config.js no trae backend, guarda tu plan, alarmas,
      lecciones, casa y bitácora en localStorage (tu navegador).
   3. LOGIN CON GOOGLE: redirige a Amazon Cognito, que a su vez usa Google
      como proveedor de identidad (federación). Al volver, guarda el token.
   4. API: funciones listas para llamar a API Gateway -> Lambda -> DynamoDB
      cuando despliegues el backend. En demo, no se llaman.
   5. CLIMA/MAPA: busca tu ciudad, centra Google Maps y consulta Open-Meteo
      (gratis, sin llave) para recomendarte qué hacer hoy con tu huerto.
   ============================================================================ */
(function () {
  "use strict";
  var CFG = window.AZOTEA_CONFIG;
  var DEMO = window.AZOTEA_MODO_DEMO;
  var LLAVE_DEMO = "azotea-viva-demo-v1"; // nombre del guardado en el navegador

  /* ------------------------------------------------------------------ */
  /* 1. PESTAÑAS                                                         */
  /* Cada enlace del menú trae data-tab="nombre". Cada sección trae      */
  /* data-view="nombre". Mostrar una pestaña = ocultar las demás.        */
  /* ------------------------------------------------------------------ */
  function mostrarPestana(nombre) {
    document.querySelectorAll(".tab-view").forEach(function (vista) {
      vista.hidden = vista.getAttribute("data-view") !== nombre;
    });
    document.querySelectorAll("[data-tab]").forEach(function (enlace) {
      var activo = enlace.getAttribute("data-tab") === nombre;
      enlace.classList.toggle("is-active", activo);
      if (activo) enlace.setAttribute("aria-current", "page");
      else enlace.removeAttribute("aria-current");
    });
    window.scrollTo({ top: 0 }); // cada pestaña empieza arriba
  }

  // Clic en el menú (y en botones internos con href="#seccion"): cambiar
  // de pestaña sin recargar la página.
  document.addEventListener("click", function (e) {
    var enlace = e.target.closest("[data-tab]");
    if (!enlace) return;
    e.preventDefault();
    mostrarPestana(enlace.getAttribute("data-tab"));
    var foco = enlace.getAttribute("data-focus");
    if (foco) { var el = document.getElementById(foco); if (el) el.focus(); }
  });
  // Botones del hero/footer que apuntan a una sección (#cultivos, etc.)
  document.querySelectorAll('a[href^="#"]:not([data-tab])').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var destino = a.getAttribute("href").slice(1);
      if (document.querySelector('[data-view="' + destino + '"]')) {
        e.preventDefault(); mostrarPestana(destino);
      }
    });
  });
  mostrarPestana("inicio"); // pestaña inicial

  /* ------------------------------------------------------------------ */
  /* 2. MODO DEMO: persistencia en el navegador (localStorage)           */
  /* Las variables plan/alarms/doneLessons/casaDone/entries ya existen   */
  /* en el script principal de index.html. Aquí las guardamos y las      */
  /* restauramos para que tu avance no se pierda al cerrar la página.    */
  /* Con backend AWS, este mismo estado viviría en DynamoDB por usuario. */
  /* ------------------------------------------------------------------ */
  function guardarDemo() {
    if (!DEMO) return;
    try {
      localStorage.setItem(LLAVE_DEMO, JSON.stringify({
        plan: Array.from(window.plan || []),
        alarms: (window.alarms || []).map(function (a) {
          return { crop: a.crop, hora: a.hora, freq: a.freq };
        }),
        doneLessons: Array.from(window.doneLessons || []),
        casaDone: Array.from(window.casaDone || []),
        // Las fotos de la bitácora no se guardan en demo (quedan en tu
        // teléfono); con AWS irían a Amazon S3.
        entries: (window.entries || []).map(function (en) {
          return { crop: en.crop, accion: en.accion, nota: en.nota,
                   fecha: en.fecha instanceof Date ? en.fecha.toISOString() : en.fecha };
        })
      }));
    } catch (err) { /* navegador sin espacio: la página sigue funcionando */ }
  }

  function cargarDemo() {
    if (!DEMO) return;
    var crudo = null;
    try { crudo = localStorage.getItem(LLAVE_DEMO); } catch (err) {}
    if (!crudo) return;
    var datos = JSON.parse(crudo);
    (datos.plan || []).forEach(function (id) { window.plan.add(id); });
    (datos.doneLessons || []).forEach(function (id) { window.doneLessons.add(id); });
    (datos.casaDone || []).forEach(function (id) { window.casaDone.add(id); });
    window.entries = (datos.entries || []).map(function (en) {
      return { crop: en.crop, accion: en.accion, nota: en.nota, foto: null,
               fecha: new Date(en.fecha) };
    });
    // Repintar todo con el estado restaurado (funciones del script principal)
    if (window.renderPlan) renderPlan();
    if (window.renderGrid) renderGrid();
    if (window.renderLessons) renderLessons();
    if (window.updateProg) updateProg();
    if (window.renderCasa) renderCasa();
    if (window.renderEntries) renderEntries();
  }
  cargarDemo();
  // Guardar tras cada clic y al cerrar: simple y suficiente para la demo.
  document.addEventListener("click", function () { setTimeout(guardarDemo, 300); });
  window.addEventListener("beforeunload", guardarDemo);

  /* Aviso visible de en qué modo estás (honestidad para ti y el jurado) */
  var aviso = document.getElementById("aviso-modo");
  if (aviso) {
    aviso.innerHTML = DEMO
      ? "<b>Modo demo:</b> sin backend desplegado. Tu avance se guarda en este navegador. " +
        "Al desplegar el backend AWS y pegar sus datos en config.js, se guarda en DynamoDB con tu login de Google."
      : "<b>Conectado a AWS:</b> tus datos se guardan en DynamoDB con tu cuenta de Google.";
  }

  /* ------------------------------------------------------------------ */
  /* 3. LOGIN CON GOOGLE vía Amazon Cognito                              */
  /* Cognito es el "portero": tú entras con Google, Cognito te devuelve  */
  /* un token (JWT) y API Gateway lo valida en cada llamada.             */
  /* ------------------------------------------------------------------ */
  function tokenGuardado() {
    try { return sessionStorage.getItem("azotea-token"); } catch (e) { return null; }
  }
  // Al volver de Cognito, el token viene en la URL (#id_token=...).
  if (window.location.hash.indexOf("id_token=") >= 0) {
    var m = window.location.hash.match(/id_token=([^&]+)/);
    if (m) {
      try { sessionStorage.setItem("azotea-token", m[1]); } catch (e) {}
      history.replaceState(null, "", window.location.pathname); // limpiar URL
    }
  }
  var btnLogin = document.getElementById("btn-login");
  if (btnLogin) {
    if (tokenGuardado()) btnLogin.textContent = "Sesión iniciada ✓";
    btnLogin.addEventListener("click", function (e) {
      e.preventDefault();
      if (DEMO || CFG.COGNITO_DOMAIN.indexOf("PEGAR_AQUI") === 0) {
        alert("Login con Google: falta desplegar el backend y pegar el dominio " +
              "de Cognito en config.js. Mientras tanto, la página funciona en modo demo.");
        return;
      }
      // URL oficial de inicio de sesión alojado de Cognito, directo a Google.
      var url = "https://" + CFG.COGNITO_DOMAIN + "/oauth2/authorize" +
        "?client_id=" + encodeURIComponent(CFG.COGNITO_CLIENT_ID) +
        "&response_type=token&scope=openid+email+profile" +
        "&redirect_uri=" + encodeURIComponent(CFG.REDIRECT_URI) +
        "&identity_provider=Google";
      window.location.href = url;
    });
  }

  /* ------------------------------------------------------------------ */
  /* 4. API (API Gateway -> Lambda -> DynamoDB)                          */
  /* Lista para cuando despliegues. Cada llamada lleva tu token de       */
  /* Cognito; API Gateway lo valida antes de invocar la Lambda.          */
  /* ------------------------------------------------------------------ */
  window.AzoteaAPI = {
    llamar: function (ruta, metodo, cuerpo) {
      if (DEMO) return Promise.reject(new Error("Modo demo: sin backend"));
      return fetch(CFG.API_URL + ruta, {
        method: metodo || "GET",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + (tokenGuardado() || "")
        },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined
      }).then(function (r) {
        if (!r.ok) throw new Error("API respondió " + r.status);
        return r.json();
      });
    },
    // Ejemplos de uso (rutas definidas en backend/template.yaml):
    guardarBitacora: function (registro) { return this.llamar("/bitacora", "POST", registro); },
    leerBitacora:    function ()         { return this.llamar("/bitacora", "GET"); },
    calcularRiego:   function (datos)    { return this.llamar("/riego", "POST", datos); },
    clima:           function (lat, lon) { return this.llamar("/clima?lat=" + lat + "&lon=" + lon, "GET"); }
  };

  /* ------------------------------------------------------------------ */
  /* 5. CLIMA / MAPA                                                     */
  /* - Ciudad -> coordenadas con el buscador gratuito de Open-Meteo.     */
  /* - Mapa: Google Maps embebido (gratis, sin llave).                   */
  /* - Clima: Open-Meteo (gratis, sin llave). Con backend, esta misma    */
  /*   consulta la haría la Lambda de clima para centralizarla.           */
  /* La recomendación sigue la regla de oro: reglas claras, sin inventar.*/
  /* ------------------------------------------------------------------ */
  function recomendacionClima(c) {
    // c = {tempMax, lluviaHoyMm, probLluvia, vientoMax}
    if (c.lluviaHoyMm >= 5 || c.probLluvia >= 70)
      return "🌧 Hoy llueve o lloverá: NO riegues. Revisa que las macetas drenen bien.";
    if (c.tempMax >= 33)
      return "☀ Calor fuerte: riega temprano, pon sombra a las hojas tiernas y revisa la humedad al atardecer.";
    if (c.tempMax <= 8)
      return "🥶 Frío: protege las plantas sensibles, riega poco y nunca de noche.";
    if (c.vientoMax >= 40)
      return "💨 Viento fuerte: asegura tutores y macetas altas; el sustrato se seca más rápido.";
    return "🌱 Día amable: riega según tu alarma y prueba la humedad con el dedo antes de regar.";
  }

  function pintarClima(nombre, lat, lon) {
    var out = document.getElementById("clima-out");
    var mapa = document.getElementById("clima-mapa");
    if (mapa) mapa.src = "https://www.google.com/maps?q=" + lat + "," + lon + "&z=12&output=embed";
    out.innerHTML = "Consultando el clima de <b>" + nombre + "</b>…";
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + lat +
      "&longitude=" + lon +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max" +
      "&timezone=auto&forecast_days=3";
    fetch(url).then(function (r) { return r.json(); }).then(function (d) {
      var hoy = {
        tempMax: d.daily.temperature_2m_max[0],
        tempMin: d.daily.temperature_2m_min[0],
        lluviaHoyMm: d.daily.precipitation_sum[0] || 0,
        probLluvia: d.daily.precipitation_probability_max[0] || 0,
        vientoMax: d.daily.wind_speed_10m_max[0] || 0
      };
      out.innerHTML =
        "<p><b>" + nombre + "</b> · Hoy: " + hoy.tempMin + "° a " + hoy.tempMax + "°C · " +
        "Lluvia: " + hoy.lluviaHoyMm + " mm (" + hoy.probLluvia + "% prob.) · " +
        "Viento máx: " + hoy.vientoMax + " km/h</p>" +
        "<p><b>Recomendación:</b> " + recomendacionClima(hoy) + "</p>" +
        "<p class='hint'>Datos de Open-Meteo (gratis). Con el backend desplegado, " +
        "esta recomendación también te llegaría por correo cada mañana (EventBridge + SES).</p>";
      // Guardar tu ubicación para la próxima visita (demo) 
      try { localStorage.setItem("azotea-ubicacion",
        JSON.stringify({ nombre: nombre, lat: lat, lon: lon })); } catch (e) {}
    }).catch(function () {
      out.innerHTML = "No pude consultar el clima. Revisa tu conexión e inténtalo otra vez.";
    });
  }

  var btnBuscar = document.getElementById("clima-buscar");
  if (btnBuscar) btnBuscar.addEventListener("click", function () {
    var ciudad = document.getElementById("clima-ciudad").value.trim();
    if (!ciudad) { alert("Escribe tu ciudad, ej. Morelia"); return; }
    // Buscador de lugares gratuito de Open-Meteo (sin llave)
    fetch("https://geocoding-api.open-meteo.com/v1/search?name=" +
          encodeURIComponent(ciudad) + "&count=1&language=es")
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.results || !d.results.length) {
          document.getElementById("clima-out").textContent =
            "No encontré esa ciudad. Prueba con el nombre más simple, ej. Morelia.";
          return;
        }
        var lugar = d.results[0];
        pintarClima(lugar.name + (lugar.admin1 ? ", " + lugar.admin1 : ""),
                    lugar.latitude, lugar.longitude);
      });
  });

  var btnGeo = document.getElementById("clima-geo");
  if (btnGeo) btnGeo.addEventListener("click", function () {
    if (!navigator.geolocation) { alert("Tu navegador no da ubicación."); return; }
    navigator.geolocation.getCurrentPosition(function (pos) {
      pintarClima("Tu ubicación", pos.coords.latitude.toFixed(4),
                  pos.coords.longitude.toFixed(4));
    }, function () { alert("No diste permiso de ubicación; escribe tu ciudad."); });
  });

  // Si ya habías buscado tu área, cargarla sola al abrir la pestaña Clima.
  try {
    var ubi = JSON.parse(localStorage.getItem("azotea-ubicacion") || "null");
    if (ubi) pintarClima(ubi.nombre, ubi.lat, ubi.lon);
  } catch (e) {}
})();
