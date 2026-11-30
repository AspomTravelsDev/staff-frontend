import * as actions from "./probation.actions";
import { callAction, type ActionData } from "./action-result";

export type * from "./probation.actions";

export async function getMyProbation(
  ...args: Parameters<typeof actions.getMyProbation>
): Promise<ActionData<Awaited<ReturnType<typeof actions.getMyProbation>>>> {
  return callAction(() => actions.getMyProbation(...args));
}

export async function getProbationDashboard(
  ...args: Parameters<typeof actions.getProbationDashboard>
): Promise<ActionData<Awaited<ReturnType<typeof actions.getProbationDashboard>>>> {
  return callAction(() => actions.getProbationDashboard(...args));
}

export async function getUserProbationHistory(
  ...args: Parameters<typeof actions.getUserProbationHistory>
): Promise<ActionData<Awaited<ReturnType<typeof actions.getUserProbationHistory>>>> {
  return callAction(() => actions.getUserProbationHistory(...args));
}

export async function createCustomProbation(
  ...args: Parameters<typeof actions.createCustomProbation>
): Promise<ActionData<Awaited<ReturnType<typeof actions.createCustomProbation>>>> {
  return callAction(() => actions.createCustomProbation(...args));
}

export async function reviewProbationRecord(
  ...args: Parameters<typeof actions.reviewProbationRecord>
): Promise<ActionData<Awaited<ReturnType<typeof actions.reviewProbationRecord>>>> {
  return callAction(() => actions.reviewProbationRecord(...args));
}

export async function confirmEmployee(
  ...args: Parameters<typeof actions.confirmEmployee>
): Promise<ActionData<Awaited<ReturnType<typeof actions.confirmEmployee>>>> {
  return callAction(() => actions.confirmEmployee(...args));
}

export async function syncProbationRecords(
  ...args: Parameters<typeof actions.syncProbationRecords>
): Promise<ActionData<Awaited<ReturnType<typeof actions.syncProbationRecords>>>> {
  return callAction(() => actions.syncProbationRecords(...args));
}

export async function triggerProbationReminders(
  ...args: Parameters<typeof actions.triggerProbationReminders>
): Promise<ActionData<Awaited<ReturnType<typeof actions.triggerProbationReminders>>>> {
  return callAction(() => actions.triggerProbationReminders(...args));
}

export async function getSupervisorProbationEvaluations(
  ...args: Parameters<typeof actions.getSupervisorProbationEvaluations>
): Promise<ActionData<Awaited<ReturnType<typeof actions.getSupervisorProbationEvaluations>>>> {
  return callAction(() => actions.getSupervisorProbationEvaluations(...args));
}

export async function getProbationEvaluation(
  ...args: Parameters<typeof actions.getProbationEvaluation>
): Promise<ActionData<Awaited<ReturnType<typeof actions.getProbationEvaluation>>>> {
  return callAction(() => actions.getProbationEvaluation(...args));
}

export async function initiateProbationEvaluation(
  ...args: Parameters<typeof actions.initiateProbationEvaluation>
): Promise<ActionData<Awaited<ReturnType<typeof actions.initiateProbationEvaluation>>>> {
  return callAction(() => actions.initiateProbationEvaluation(...args));
}

export async function submitSupervisorEvaluation(
  ...args: Parameters<typeof actions.submitSupervisorEvaluation>
): Promise<ActionData<Awaited<ReturnType<typeof actions.submitSupervisorEvaluation>>>> {
  return callAction(() => actions.submitSupervisorEvaluation(...args));
}

export async function submitHrEvaluationReview(
  ...args: Parameters<typeof actions.submitHrEvaluationReview>
): Promise<ActionData<Awaited<ReturnType<typeof actions.submitHrEvaluationReview>>>> {
  return callAction(() => actions.submitHrEvaluationReview(...args));
}
