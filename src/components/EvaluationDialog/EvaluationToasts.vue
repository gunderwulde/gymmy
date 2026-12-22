<script setup lang="ts">
import { computed, ref } from "vue";
import type { Proposal } from "../../aiTools";

/** Sin `proposal` es una indicación; con ella, un cambio que aprobar. */
export interface Toast {
  title: string;
  detail: string;
  proposal?: Proposal;
}

const props = defineProps<{
  toasts: Toast[];
  disabled: Record<string, string>;
  accept: (proposal: Proposal) => Promise<boolean>;
}>();

const index = ref(0);
const saving = ref(false);
const failed = ref(false);
const toast = computed(() => props.toasts[index.value]);
/** Un objetivo de un ejercicio desactivado exige aceptar antes la activación. */
const blocked = computed(() => {
  const proposal = toast.value?.proposal;
  return proposal?.type === "change" && proposal.exerciseId in props.disabled;
});

function next() {
  failed.value = false;
  index.value += 1;
}

async function confirm(proposal: Proposal) {
  if (saving.value) return;
  saving.value = true;
  const saved = await props.accept(proposal);
  saving.value = false;
  if (saved) next();
  else failed.value = true;
}
</script>

<template>
  <aside v-if="toast" class="toast" role="status" aria-live="polite">
    <div class="toast-top">
      <span>{{ index + 1 }} de {{ toasts.length }}</span>
      <button
        type="button"
        aria-label="Cerrar avisos"
        @click="index = toasts.length"
      >
        ×
      </button>
    </div>
    <strong>{{ toast.title }}</strong>
    <span v-if="toast.detail" class="toast-detail">{{ toast.detail }}</span>
    <span v-if="toast.proposal?.reason" class="toast-reason">
      {{ toast.proposal.reason }}
    </span>
    <span v-if="blocked" class="toast-reason">
      Está desactivado: no se puede cambiar sin activarlo.
    </span>
    <span v-if="failed" class="toast-error" role="alert">
      No se pudo aplicar el cambio.
    </span>
    <div class="toast-actions">
      <template v-if="toast.proposal">
        <button type="button" :disabled="saving" @click="next">Rechazar</button>
        <button
          class="toast-primary"
          type="button"
          :disabled="saving || blocked"
          @click="confirm(toast.proposal)"
        >
          Aceptar
        </button>
      </template>
      <button v-else class="toast-primary" type="button" @click="next">
        Entendido
      </button>
    </div>
  </aside>
</template>

<style scoped>
.toast {
  position: fixed;
  z-index: 40;
  right: 12px;
  bottom: calc(env(safe-area-inset-bottom) + 12px);
  left: 12px;
  max-width: 440px;
  max-height: 60dvh;
  margin-inline: auto;
  padding: 8px 14px 14px;
  display: grid;
  gap: 6px;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--accent);
  border-radius: 16px;
  background: #151d17;
  color: var(--text);
  box-shadow: 0 16px 60px #000c;
  overflow-wrap: anywhere;
}

.toast-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--muted);
  font-size: 12px;
}

.toast-top button {
  width: 44px;
  height: 36px;
  border: 0;
  background: none;
  color: var(--muted);
  cursor: pointer;
  font-size: 22px;
}

.toast-detail {
  color: var(--accent);
}

.toast-reason {
  color: var(--muted);
  font-size: 13px;
}

.toast-error {
  color: var(--danger);
  font-size: 13px;
}

.toast-actions {
  display: flex;
  gap: 8px;
  margin-top: 6px;
}

.toast-actions button {
  min-height: 48px;
  flex: 1;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--panel);
  color: var(--text);
  cursor: pointer;
  font-size: 15px;
  font-weight: 800;
}

.toast-actions .toast-primary {
  border: 0;
  background: var(--accent);
  color: #17220f;
}

.toast-actions button:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
