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

// ── Cross-Org Grants & Audit Logs (M1 / C08) ────────────────────────────────

export interface CrossOrgGrantItem {
  id: string;
  workspace_id: string;
  source_tenant_id: string;
  source_sub_org_name?: string | null;
  target_tenant_id: string;
  target_sub_org_name?: string | null;
  grantee_user_id: string;
  grantee_username?: string | null;
  allowed_scopes: string[];
  expires_at?: string | null;
  created_by?: string | null;
  revoked_at?: string | null;
  created_at?: string | null;
}

export interface CreateCrossOrgGrantPayload {
  source_tenant_id: string;
  target_tenant_id: string;
  grantee_user_id: string;
  allowed_scopes?: string[];
  expires_in_days?: number | null;
}

export interface WorkspaceAuditLogItem {
  id: string;
  workspace_id: string;
  tenant_id?: string | null;
  actor_user_id: string;
  actor_username?: string | null;
  action: string;
  target_tenant_id?: string | null;
  resource_type?: string | null;
  resource_ids: string[];
  detail_json: Record<string, unknown>;
  created_at: string;
}

export async function listCrossOrgGrants(workspaceId: string): Promise<{ items: CrossOrgGrantItem[] }> {
  const res = await apiFetch(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/cross-org-grants`);
  return parseJsonOrThrow<{ items: CrossOrgGrantItem[] }>(res, '加载跨子组织授权列表失败');
}

export async function createCrossOrgGrant(
  workspaceId: string,
  payload: CreateCrossOrgGrantPayload,
): Promise<CrossOrgGrantItem> {
  const res = await apiFetch(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/cross-org-grants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<CrossOrgGrantItem>(res, '创建跨子组织授权失败');
}

export async function revokeCrossOrgGrant(workspaceId: string, grantId: string): Promise<void> {
  const res = await apiFetch(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/cross-org-grants/${encodeURIComponent(grantId)}`,
    { method: 'DELETE' },
  );
  await parseJsonOrThrow<unknown>(res, '撤销跨子组织授权失败');
}

export async function listWorkspaceAuditLogs(
  workspaceId: string,
  params: { action?: string; limit?: number; offset?: number } = {},
): Promise<{ items: WorkspaceAuditLogItem[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.action) qs.set('action', params.action);
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await apiFetch(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/audit-logs${query}`);
  return parseJsonOrThrow<{ items: WorkspaceAuditLogItem[]; total: number }>(res, '加载审计日志失败');
}
