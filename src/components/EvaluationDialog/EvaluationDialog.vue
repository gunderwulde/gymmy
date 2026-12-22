<script setup lang="ts">
import { computed, ref } from "vue";
import { lastSession, type Evaluation, type Session } from "../../evaluation";
import type { SessionAnswers } from "../../evaluation";
import { planChanges, type Plan } from "../../plan";
import type { Exercise, HistoryEntry } from "../../types";

const props = defineProps<{
  catalog: Exercise[];
  history: HistoryEntry[];
  values: Record<string, Record<string, string>>;
  hasKey: boolean;
  evaluate: (session: Session, answers: SessionAnswers) => Promise<Evaluation>;
}>();
const emit = defineEmits<{
  "save-key": [key: string];
  "clear-key": [];
  apply: [adjustment: Plan];
}>();

const dialog = ref<HTMLDialogElement | null>(null);
const session = ref<Session | null>(null);
const key = ref("");
const hipPain = ref(0);
const effort = ref(5);
const bothered = ref<string[]>([]);
const comment = ref("");
const loading = ref(false);
const error = ref("");
const result = ref<Evaluation | null>(null);
/** Descarta la respuesta de una petición anterior si se reabre el diálogo. */
let request = 0;

const changes = computed(() =>
  result.value?.adjustment
    ? planChanges(result.value.adjustment, props.catalog, props.values)
    : [],
);
const avoided = computed(() =>
  Object.entries(result.value?.adjustment?.avoid ?? {}).map(([id, reason]) => ({
    id,
    name: props.catalog.find((item) => item.id === id)?.name ?? id,
    reason,
  })),
);

function open() {
  request += 1;
  session.value = lastSession(props.catalog, props.history);
  key.value = "";
  hipPain.value = 0;
  effort.value = 5;
  bothered.value = [];
  comment.value = "";
  loading.value = false;
  error.value = "";
  result.value = null;
  if (!dialog.value?.open) dialog.value?.showModal();
}

function saveKey() {
  if (!key.value.trim()) return;
  emit("save-key", key.value);
  key.value = "";
}

async function submit() {
  if (!session.value || loading.value) return;
  const current = (request += 1);
  loading.value = true;
  error.value = "";
  try {
    const evaluation = await props.evaluate(session.value, {
      hipPain: hipPain.value,
      effort: effort.value,
      bothered: [...bothered.value],
      comment: comment.value,
    });
    if (current === request) result.value = evaluation;
  } catch (cause) {
    if (current === request) {
      error.value = cause instanceof Error ? cause.message : "Error.";
    }
  } finally {
    if (current === request) loading.value = false;
  }
}

function apply() {
  if (!result.value?.adjustment) return;
  emit("apply", result.value.adjustment);
  dialog.value?.close();
}

defineExpose({ open });
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="eval-dialog"
      aria-labelledby="eval-title"
      @cancel.prevent="dialog?.close()"
    >
      <div class="eval-header">
        <h2 id="eval-title">¿Cómo ha ido?</h2>
        <button
          class="eval-close"
          type="button"
          aria-label="Cerrar"
          @click="dialog?.close()"
        >
          ×
        </button>
      </div>

      <p v-if="!session" class="eval-hint">
        Todavía no hay ningún ejercicio registrado.
      </p>

      <form v-else-if="!hasKey" class="eval-form" @submit.prevent="saveKey">
        <p class="eval-hint">
          Crea una clave gratuita en console.groq.com (API Keys) y pégala aquí.
          Se guarda solo en este dispositivo. Al evaluar, tus lesiones, la
          sesión y tus respuestas se envían a Groq.
        </p>
        <label class="eval-field">
          Clave de Groq
          <input v-model="key" type="password" autocomplete="off" />
        </label>
        <button class="eval-primary" type="submit">Guardar clave</button>
      </form>

      <template v-else-if="result">
        <p class="eval-reply">{{ result.text }}</p>
        <template v-if="result.adjustment">
          <h3 class="eval-subtitle">Cambios propuestos</h3>
          <ul class="eval-list">
            <li v-for="change in changes" :key="change.exerciseId">
              <strong>{{ change.name }}</strong>
              <span>{{ change.before || "—" }}</span>
              <span class="eval-after">→ {{ change.after }}</span>
            </li>
            <li v-for="item in avoided" :key="item.id" class="eval-avoid">
              <strong>{{ item.name }}</strong>
              <span>Evitar: {{ item.reason || "por tus lesiones" }}</span>
            </li>
          </ul>
        </template>
        <ul v-if="result.warnings.length" class="eval-hint">
          <li v-for="warning in result.warnings" :key="warning">
            {{ warning }}
          </li>
        </ul>
        <div class="eval-actions">
          <button class="eval-secondary" type="button" @click="dialog?.close()">
            {{ result.adjustment ? "No cambiar nada" : "Cerrar" }}
          </button>
          <button
            v-if="result.adjustment"
            class="eval-primary"
            type="button"
            @click="apply"
          >
            Aplicar cambios
          </button>
        </div>
      </template>

      <form v-else class="eval-form" @submit.prevent="submit">
        <p class="eval-hint">Sesión del {{ session.day }}.</p>
        <label class="eval-field">
          Dolor en el trocánter: {{ hipPain }}/10
          <input v-model.number="hipPain" type="range" min="0" max="10" />
        </label>
        <label class="eval-field">
          Esfuerzo: {{ effort }}/10
          <input v-model.number="effort" type="range" min="0" max="10" />
        </label>
        <fieldset class="eval-checks">
          <legend>¿Alguno te ha molestado?</legend>
          <label v-for="item in session.items" :key="item.exercise.id">
            <input
              v-model="bothered"
              type="checkbox"
              :value="item.exercise.id"
            />
            {{ item.exercise.name }}
          </label>
        </fieldset>
        <label class="eval-field">
          Comentario (opcional)
          <textarea v-model="comment" rows="2" maxlength="500" />
        </label>
        <p v-if="error" class="eval-error" role="alert">{{ error }}</p>
        <button class="eval-primary" type="submit" :disabled="loading">
          {{ loading ? "Preguntando a Groq…" : "Evaluar con Groq" }}
        </button>
        <button class="eval-link" type="button" @click="emit('clear-key')">
          Borrar la clave guardada
        </button>
      </form>
    </dialog>
  </Teleport>
