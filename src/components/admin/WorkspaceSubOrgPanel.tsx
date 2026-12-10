import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  notification,
  type TableColumnsType,
} from 'antd';
import { useAuthStore } from '../../store/authStore';
import {
  createSubOrg,
  createSubOrgInvitation,
  deleteSubOrg,
  getWorkspaceOverview,
  transferSeats,
  updateSubOrg,
  type DashboardMode,
  type InvitationResult,
  type SubOrgItem,
  type WorkspaceOverview,
} from '../../api/workspaceManagement';

const INDUSTRY_OPTIONS = [
  { value: 'catering_ops', label: '餐饮经营版 (catering_ops)' },
  { value: 'luxury_resale', label: '二手奢侈品销售版 (luxury_resale)' },
  { value: 'general_office', label: '通用团队版 (general_office)' },
];

const DASHBOARD_MODE_OPTIONS: { value: DashboardMode; label: string }[] = [
  { value: 'auto', label: '自动判定 (auto)' },
  { value: 'enabled', label: '强制开启 (enabled)' },
  { value: 'disabled', label: '强制隐藏 (disabled)' },
];

export function WorkspaceSubOrgPanel() {
  const { capabilities, workspaces, activeWorkspaceId, loadCapabilities } = useAuthStore();
  const activeWs = workspaces.find((item) => item.workspace_id === activeWorkspaceId);
  const workspaceId = capabilities?.workspace_id || activeWs?.parent_workspace_id || '';

  const [overview, setOverview] = useState<WorkspaceOverview | null>(null);
  const [loading, setLoading] = useState(false);

  // Create SubOrg modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAgentName, setNewAgentName] = useState('Crest 助手');
  const [newIndustry, setNewIndustry] = useState('general_office');
  const [newSeats, setNewSeats] = useState<number>(1);
  const [newDashboardMode, setNewDashboardMode] = useState<DashboardMode>('auto');
  const [saving, setSaving] = useState(false);

  // Edit SubOrg modal
  const [editingSubOrg, setEditingSubOrg] = useState<SubOrgItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editAgentName, setEditAgentName] = useState('');
  const [editDashboardMode, setEditDashboardMode] = useState<DashboardMode>('auto');

  // Transfer seats modal
  const [transferOpen, setTransferOpen] = useState(false);
  const [fromId, setFromId] = useState<string>('POOL');
  const [toId, setToId] = useState<string>('POOL');
  const [transferCount, setTransferCount] = useState<number>(1);

  // Invitation modal
  const [inviteTarget, setInviteTarget] = useState<SubOrgItem | null>(null);
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [inviteMaxUses, setInviteMaxUses] = useState<number>(5);
  const [inviteDays, setInviteDays] = useState<number>(7);
  const [inviteResult, setInviteResult] = useState<InvitationResult | null>(null);

  const loadOverview = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const data = await getWorkspaceOverview(workspaceId);
      setOverview(data);
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '加载企业工作空间失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleCreateSubOrg() {
    if (!workspaceId || !newName.trim()) {
      notification.warning({ title: '请输入子组织名称', duration: 5, closable: true });
      return;
    }
    setSaving(true);
    try {
      await createSubOrg(workspaceId, {
        name: newName.trim(),
        agent_name: newAgentName.trim() || 'Crest 助手',
        industry_code: newIndustry,
        allocated_seats: newSeats,
        dashboard_mode: newDashboardMode,
      });
      notification.success({ title: '子组织创建成功', duration: 5, closable: true });
      setCreateOpen(false);
      setNewName('');
      await loadOverview();
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '创建子组织失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setSaving(false);
    }
  }

  function openEditModal(item: SubOrgItem) {
    setEditingSubOrg(item);
    setEditName(item.name || item.brand_name || '');
    setEditAgentName(item.agent_name || 'Crest 助手');
    setEditDashboardMode(item.dashboard_mode || 'auto');
  }

  async function handleUpdateSubOrg() {
    if (!workspaceId || !editingSubOrg) return;
    setSaving(true);
    try {
      await updateSubOrg(workspaceId, editingSubOrg.id, {
        name: editName.trim() || undefined,
        agent_name: editAgentName.trim() || undefined,
        dashboard_mode: editDashboardMode,
      });
      notification.success({ title: '子组织配置已更新', duration: 5, closable: true });
      setEditingSubOrg(null);
      await Promise.all([loadOverview(), loadCapabilities()]);
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '更新子组织失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setSaving(false);
    }
  }

  function handleDeleteSubOrg(item: SubOrgItem) {
    if (!workspaceId) return;
    Modal.confirm({
      title: `确认停用子组织「${item.name || item.brand_name}」？`,
      content: '仅允许停用无活跃成员的空闲子组织；若仍有成员占用席位，请先移出成员。',
      okText: '确认停用',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        try {
          await deleteSubOrg(workspaceId, item.id);
          notification.success({ title: '子组织已停用', duration: 5, closable: true });
          await loadOverview();
        } catch (error) {
          notification.error({
            title: error instanceof Error ? error.message : '停用子组织失败',
            duration: 5,
            closable: true,
          });
        }
      },
    });
  }

  async function handleTransferSeats() {
    if (!workspaceId) return;
    if (fromId === toId) {
      notification.warning({ title: '来源与目标不能相同', duration: 5, closable: true });
      return;
    }
    setSaving(true);
    try {
      await transferSeats(workspaceId, {
        from_sub_org_id: fromId === 'POOL' ? null : fromId,
        to_sub_org_id: toId === 'POOL' ? null : toId,
        seats: transferCount,
      });
      notification.success({ title: '空闲席位调拨成功', duration: 5, closable: true });
      setTransferOpen(false);
      await loadOverview();
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '席位调拨失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateInvite() {
    if (!workspaceId || !inviteTarget) return;
    setSaving(true);
    try {
      const result = await createSubOrgInvitation(workspaceId, inviteTarget.id, {
        role: inviteRole,
        max_uses: inviteMaxUses,
        expires_in_days: inviteDays,
      });
      setInviteResult(result);
      notification.success({ title: '邀请码已生成', duration: 5, closable: true });
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '生成邀请码失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setSaving(false);
    }
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      notification.success({ title: `${label}已复制`, duration: 5, closable: true });
    } catch {
      notification.info({ title: `${label}：${text}`, duration: 5, closable: true });
    }
  }

  if (!workspaceId) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
        当前会话尚未绑定企业工作空间 ID，请在切换至企业子组织后刷新重试。
      </div>
    );
  }

  const availablePool = overview
    ? (overview.seat_pool_available ?? Math.max(overview.seat_pool_total - overview.seat_pool_allocated, 0))
    : 0;

  const subOrgOptions = [
    { value: 'POOL', label: `企业席位池（未划拨 ${availablePool} 席）` },
    ...(overview?.sub_orgs ?? []).map((s) => ({
      value: s.id,
      label: `${s.name || s.brand_name}（空闲 ${Math.max(s.allocated_seats - s.used_seats, 0)} / ${s.allocated_seats}）`,
    })),
  ];

  const columns: TableColumnsType<SubOrgItem> = [
    {
      title: '子组织名称',
      key: 'name',
      render: (_, row) => (
        <Space size={6}>
          <span className="font-medium text-slate-800">{row.name || row.brand_name}</span>
          {row.is_default && <Tag color="blue">默认</Tag>}
        </Space>
      ),
    },
    { title: '专属 Agent 名称', dataIndex: 'agent_name' },
    {
      title: '行业模板',
      dataIndex: 'industry_code',
      render: (val) => <Tag>{val || '继承企业'}</Tag>,
    },
    {
      title: '数据看板模式',
      dataIndex: 'dashboard_mode',
      render: (mode: DashboardMode) => {
        if (mode === 'enabled') return <Tag color="green">强制开启</Tag>;
        if (mode === 'disabled') return <Tag color="default">强制隐藏</Tag>;
        return <Tag color="processing">自动判定</Tag>;
      },
    },
    {
      title: '席位占用',
      key: 'seats',
      render: (_, row) => (
        <span className="font-mono text-xs">
          {row.used_seats} / {row.allocated_seats}
        </span>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, row) => (
        <Space size={4}>
          <Button
            size="small"
            onClick={() => {
              setInviteTarget(row);
              setInviteResult(null);
            }}
          >
            生成邀请码
          </Button>
          <Button size="small" onClick={() => openEditModal(row)}>
            编辑
          </Button>
          {!row.is_default && (
            <Button size="small" danger onClick={() => handleDeleteSubOrg(row)}>
              停用
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">企业工作空间</p>
          <p className="mt-1 truncate text-lg font-semibold text-slate-800">{overview?.name || '-'}</p>
          <p className="mt-0.5 font-mono text-xs text-slate-400">{overview?.workspace_code || ''}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">席位池总量</p>
          <p className="mt-1 text-2xl font-bold text-slate-800">{overview?.seat_pool_total ?? 0}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">已划拨子组织席位</p>
          <p className="mt-1 text-2xl font-bold text-blue-600">{overview?.seat_pool_allocated ?? 0}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">池内可划拨席位</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{availablePool}</p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-800">子组织列表</h3>
            <p className="text-xs text-slate-400">每个子组织拥有独立的 Agent、知识库与成员记忆切片，互不可见。</p>
          </div>
          <Space>
            <Button onClick={() => setTransferOpen(true)}>调拨空闲席位</Button>
            <Button type="primary" onClick={() => setCreateOpen(true)}>
              新建子组织
            </Button>
          </Space>
        </div>

        <Table<SubOrgItem>
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={overview?.sub_orgs ?? []}
          pagination={false}
          size="small"
          scroll={{ x: 760 }}
        />
      </div>

      <Modal
        title="新建子组织"
        open={createOpen}
        onCancel={() => !saving && setCreateOpen(false)}
        onOk={() => void handleCreateSubOrg()}
        confirmLoading={saving}
        okText="创建"
        cancelText="取消"
        destroyOnHidden
      >
        <div className="space-y-3 py-2">
          <div>
            <p className="mb-1 text-xs text-slate-600">子组织名称</p>
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="例如：销售组 / 财务部" />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-600">专属 Agent 名称</p>
            <Input value={newAgentName} onChange={(e) => setNewAgentName(e.target.value)} placeholder="例如：奢品顾问小C" />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-600">行业模板</p>
            <Select value={newIndustry} onChange={setNewIndustry} options={INDUSTRY_OPTIONS} className="w-full" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="mb-1 text-xs text-slate-600">划拨席位数</p>
              <InputNumber min={1} max={Math.max(availablePool, 1)} value={newSeats} onChange={(v) => setNewSeats(v ?? 1)} className="w-full" />
            </div>
            <div>
              <p className="mb-1 text-xs text-slate-600">数据看板模式</p>
              <Select value={newDashboardMode} onChange={setNewDashboardMode} options={DASHBOARD_MODE_OPTIONS} className="w-full" />
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        title="编辑子组织配置"
        open={Boolean(editingSubOrg)}
        onCancel={() => !saving && setEditingSubOrg(null)}
        onOk={() => void handleUpdateSubOrg()}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <div className="space-y-3 py-2">
          <div>
            <p className="mb-1 text-xs text-slate-600">子组织名称</p>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-600">专属 Agent 名称</p>
            <Input value={editAgentName} onChange={(e) => setEditAgentName(e.target.value)} />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-600">数据看板模式</p>
            <Select value={editDashboardMode} onChange={setEditDashboardMode} options={DASHBOARD_MODE_OPTIONS} className="w-full" />
          </div>
        </div>
      </Modal>

      <Modal
        title="调拨空闲席位"
        open={transferOpen}
        onCancel={() => !saving && setTransferOpen(false)}
        onOk={() => void handleTransferSeats()}
        confirmLoading={saving}
        okText="确认调拨"
        cancelText="取消"
        destroyOnHidden
      >
        <div className="space-y-3 py-2">
          <p className="text-xs text-slate-500">仅允许调拨未占用的空闲席位；如需回收已占用席位，请先移出成员。</p>
          <div>
            <p className="mb-1 text-xs text-slate-600">调出方</p>
            <Select value={fromId} onChange={setFromId} options={subOrgOptions} className="w-full" />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-600">调入方</p>
            <Select value={toId} onChange={setToId} options={subOrgOptions} className="w-full" />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-600">调拨数量</p>
            <InputNumber min={1} value={transferCount} onChange={(v) => setTransferCount(v ?? 1)} className="w-full" />
          </div>
        </div>
      </Modal>

      <Modal
        title={`生成子组织邀请码：${inviteTarget?.name || inviteTarget?.brand_name || ''}`}
        open={Boolean(inviteTarget)}
        onCancel={() => !saving && setInviteTarget(null)}
        footer={
          inviteResult
            ? [<Button key="close" type="primary" onClick={() => setInviteTarget(null)}>完成</Button>]
            : [
                <Button key="cancel" onClick={() => setInviteTarget(null)} disabled={saving}>取消</Button>,
                <Button key="ok" type="primary" loading={saving} onClick={() => void handleGenerateInvite()}>生成邀请码</Button>,
              ]
        }
        destroyOnHidden
      >
        {!inviteResult ? (
          <div className="space-y-3 py-2">
            <div>
              <p className="mb-1 text-xs text-slate-600">入组角色</p>
              <Select
                value={inviteRole}
                onChange={setInviteRole}
                options={[
                  { value: 'member', label: '普通成员 (member)' },
                  { value: 'admin', label: '子组织管理员 (admin)' },
                ]}
                className="w-full"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="mb-1 text-xs text-slate-600">最大使用次数</p>
                <InputNumber min={1} max={100} value={inviteMaxUses} onChange={(v) => setInviteMaxUses(v ?? 1)} className="w-full" />
              </div>
              <div>
                <p className="mb-1 text-xs text-slate-600">有效期（天）</p>
                <InputNumber min={1} max={30} value={inviteDays} onChange={(v) => setInviteDays(v ?? 7)} className="w-full" />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 py-2">
            <p className="text-xs text-slate-500">成员注册或登录后输入该邀请码并确认《组织信息共享告知》即可加入。</p>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="font-mono text-base font-semibold text-slate-800">{inviteResult.invite_token}</span>
              <Button size="small" type="primary" onClick={() => void copyText(inviteResult.invite_token, '邀请码')}>
                复制邀请码
              </Button>
            </div>
            {inviteResult.invite_url && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-3">
                <span className="truncate text-xs text-slate-600">{inviteResult.invite_url}</span>
                <Button size="small" onClick={() => void copyText(inviteResult.invite_url || '', '邀请链接')}>
                  复制链接
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
