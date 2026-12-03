import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const analyticsApi = vi.hoisted(() => ({ getBusinessReport: vi.fn(), getOrders: vi.fn(), getOrdersInsight: vi.fn(), listPlatformDim: vi.fn(), saveOrdersInsightCandidate: vi.fn() }));
const operationsApi = vi.hoisted(() => ({ fetchOperationsOverview: vi.fn() }));
const factsApi = vi.hoisted(() => ({ getOrderDailyFacts: vi.fn() }));
const liveApi = vi.hoisted(() => ({ fetchLiveOrdersSummary: vi.fn() }));
const pollingHook = vi.hoisted(() => ({ usePolling: vi.fn() }));
vi.mock('../../api/analytics', () => analyticsApi);
vi.mock('../../api/analyticsDailyFacts', async importOriginal => ({
  ...await importOriginal<typeof import('../../api/analyticsDailyFacts')>(),
  ...factsApi,
  analyticsDailyFactV2Enabled: () => true,
}));
vi.mock('../../api/liveOrders', () => liveApi);
vi.mock('../../features/operations-analysis/api/client', () => operationsApi);
vi.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => false }));
vi.mock('../../hooks/usePolling', () => pollingHook);
vi.mock('./OrderCharts', () => ({ OrderCharts: () => null }));

import { OrdersSection } from './OrdersSection';

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-03T12:00:00+08:00'));
  const metric = { current: 1, previous: null, difference: null, change_rate: null, status: 'missing_previous' };
  operationsApi.fetchOperationsOverview.mockResolvedValue({
    period: { date_from: '2026-12-03', date_to: '2026-12-03' },
    metrics: Object.fromEntries(['order_count', 'paid_amount', 'income_amount', 'refund_amount', 'net_income', 'avg_order_value', 'refund_rate'].map(name => [name, metric])),
    stores: [], channels: [], platforms: [], sections: { orders: { status: 'ready' } }, completeness: { status: 'ready' },
  });
  factsApi.getOrderDailyFacts.mockResolvedValue([]);
  analyticsApi.listPlatformDim.mockResolvedValue([]);
  liveApi.fetchLiveOrdersSummary.mockResolvedValue({ data: {}, received_amount_availability: { status: 'unavailable' }, freshness: {}, coverage: {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it.each(['pending facts', 'polling'])('keeps a selected historical date until confirmation during %s updates', async update => {
  let releaseFacts!: (records: never[]) => void;
  if (update === 'pending facts') {
    factsApi.getOrderDailyFacts.mockReturnValueOnce(new Promise<never[]>(resolve => { releaseFacts = resolve; }));
  }
  render(<OrdersSection show={vi.fn()} canManage={false} />);
  await waitFor(() => expect(operationsApi.fetchOperationsOverview).toHaveBeenCalled());

  fireEvent.click(screen.getByRole('textbox', { name: '选择日期' }));
  await waitFor(() => expect(document.querySelector('.ant-picker-header-prev-btn')).toBeTruthy());
  fireEvent.click(document.querySelector('.ant-picker-header-prev-btn')!);
  fireEvent.click(document.querySelector('td[title="2026-11-27"]')!);
  expect((screen.getByRole('textbox', { name: '选择日期' }) as HTMLInputElement).value).toBe('2026-11-27');
  const targetCalls = () => operationsApi.fetchOperationsOverview.mock.calls.filter(([request]) =>
    request.filters.dateFrom === '2026-11-27' && request.filters.dateTo === '2026-11-27');
  expect(targetCalls()).toHaveLength(0);

  if (update === 'pending facts') {
    await act(async () => { releaseFacts([]); });
  } else {
    const poll = [...pollingHook.usePolling.mock.calls].reverse().find(([, interval, deps]) =>
      interval === 300000 && deps?.[0] === 'day')?.[0] as (signal: AbortSignal) => Promise<void>;
    expect(poll).toBeTypeOf('function');
    const beforePoll = operationsApi.fetchOperationsOverview.mock.calls.length;
    await act(async () => { await poll(new AbortController().signal); });
    expect(operationsApi.fetchOperationsOverview.mock.calls).toHaveLength(beforePoll + 1);
  }
  expect(targetCalls()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: /确\s*定/ }));

  await waitFor(() => expect(targetCalls()).toHaveLength(1));
  expect((screen.getByRole('textbox', { name: '选择日期' }) as HTMLInputElement).value).toBe('2026-11-27');
});
