# `AppHeader`

Cabecera de la aplicación: un único bloque (hero) con la marca y la fecha.

## Contenido

- Marca: icono «G» y texto `gymmy.` (título `h1` con enlace de inicio y `aria-label`).
- Botón «Instalar»: solo visible cuando el navegador permite instalar la PWA.
- Botón «+» (`aria-label` «Crear un ejercicio nuevo»).
- Botón con icono de bocadillo (`aria-label` «Evaluar la sesión con la IA»): abre «¿Cómo ha ido?».
- Insignia circular «HOY» con la fecha actual en formato corto (p. ej. `09 OCT`), a la derecha. Es `aria-hidden`.

## Interfaz

| Prop          | Tipo      | Descripción                  |
| ------------- | --------- | ---------------------------- |
| `installable` | `boolean` | Muestra el botón «Instalar». |

| Evento            | Carga | Cuándo                           |
| ----------------- | ----- | -------------------------------- |
| `install`         | —     | Al pulsar «Instalar».            |
| `create-exercise` | —     | Al pulsar «+» (Nuevo ejercicio). |
| `evaluate`        | —     | Al pulsar «¿Cómo ha ido?».       |

## Reglas

- No accede al store: recibe todo por props y emite eventos. `App.vue` atiende los eventos.
- La fecha de «HOY» se calcula con `Intl.DateTimeFormat("es-ES")`.
- Es responsive: en pantallas bajas se reducen márgenes y tamaños.
