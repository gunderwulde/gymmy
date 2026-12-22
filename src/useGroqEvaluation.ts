import { ref } from "vue";
import { askGroq } from "./ai/groqClient";
import { TOOLS } from "./aiTools";
import {
  buildEvaluationMessages,
  runEvaluation,
  type Evaluation,
  type Session,
  type SessionAnswers,
} from "./evaluation";
import {
  deleteApiKey,
  loadApiKey,
  loadInjuries,
  saveApiKey,
  saveInjuries,
} from "./storage/database";
import type { Exercise } from "./types";

/** Clave de Groq (solo en IndexedDB de este dispositivo) y petición. */
export function useGroqEvaluation() {
  const hasKey = ref(false);

  const injuries = ref<string[]>([]);

  async function refreshInjuries() {
    injuries.value = await loadInjuries();
  }

  async function refreshKey() {
    hasKey.value = Boolean(await loadApiKey());
  }

  async function saveKey(key: string) {
    await saveApiKey(key.trim());
    await refreshKey();
  }

  async function clearKey() {
    await deleteApiKey();
    await refreshKey();
  }

  async function evaluate(
    session: Session,
    answers: SessionAnswers,
    catalog: Exercise[],
    disabled: Record<string, string>,
  ): Promise<Evaluation> {
    const key = await loadApiKey();
    if (!key) throw new Error("Falta la clave de Groq.");
    return runEvaluation(
      buildEvaluationMessages(
        session,
        answers,
        catalog,
        disabled,
        await loadInjuries(),
      ),
      catalog,
      disabled,
      (messages, toolChoice) => askGroq(key, messages, TOOLS, toolChoice),
    );
  }

  return {
    hasKey,
    injuries,
    refreshInjuries,
    saveInjuries,
    refreshKey,
    saveKey,
    clearKey,
    evaluate,
  };
}
