import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlatformPilotWorkspacesPage } from './PlatformPilotWorkspacesPage';

const overviewMock = vi.fn();
const breakdownMock = vi.fn();

vi.mock('./adminApi', () => ({
  getPlatformWorkspacesOverview: (...args: unknown[]) => overviewMock(...args),
  getPlatformWorkspaceBreakdown: (...args: unknown[]) => breakdownMock(...args),
  createPlatformWorkspace: vi.fn(),
  downloadPlatformWorkspaceCsv: vi.fn(),
}));

describe('PlatformPilotWorkspacesPage', () => {
  beforeEach(() => {
    overviewMock.mockReset().mockResolvedValue({
      items: [
        {
          workspace_id: 'ws-cat',
          workspace_name: '试点餐饮企业A',
          workspace_code: 'PILOT_CATERING_01',
          industry_code: 'catering_ops',
          total_calls: 120,
          uncached_input_tokens: 100000,
          cache_read_input_tokens: 50000,
          cache_write_input_tokens: 0,
          output_tokens: 30000,
          total_tokens: 180000,
          total_cost_yuan: '2.4500',
          active_members: 4,
          active_sub_orgs: 2,
        },
        {
          workspace_id: 'ws-lux',
          workspace_name: '试点二奢企业B',
          workspace_code: 'PILOT_LUXURY_01',
          industry_code: 'luxury_resale',
          total_calls: 85,
          uncached_input_tokens: 90000,
          cache_read_input_tokens: 20000,
          cache_write_input_tokens: 0,
          output_tokens: 25000,
          total_tokens: 135000,
          total_cost_yuan: '1.8800',
          active_members: 3,
          active_sub_orgs: 2,
        },
      ],
    });
    breakdownMock.mockReset().mockResolvedValue({
      workspace_id: 'ws-lux',
      group_by: 'user',
      items: [
        { group_key: 'u-lux-1', group_label: '奢品顾问小李', total_calls: 50, total_tokens: 80000, total_cost_yuan: '1.1200' },
      ],
    });
  });

  it('renders dual-pilot comparison rows and loads breakdown drawer', async () => {
    render(<PlatformPilotWorkspacesPage />);

    expect(await screen.findByText('试点餐饮企业A')).toBeTruthy();
    expect(screen.getByText('试点二奢企业B')).toBeTruthy();
    expect(screen.getByText('PILOT_CATERING_01')).toBeTruthy();
    expect(screen.getByText('PILOT_LUXURY_01')).toBeTruthy();

    const drillButtons = screen.getAllByRole('button', { name: '下钻明细' });
    fireEvent.click(drillButtons[1]);

    await waitFor(() =>
      expect(breakdownMock).toHaveBeenCalledWith('ws-lux', expect.objectContaining({ group_by: 'user' })),
    );
    expect(await screen.findByText('奢品顾问小李')).toBeTruthy();
  });
});
