import { ref } from "vue";
import { askGroq } from "./ai/groqClient";
import {
  buildEvaluationMessages,
  parseEvaluation,
  type Evaluation,
  type Session,
  type SessionAnswers,
} from "./evaluation";
import { deleteApiKey, loadApiKey, saveApiKey } from "./storage/database";
import type { Exercise } from "./types";

/** Clave de Groq (solo en IndexedDB de este dispositivo) y petición. */
export function useGroqEvaluation() {
  const hasKey = ref(false);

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
    avoid: Record<string, string>,
  ): Promise<Evaluation> {
    const key = await loadApiKey();
    if (!key) throw new Error("Falta la clave de Groq.");
    const reply = await askGroq(
      key,
      buildEvaluationMessages(session, answers, avoid),
    );
    return parseEvaluation(reply, catalog, avoid);
  }

  return { hasKey, refreshKey, saveKey, clearKey, evaluate };
}
