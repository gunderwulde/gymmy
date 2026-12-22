# EvaluationDialog

Diálogo «¿Cómo ha ido?»: evalúa la última sesión con la IA de Groq. Se abre desde la cabecera con `open()`.

- «Mis dolencias» (`InjuriesEditor.vue`): desplegable para editar, añadir y quitar dolencias; se guardan en IndexedDB (tabla `settings`). Disponible aunque no haya sesión ni clave.
- Sin clave guardada pide la clave gratuita de Groq; se guarda solo en IndexedDB (tabla `settings`), nunca en el repositorio, y se puede borrar.
- Test: dolor o molestias (0-10), esfuerzo (0-10), ejercicios que han molestado y comentario o petición.
- Se envía a Groq: dolencias, catálogo con el estado de cada ejercicio, ejercicios del último día entrenado (con la vez anterior) y respuestas. No se envía el historial completo.
- La IA propone cambios con funciones: cambiar el objetivo, desactivar o activar un ejercicio.
- Al responder la IA se cierra el diálogo y salen avisos (`EvaluationToasts.vue`) de uno en uno: primero las indicaciones («Entendido») y después cada cambio («Aceptar» o «Rechazar»). No desaparecen solos; la × descarta los que queden. Nada se aplica sin consentimiento. Un objetivo de un ejercicio desactivado exige haber aceptado antes su activación.
- Necesita conexión; el resto de la app funciona sin ella.
- Presentacional: la petición llega por la prop `evaluate` y cada cambio se aplica con `accept`. La red vive en `src/ai/groqClient.ts`, las funciones en `src/aiTools.ts` y el bucle en `src/evaluation.ts`.
