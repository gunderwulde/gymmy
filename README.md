# Gymmy

Aplicación web companion para entrenamientos de gimnasio, instalable como PWA y utilizable completamente sin conexión. La interfaz está en español y permite consultar y registrar el entrenamiento fácilmente desde el móvil.

Publicada en <https://gunderwulde.github.io/gymmy/>.

## Funcionalidad

- Máquinas y ejercicios típicos en una lista desplazable. Cada elemento incluye nombre e ilustración a la izquierda. La tarjeta no temporizada completa actúa como control para abrir un popup; allí se editan las variables, mostradas en una sola línea en la tarjeta, y se registra la serie con «Hecho».
- Las tarjetas temporizadas muestran el cronómetro y los datos de la actividad como texto. «Iniciar» está en la tarjeta; al pulsar la tarjeta fuera de sus botones se abre el popup para editar la variable complementaria. En marcha, la tarjeta ofrece «Pausar» y «Finalizar»; en pausa ofrece «Reanudar» y «Finalizar».
- Al pulsar «Hecho» se guarda en el historial una entrada por ejercicio con fecha y hora ISO, con los valores identificados por sus claves estables. Si ya existe una serie del mismo ejercicio en el mismo día (día local), se sobrescribe con los nuevos valores; las entradas de otros días no se tocan.
- Cada variable se inicializa con el valor editado guardado; si no existe, usa el último valor registrado para su clave y, en su defecto, el `default` del catálogo. El recordatorio muestra los valores con sus etiquetas y fecha.
- La lista empieza por lo que lleva más tiempo sin usarse: primero lo que no tiene historial (en el orden del catálogo) y después por último uso, del más antiguo al más reciente. El cardio (calentamiento: cinta, bicicleta, andar) cuenta como un solo ejercicio: al hacer cualquiera, todos bajan juntos al final y se tiñen como hechos; dentro del bloque va primero el que lleva más sin hacerse. Los ejercicios marcados «Evitar» van siempre al final, atenuados. Se reordena tras cada registro completado.
- El popup de cada ejercicio muestra arriba una gráfica de su progreso (1RM estimado como media de Epley y Brzycki con un máximo de 12 repeticiones, o duración en minutos para actividades temporizadas; un punto por día con el mejor valor). Las tarjetas de ejercicios ya hechos hoy se tiñen de rojizo.
- Desde la cabecera, «Compartir datos con la IA» exporta, como texto, un informe en Markdown (resumen, evolución y últimas sesiones por ejercicio, con una petición para que una IA sugiera mejoras) mediante la hoja de compartir del sistema (Web Share API, requiere HTTPS); si no está disponible, se descarga un archivo .md.
- La PWA instalada aparece como destino en la hoja de compartir del sistema (`share_target` GET con `title`, `text` y `url`). Al recibir datos se muestra el aviso «¡Datos recibidos!»; por ahora no se procesan.
- «Pegar plan de la IA» lee del portapapeles la respuesta de la IA (protocolo en `src/components/PlanImportDialog/README.md`), muestra una vista previa y, al confirmar, sustituye los valores editados por los objetivos (el historial no se toca). Cada tarjeta muestra «Objetivo: …». El plan define rutinas por días de la semana, que se ven en la vista previa y se devuelven en el `.md`, pero no cambian el orden de la lista ni hay que elegir rutina. Cada rutina empieza con un calentamiento que elige la IA entre las actividades temporizadas (cinta, bicicleta o andar), de 10 a 20 minutos; no es fijo ni tiene que ser la cinta. El `.md` pide a la IA que pregunte de una en una, con respuestas breves, y asume 3 días de gimnasio por semana. Si ya hay un plan aplicado, el `.md` incluye la sección «Mis rutinas actuales» (id, nombre, días y ejercicios) y pide a la IA conservar sus ids y nombres. Incluye las lesiones del usuario (labrum de cadera derecha con molestia en el trocánter; luxación de hombro izquierdo y epicondilitis de codo derecho sin molestias actuales; constante `INJURIES` en `src/exportMarkdown.ts`) y la IA puede marcar ejercicios a evitar (`avoid`), que la tarjeta muestra en rojo.
- «¿Cómo ha ido?» (cabecera) evalúa el último día entrenado con la IA de Groq: test de dolor en el trocánter, esfuerzo, ejercicios que molestaron y comentario. Envía a Groq las lesiones, esa sesión (con la vez anterior de cada ejercicio), las respuestas y los ejercicios ya evitados. Los cambios propuestos (objetivos y «Evitar») solo se aplican al confirmarlos y se fusionan con el plan actual. La clave gratuita la pega el usuario y se guarda solo en IndexedDB (tabla `settings`), de donde se puede borrar. Necesita internet.
- Las actividades temporizadas (cinta de correr, bicicleta estática) muestran `HH:MM:SS`. El tiempo se calcula con timestamps de reloj (`Date.now()` en milisegundos), no contando intervalos: mientras está en marcha se conserva el timestamp de inicio y se muestra el tiempo acumulado más la diferencia hasta ahora. Así, al reanudar la app después de que el móvil haya quedado en reposo, el tiempo transcurrido se actualiza correctamente. Al pausar, se suma el tramo transcurrido al acumulado y se guarda; al reanudar, se toma un nuevo timestamp de inicio sin perder lo acumulado. Al finalizar, se suma el último tramo y se guarda la duración. La cinta registra inclinación en porcentaje y la bicicleta resistencia. Solo puede haber una actividad temporizada en marcha a la vez.
- Las máquinas se distinguen visualmente de los ejercicios libres (etiqueta en la tarjeta). La lista se filtra por zona (Todos, Superiores, Inferiores y Cardio).

