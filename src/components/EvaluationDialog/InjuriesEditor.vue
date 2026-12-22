<script setup lang="ts">
import { ref, watch } from "vue";

const props = defineProps<{ injuries: string[] }>();
const emit = defineEmits<{ save: [injuries: string[]] }>();

let nextId = 0;
const rows = ref<Array<{ id: number; text: string }>>([]);
watch(
  () => props.injuries,
  (injuries) => {
    rows.value = injuries.map((text) => ({ id: (nextId += 1), text }));
  },
  { immediate: true },
);

function add() {
  rows.value.push({ id: (nextId += 1), text: "" });
}

function save() {
  emit("save", rows.value.map((row) => row.text.trim()).filter(Boolean));
}

function remove(id: number) {
  rows.value = rows.value.filter((row) => row.id !== id);
  save();
}
</script>

<template>
  <details class="injuries">
    <summary>Mis dolencias</summary>
    <div v-for="(row, index) in rows" :key="row.id" class="injury">
      <textarea
        v-model="row.text"
        rows="3"
        maxlength="300"
        :aria-label="`Dolencia ${index + 1}`"
        placeholder="P. ej. rodilla izquierda: molesta al flexionar"
        @change="save"
      />
      <button type="button" @click="remove(row.id)">Quitar</button>
    </div>
    <button type="button" @click="add">Añadir dolencia</button>
    <p>Se guardan en este dispositivo y se envían a Groq al evaluar.</p>
  </details>
</template>

<style scoped>
.injuries {
  margin-bottom: 12px;
  font-size: 14px;
}

.injuries summary {
  min-height: 44px;
  display: list-item;
  align-content: center;
  color: var(--muted);
  cursor: pointer;
}

.injury {
  display: grid;
  gap: 4px;
  margin-bottom: 10px;
}

.injury textarea {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #35433a;
  border-radius: 8px;
  background: #111813;
  color: var(--text);
  font-size: 16px;
}

.injuries button {
  min-height: 40px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text);
  cursor: pointer;
}

.injuries > button {
  width: 100%;
}

.injuries p {
  color: var(--muted);
  font-size: 13px;
}
</style>