</template>

<style scoped>
.eval-dialog {
  width: min(440px, calc(100% - 28px));
  max-height: 90dvh;
  margin: auto;
  padding: 20px;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid #3a493e;
  border-radius: 18px;
  background: #151d17;
  color: var(--text);
  box-shadow: 0 24px 90px #000a;
}

.eval-dialog::backdrop {
  background: #080c09c9;
  backdrop-filter: blur(4px);
}

.eval-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.eval-header h2 {
  margin: 0;
  font-size: 20px;
}

.eval-close {
  width: 44px;
  height: 44px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--panel);
  color: var(--muted);
  cursor: pointer;
  font-size: 22px;
}

.eval-form {
  display: grid;
  gap: 12px;
}

.eval-field {
  display: grid;
  gap: 4px;
  color: var(--muted);
  font-size: 14px;
}

.eval-field input,
.eval-field textarea {
  width: 100%;
  min-height: 44px;
  border: 1px solid #35433a;
  border-radius: 8px;
  background: #111813;
  color: var(--text);
  font-size: 16px;
}

.eval-field input[type="range"] {
  border: 0;
  background: none;
  accent-color: var(--accent);
}

.eval-field input[type="password"],
.eval-field textarea {
  padding: 8px 10px;
}

.eval-checks {
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 14px;
}

.eval-checks legend {
  margin-bottom: 4px;
  color: var(--muted);
}

.eval-checks label {
  min-height: 40px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.eval-checks input {
  width: 20px;
  height: 20px;
  accent-color: var(--accent);
}

.eval-hint {
  margin: 0 0 4px;
  color: var(--muted);
  font-size: 13px;
}

.eval-reply {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 15px;
  line-height: 1.5;
}

.eval-subtitle {
  font-size: 15px;
}

.eval-list {
  margin: 0 0 12px;
  padding: 0;
  display: grid;
  gap: 8px;
  list-style: none;
  font-size: 13px;
}

.eval-list li {
  display: grid;
  gap: 2px;
}

.eval-after {
  color: var(--accent);
}

.eval-avoid span,
.eval-error {
  color: var(--danger);
}

.eval-error {
  margin: 0;
  font-size: 13px;
}

.eval-actions {
  display: flex;
  gap: 8px;
}

.eval-primary,
.eval-secondary {
  min-height: 48px;
  flex: 1;
  border-radius: 10px;
  cursor: pointer;
  font-size: 15px;
  font-weight: 800;
}

.eval-primary {
  border: 0;
  background: var(--accent);
  color: #17220f;
}

.eval-primary:disabled {
  cursor: wait;
  opacity: 0.6;
}

.eval-secondary {
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--text);
}

.eval-link {
  min-height: 40px;
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
  font-size: 13px;
  text-decoration: underline;
}
</style>
