import { useCallback, useEffect, useState } from 'react';
import { Button, Select, Table, Tag, notification, type TableColumnsType } from 'antd';
import {
  listPlatformPilotFeedback,
  type PlatformPilotFeedbackItem,
} from './adminApi';
import { PlatformPageHeader } from './components/PlatformPageHeader';
import { formatBeijingTime } from '../utils/time';

const CATEGORY_META: Record<string, { label: string; color: string }> = {
  useful: { label: '有用', color: 'green' },
  useless: { label: '不好用', color: 'orange' },
  missing_feature: { label: '缺功能/提需求', color: 'blue' },
  ux_issue: { label: '体验问题', color: 'gold' },
  bug: { label: 'Bug', color: 'red' },
};

export function PlatformPilotFeedbackPage() {
  const [items, setItems] = useState<PlatformPilotFeedbackItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState<string>('');

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listPlatformPilotFeedback({
        category: category || undefined,
        limit: 100,
      });
      setItems(res.items ?? []);
      setTotal(res.total ?? 0);
    } catch (error) {
      notification.error({
        title: error instanceof Error ? error.message : '加载试点反馈失败',
        duration: 5,
        closable: true,
      });
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  const columns: TableColumnsType<PlatformPilotFeedbackItem> = [
    {
      title: '提交时间',
      dataIndex: 'created_at',
      width: 160,
      render: (val: string) => formatBeijingTime(val),
    },
    {
      title: '企业 / 用户',
      key: 'actor',
      width: 180,
      render: (_, row) => (
        <div>
          <p className="text-sm font-medium text-slate-800">{row.workspace_name || row.workspace_id || '-'}</p>
          <p className="text-xs text-slate-400">{row.username || row.user_id || '-'}</p>
        </div>
      ),
    },
    {
      title: '分类',
      dataIndex: 'category',
      width: 120,
      render: (val: string) => {
        const meta = CATEGORY_META[val] || { label: val, color: 'default' };
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: '评分',
      dataIndex: 'rating',
      width: 80,
      render: (val?: number | null) => (val ? `${val} / 5` : '-'),
    },
    {
      title: '反馈内容',
      dataIndex: 'comment',
      render: (val?: string | null) => val || <span className="text-slate-400">（无文字说明）</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <PlatformPageHeader
        title="双试点需求与体验反馈"
        description={`共收集 ${total} 条真实试点成员反馈，用于沉淀产品需求与优化优先级。`}
        extra={(
          <Button onClick={() => void loadFeedback()} loading={loading}>
            刷新
          </Button>
        )}
      />

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <Select
          allowClear
          placeholder="按反馈分类筛选"
          value={category || undefined}
          onChange={(val) => setCategory(val ?? '')}
          options={Object.entries(CATEGORY_META).map(([k, v]) => ({ value: k, label: v.label }))}
          className="w-48"
        />
        <Button type="primary" size="small" onClick={() => void loadFeedback()}>
          查询
        </Button>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <Table<PlatformPilotFeedbackItem>
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={items}
          pagination={{ pageSize: 20 }}
          size="small"
          scroll={{ x: 760 }}
        />
      </div>
    </div>
  );
}
