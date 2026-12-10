import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileSettings } from './ProfileSettings';
import { useAuthStore } from '../store/authStore';

const updatePrefMock = vi.fn();

vi.mock('../api/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/auth')>();
  return {
    ...actual,
    getAuthCapabilities: vi.fn().mockResolvedValue({ contact_management_enabled: false }),
    getContactStatus: vi.fn().mockResolvedValue({
      email: { bound: false, verified: false, masked: '' },
      phone: { bound: false, verified: false, masked: '' },
    }),
    updateAuthPreferences: (...args: unknown[]) => updatePrefMock(...args),
  };
});

describe('ProfileSettings global memory preference switch', () => {
  beforeEach(() => {
    updatePrefMock.mockReset().mockResolvedValue({ allow_global_memory_in_org: true });
    useAuthStore.setState({
      token: 'tok-1',
      username: 'alice',
      userId: 'u-1',
      role: 'member',
      tenantId: 'sub-1',
      hasPassword: true,
      allowGlobalMemoryInOrg: false,
      workspaceType: 'tenant',
      activeWorkspaceId: 'sub-1',
      workspaces: [],
      isLoggedIn: true,
    });
  });

  it('toggles allow_global_memory_in_org via PATCH /api/v1/auth/preferences', async () => {
    render(<ProfileSettings />);

    const toggle = screen.getByRole('switch', { name: '允许在企业子组织中只读复用个人偏好记忆' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(toggle);

    await waitFor(() =>
      expect(updatePrefMock).toHaveBeenCalledWith({ allow_global_memory_in_org: true }, 'tok-1'),
    );
    expect(useAuthStore.getState().allowGlobalMemoryInOrg).toBe(true);
  });
});
