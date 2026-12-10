import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlatformPilotFeedbackPage } from './PlatformPilotFeedbackPage';

const listFeedbackMock = vi.fn();

vi.mock('./adminApi', () => ({
  listPlatformPilotFeedback: (...args: unknown[]) => listFeedbackMock(...args),
}));

describe('PlatformPilotFeedbackPage', () => {
  beforeEach(() => {
    listFeedbackMock.mockReset().mockResolvedValue({
      total: 1,
      items: [
        {
          id: 'fb-100',
          workspace_id: 'ws-lux',
          workspace_name: '试点二奢企业B',
          user_id: 'u-1',
          username: 'sales_lux',
          category: 'missing_feature',
          rating: 4,
          comment: '希望支持成色分级表快捷查询',
          created_at: '2026-12-10T10:30:00+08:00',
        },
      ],
    });
  });

  it('renders collected pilot feedback entries', async () => {
    render(<PlatformPilotFeedbackPage />);

    await waitFor(() => expect(listFeedbackMock).toHaveBeenCalled());
    expect(await screen.findByText('试点二奢企业B')).toBeTruthy();
    expect(screen.getByText('缺功能/提需求')).toBeTruthy();
    expect(screen.getByText('希望支持成色分级表快捷查询')).toBeTruthy();
  });
});
