import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PilotFeedbackBar } from './PilotFeedbackBar';

const submitMock = vi.fn();

vi.mock('../api/pilotFeedback', () => ({
  submitPilotFeedback: (...args: unknown[]) => submitMock(...args),
}));

describe('PilotFeedbackBar', () => {
  beforeEach(() => {
    submitMock.mockReset();
    submitMock.mockResolvedValue({
      id: 'fb-1',
      category: 'useful',
      rating: 5,
      created_at: '2026-12-10T12:00:00+08:00',
    });
  });

  it('submits quick useful feedback with session, run, and message ids', async () => {
    render(<PilotFeedbackBar sessionId="sess-1" runId="run-1" messageId="msg-1" />);

    fireEvent.click(screen.getByRole('button', { name: /有用/ }));

    await waitFor(() =>
      expect(submitMock).toHaveBeenCalledWith({
        session_id: 'sess-1',
        run_id: 'run-1',
        message_id: 'msg-1',
        category: 'useful',
        rating: 5,
        comment: '',
      }),
    );
    expect(screen.getByText('已赞')).toBeTruthy();
  });

  it('opens modal and submits detailed missing_feature feedback', async () => {
    render(<PilotFeedbackBar sessionId="sess-2" runId="run-2" messageId="msg-2" />);

    fireEvent.click(screen.getByRole('button', { name: '提建议' }));
    const textarea = await screen.findByPlaceholderText(/告诉我们哪里好用/);
    fireEvent.change(textarea, { target: { value: '希望支持二奢报价单模板导入' } });
    fireEvent.click(screen.getByRole('button', { name: /提交反馈/ }));

    await waitFor(() =>
      expect(submitMock).toHaveBeenCalledWith({
        session_id: 'sess-2',
        run_id: 'run-2',
        message_id: 'msg-2',
        category: 'missing_feature',
        rating: 3,
        comment: '希望支持二奢报价单模板导入',
      }),
    );
  });
});
