import { useCallback, useEffect, useState } from 'react';
import { Button, Select, Table, Tag, notification, type TableColumnsType } from 'antd';
import { useAuthStore } from '../../store/authStore';
import {
  getWorkspaceUsageMembers,
  getWorkspaceUsageSummary,
  updateMemberQuota,
  type PersonalTokenTier,
  type WorkspaceMemberUsageItem,
  type WorkspaceUsageSummary,
} from '../../api/workspaceManagement';

const TIER_OPTIONS: { value: PersonalTokenTier; label: string }[] = [
  { value: 'strict', label: '严格 (strict)' },
  { value: 'standard', label: '标准 (standard)' },
  { value: 'relaxed', label: '宽松 (relaxed)' },
];

export function WorkspaceUsagePanel() {
  const { capabilities, workspaces, activeWorkspaceId } = useAuthStore();
  const activeWs = workspaces.find((item) => item.workspace_id === activeWorkspaceId);
  const workspaceId = capabilities?.workspace_id || activeWs?.parent_workspace_id || '';

  const [summary, setSummary] = useState<WorkspaceUsageSummary | null>(null);
  const [members, setMembers] = useState<WorkspaceMemberUsageItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const loadUsage = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [summaryRes, membersRes] = await Promise.all([
        getWorkspaceUsageSummary(workspaceId),
        getWorkspaceUsageMembers(workspaceId),
      ]);
      setSummary(summaryRes);
      setMembers(membersRes.items ?? []);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '加载企业用量数据失败';
      setSummary(null);
      setMembers([]);
      setLoadError(msg);
      notification.error({
        title: msg,
        duration: 5,
        closable: true,
      });
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadUsage();
  }, [loadUsage]);

  async function handleTierChange(userId: string, tier: PersonalTokenTier) {
    if (!workspaceId) return;
    setUpdatingUserId(userId);
    try {
      await updateMemberQuota(workspaceId, userId, { personal_token_tier: tier });
      setMembers((prev) =>
        prev.map((item) => (item.user_id === userId ? { ...item, personal_token_tier: tier } : item)),
      );
      notification.success({ title: '成员限额档位已更新', duration: 5, closable: true });
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '更新成员限额档位失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setUpdatingUserId(null);
    }
  }

  if (!workspaceId) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
        当前会话尚未绑定企业工作空间 ID，请在切换至企业子组织后刷新重试。
      </div>
    );
  }

  const memberColumns: TableColumnsType<WorkspaceMemberUsageItem> = [
    {
      title: '成员',
      key: 'user',
      render: (_, row) => (
        <div>
          <p className="text-sm font-medium text-slate-800">{row.display_name || row.username}</p>
          <p className="text-xs text-slate-400">{row.username}</p>
        </div>
      ),
    },
    {
      title: '所属子组织',
      dataIndex: 'sub_org_name',
      render: (val) => val || '-',
    },
    {
      title: '调用次数',
      dataIndex: 'total_calls',
      align: 'right',
      render: (val: number) => val.toLocaleString(),
    },
    {
      title: '总 Token',
      dataIndex: 'total_tokens',
      align: 'right',
      render: (val: number) => <span className="font-mono">{val.toLocaleString()}</span>,
    },
    {
      title: '折算成本 (元)',
      dataIndex: 'cost_yuan',
      align: 'right',
      render: (val: string) => <span className="font-mono">¥{val}</span>,
    },
    {
      title: '个人限额档位',
      key: 'tier',
      render: (_, row) => (
        <Select
          size="small"
          value={row.personal_token_tier}
          loading={updatingUserId === row.user_id}
          disabled={updatingUserId === row.user_id}
          onChange={(val) => void handleTierChange(row.user_id, val)}
          options={TIER_OPTIONS}
          className="w-36"
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {loadError && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>企业用量加载失败：{loadError}</span>
          <Button size="small" onClick={() => void loadUsage()} loading={loading}>
            重试
          </Button>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">企业剩余 Token 余额</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-800">
            {summary ? summary.token_balance.toLocaleString() : '-'}
          </p>
          <div className="mt-1">
            {!summary ? (
              <Tag>-</Tag>
            ) : summary.quota_enforcement_mode === 'hard_block' ? (
              <Tag color="red">硬拦截模式</Tag>
            ) : (
              <Tag color="blue">软告警观察模式</Tag>
            )}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">累计调用次数</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-800">
            {summary ? summary.total_calls.toLocaleString() : '-'}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">累计消耗 Token</p>
          <p className="mt-1 font-mono text-2xl font-bold text-blue-600">
            {summary ? summary.total_tokens.toLocaleString() : '-'}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">折算成本</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-600">
            {summary ? `¥${summary.total_cost_yuan}` : '-'}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-800">成员 Token 消耗与限额</h3>
            <p className="text-xs text-slate-400">
              仅统计本企业对话与子代理消耗；成员个人 Agent 消耗已硬隔离，不计入企业账单。
            </p>
          </div>
          <Button size="small" onClick={() => void loadUsage()} loading={loading}>
            刷新
          </Button>
        </div>

        <Table<WorkspaceMemberUsageItem>
          rowKey={(row) => `${row.user_id}-${row.sub_org_id || 'all'}`}
          loading={loading}
          columns={memberColumns}
          dataSource={members}
          pagination={false}
          size="small"
          scroll={{ x: 760 }}
        />
      </div>
    </div>
  );
}