## Stack y estructura

- Vue 3 con TypeScript y Vite; Pinia para el estado de interfaz; Dexie.js sobre IndexedDB para los datos locales; `vite-plugin-pwa` para manifiesto, service worker y precaché.
- No hay archivos `.js` en el código fuente de la aplicación; Vite genera JavaScript empaquetado para el navegador. No se usa Axios ni otra librería HTTP externa. Las funciones locales funcionan sin conexión y sin credenciales; solo la evaluación con Groq usa la red.
- Los ejercicios propios (botón «+» de la cabecera: nombre, tipo, grupo, series con peso y repeticiones o temporizado) se guardan en la tabla `customExercises` de IndexedDB y se unen al catálogo base con imagen de relleno; solo se pueden crear, no editar ni borrar.
- No se usa LocalStorage ni cookies: valores editados, historial y sesión del cronómetro se guardan en IndexedDB.
- ESLint, Prettier y Vitest son herramientas de desarrollo. Las responsabilidades se separan entre componentes Vue, store Pinia, módulos de dominio testeables sin DOM y capa Dexie.
- Las únicas peticiones HTTP son las de la evaluación, encapsuladas en `GroqClient` (`src/ai/groqClient.ts`) con `fetch` nativo y la clave del usuario. Cualquier otra integración remota se encapsulará en `Back4AppClient` y nunca expondrá la Master Key.
- Para desarrollo local, ejecuta `npm run dev`; el service worker requiere un origen seguro como `localhost`, no `file://`.

- `index.html`, `styles.css`, `vite.config.ts` y configuración TypeScript en la raíz.
- `src/`: interfaz Vue, store Pinia, validación y orden del catálogo, persistencia Dexie y lógica del cronómetro.
- Interfaz dividida en componentes, cada uno en su directorio con su README (ver `src/README.md` y `src/components/README.md`): `App.vue` es un contenedor que compone `AppHeader` y `ExerciseList`, más `UpdateBanner`. `ExerciseList` usa `ExerciseCardSets` para ejercicios por series y `ExerciseCardTimed` para actividades temporizadas.
- `data/exercises.json`, `assets/exercises/` y `assets/icons/`.
- Vite copia el catálogo y todos los recursos locales a la salida de producción para incluirlos en el precaché completo de Workbox.

## Catálogo (`data/exercises.json`)

Máquinas y ejercicios típicos agrupados por zona (pecho, espalda, hombros, brazos, piernas, glúteos, core, cardio), con máquinas (prensa, polea, pec deck, jalón, remo…) y ejercicios libres (press banca, sentadilla, peso muerto, curl con mancuernas…).

```json
{
  "id": "press-banca",
  "name": "Press de banca",
  "type": "exercise",
  "tracking": "sets",
  "muscleGroup": "chest",
  "image": "assets/exercises/press-banca.svg",
  "v1": { "var": "peso", "txt": "Peso (kg)", "default": 20 },
  "v2": { "var": "repeticiones", "txt": "Repeticiones", "default": 10 }
}
```

