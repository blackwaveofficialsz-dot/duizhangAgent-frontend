import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Sidebar } from './Sidebar';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';

describe('Sidebar dynamic capabilities', () => {
  beforeEach(() => {
    useUiStore.setState({ route: 'chat', sidebarCollapsed: false });
  });

  it('hides dashboard navigation when capabilities dashboard.visible is false (luxury_resale)', () => {
    useAuthStore.setState({
      isLoggedIn: true,
      username: 'luxury_owner',
      role: 'owner',
      workspaceType: 'tenant',
      activeWorkspaceId: 'sub-luxury',
      workspaces: [],
      capabilities: {
        workspace_id: 'ws-luxury',
        sub_org_id: 'sub-luxury',
        agent_name: '奢品顾问小C',
        industry_code: 'luxury_resale',
        ui_modules: {
          chat: { visible: true },
          knowledge_base: { visible: true },
          dashboard: { visible: false, reason: 'no_analytics_business_data', tabs: [] },
          reconcile: { visible: false },
        },
      },
    });

    render(<Sidebar />);

    expect(screen.getByText('奢品顾问小C')).toBeTruthy();
    expect(screen.getByText('知识库')).toBeTruthy();
    expect(screen.queryByText('数据看板')).toBeNull();
    expect(screen.queryByText('经营分析')).toBeNull();
  });

  it('shows dashboard navigation when capabilities dashboard.visible is true (catering_ops)', () => {
    useAuthStore.setState({
      isLoggedIn: true,
      username: 'catering_owner',
      role: 'owner',
      workspaceType: 'tenant',
      activeWorkspaceId: 'sub-catering',
      workspaces: [],
      capabilities: {
        workspace_id: 'ws-catering',
        sub_org_id: 'sub-catering',
        agent_name: '餐饮经营助手',
        industry_code: 'catering_ops',
        ui_modules: {
          chat: { visible: true },
          knowledge_base: { visible: true },
          dashboard: { visible: true, tabs: ['overview'] },
          reconcile: { visible: true },
        },
      },
    });

    render(<Sidebar />);

    expect(screen.getByText('餐饮经营助手')).toBeTruthy();
    expect(screen.getByText('数据看板')).toBeTruthy();
  });
});
