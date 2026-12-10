import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Button,
  Drawer,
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
import {
  createPlatformWorkspace,
  downloadPlatformWorkspaceCsv,
  getPlatformWorkspaceBreakdown,
  getPlatformWorkspacesOverview,
  type CreatePlatformWorkspaceBody,
  type PlatformWorkspaceBreakdownRow,
  type PlatformWorkspaceOverviewItem,
} from './adminApi';
import { PlatformPageHeader } from './components/PlatformPageHeader';
import { DateInput } from '../components/ui/DateInput';

const INDUSTRY_OPTIONS = [
  { value: 'catering_ops', label: '餐饮经营版 (catering_ops)' },
  { value: 'luxury_resale', label: '二手奢侈品销售版 (luxury_resale)' },
  { value: 'general_office', label: '通用团队版 (general_office)' },
];

const GROUP_BY_OPTIONS = [
  { value: 'sub_org', label: '按子组织' },
  { value: 'user', label: '按成员' },
  { value: 'feature', label: '按功能模块' },
  { value: 'model', label: '按模型' },
  { value: 'day', label: '按日趋势' },
];

export function PlatformPilotWorkspacesPage() {
  const [items, setItems] = useState<PlatformWorkspaceOverviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Create workspace modal
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<CreatePlatformWorkspaceBody>({
    name: '',
    workspace_code: '',
    industry_code: 'catering_ops',
    owner_username: '',
    seat_pool_total: 10,
    token_balance: 5000000,
    quota_enforcement_mode: 'soft_alert',
    default_sub_org_name: '',
    default_agent_name: 'Crest 助手',
  });

  // Breakdown drawer
  const [selectedWs, setSelectedWs] = useState<PlatformWorkspaceOverviewItem | null>(null);
  const [groupBy, setGroupBy] = useState<'sub_org' | 'user' | 'feature' | 'model' | 'day'>('user');
  const [breakdownRows, setBreakdownRows] = useState<PlatformWorkspaceBreakdownRow[]>([]);
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const overviewReqIdRef = useRef(0);
  const breakdownReqIdRef = useRef(0);

  const loadOverview = useCallback(async () => {
    const reqId = ++overviewReqIdRef.current;
    setLoading(true);
    try {
      const data = await getPlatformWorkspacesOverview({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      if (reqId !== overviewReqIdRef.current) return;
      setItems(data.items ?? []);
    } catch (error) {
      if (reqId !== overviewReqIdRef.current) return;
      setItems([]);
      notification.error({
        title: error instanceof Error ? error.message : '加载企业用量对比失败',
        duration: 5,
        closable: true,
      });
    } finally {
      if (reqId === overviewReqIdRef.current) setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const loadBreakdown = useCallback(async (wsId: string, by: 'sub_org' | 'user' | 'feature' | 'model' | 'day') => {
    const reqId = ++breakdownReqIdRef.current;
    setBreakdownLoading(true);
    try {
      const res = await getPlatformWorkspaceBreakdown(wsId, {
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        group_by: by,
      });
      if (reqId !== breakdownReqIdRef.current) return;
      setBreakdownRows(res.items ?? []);
    } catch (error) {
      if (reqId !== breakdownReqIdRef.current) return;
      setBreakdownRows([]);
      notification.error({
        title: error instanceof Error ? error.message : '加载下钻明细失败',
        duration: 5,
        closable: true,
      });
    } finally {
      if (reqId === breakdownReqIdRef.current) setBreakdownLoading(false);
    }
  }, [dateFrom, dateTo]);

  function openBreakdown(row: PlatformWorkspaceOverviewItem) {
    setSelectedWs(row);
    setBreakdownRows([]);
    void loadBreakdown(row.workspace_id, groupBy);
  }

  function closeBreakdown() {
    breakdownReqIdRef.current += 1;
    setSelectedWs(null);
    setBreakdownRows([]);
    setBreakdownLoading(false);
  }

  async function handleExportCsv(row: PlatformWorkspaceOverviewItem) {
    setExportingId(row.workspace_id);
    try {
      const blob = await downloadPlatformWorkspaceCsv(row.workspace_id, {
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `workspace-usage-${row.workspace_code || row.workspace_id}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notification.success({ title: 'CSV 明细报表已开始下载', duration: 5, closable: true });
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '导出 CSV 失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setExportingId(null);
    }
  }

  async function handleCreateWorkspace() {
    if (!form.name.trim() || !form.workspace_code.trim() || !form.owner_username?.trim()) {
      notification.warning({ title: '请填写企业名称、短码及 Owner 用户名', duration: 5, closable: true });
      return;
    }
    setSaving(true);
    try {
      await createPlatformWorkspace({
        ...form,
        name: form.name.trim(),
        workspace_code: form.workspace_code.trim().toUpperCase(),
        owner_username: form.owner_username?.trim() || undefined,
        default_sub_org_name: form.default_sub_org_name?.trim() || undefined,
        default_agent_name: form.default_agent_name?.trim() || undefined,
      });
      notification.success({ title: '试点企业工作空间已创建', duration: 5, closable: true });
      setCreateOpen(false);
      await loadOverview();
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '创建工作空间失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setSaving(false);
    }
  }

  const columns: TableColumnsType<PlatformWorkspaceOverviewItem> = [
    {
      title: '企业工作空间',
      key: 'workspace',
      render: (_, row) => (
        <div>
          <p className="font-medium text-slate-800">{row.workspace_name}</p>
          <p className="font-mono text-xs text-slate-400">{row.workspace_code}</p>
        </div>
      ),
    },
    {
      title: '行业模板',
      dataIndex: 'industry_code',
      render: (val) => <Tag color={val === 'catering_ops' ? 'orange' : val === 'luxury_resale' ? 'purple' : 'blue'}>{val || '-'}</Tag>,
    },
    {
      title: '活跃子组织 / 成员',
      key: 'active',
      render: (_, row) => `${row.active_sub_orgs} / ${row.active_members}`,
    },
    {
      title: '总调用次数',
      dataIndex: 'total_calls',
      align: 'right',
      render: (v: number) => v.toLocaleString(),
    },
    {
      title: '总 Token（含缓存）',
      dataIndex: 'total_tokens',
      align: 'right',
      render: (v: number) => <span className="font-mono">{v.toLocaleString()}</span>,
    },
    {
      title: '折算成本 (元)',
      dataIndex: 'total_cost_yuan',
      align: 'right',
      render: (v: string) => <span className="font-mono font-medium text-emerald-700">¥{v}</span>,
    },
    {
      title: '操作',
      key: 'actions',
      render: (_, row) => (
        <Space size={4}>
          <Button size="small" onClick={() => openBreakdown(row)}>
            下钻明细
          </Button>
          <Button
            size="small"
            loading={exportingId === row.workspace_id}
            onClick={() => void handleExportCsv(row)}
          >
            导出 CSV
          </Button>
        </Space>
      ),
    },
  ];

  const breakdownColumns: TableColumnsType<PlatformWorkspaceBreakdownRow> = [
    { title: '维度项', dataIndex: 'group_label' },
    { title: '调用次数', dataIndex: 'total_calls', align: 'right', render: (v: number) => v.toLocaleString() },
    { title: 'Token 消耗', dataIndex: 'total_tokens', align: 'right', render: (v: number) => <span className="font-mono">{v.toLocaleString()}</span> },
    { title: '折算成本', dataIndex: 'total_cost_yuan', align: 'right', render: (v: string) => <span className="font-mono">¥{v}</span> },
  ];

  return (
    <div className="space-y-4">
      <PlatformPageHeader
        title="双试点企业工作空间与用量对比"
        description="横向对比餐饮与二奢等试点企业的 Token 消耗、折算成本、活跃度，并支持流式 CSV 导出。"
        extra={<Button onClick={() => void loadOverview()} loading={loading}>刷新</Button>}
        primaryAction={<Button type="primary" onClick={() => setCreateOpen(true)}>创建试点企业</Button>}
      />

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>开始日期</span>
          <div className="w-36">
            <DateInput value={dateFrom} onChange={setDateFrom} />
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>结束日期</span>
          <div className="w-36">
            <DateInput value={dateTo} onChange={setDateTo} />
          </div>
        </div>
        <Button type="primary" size="small" onClick={() => void loadOverview()}>查询</Button>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <Table<PlatformWorkspaceOverviewItem>
          rowKey="workspace_id"
          loading={loading}
          columns={columns}
          dataSource={items}
          pagination={false}
          size="small"
          scroll={{ x: 860 }}
        />
      </div>

      <Modal
        title="创建试点企业工作空间"
        open={createOpen}
        onCancel={() => !saving && setCreateOpen(false)}
        onOk={() => void handleCreateWorkspace()}
        confirmLoading={saving}
        okText="立即创建"
        cancelText="取消"
        destroyOnHidden
      >
        <div className="space-y-3 py-2">
          <div>
            <p className="mb-1 text-xs text-slate-600">企业名称</p>
            <Input
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="如：XX餐饮集团 / XX二奢工作室"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="mb-1 text-xs text-slate-600">企业短码 (UNIQUE)</p>
              <Input
                value={form.workspace_code}
                onChange={(e) => setForm((prev) => ({ ...prev, workspace_code: e.target.value }))}
                placeholder="PILOT_LUXURY_01"
              />
            </div>
            <div>
              <p className="mb-1 text-xs text-slate-600">行业模板</p>
              <Select
                value={form.industry_code}
                onChange={(val) => setForm((prev) => ({ ...prev, industry_code: val }))}
                options={INDUSTRY_OPTIONS}
                className="w-full"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="mb-1 text-xs text-slate-600">Owner 用户名（必填，已有账号）</p>
              <Input
                value={form.owner_username}
                onChange={(e) => setForm((prev) => ({ ...prev, owner_username: e.target.value }))}
                placeholder="请输入企业主账号用户名"
              />
            </div>
            <div>
              <p className="mb-1 text-xs text-slate-600">默认 Agent 名称</p>
              <Input
                value={form.default_agent_name}
                onChange={(e) => setForm((prev) => ({ ...prev, default_agent_name: e.target.value }))}
                placeholder="如：奢品顾问小C"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="mb-1 text-xs text-slate-600">席位池总量</p>
              <InputNumber
                min={1}
                value={form.seat_pool_total}
                onChange={(v) => setForm((prev) => ({ ...prev, seat_pool_total: v ?? 2 }))}
                className="w-full"
              />
            </div>
            <div>
              <p className="mb-1 text-xs text-slate-600">初始观察额度 (Token)</p>
              <InputNumber
                min={0}
                step={100000}
                value={form.token_balance}
                onChange={(v) => setForm((prev) => ({ ...prev, token_balance: v ?? 0 }))}
                className="w-full"
              />
            </div>
            <div>
              <p className="mb-1 text-xs text-slate-600">限额策略</p>
              <Select
                value={form.quota_enforcement_mode}
                onChange={(val) => setForm((prev) => ({ ...prev, quota_enforcement_mode: val }))}
                options={[
                  { value: 'soft_alert', label: '软告警 (试点默认)' },
                  { value: 'hard_block', label: '硬拦截' },
                ]}
                className="w-full"
              />
            </div>
          </div>
        </div>
      </Modal>

      <Drawer
        title={selectedWs ? `用量下钻：${selectedWs.workspace_name}` : '用量下钻'}
        open={Boolean(selectedWs)}
        onClose={closeBreakdown}
        size="large"
      >
        {selectedWs && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Select
                value={groupBy}
                onChange={(val) => {
                  setGroupBy(val);
                  void loadBreakdown(selectedWs.workspace_id, val);
                }}
                options={GROUP_BY_OPTIONS}
                className="w-44"
              />
              <Button size="small" onClick={() => void handleExportCsv(selectedWs)}>
                导出完整 CSV
              </Button>
            </div>
            <Table<PlatformWorkspaceBreakdownRow>
              rowKey="group_key"
              loading={breakdownLoading}
              columns={breakdownColumns}
              dataSource={breakdownRows}
              pagination={false}
              size="small"
            />
          </div>
        )}
      </Drawer>
    </div>
  );
}