- `type` es `machine` o `exercise`; `tracking` es opcional: `sets` (por defecto) o `time`. `image` puede apuntar a una imagen local `.svg` o `.webp`.
- Cada variable tiene la forma `{ "var": "peso", "txt": "Peso (kg)", "default": 20 }`: `var` es su clave estable para persistencia, `txt` su etiqueta visible en español y `default` un número inicial no negativo.
- Las actividades no temporizadas pueden definir `v1`, `v2` y `v3` (de una a tres variables). Las claves `var` no se repiten dentro de un mismo ejercicio. Las temporizadas pueden definir solo `v1` como dato complementario al cronómetro, o no definirla.
- Los ejercicios de fuerza ya incluyen `v1` para peso y `v2` para repeticiones. La cinta incluye `v1` inclinación (%), inicial 0; la bicicleta estática incluye `v1` resistencia, inicial 1.
- Los ejercicios no temporizados requieren de una a tres variables consecutivas (`v1`, `v2`, `v3`). Las temporizadas pueden definir solo `v1` como dato complementario o no definir ninguna variable. La clave `repeticiones` exige un valor inicial entero de al menos 1; los demás valores admiten decimales no negativos.
- Los `id` son únicos, estables y en kebab-case; nunca se renombran, porque el historial depende de ellos. Los textos visibles van en español.
- Hay una ilustración local por entrada. Las imágenes pueden ser SVG o WebP; cada `image` apunta a un archivo existente y no sobra ninguno. `curl-piernas.webp` y `presa-piernas.webp` ilustran Curl femoral y Prensa de piernas; también se añadieron las máquinas de gemelos y extensión de piernas.
- El catálogo se valida al cargarlo (campos obligatorios, tipos, `id` únicos) y, si es inválido, se muestra un error visible.

## Persistencia

- Valores editados, historial y sesión del cronómetro se guardan en IndexedDB con Dexie; los registros se escriben mediante transacciones. Los valores se guardan en mapas por clave `var`; las entradas temporizadas guardan la duración y, cuando exista, el valor de `v1`. La migración convierte automáticamente el historial y los valores antiguos de peso/repeticiones en las claves `peso` y `repeticiones`, conservando las entradas. La sesión temporizada persiste el id de la actividad, los milisegundos activos acumulados y el timestamp del tramo en marcha; cada pausa consolida el tramo antes de iniciar otro al continuar. Se solicita `navigator.storage.persist()`.
- El historial referencia los ejercicios por `id`. Si un `id` ya no existe en el catálogo, la entrada se conserva y se muestra con un nombre genérico.
- Si los datos guardados están corruptos, no se borran ni sobrescriben en silencio: se avisa al usuario y se conserva una copia de seguridad.
- El catálogo está separado del estado del usuario; actualizar el catálogo o la app nunca borra historial ni valores editados.
- Los datos solo existen en este dispositivo y navegador; borrar los datos locales elimina el historial.

## PWA y funcionamiento sin conexión

- Manifiesto, iconos (192, 512 y maskable) y service worker configurados para instalar la app y abrirla sin conexión tras la primera carga.
- Precaché en la instalación de todos los recursos de la experiencia principal: HTML, CSS, JS, `data/exercises.json`, ilustraciones, iconos y fuentes locales; no se cachea solo lo visitado.
- Cache-first para recursos estáticos, con navegación que responde `index.html` desde caché sin red.
- Sin CDN ni cuentas obligatorias; la única dependencia de red es la evaluación opcional con Groq.
- `vite-plugin-pwa` y Workbox precachean los archivos de la experiencia principal y administran la versión y limpieza de cachés. La app avisa cuando hay una actualización y espera a que el usuario la aplique.

## Interfaz y accesibilidad

- Diseño adaptable y táctil, con controles legibles en pantallas pequeñas.
- Cada variable del catálogo se muestra como un campo numérico con `txt` como etiqueta dentro del popup de la tarjeta; los valores vacíos, negativos o no numéricos no se guardan, y se acepta la coma decimal. Repeticiones es un entero ≥ 1.
- Los diálogos de las tarjetas se abren y cierran con teclado, tienen un título accesible y devuelven el foco a la tarjeta que los abrió. Los botones propios de las tarjetas (iniciar, pausar, reanudar y finalizar) mantienen su acción y no abren el popup al activarse.
- Ilustraciones con `loading="lazy"`, dimensiones fijas y a la izquierda del nombre, con texto alternativo útil; si falta una imagen se muestra un reemplazo local.
- La gráfica de progreso es accesible por teclado (flechas, Inicio, Fin) e incluye una tabla equivalente oculta visualmente.
- El resultado de guardar un registro y los errores se comunican de forma visible.

## Pruebas y calidad

- Pruebas unitarias de validación del catálogo, entradas de fuerza y tiempo, persistencia IndexedDB, selección de la última entrada, orden por último uso y cálculo/formato del cronómetro: `npm test`.
- Comprobaciones disponibles: `npm run typecheck`, `npm run lint`, `npm run format:check` y `npm run build`.
- Para probar localmente: `npm run dev` (no abrir con `file://`).
- Un workflow de GitHub Actions ejecuta las pruebas y publica en GitHub Pages al subir a `main` (Settings → Pages → Source → GitHub Actions).
