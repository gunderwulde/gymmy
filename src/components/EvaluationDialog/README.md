# EvaluationDialog

Diálogo «¿Cómo ha ido?»: evalúa la última sesión con la IA de Groq. Se abre desde la cabecera con `open()`.

- Sin clave guardada pide la clave gratuita de Groq; se guarda solo en IndexedDB (tabla `settings`), nunca en el repositorio ni en el `.md` exportado, y se puede borrar.
- Test: dolor en el trocánter (0-10), esfuerzo (0-10), ejercicios que han molestado y comentario.
- Se envía a Groq: lesiones, ejercicios del último día entrenado (con la vez anterior), respuestas y ejercicios ya evitados. No se envía el historial completo.
- La respuesta se muestra como texto. Si propone cambios (`gymmy-plan` con `targets`/`avoid`), se listan y solo se aplican con «Aplicar cambios»; se fusionan con el plan actual sin borrar el resto.
- Necesita conexión; el resto de la app funciona sin ella.
- Presentacional: la petición llega por la prop `evaluate`. La red vive en `src/ai/groqClient.ts` y la lógica en `src/evaluation.ts`.
