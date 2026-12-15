# Azotea Viva 🌱

Azotea Viva es una web para quien quiere sembrar en casa y no sabe por dónde empezar: en la azotea, en el balcón o junto a una ventana.

La idea es sencilla: escoges qué sembrar, armas tu plan, sabes cuándo regar y vas anotando cómo te va.

## Qué hice

- Separé la página en pestañas, para no tener todo en una sola hoja larguísima: Inicio, Cultivos, Mi plan, Riego, Aprende, Casa viva, Bitácora y Clima/Mapa.
- Puse filtros en los cultivos según el sol, el espacio y la experiencia que tengas.
- Agregué una calculadora de riego y alarmas para que no se te pase regar.
- Hice una bitácora para anotar cuándo sembraste, regaste o cosechaste.
- Conecté el clima de Open-Meteo: buscas tu ciudad y te dice si hoy conviene regar o mejor no.

## Cómo va ahorita

La página funciona en **modo demo**: tu avance se guarda en tu propio navegador.

Después preparé la parte de AWS para que se pueda entrar con Google, guardar el avance en la nube y recibir un correo en las mañanas según el clima. Corregí el regreso del login, el guardado de la bitácora y el perfil que usan los correos. Todavía me falta desplegarlo y probarlo en AWS.

Las fotos de la bitácora aún no se guardan en la nube.

## Con qué está hecho

| Para qué | Qué usé |
|---|---|
| La página | HTML, CSS y JavaScript |
| Publicarla | AWS Amplify |
| Entrar con Google | Amazon Cognito |
| La API (conexión con el backend) | API Gateway y AWS Lambda con Python |
| Guardar datos | DynamoDB |
| Correos | EventBridge Scheduler y Amazon SES |
| Clima y mapa | Open-Meteo y Google Maps |
| Infraestructura | AWS SAM |

## Cómo está acomodado

- `frontend/`: la página.
- `backend/`: las funciones y la plantilla de AWS.
- `amplify.yml`: le dice a Amplify qué carpeta publicar.

## Lo que sigue

Desplegar el backend, probar todo desde el celular y después sumar las fotos.
