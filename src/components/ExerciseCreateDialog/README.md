# ExerciseCreateDialog

Diálogo modal (`<dialog>`) para crear un ejercicio nuevo desde el móvil. Se abre con el botón «+» de la cabecera mediante `open()`.

- Campos: nombre, tipo (máquina/libre), grupo muscular, modo (series o temporizado).
- Series: peso inicial (kg) y repeticiones iniciales. Temporizado: variable opcional (ninguna, inclinación o resistencia).
- La validación y la construcción del ejercicio viven en `src/customExercise.ts` (sin DOM, con tests). El id se genera a partir del nombre y es único e inmutable.
- Emite `create` con el `Exercise` ya validado; el store lo guarda en IndexedDB (tabla `customExercises`) y lo añade al catálogo.
- Imagen: icono de relleno `assets/icons/image-placeholder.svg`.
- Solo permite crear: no edita ni borra ejercicios.
