import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceUsagePanel } from './WorkspaceUsagePanel';
import { useAuthStore } from '../../store/authStore';

const summaryMock = vi.fn();
const membersMock = vi.fn();

vi.mock('../../api/workspaceManagement', () => ({
  getWorkspaceUsageSummary: (...args: unknown[]) => summaryMock(...args),
  getWorkspaceUsageMembers: (...args: unknown[]) => membersMock(...args),
  updateMemberQuota: vi.fn(),
}));

describe('WorkspaceUsagePanel', () => {
  beforeEach(() => {
    summaryMock.mockReset().mockResolvedValue({
      workspace_id: 'ws-catering-1',
      workspace_name: 'XX餐饮集团',
      token_balance: 4850000,
      quota_enforcement_mode: 'soft_alert',
      total_calls: 42,
      total_input_tokens: 100000,
      total_cache_read_tokens: 30000,
      total_output_tokens: 20000,
      total_tokens: 150000,
      total_cost_yuan: '1.2500',
      sub_org_breakdown: [],
    });
    membersMock.mockReset().mockResolvedValue({
      workspace_id: 'ws-catering-1',
      items: [
        {
          user_id: 'u-1',
          username: 'manager_a',
          display_name: '张店长',
          sub_org_id: 'sub-1',
          sub_org_name: '经营管理部',
          role: 'member',
          personal_token_tier: 'standard',
          personal_token_limit_daily: null,
          total_calls: 20,
          total_tokens: 80000,
          cost_yuan: '0.6800',
        },
      ],
    });
    useAuthStore.setState({
      capabilities: {
        workspace_id: 'ws-catering-1',
        sub_org_id: 'sub-1',
        agent_name: '餐饮助手',
        industry_code: 'catering_ops',
        ui_modules: { dashboard: { visible: true } },
      },
      workspaces: [],
      activeWorkspaceId: 'sub-1',
    });
  });

  it('displays workspace token balance, cost, and member usage table', async () => {
    render(<WorkspaceUsagePanel />);

    await waitFor(() => expect(summaryMock).toHaveBeenCalledWith('ws-catering-1'));
    expect(await screen.findByText('4,850,000')).toBeTruthy();
    expect(screen.getByText('¥1.2500')).toBeTruthy();
    expect(screen.getByText('张店长')).toBeTruthy();
    expect(screen.getByText('¥0.6800')).toBeTruthy();
    expect(screen.getByText('软告警观察模式')).toBeTruthy();
  });
});
