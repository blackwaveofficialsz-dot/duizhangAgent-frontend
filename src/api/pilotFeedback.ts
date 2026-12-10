import { apiFetch } from './client';

export type PilotFeedbackCategory =
  | 'useful'
  | 'useless'
  | 'missing_feature'
  | 'ux_issue'
  | 'bug';

export interface PilotFeedbackPayload {
  session_id?: string | null;
  run_id?: string | null;
  message_id?: string | null;
  category: PilotFeedbackCategory;
  rating?: number | null;
  comment?: string;
}

export interface PilotFeedbackRecord {
  id: string;
  workspace_id?: string | null;
  tenant_id?: string | null;
  user_id?: string | null;
  session_id?: string | null;
  run_id?: string | null;
  message_id?: string | null;
  category: PilotFeedbackCategory;
  rating?: number | null;
  comment?: string | null;
  created_at: string;
}

export async function submitPilotFeedback(
  payload: PilotFeedbackPayload,
): Promise<PilotFeedbackRecord> {
  const res = await apiFetch('/api/v1/pilot/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message ?? data.detail ?? '反馈提交失败');
  }
  return await res.json() as PilotFeedbackRecord;
}
