import { useCallback, useEffect, useRef, useState } from 'react';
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
  createCrossOrgGrant,
  getWorkspaceOverview,
  listCrossOrgGrants,
  listWorkspaceAuditLogs,
  revokeCrossOrgGrant,
  type CrossOrgGrantItem,
  type SubOrgItem,
  type WorkspaceAuditLogItem,
} from '../../api/workspaceManagement';
import { formatBeijingTime } from '../../utils/time';

export function WorkspaceCrossOrgAuditPanel() {
  const { capabilities, workspaces, activeWorkspaceId } = useAuthStore();
  const activeWs = workspaces.find((item) => item.workspace_id === activeWorkspaceId);
  const workspaceId = capabilities?.workspace_id || activeWs?.parent_workspace_id || '';

  const [subOrgs, setSubOrgs] = useState<SubOrgItem[]>([]);
  const [grants, setGrants] = useState<CrossOrgGrantItem[]>([]);
  const [grantsLoading, setGrantsLoading] = useState(false);

  const [auditLogs, setAuditLogs] = useState<WorkspaceAuditLogItem[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);

  // Create Grant modal
  const [createOpen, setCreateOpen] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [granteeUserId, setGranteeUserId] = useState('');
  const [expiresDays, setExpiresDays] = useState<number>(30);
  const [saving, setSaving] = useState(false);

  const auditReqIdRef = useRef(0);

  const loadGrants = useCallback(async () => {
    if (!workspaceId) return;
    setGrantsLoading(true);
    try {
      const [overviewRes, grantsRes] = await Promise.all([
        getWorkspaceOverview(workspaceId),
        listCrossOrgGrants(workspaceId),
      ]);
      setSubOrgs(overviewRes.sub_orgs ?? []);
      setGrants(grantsRes.items ?? []);
    } catch (error) {
      setSubOrgs([]);
      setGrants([]);
      notification.error({
        title: error instanceof Error ? error.message : '加载跨子组织授权失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setGrantsLoading(false);
    }
  }, [workspaceId]);

  const loadAuditLogs = useCallback(async (page = 1, action = auditActionFilter) => {
    if (!workspaceId) return;
    const reqId = ++auditReqIdRef.current;
    setAuditLoading(true);
    try {
      const res = await listWorkspaceAuditLogs(workspaceId, {
        action: action.trim() || undefined,
        limit: 20,
        offset: (page - 1) * 20,
      });
      if (reqId !== auditReqIdRef.current) return;
      setAuditLogs(res.items ?? []);
      setAuditTotal(res.total ?? 0);
    } catch (error) {
      if (reqId !== auditReqIdRef.current) return;
      setAuditLogs([]);
      setAuditTotal(0);
      notification.error({
        title: error instanceof Error ? error.message : '加载审计日志失败',
        duration: 5,
        closable: true,
      });
    } finally {
      if (reqId === auditReqIdRef.current) setAuditLoading(false);
    }
  }, [workspaceId, auditActionFilter]);

  useEffect(() => {
    void loadGrants();
  }, [loadGrants]);

  useEffect(() => {
    void loadAuditLogs(auditPage, auditActionFilter);
  }, [auditPage, auditActionFilter, loadAuditLogs]);

  async function handleCreateGrant() {
    if (!workspaceId || !sourceId || !targetId || !granteeUserId.trim()) {
      notification.warning({ title: '请完整填写来源子组织、目标子组织及成员 ID', duration: 5, closable: true });
      return;
    }
    if (sourceId === targetId) {
      notification.warning({ title: '来源与目标子组织不能相同', duration: 5, closable: true });
      return;
    }
    setSaving(true);
    try {
      await createCrossOrgGrant(workspaceId, {
        source_tenant_id: sourceId,
        target_tenant_id: targetId,
        grantee_user_id: granteeUserId.trim(),
        allowed_scopes: ['kb', 'tenant_shared_memory'],
        expires_in_days: expiresDays,
      });
      notification.success({ title: '跨子组织只读授权已创建', duration: 5, closable: true });
      setCreateOpen(false);
      setGranteeUserId('');
      setAuditPage(1);
      await Promise.all([loadGrants(), loadAuditLogs(1, auditActionFilter)]);
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '创建跨子组织授权失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setSaving(false);
    }
  }

  function handleRevoke(grant: CrossOrgGrantItem) {
    if (!workspaceId) return;
    Modal.confirm({
      title: '确认撤销该跨子组织访问授权？',
      content: '撤销后该成员在对话中将无法再调用 cross_org_fetch 检索目标子组织资料。',
      okText: '确认撤销',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        try {
          await revokeCrossOrgGrant(workspaceId, grant.id);
          notification.success({ title: '授权已撤销', duration: 5, closable: true });
          setAuditPage(1);
          await Promise.all([loadGrants(), loadAuditLogs(1, auditActionFilter)]);
        } catch (error) {
          notification.error({
            title: error instanceof Error ? error.message : '撤销授权失败',
            duration: 5,
            closable: true,
          });
        }
      },
    });
  }

  if (!workspaceId) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
        当前会话尚未绑定企业工作空间 ID，请在切换至企业子组织后刷新重试。
      </div>
    );
  }

  const subOrgOptions = subOrgs.map((s) => ({ value: s.id, label: s.name || s.brand_name || s.id }));

  const grantColumns: TableColumnsType<CrossOrgGrantItem> = [
    {
      title: '被授权成员',
      key: 'grantee',
      render: (_, row) => row.grantee_username || row.grantee_user_id,
    },
    {
      title: '发起子组织',
      key: 'source',
      render: (_, row) => row.source_sub_org_name || row.source_tenant_id,
    },
    {
      title: '目标只读子组织',
      key: 'target',
      render: (_, row) => row.target_sub_org_name || row.target_tenant_id,
    },
    {
      title: '有效期',
      dataIndex: 'expires_at',
      render: (val?: string | null) => (val ? formatBeijingTime(val) : '长期有效'),
    },
    {
      title: '状态',
      key: 'status',
      render: (_, row) => (row.revoked_at ? <Tag color="default">已撤销</Tag> : <Tag color="green">生效中</Tag>),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, row) =>
        !row.revoked_at ? (
          <Button size="small" danger onClick={() => handleRevoke(row)}>
            撤销
          </Button>
        ) : null,
    },
  ];

  const auditColumns: TableColumnsType<WorkspaceAuditLogItem> = [
    {
      title: '时间 (北京时间)',
      dataIndex: 'created_at',
      width: 170,
      render: (val: string) => formatBeijingTime(val),
    },
    {
      title: '操作人',
      key: 'actor',
      width: 140,
      render: (_, row) => row.actor_username || row.actor_user_id,
    },
    {
      title: '动作',
      dataIndex: 'action',
      width: 180,
      render: (val: string) => <Tag color={val.includes('cross_org') ? 'purple' : 'blue'}>{val}</Tag>,
    },
    {
      title: '资源类型',
      dataIndex: 'resource_type',
      width: 130,
      render: (val?: string | null) => val || '-',
    },
    {
      title: '详情',
      dataIndex: 'detail_json',
      render: (val?: Record<string, unknown>) => (
        <span className="font-mono text-xs text-slate-500">
          {val && Object.keys(val).length > 0 ? JSON.stringify(val) : '-'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-800">跨子组织最小必要只读授权</h3>
            <p className="text-xs text-slate-400">
              Owner 默认可跨子组织只读检索；普通成员需显式授权，每次检索强制记审计，存入知识库前需发起人确认。
            </p>
          </div>
          <Button type="primary" onClick={() => setCreateOpen(true)}>
            新增跨组织授权
          </Button>
        </div>
        <Table<CrossOrgGrantItem>
          rowKey="id"
          loading={grantsLoading}
          columns={grantColumns}
          dataSource={grants}
          pagination={false}
          size="small"
          scroll={{ x: 720 }}
        />
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-800">企业审计日志（不可篡改）</h3>
            <p className="text-xs text-slate-400">记录席位调拨、成员移除、限额调整、跨子组织检索等全部关键事件。</p>
          </div>
          <Space>
            <Input
              allowClear
              placeholder="按 action 筛选（如 cross_org_fetch）"
              value={auditActionFilter}
              onChange={(e) => {
                setAuditPage(1);
                setAuditActionFilter(e.target.value);
              }}
              className="w-60"
            />
            <Button size="small" onClick={() => void loadAuditLogs(auditPage, auditActionFilter)} loading={auditLoading}>
              刷新
            </Button>
          </Space>
        </div>

        <Table<WorkspaceAuditLogItem>
          rowKey="id"
          loading={auditLoading}
          columns={auditColumns}
          dataSource={auditLogs}
          pagination={{
            current: auditPage,
            pageSize: 20,
            total: auditTotal,
            onChange: (p) => setAuditPage(p),
          }}
          size="small"
          scroll={{ x: 760 }}
        />
      </div>

      <Modal
        title="新增跨子组织只读授权"
        open={createOpen}
        onCancel={() => !saving && setCreateOpen(false)}
        onOk={() => void handleCreateGrant()}
        confirmLoading={saving}
        okText="创建授权"
        cancelText="取消"
        destroyOnHidden
      >
        <div className="space-y-3 py-2">
          <div>
            <p className="mb-1 text-xs text-slate-600">发起子组织</p>
            <Select value={sourceId || undefined} onChange={setSourceId} options={subOrgOptions} placeholder="选择发起子组织" className="w-full" />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-600">目标只读子组织</p>
            <Select value={targetId || undefined} onChange={setTargetId} options={subOrgOptions} placeholder="选择允许检索的目标子组织" className="w-full" />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-600">被授权成员 User ID</p>
            <Input value={granteeUserId} onChange={(e) => setGranteeUserId(e.target.value)} placeholder="输入目标成员的 user_id" />
          </div>
          <div>
            <p className="mb-1 text-xs text-slate-600">有效期（天）</p>
            <InputNumber min={1} max={365} value={expiresDays} onChange={(v) => setExpiresDays(v ?? 30)} className="w-full" />
          </div>
        </div>
      </Modal>
    </div>
  );
}
