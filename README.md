# BALANCEA — Aplicación web con Docker

## Iniciar en Windows

1. Verifica que Docker Desktop esté iniciado.
2. Copia `.env.example` a `.env` y define contraseñas únicas para PostgreSQL y JWT.
3. Confirma que `MODEL_PATH` apunte al archivo GGUF de Ministral que tienes en Descargas.
4. Desde esta carpeta ejecuta `docker compose up --build`.
5. Abre [http://localhost:3001](http://localhost:3001).

La primera ejecución descarga las imágenes. Descarga el modelo GGUF por separado (no se incluye en este repositorio por su tamaño) y configura MODEL_PATH. El servicio de IA usa CPU por defecto y puede tardar en iniciar y responder. Los datos de cuentas se guardan en PostgreSQL, dentro del volumen persistente `balancea_data`; reiniciar o reconstruir contenedores no elimina ese volumen.

## Cuentas

Registra usuarios desde la pantalla de Crear cuenta. PostgreSQL guarda el nombre, perfil, plan seleccionado y fecha de alta. Las contraseñas se guardan como hash bcrypt; nunca se guardan en texto legible. El acceso de demostración `admin / 123456` ya no existe.

Los presupuestos y gastos de esta versión continúan guardándose en el navegador del usuario. El formulario de tarjeta y el cambio de plan funcionan en modo demostración: aceptan cualquier dato y actualizan el plan de la cuenta, pero no realizan cargos ni guardan datos de tarjeta. Para cobrar de verdad, conecta una pasarela de pagos y configura sus credenciales.

## Asistente financiero

El chat envía las preguntas al contenedor llama.cpp, que carga el modelo GGUF montado desde `MODEL_PATH`. Si el modelo aún está cargando, el chat mostrará que el servicio no está disponible y podrás intentar de nuevo. El contexto de presupuesto solo se envía al servicio local cuando la sesión está iniciada.

## Archivos principales

- `index.html`, `css/styles.css`, `js/app.js`: interfaz y lógica del presupuesto.
- `server.js`: API, autenticación, PostgreSQL y conexión al modelo local.
- `docker-compose.yml`: servicios de base de datos, modelo y web.
- `Dockerfile`: imagen del backend.

## Detener servicios

Ejecuta `docker compose down`. Los usuarios permanecen en el volumen PostgreSQL. Para borrar los datos de forma permanente, habría que eliminar también el volumen `balancea_data`.
