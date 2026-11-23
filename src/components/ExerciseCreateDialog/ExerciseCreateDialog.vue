<script setup lang="ts">
import { ref } from "vue";
import {
  GROUP_OPTIONS,
  MAX_NAME_LENGTH,
  buildCustomExercise,
  type NewExerciseInput,
} from "../../customExercise";
import type { Exercise } from "../../types";

const props = defineProps<{ catalog: Exercise[] }>();
const emit = defineEmits<{ create: [exercise: Exercise] }>();

const dialog = ref<HTMLDialogElement | null>(null);
const error = ref("");

function emptyForm(): NewExerciseInput {
  return {
    name: "",
    type: "machine",
    muscleGroup: "chest",
    tracking: "sets",
    weight: "20",
    reps: "10",
    timedVariable: "none",
  };
}

const form = ref<NewExerciseInput>(emptyForm());

function open() {
  form.value = emptyForm();
  error.value = "";
  if (!dialog.value?.open) dialog.value?.showModal();
}

function submit() {
  const result = buildCustomExercise(form.value, props.catalog);
  if (!result.ok) {
    error.value = result.error;
    return;
  }
  emit("create", result.exercise);
  dialog.value?.close();
}

defineExpose({ open });
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="create-dialog"
      aria-labelledby="create-title"
      @cancel.prevent="dialog?.close()"
    >
      <form class="create-form" novalidate @submit.prevent="submit">
        <div class="create-header">
          <h2 id="create-title">Nuevo ejercicio</h2>
          <button
            class="create-close"
            type="button"
            aria-label="Cerrar"
            @click="dialog?.close()"
          >
            ×
          </button>
        </div>

        <label class="create-field">
          Nombre
          <input
            v-model="form.name"
            type="text"
            autocomplete="off"
            :maxlength="MAX_NAME_LENGTH"
            required
          />
        </label>

        <label class="create-field">
          Tipo
          <select v-model="form.type">
            <option value="machine">Máquina</option>
            <option value="exercise">Libre</option>
          </select>
        </label>

        <label class="create-field">
          Grupo muscular
          <select v-model="form.muscleGroup">
            <option
              v-for="group in GROUP_OPTIONS"
              :key="group.id"
              :value="group.id"
            >
              {{ group.label }}
            </option>
          </select>
        </label>

        <label class="create-field">
          Modo
          <select v-model="form.tracking">
            <option value="sets">Series (peso y repeticiones)</option>
            <option value="time">Temporizado</option>
          </select>
        </label>

        <div v-if="form.tracking === 'sets'" class="create-row">
          <label class="create-field">
            Peso inicial (kg)
            <input
              v-model="form.weight"
              type="text"
              inputmode="decimal"
              autocomplete="off"
            />
          </label>
          <label class="create-field">
            Repeticiones iniciales
            <input
              v-model="form.reps"
              type="text"
              inputmode="numeric"
              autocomplete="off"
            />
          </label>
        </div>

        <label v-else class="create-field">
          Variable opcional
          <select v-model="form.timedVariable">
            <option value="none">Ninguna</option>
            <option value="inclinacion">Inclinación (%)</option>
            <option value="resistencia">Resistencia</option>
          </select>
        </label>

        <p v-if="error" class="create-error" role="alert">{{ error }}</p>

        <div class="create-actions">
          <button
            class="create-secondary"
            type="button"
            @click="dialog?.close()"
          >
            Cancelar
          </button>
          <button class="create-primary" type="submit">Crear</button>
        </div>
      </form>
    </dialog>
  </Teleport>
</template>

<style scoped>
.create-dialog {
  width: min(440px, calc(100% - 28px));
  max-height: 90dvh;
  margin: auto;
  padding: 20px;
  overflow: auto;
  border: 1px solid #3a493e;
  border-radius: 18px;
  background: #151d17;
  color: var(--text);
  box-shadow: 0 24px 90px #000a;
}

.create-dialog::backdrop {
  background: #080c09c9;
  backdrop-filter: blur(4px);
}

.create-form {
  display: grid;
  gap: 12px;
}

.create-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.create-header h2 {
  margin: 0;
  font-size: 20px;
}

.create-close {
  width: 44px;
  height: 44px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--panel);
  color: var(--muted);
  cursor: pointer;
  font-size: 22px;
}

.create-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.create-field {
  min-width: 0;
  display: grid;
  gap: 4px;
  color: var(--muted);
  font-size: 13px;
}

.create-field input,
.create-field select {
  width: 100%;
  height: 46px;
  padding: 0 10px;
  border: 1px solid #35433a;
  border-radius: 8px;
  background: #111813;
  color: var(--text);
  font-size: 16px;
}

.create-field input:focus,
.create-field select:focus {
  border-color: var(--accent);
  outline: 0;
}

.create-error {
  margin: 0;
  color: var(--danger);
  font-size: 13px;
}

.create-actions {
  display: flex;
  gap: 8px;
}

.create-primary,
.create-secondary {
  min-height: 48px;
  flex: 1;
  border-radius: 10px;
  cursor: pointer;
  font-size: 15px;
  font-weight: 800;
}

.create-primary {
  border: 0;
  background: var(--accent);
  color: #17220f;
}

.create-secondary {
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--text);
}
</style>
