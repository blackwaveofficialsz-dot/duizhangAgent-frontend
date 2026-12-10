import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceCrossOrgAuditPanel } from './WorkspaceCrossOrgAuditPanel';
import { useAuthStore } from '../../store/authStore';

const overviewMock = vi.fn();
const grantsMock = vi.fn();
const auditMock = vi.fn();

vi.mock('../../api/workspaceManagement', () => ({
  getWorkspaceOverview: (...args: unknown[]) => overviewMock(...args),
  listCrossOrgGrants: (...args: unknown[]) => grantsMock(...args),
  listWorkspaceAuditLogs: (...args: unknown[]) => auditMock(...args),
  createCrossOrgGrant: vi.fn(),
  revokeCrossOrgGrant: vi.fn(),
}));

describe('WorkspaceCrossOrgAuditPanel', () => {
  beforeEach(() => {
    overviewMock.mockReset().mockResolvedValue({
      id: 'ws-1',
      name: '试点企业A',
      workspace_code: 'WS_A',
      owner_user_id: 'u-owner',
      seat_pool_total: 10,
      seat_pool_allocated: 5,
      token_balance: 100000,
      quota_enforcement_mode: 'soft_alert',
      status: 'active',
      sub_orgs: [
        { id: 'sub-1', workspace_id: 'ws-1', name: '销售组', agent_name: 'A', allocated_seats: 3, used_seats: 1, dashboard_mode: 'auto', is_default: true, status: 'active' },
        { id: 'sub-2', workspace_id: 'ws-1', name: '鉴定组', agent_name: 'B', allocated_seats: 2, used_seats: 1, dashboard_mode: 'auto', is_default: false, status: 'active' },
      ],
    });
    grantsMock.mockReset().mockResolvedValue({
      items: [
        {
          id: 'grant-1',
          workspace_id: 'ws-1',
          source_tenant_id: 'sub-1',
          source_sub_org_name: '销售组',
          target_tenant_id: 'sub-2',
          target_sub_org_name: '鉴定组',
          grantee_user_id: 'u-sales-1',
          grantee_username: 'sales_alice',
          allowed_scopes: ['kb', 'tenant_shared_memory'],
          expires_at: null,
          revoked_at: null,
        },
      ],
    });
    auditMock.mockReset().mockResolvedValue({
      total: 1,
      items: [
        {
          id: 'audit-1',
          workspace_id: 'ws-1',
          tenant_id: 'sub-1',
          actor_user_id: 'u-sales-1',
          actor_username: 'sales_alice',
          action: 'cross_org_fetch',
          target_tenant_id: 'sub-2',
          resource_type: 'knowledge_document',
          resource_ids: ['kb-9'],
          detail_json: { query: '香奈儿鉴定标准' },
          created_at: '2026-12-10T13:00:00+08:00',
        },
      ],
    });
    useAuthStore.setState({
      capabilities: {
        workspace_id: 'ws-1',
        sub_org_id: 'sub-1',
        agent_name: 'A',
        industry_code: 'luxury_resale',
        ui_modules: { dashboard: { visible: false } },
      },
      workspaces: [],
      activeWorkspaceId: 'sub-1',
    });
  });

  it('renders cross-org grants and audit logs tables', async () => {
    render(<WorkspaceCrossOrgAuditPanel />);

    await waitFor(() => expect(grantsMock).toHaveBeenCalledWith('ws-1'));
    expect(await screen.findByText('销售组')).toBeTruthy();
    expect(screen.getByText('鉴定组')).toBeTruthy();
    expect(screen.getAllByText('sales_alice').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('cross_org_fetch')).toBeTruthy();
  });
});
