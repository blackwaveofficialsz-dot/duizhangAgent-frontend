import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceSubOrgPanel } from './WorkspaceSubOrgPanel';
import { useAuthStore } from '../../store/authStore';

const overviewMock = vi.fn();

vi.mock('../../api/workspaceManagement', () => ({
  getWorkspaceOverview: (...args: unknown[]) => overviewMock(...args),
  createSubOrg: vi.fn(),
  updateSubOrg: vi.fn(),
  deleteSubOrg: vi.fn(),
  transferSeats: vi.fn(),
  createSubOrgInvitation: vi.fn(),
}));

describe('WorkspaceSubOrgPanel', () => {
  beforeEach(() => {
    overviewMock.mockReset();
    overviewMock.mockResolvedValue({
      id: 'ws-luxury-1',
      name: 'XX二奢工作室',
      workspace_code: 'PILOT_LUXURY_01',
      owner_user_id: 'user-1',
      seat_pool_total: 10,
      seat_pool_allocated: 6,
      seat_pool_available: 4,
      token_balance: 5000000,
      quota_enforcement_mode: 'soft_alert',
      status: 'active',
      sub_orgs: [
        {
          id: 'sub-1',
          workspace_id: 'ws-luxury-1',
          name: '奢品销售部',
          agent_name: '奢品顾问小C',
          industry_code: 'luxury_resale',
          allocated_seats: 6,
          used_seats: 2,
          dashboard_mode: 'auto',
          is_default: true,
          status: 'active',
        },
      ],
    });
    useAuthStore.setState({
      capabilities: {
        workspace_id: 'ws-luxury-1',
        sub_org_id: 'sub-1',
        agent_name: '奢品顾问小C',
        industry_code: 'luxury_resale',
        ui_modules: { dashboard: { visible: false } },
      },
      workspaces: [],
      activeWorkspaceId: 'sub-1',
    });
  });

  it('renders workspace seat pool metrics and sub-org table', async () => {
    render(<WorkspaceSubOrgPanel />);

    await waitFor(() => expect(overviewMock).toHaveBeenCalledWith('ws-luxury-1'));
    expect(await screen.findByText('XX二奢工作室')).toBeTruthy();
    expect(screen.getByText('PILOT_LUXURY_01')).toBeTruthy();
    expect(screen.getByText('奢品销售部')).toBeTruthy();
    expect(screen.getByText('奢品顾问小C')).toBeTruthy();
    expect(screen.getByText('2 / 6')).toBeTruthy();
  });
});
