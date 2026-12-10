import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InviteAcceptModal } from './InviteAcceptModal';
import { useAuthStore } from '../store/authStore';

describe('InviteAcceptModal', () => {
  const acceptMock = vi.fn();
  const loadStateMock = vi.fn();
  const onClose = vi.fn();

  beforeEach(() => {
    acceptMock.mockReset().mockResolvedValue('已加入奢品销售部');
    loadStateMock.mockReset().mockResolvedValue(undefined);
    onClose.mockReset();
    useAuthStore.setState({
      acceptWorkspaceInvite: acceptMock,
      loadWorkspaceState: loadStateMock,
    });
  });

  it('requires sharing notice checkbox before accepting invite', async () => {
    render(<InviteAcceptModal inviteCode="INV-LUXURY-01" onClose={onClose} />);

    expect(screen.getByText('INV-LUXURY-01')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '同意并加入' }));
    expect(acceptMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: '同意并加入' }));

    await waitFor(() => expect(acceptMock).toHaveBeenCalledWith('INV-LUXURY-01', true));
    expect(loadStateMock).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
