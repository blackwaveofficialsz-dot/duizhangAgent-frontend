import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from './LoginPage';

const qrSessionMock = vi.fn();
const callbackMock = vi.fn();

vi.mock('../api/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/auth')>();
  return {
    ...actual,
    getAuthCapabilities: vi.fn().mockResolvedValue({
      verification_enabled: true,
      code_login_enabled: true,
      password_reset_enabled: false,
      contact_management_enabled: false,
      register_verification_required: false,
      code_login_reveal_unknown_contact: false,
      personal_registration_enabled: true,
      wechat_oauth_enabled: true,
    }),
    createWechatQrSession: (...args: unknown[]) => qrSessionMock(...args),
    submitWechatCallback: (...args: unknown[]) => callbackMock(...args),
  };
});

describe('LoginPage WeChat OAuth flow', () => {
  beforeEach(() => {
    qrSessionMock.mockReset().mockResolvedValue({
      state_nonce: 'nonce-1',
      app_id: 'wx-app',
      redirect_uri: 'http://localhost/',
      authorize_url: '',
      expires_in: 300,
    });
    callbackMock.mockReset().mockResolvedValue({
      bind_required: true,
      pending_bind_token: 'bind-tok-1',
      nickname: '王老板',
      has_invitation: true,
    });
    window.history.replaceState({}, '', '/');
  });

  it('shows WeChat QR login button when wechat_oauth_enabled is true', async () => {
    render(<LoginPage />);

    const btn = await screen.findByRole('button', { name: /微信扫码登录/ });
    fireEvent.click(btn);
    await waitFor(() => expect(qrSessionMock).toHaveBeenCalled());
  });

  it('switches to phone binding view on first-time WeChat OAuth callback with matching browser state', async () => {
    window.sessionStorage.setItem('crest_wechat_oauth_state', 'state-xyz');
    window.history.replaceState({}, '', '/?code=wx-code-123&state=state-xyz');
    render(<LoginPage />);

    await waitFor(() =>
      expect(callbackMock).toHaveBeenCalledWith({
        code: 'wx-code-123',
        state_nonce: 'state-xyz',
        client_type: 'web',
      }),
    );
    expect(await screen.findByText(/首次微信扫码 · 绑定手机号/)).toBeTruthy();
    expect(screen.getByText(/王老板/)).toBeTruthy();
  });

  it('rejects callback when browser sessionStorage state does not match', async () => {
    window.sessionStorage.removeItem('crest_wechat_oauth_state');
    window.history.replaceState({}, '', '/?code=wx-code-123&state=foreign-state');
    render(<LoginPage />);

    expect(await screen.findByText(/微信登录状态校验失败/)).toBeTruthy();
    expect(callbackMock).not.toHaveBeenCalled();
  });
});
