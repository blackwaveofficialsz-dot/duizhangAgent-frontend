import { useEffect, useState } from 'react';
import { Button, Checkbox, ConfigProvider, Input, Tabs, notification } from 'antd';

import {
  bindWechatContact,
  createWechatQrSession,
  getAuthCapabilities,
  getPhoneStatus,
  submitWechatCallback,
  type AuthCapabilities,
  type AuthResponse,
  type IdentifierType,
  type VerificationChannel,
} from '../api/auth';
import { useAuthStore } from '../store/authStore';
import { PasswordStrengthHint } from './auth/PasswordStrengthHint';
import { isPasswordLengthValid } from './auth/passwordPolicy';
import { VerificationFields } from './auth/VerificationFields';

type PageMode = 'login' | 'register' | 'reset' | 'wechat_bind';
type RegisterMode = 'personal' | 'invite';

const unavailableCapabilities: AuthCapabilities = {
  verification_enabled: false,
  code_login_enabled: false,
  password_reset_enabled: false,
  contact_management_enabled: false,
  register_verification_required: false,
  code_login_reveal_unknown_contact: false,
  personal_registration_enabled: false,
};

export function LoginPage() {
  const { loginWithPassword, loginWithCode, register, registerPersonal, resetPassword, refreshAuth } = useAuthStore();
  const [capabilities, setCapabilities] = useState(unavailableCapabilities);
  const [mode, setMode] = useState<PageMode>(() => {
    if (typeof window === 'undefined') return 'login';
    const params = new URLSearchParams(window.location.search);
    return (params.get('invite_token') || params.get('invite')) ? 'register' : 'login';
  });
  const [loginTab, setLoginTab] = useState<'password' | 'code'>('password');
  const [registerMode, setRegisterMode] = useState<RegisterMode>(() => {
    if (typeof window === 'undefined') return 'personal';
    const params = new URLSearchParams(window.location.search);
    return (params.get('invite_token') || params.get('invite')) ? 'invite' : 'personal';
  });
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteToken, setInviteToken] = useState(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('invite_token') ?? params.get('invite'))?.trim() ?? '';
  });
  const [acceptedSharingNotice, setAcceptedSharingNotice] = useState(false);
  const [channel, setChannel] = useState<VerificationChannel>('email');
  const [target, setTarget] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [wechatLoading, setWechatLoading] = useState(false);
  const [pendingWechatBindToken, setPendingWechatBindToken] = useState('');
  const [wechatNickname, setWechatNickname] = useState('');
  const [wechatBindPurpose, setWechatBindPurpose] = useState<'login' | 'personal_register'>('login');
  const [passwordLoginRetryAfter, setPasswordLoginRetryAfter] = useState(0);
  const [notice, noticeContext] = notification.useNotification();

  useEffect(() => {
    let active = true;
    getAuthCapabilities()
      .then((value) => {
        if (active) setCapabilities(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const wxCode = params.get('code')?.trim();
    const wxState = params.get('state')?.trim();
    if (!wxCode || !wxState) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('code');
    url.searchParams.delete('state');
    window.history.replaceState({}, '', url.toString());

    const expectedState = window.sessionStorage.getItem('crest_wechat_oauth_state');
    window.sessionStorage.removeItem('crest_wechat_oauth_state');
    if (!expectedState || expectedState !== wxState) {
      notice.error({
        title: '微信登录状态校验失败，请在当前浏览器重新发起扫码',
        duration: 5,
        closable: true,
      });
      return;
    }

    let active = true;
    setWechatLoading(true);
    submitWechatCallback({ code: wxCode, state_nonce: wxState, client_type: 'web' })
      .then((res) => {
        if (!active) return;
        if (res.bind_required && res.pending_bind_token) {
          setPendingWechatBindToken(res.pending_bind_token);
          setWechatNickname(res.nickname || '微信用户');
          setMode('wechat_bind');
          return;
        }
        if (res.token && res.user_id && res.username) {
          if (res.invite_token) {
            const nextUrl = new URL(window.location.href);
            nextUrl.searchParams.set('invite_token', res.invite_token);
            window.history.replaceState({}, '', nextUrl.toString());
          }
          refreshAuth(res as AuthResponse);
        }
      })
      .catch((error) => {
        if (active) showError(error, '微信扫码授权失败');
      })
      .finally(() => {
        if (active) setWechatLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshAuth]);

  async function handleStartWechatLogin() {
    if (wechatLoading) return;
    setWechatLoading(true);
    try {
      const redirectUri = typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : '';
      const session = await createWechatQrSession({
        invite_token: inviteToken.trim() || undefined,
        redirect_uri: redirectUri || undefined,
      });
      if (typeof window !== 'undefined' && session.state_nonce) {
        window.sessionStorage.setItem('crest_wechat_oauth_state', session.state_nonce);
      }
      if (session.authorize_url && typeof window !== 'undefined') {
        window.location.assign(session.authorize_url);
      }
    } catch (error) {
      showError(error, '发起微信扫码失败');
    } finally {
      setWechatLoading(false);
    }
  }

  async function prepareWechatBindPhone(): Promise<boolean> {
    const status = await getPhoneStatus(target.trim());
    setWechatBindPurpose(status.is_registered ? 'login' : 'personal_register');
    return true;
  }

  async function handleBindWechatPhone(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;
    if (!pendingWechatBindToken || !verificationToken) {
      notice.warning({ title: '请先完成手机号验证码验证', duration: 5, closable: true });
      return;
    }
    setLoading(true);
    try {
      const auth = await bindWechatContact({
        pending_bind_token: pendingWechatBindToken,
        verification_token: verificationToken,
        client_type: 'web',
      });
      if (auth.invite_token && typeof window !== 'undefined') {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('invite_token', auth.invite_token);
        window.history.replaceState({}, '', nextUrl.toString());
      }
      refreshAuth(auth);
    } catch (error) {
      showError(error, '微信绑定手机号失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (passwordLoginRetryAfter <= 0) return;
    const intervalId = window.setInterval(() => {
      setPasswordLoginRetryAfter((seconds) => Math.max(seconds - 1, 0));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [passwordLoginRetryAfter]);

  function resetForm() {
    setIdentifier('');
    setPassword('');
    setConfirmPassword('');
    setInviteToken('');
    setAcceptedSharingNotice(false);
    setChannel('email');
    setTarget('');
    setVerificationToken('');
  }

  function switchMode(next: PageMode) {
    resetForm();
    setLoginTab('password');
    setRegisterMode(capabilities.personal_registration_enabled ? 'personal' : 'invite');
    setMode(next);
  }

  function showError(error: unknown, fallback: string) {
    notice.error({
      title: error instanceof Error ? error.message : fallback,
      duration: 5,
      closable: true,
    });
  }

  async function handlePasswordLogin(event: React.FormEvent) {
    event.preventDefault();
    if (loading || passwordLoginRetryAfter > 0 || !identifier.trim() || !password) return;
    setLoading(true);
    try {
      const account = inferPasswordIdentifier(identifier);
      await loginWithPassword(account.type, account.identifier, password);
    } catch (error) {
      const retryAfter = retryAfterFrom(error);
      if (retryAfter) {
        setPasswordLoginRetryAfter(retryAfter);
        notice.error({
          title: `登录尝试次数过多，请在 ${retryAfter} 秒后重试`,
          duration: 5,
          closable: true,
        });
      } else {
        showError(error, '登录失败');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCodeLogin(event: React.FormEvent) {
    event.preventDefault();
    if (!verificationToken) {
      notice.warning({ title: '请先完成验证码确认', duration: 5, closable: true });
      return;
    }
    setLoading(true);
    try {
      await loginWithCode(verificationToken);
    } catch (error) {
      showError(error, '登录失败');
    } finally {
      setLoading(false);
    }
  }

  function validateNewPassword(): boolean {
    if (!isPasswordLengthValid(password)) {
      notice.error({ title: '密码长度必须为 7 至 16 个字符', duration: 5, closable: true });
      return false;
    }
    if (password !== confirmPassword) {
      notice.error({ title: '两次密码不一致', duration: 5, closable: true });
      return false;
    }
    return true;
  }

  async function handleRegister(event: React.FormEvent) {
    event.preventDefault();
    if (!inviteToken.trim()) {
      notice.error({ title: '请输入注册邀请码', duration: 5, closable: true });
      return;
    }
    if (!identifier.trim() || !validateNewPassword()) return;
    if (capabilities.register_verification_required && !verificationToken) {
      notice.warning({ title: '请先完成联系方式验证', duration: 5, closable: true });
      return;
    }
    if (!acceptedSharingNotice) {
      notice.warning({
        title: '请先阅读并勾选《组织信息共享告知》',
        duration: 5,
        closable: true,
      });
      return;
    }
    setLoading(true);
    try {
      await register(identifier.trim(), password, inviteToken.trim(), verificationToken, true);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        let changed = false;
        for (const key of ['invite_token', 'invite']) {
          if (url.searchParams.has(key)) {
            url.searchParams.delete(key);
            changed = true;
          }
        }
        if (changed) window.history.replaceState({}, '', url.toString());
      }
    } catch (error) {
      showError(error, '注册失败');
    } finally {
      setLoading(false);
    }
  }

  async function checkPersonalPhone(): Promise<boolean> {
    const status = await getPhoneStatus(target.trim());
    if (!status.is_registered) return true;
    setMode('login');
    setVerificationToken('');
    if (status.has_password) {
      setIdentifier(target.trim());
      setLoginTab('password');
      notice.info({ title: '该手机号已注册，请输入密码登录', duration: 5, closable: true });
    } else {
      setLoginTab('code');
      notice.info({ title: '该手机号已注册，请使用验证码登录', duration: 5, closable: true });
    }
    return false;
  }

  async function handlePersonalRegister(event: React.FormEvent) {
    event.preventDefault();
    if (!verificationToken) {
      notice.warning({ title: '请先完成手机号验证', duration: 5, closable: true });
      return;
    }
    setLoading(true);
    try {
      await registerPersonal(verificationToken);
    } catch (error) {
      showError(error, '个人账号注册失败');
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(event: React.FormEvent) {
    event.preventDefault();
    if (!verificationToken) {
      notice.warning({ title: '请先完成验证码确认', duration: 5, closable: true });
      return;
    }
    if (!validateNewPassword()) return;
    setLoading(true);
    try {
      await resetPassword(verificationToken, password);
      notice.success({ title: '密码重置成功，请重新登录', duration: 5, closable: true });
      switchMode('login');
    } catch (error) {
      showError(error, '密码重置失败');
    } finally {
      setLoading(false);
    }
  }

  const passwordLogin = (
    <form onSubmit={handlePasswordLogin} className="space-y-4 pt-1">
      <Input
        aria-label="账号"
        value={identifier}
        onChange={(event) => setIdentifier(event.target.value)}
        placeholder="请输入用户名/手机号/邮箱"
        autoComplete="username"
        autoFocus
      />
      <Input.Password
        aria-label="密码"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="请输入密码"
        autoComplete="current-password"
      />
      <div className="flex items-center justify-between">
        {capabilities.password_reset_enabled ? (
          <Button type="link" htmlType="button" onClick={() => switchMode('reset')} className="h-auto p-0 text-xs">
            忘记密码
          </Button>
        ) : <span />}
        <Button
          type="primary"
          htmlType="submit"
          loading={loading}
          disabled={loading || passwordLoginRetryAfter > 0 || !identifier.trim() || !password}
        >
          {passwordLoginRetryAfter > 0 ? `${passwordLoginRetryAfter} 秒后可重新登录` : '登录'}
        </Button>
      </div>
    </form>
  );

  const codeLogin = (
    <form onSubmit={handleCodeLogin} className="space-y-4 pt-1">
      <VerificationFields
        channel="auto"
        target={target}
        onTargetChange={setTarget}
        purpose="login"
        targetLabel="邮箱或手机号"
        onVerified={setVerificationToken}
      />
      <Button type="primary" htmlType="submit" block loading={loading} disabled={!verificationToken}>
        登录
      </Button>
    </form>
  );

  return (
    <ConfigProvider button={{ autoInsertSpace: false }}>
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
        {noticeContext}
        <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <span className="text-base font-semibold">C</span>
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Crest 工作空间</h1>
          <p className="mt-1 text-sm text-slate-500">企业级 AI Agent 协作工作空间</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          {mode === 'login' && (
            <>
              <Tabs
                activeKey={loginTab}
                onChange={(key) => {
                  setLoginTab(key as 'password' | 'code');
                  resetForm();
                }}
                items={[
                  { key: 'password', label: '密码登录', children: passwordLogin },
                  ...(capabilities.code_login_enabled
                    ? [{ key: 'code', label: '验证码登录', children: codeLogin }]
                    : []),
                ]}
              />
              <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-center">
                {capabilities.wechat_oauth_enabled && (
                  <Button
                    block
                    loading={wechatLoading}
                    onClick={() => void handleStartWechatLogin()}
                  >
                    微信扫码登录 / 加入工作空间
                  </Button>
                )}
                <Button type="link" htmlType="button" onClick={() => switchMode('register')} className="h-auto p-0 text-xs">
                  没有账号？立即注册
                </Button>
              </div>
            </>
          )}

          {mode === 'register' && (
            <div>
              <h2 className="mb-3 text-base font-semibold text-slate-800">创建账号</h2>
              <Tabs
                activeKey={registerMode}
                onChange={(key) => {
                  resetForm();
                  setRegisterMode(key as RegisterMode);
                }}
                items={[
                  ...(capabilities.personal_registration_enabled ? [{
                    key: 'personal',
                    label: '手机号注册',
                    children: (
                      <form onSubmit={handlePersonalRegister} className="space-y-4 pt-1">
                        <p className="text-xs leading-5 text-slate-500">验证手机号后直接进入 Crest 个人工作空间，密码可稍后设置。</p>
                        <VerificationFields
                          channel="sms"
                          target={target}
                          onTargetChange={setTarget}
                          purpose="personal_register"
                          targetLabel="手机号"
                          showChannelSelector={false}
                          beforeSend={checkPersonalPhone}
                          onVerified={setVerificationToken}
                        />
                        <Button type="primary" htmlType="submit" block loading={loading} disabled={!verificationToken}>
                          创建个人账号
                        </Button>
                      </form>
                    ),
                  }] : []),
                  {
                    key: 'invite',
                    label: '邀请码注册',
                    children: (
                      <form onSubmit={handleRegister} className="space-y-4 pt-1">
                        <p className="text-xs leading-5 text-slate-500">请输入管理员在「用户管理」生成的注册邀请码。租户加入码不能用于注册。</p>
                        <Input
                          aria-label="注册邀请码"
                          value={inviteToken}
                          onChange={(event) => {
                            setInviteToken(event.target.value);
                            setVerificationToken('');
                          }}
                          placeholder="请输入注册邀请码"
                        />
                        <Input
                          aria-label="用户名"
                          value={identifier}
                          onChange={(event) => setIdentifier(event.target.value)}
                          placeholder="请输入用户名"
                          autoComplete="username"
                        />
                        <Input.Password
                          aria-label="密码"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          placeholder="请输入密码"
                          autoComplete="new-password"
                        />
                        <PasswordStrengthHint password={password} />
                        <Input.Password
                          aria-label="确认密码"
                          value={confirmPassword}
                          onChange={(event) => setConfirmPassword(event.target.value)}
                          placeholder="再次输入密码"
                          autoComplete="new-password"
                        />
                        {capabilities.register_verification_required && (
                <VerificationFields
                  channel={channel}
                  onChannelChange={(value) => {
                    setChannel(value);
                    setTarget('');
                    setVerificationToken('');
                  }}
                  target={target}
                  onTargetChange={setTarget}
                  purpose="register"
                  inviteToken={inviteToken}
                  targetLabel="邮箱或手机号"
                  onVerified={setVerificationToken}
                />
                        )}
                        <Checkbox
                          checked={acceptedSharingNotice}
                          onChange={(event) => setAcceptedSharingNotice(event.target.checked)}
                        >
                          <span className="text-xs text-slate-600">
                            我已知晓并同意《组织信息共享告知》：组织内信息为共享信息，获授权成员可以查看
                          </span>
                        </Checkbox>
                        <Button type="primary" htmlType="submit" block loading={loading}>注册并加入租户</Button>
                        {capabilities.wechat_oauth_enabled && (
                          <Button
                            block
                            loading={wechatLoading}
                            onClick={() => void handleStartWechatLogin()}
                          >
                            微信扫码直接接受此邀请
                          </Button>
                        )}
                      </form>
                    ),
                  },
                ]}
              />
              <Button type="link" htmlType="button" block onClick={() => switchMode('login')}>
                已有账号？返回登录
              </Button>
            </div>
          )}

          {mode === 'wechat_bind' && (
            <form onSubmit={handleBindWechatPhone} className="space-y-4">
              <h2 className="text-base font-semibold text-slate-800">首次微信扫码 · 绑定手机号</h2>
              <p className="text-xs leading-5 text-slate-500">
                你好，{wechatNickname || '微信用户'}！为统一多端身份与企业成员通讯录，请先验证并绑定手机号。
              </p>
              <VerificationFields
                channel="sms"
                target={target}
                onTargetChange={setTarget}
                purpose={wechatBindPurpose}
                targetLabel="手机号"
                showChannelSelector={false}
                beforeSend={prepareWechatBindPhone}
                onVerified={setVerificationToken}
              />
              <Button type="primary" htmlType="submit" block loading={loading} disabled={!verificationToken}>
                绑定并登录
              </Button>
              <Button type="link" htmlType="button" block onClick={() => switchMode('login')}>
                返回登录
              </Button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <h2 className="text-base font-semibold text-slate-800">找回密码</h2>
              <VerificationFields
                channel={channel}
                onChannelChange={(value) => {
                  setChannel(value);
                  setTarget('');
                  setVerificationToken('');
                }}
                target={target}
                onTargetChange={setTarget}
                purpose="reset_password"
                targetLabel="邮箱或手机号"
                onVerified={setVerificationToken}
              />
              <Input.Password
                aria-label="新密码"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="输入新密码"
                autoComplete="new-password"
              />
              <PasswordStrengthHint password={password} />
              <Input.Password
                aria-label="确认新密码"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="再次输入新密码"
                autoComplete="new-password"
              />
              <Button type="primary" htmlType="submit" block loading={loading} disabled={!verificationToken}>
                重置密码
              </Button>
              <Button type="link" htmlType="button" block onClick={() => switchMode('login')}>
                返回登录
              </Button>
            </form>
          )}
        </div>
        </div>
      </div>
    </ConfigProvider>
  );
}

function inferPasswordIdentifier(identifier: string): { type: IdentifierType; identifier: string } {
  const value = identifier.trim();
  if (isEmail(value)) return { type: 'email', identifier: value };
  const phone = normalizeMainlandPhone(value);
  if (phone) return { type: 'phone', identifier: phone };
  return { type: 'username', identifier: value };
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function normalizeMainlandPhone(value: string): string | null {
  let phone = value.replace(/[\s()\-]/g, '');
  if (phone.startsWith('0086')) phone = phone.slice(4);
  else if (phone.startsWith('+86')) phone = phone.slice(3);
  return /^1[3-9]\d{9}$/.test(phone) ? phone : null;
}

function retryAfterFrom(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const value = (error as { retryAfter?: unknown }).retryAfter;
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.ceil(value)
    : undefined;
}
