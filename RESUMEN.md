# Resumen del trabajo

Estado a 16 de diciembre de 2026.

## Funcionalidades nuevas

Ya están en `main`, salvo los arreglos de sesión y de la foto y los ejercicios personalizados, que están en `profile-community`.

### Entrenar juntos

- Invitaciones para entrenar con la misma rutina, desde una rutina, el editor o un entreno en curso. Caducan a los 30 minutos.
- Avisos emergentes para las solicitudes e invitaciones recibidas y aceptadas.
- Progreso del compañero en vivo: ejercicio actual, series, descanso y conexión.
- Hoja con el detalle del entreno del compañero y opción de salir de la sesión sin perder el entreno propio.

### Amigos y comunidad

- Solicitudes de amistad y búsqueda de usuarios.
- Comunidad reorganizada en torno a amigos, visibilidad y gente cercana.
- Ubicación GPS real con `expo-location`.
- Se puede ser visible sin tener un entreno activo.

### Perfil

- Foto de perfil, guardada en la base de datos.
- Color de acento a elegir.

### Entreno e historial

- Los valores de una serie pasan a las siguientes sin tocar, atenuados.
- Al terminar un entreno se cancelan todos los avisos de descanso.
- El historial usa solo el calendario, sin vista de lista.
- Drop sets, con un botón en cada ejercicio o tocando el número de la serie. No cuentan como serie anterior.
- Grupos, en Comunidad. Se entra solo con invitación de un amigo. Dentro hay un chat, los entrenos de cada miembro desde que entró y un ranking semanal por número de entrenos.
- Perfil de los amigos y compañeros de grupo: entrenos de la semana, mejores marcas y entrenos. En Perfil se puede dejar de mostrar los entrenos a los amigos; los compañeros de grupo ven solo los de después de unirse.
- Ejercicios personalizados, desde el selector de ejercicios. Son privados; si entrenas con alguien, los hace en ese entreno sin que se añadan a su lista.
- Récords personales nuevos en el resumen al terminar un entreno.
- Gráfica de líneas en el progreso de cada ejercicio, que se recorre con el dedo.
- Sugerencia de subir peso al cumplir todas las repeticiones y discos por lado al escribir el peso de la barra.
- Las series se completan en orden y cada una muestra su último resultado.

### Sesión

- La sesión se guarda en el almacenamiento seguro del móvil y se mantiene al cerrar la app.
- Abrir la app sin conexión, o perderla a mitad de uso, ya no cierra la sesión.

### Backend

- Migraciones de la `0002` a la `0011`: sesiones compartidas en vivo, invitaciones, fotos, visibilidad sin entreno, amistades, drop sets, ejercicios personalizados y grupos.
- Las inserciones simultáneas devuelven un conflicto en lugar de un error 500.
- La subida de fotos se ejecuta en el threadpool.

## Ajustes de interfaz

También en `main`.

- **Hoja del compañero:** se cierra arrastrando desde la cabecera o tirando desde el principio de la lista. El botón de salir ya no está en un pie fijo que tapaba los ejercicios, y el margen inferior es menor.
- **Scroll:** las pantallas cuyo contenido cabe entero ya no rebotan. Se mantiene el rebote en las largas y en las que se actualizan tirando hacia abajo.

## Despliegue

En `main`, desplegado en `lift.jmuniz.es`.

- `docker-compose.prod.yml` levanta PostgreSQL, la API y la app. La API aplica las migraciones y carga los ejercicios al arrancar.
- `frontend/Dockerfile` exporta la app para iOS y Android en JavaScript plano.
- `frontend/deploy/manifest.mjs` genera los manifiestos de Expo Updates y `frontend/deploy/server.mjs` los sirve junto a los bundles y recursos.
- `.env.prod.example` recoge las variables necesarias. El `.env` real no se sube.

Los pasos están en el [README](README.md#despliegue).

### Por qué no se usa `expo start`

En iPhone, Expo Go exige que el móvil y la CLI tengan la misma cuenta si el proyecto viene de un servidor de desarrollo, así que no sirve para compartir la app con la clase. EAS Update tampoco: solo abre proyectos propios o de la misma organización.

Por eso la app se sirve exportada, como una actualización publicada. Además, gasta unos 30 MB de RAM frente a los 700-800 MB del servidor de desarrollo.

Referencias: [inicio de sesión en Expo Go](https://docs.expo.dev/troubleshooting/expo-go-sign-in-required/) y [cambios de carga de proyectos](https://expo.dev/changelog/expo-go-loading-changes-may-2026).

## Comprobado

- Los 217 tests del backend y los 233 del frontend pasan.
- Los tipos y el lint del frontend no dan errores.
- La API de producción funciona en local detrás de Caddy con HTTPS.
- El servidor de la app entrega los bundles y todos los recursos de iOS y Android con el hash correcto.
- La versión exportada abre en Expo Go desde la red local.

## Pendiente

- [ ] Confirmar que abre en el iPhone de otra persona con su propia cuenta de Expo.
- [ ] Probar en un móvil la subida de la foto y que la sesión se mantiene al cerrar la app.
- [ ] Desplegar los arreglos de sesión y de la foto.
- [ ] Repetir la prueba con `exps://lift.jmuniz.es` y datos móviles.
- [ ] Generar el QR y probarlo con la cámara del iPhone.
- [ ] Preparar cuentas con historial y progreso para la demo.
- [ ] Grabar un vídeo de reserva.
- [ ] Avisar de que hay que tener Expo Go actualizado (SDK 58).
