import { apiFetch } from './client';

export type DashboardMode = 'auto' | 'enabled' | 'disabled';
export type PersonalTokenTier = 'strict' | 'standard' | 'relaxed';

export interface SubOrgItem {
  id: string;
  workspace_id: string;
  name: string;
  brand_name?: string;
  agent_name: string;
  industry_template_id?: string | null;
  industry_code?: string | null;
  industry_template_version?: number;
  allocated_seats: number;
  used_seats: number;
  dashboard_mode: DashboardMode;
  is_default: boolean;
  status: string;
  agent_config_json?: Record<string, unknown>;
  token_limit_monthly?: number | null;
}

export interface WorkspaceOverview {
  id: string;
  name: string;
  workspace_code: string;
  owner_user_id: string | null;
  industry_template_id?: string | null;
  industry_code?: string | null;
  seat_pool_total: number;
  seat_pool_allocated: number;
  seat_pool_available?: number;
  token_balance: number;
  quota_enforcement_mode: 'soft_alert' | 'hard_block';
  status: string;
  sub_orgs: SubOrgItem[];
}

export interface CreateSubOrgPayload {
  name: string;
  agent_name?: string;
  industry_code?: string;
  allocated_seats: number;
  dashboard_mode?: DashboardMode;
}

export interface UpdateSubOrgPayload {
  name?: string;
  agent_name?: string;
  dashboard_mode?: DashboardMode;
  agent_config_json?: Record<string, unknown>;
}

export interface TransferSeatsPayload {
  from_sub_org_id: string | null;
  to_sub_org_id: string | null;
  seats: number;
}

export interface CreateInvitationPayload {
  role?: 'admin' | 'member';
  max_uses?: number;
  expires_in_days?: number;
  invite_email?: string;
}

export interface InvitationResult {
  id: string;
  invite_token: string;
  invite_url?: string;
  max_uses: number;
  used_count: number;
  expires_at: string;
  role: string;
}

export interface WorkspaceUsageSummary {
  workspace_id: string;
  workspace_name?: string;
  token_balance: number;
  quota_enforcement_mode: 'soft_alert' | 'hard_block';
  total_calls: number;
  total_input_tokens: number;
  total_cache_read_tokens: number;
  total_output_tokens: number;
  total_tokens: number;
  total_cost_yuan: string;
  sub_org_breakdown: Array<{
    sub_org_id: string;
    sub_org_name: string;
    total_calls: number;
    total_tokens: number;
    cost_yuan: string;
  }>;
}

export interface WorkspaceMemberUsageItem {
  user_id: string;
  username: string;
  display_name?: string | null;
  sub_org_id?: string | null;
  sub_org_name?: string | null;
  role?: string;
  personal_token_tier: PersonalTokenTier;
  personal_token_limit_daily?: number | null;
  total_calls: number;
  total_tokens: number;
  cost_yuan: string;
}

export interface WorkspaceMemberUsageResponse {
  workspace_id: string;
  items: WorkspaceMemberUsageItem[];
}

async function parseJsonOrThrow<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message ?? data.detail ?? fallback);
  }
  return await res.json() as T;
}

export async function getWorkspaceOverview(workspaceId: string): Promise<WorkspaceOverview> {
  const res = await apiFetch(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}`);
  return parseJsonOrThrow<WorkspaceOverview>(res, '加载工作空间概览失败');
}

export async function createSubOrg(
  workspaceId: string,
  payload: CreateSubOrgPayload,
): Promise<SubOrgItem> {
  const res = await apiFetch(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/sub-orgs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<SubOrgItem>(res, '创建子组织失败');
}

export async function updateSubOrg(
  workspaceId: string,
  subOrgId: string,
  payload: UpdateSubOrgPayload,
): Promise<SubOrgItem> {
  const res = await apiFetch(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/sub-orgs/${encodeURIComponent(subOrgId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJsonOrThrow<SubOrgItem>(res, '更新子组织失败');
}

export async function deleteSubOrg(workspaceId: string, subOrgId: string): Promise<void> {
  const res = await apiFetch(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/sub-orgs/${encodeURIComponent(subOrgId)}`,
    { method: 'DELETE' },
  );
  await parseJsonOrThrow<unknown>(res, '删除子组织失败');
}

export async function transferSeats(
  workspaceId: string,
  payload: TransferSeatsPayload,
): Promise<WorkspaceOverview> {
  const res = await apiFetch(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/seats/transfer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<WorkspaceOverview>(res, '席位调拨失败');
}

export async function createSubOrgInvitation(
  workspaceId: string,
  subOrgId: string,
  payload: CreateInvitationPayload,
): Promise<InvitationResult> {
  const res = await apiFetch(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/sub-orgs/${encodeURIComponent(subOrgId)}/invitations`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return parseJsonOrThrow<InvitationResult>(res, '生成邀请码失败');
}

export async function removeSubOrgMember(
  workspaceId: string,
  subOrgId: string,
  userId: string,
): Promise<void> {
  const res = await apiFetch(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/sub-orgs/${encodeURIComponent(subOrgId)}/members/${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
  );
  await parseJsonOrThrow<unknown>(res, '移除成员失败');
}

export async function getWorkspaceUsageSummary(
  workspaceId: string,
  params?: { date_from?: string; date_to?: string },
): Promise<WorkspaceUsageSummary> {
  const qs = new URLSearchParams();
  if (params?.date_from) qs.set('date_from', params.date_from);
  if (params?.date_to) qs.set('date_to', params.date_to);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await apiFetch(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/usage/summary${query}`);
  return parseJsonOrThrow<WorkspaceUsageSummary>(res, '加载企业用量汇总失败');
}

export async function getWorkspaceUsageMembers(
  workspaceId: string,
  params?: { date_from?: string; date_to?: string },
): Promise<WorkspaceMemberUsageResponse> {
  const qs = new URLSearchParams();
  if (params?.date_from) qs.set('date_from', params.date_from);
  if (params?.date_to) qs.set('date_to', params.date_to);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await apiFetch(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/usage/members${query}`);
  return parseJsonOrThrow<WorkspaceMemberUsageResponse>(res, '加载成员用量明细失败');
}

export async function updateMemberQuota(
  workspaceId: string,
  userId: string,
  payload: { personal_token_tier: PersonalTokenTier; personal_token_limit_daily?: number | null },
): Promise<void> {
  const res = await apiFetch(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(userId)}/quota`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  await parseJsonOrThrow<unknown>(res, '更新成员限额档位失败');
}
