import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getBusinessReport: vi.fn(), getOrders: vi.fn(), getOrdersInsight: vi.fn(), listPlatformDim: vi.fn(), saveOrdersInsightCandidate: vi.fn() }));
const overviewApi = vi.hoisted(() => ({ fetchOperationsOverview: vi.fn() }));
const facts = vi.hoisted(() => ({ getOrderDailyFacts: vi.fn() }));
const liveApi = vi.hoisted(() => ({ fetchLiveOrdersSummary: vi.fn() }));
vi.mock('../../api/liveOrders', () => liveApi);
vi.mock('../../api/analytics', () => api);
vi.mock('../../api/analyticsDailyFacts', async importOriginal => ({
  ...await importOriginal<typeof import('../../api/analyticsDailyFacts')>(),
  ...facts,
}));
vi.mock('../../features/operations-analysis/api/client', () => overviewApi);
vi.mock('../../hooks/useIsMobile', () => ({ useIsMobile: () => false }));
vi.mock('./OrderCharts', () => ({ OrderCharts: () => null }));
import { OrdersSection } from './OrdersSection';
import { DailyFactUnsupportedError } from '../../api/analyticsDailyFacts';

function overview(net = 50) {
  const metric = (current: number) => ({ current, previous: null, difference: null, change_rate: null, status: 'missing_previous' });
  const metrics = { order_count: metric(5), paid_amount: metric(60), income_amount: metric(55), refund_amount: metric(5), net_income: metric(net), avg_order_value: metric(10), refund_rate: metric(0.1) };
  return { period: { date_from: '2026-08-12', date_to: '2026-08-12' }, metrics, stores: [{ store_key: '801', store_label: '实时测试店', metrics }], channels: [], platforms: [], sections: { orders: { status: 'ready' } }, completeness: { status: 'ready' }, generated_at: '2026-08-12T12:00:00+08:00' };
}

async function flush() {
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
}

beforeEach(() => {
  vi.stubEnv('VITE_ANALYTICS_DAILY_FACT_V2', 'true');
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-08-12T04:00:00Z'));
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  vi.clearAllMocks();
  overviewApi.fetchOperationsOverview.mockResolvedValue(overview());
  facts.getOrderDailyFacts.mockResolvedValue([]);
  api.listPlatformDim.mockResolvedValue([]);
  liveApi.fetchLiveOrdersSummary.mockResolvedValue({ data: { sale_order_count: 7, received_verified_paid_net: '88.1200' }, received_amount_availability: { status: 'available', basis: 'verified_received_push_events' }, freshness: {}, coverage: { status: 'partial' } });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllEnvs(); });

describe('OrdersSection realtime orders', () => {
  it('keeps missing published metrics unavailable without substituting received amounts', async () => {
    const missing = overview();
    Object.values(missing.metrics).forEach(metric => { Object.assign(metric, { current: null }); });
    missing.sections.orders.status = 'missing'; missing.completeness.status = 'missing';
    overviewApi.fetchOperationsOverview.mockResolvedValue(missing);
    render(<OrdersSection show={vi.fn()} canManage={false} />); await flush();
    expect(screen.queryByRole('region', { name: '已接收订单概览' })).toBeNull();
    expect(screen.queryByText('¥88.1200')).toBeNull();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(4);
    expect(liveApi.fetchLiveOrdersSummary).not.toHaveBeenCalled();
  });
  it('shows the original four metrics and store detail from the same published overview', async () => {
    render(<OrdersSection show={vi.fn()} canManage={false} />); await flush();
    const card = (label: string) => screen.getAllByText(label)
      .find(element => element.parentElement?.classList.contains('bg-slate-50'))!.parentElement!;
    expect(within(card('营业额')).getByText('¥60.00')).toBeTruthy();
    expect(within(card('净实收')).getByText('¥50.00')).toBeTruthy();
    expect(within(card('订单数')).getByText('5')).toBeTruthy();
    expect(within(card('客单价')).getByText('¥10.00')).toBeTruthy();
    const storeRow = screen.getAllByRole('button', { name: '实时测试店' })[0].closest('tr')!;
    expect(within(storeRow).getByText('¥60.00')).toBeTruthy();
    expect(within(storeRow).getByText('¥50.00')).toBeTruthy();
    expect(within(storeRow).getByText('5')).toBeTruthy();
    expect(within(storeRow).getByText('¥10.00')).toBeTruthy();
    expect(screen.queryByRole('region', { name: '已接收订单概览' })).toBeNull();
    expect(screen.queryByText('已收订单实付净额')).toBeNull();
    expect(liveApi.fetchLiveOrdersSummary).not.toHaveBeenCalled();
  });
  it('opens today and explicitly includes current orders', async () => {
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    expect(overviewApi.fetchOperationsOverview).toHaveBeenLastCalledWith(expect.objectContaining({ filters: expect.objectContaining({ dateFrom: '2026-08-12', dateTo: '2026-08-12', includeCurrent: true }), refresh: false }));
    expect(screen.getAllByText('实时测试店').length).toBeGreaterThan(0);
  });

  it('silently revalidates every five minutes without queueing a snapshot rebuild', async () => {
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    let finish!: (value: ReturnType<typeof overview>) => void;
    overviewApi.fetchOperationsOverview.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    await act(async () => { await vi.advanceTimersByTimeAsync(300000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText('实时测试店').length).toBeGreaterThan(0);
    expect(api.getOrders).not.toHaveBeenCalled();
    await act(async () => { finish(overview(80)); });
    expect(screen.getAllByText('¥80.00').length).toBeGreaterThan(0);
    expect(overviewApi.fetchOperationsOverview).toHaveBeenLastCalledWith(expect.objectContaining({ refresh: false }));
  });

  it('refreshes published orders without a disabled V2 error or optional fact requests', async () => {
    vi.stubEnv('VITE_ANALYTICS_DAILY_FACT_V2', 'false');
    const realFacts = await vi.importActual<typeof import('../../api/analyticsDailyFacts')>('../../api/analyticsDailyFacts');
    facts.getOrderDailyFacts.mockImplementation(realFacts.getOrderDailyFacts);
    api.getOrders.mockResolvedValueOnce({ refresh_queued: true });
    const show = vi.fn();
    render(<OrdersSection show={show} canManage={false} />);
    await flush();
    overviewApi.fetchOperationsOverview.mockResolvedValueOnce(overview(80));

    fireEvent.click(screen.getByRole('button', { name: '刷新' }));
    await flush();

    expect(screen.getAllByText('¥80.00').length).toBeGreaterThan(0);
    expect(api.getOrders).toHaveBeenCalledWith('day', '2026-08-12', 'shop', true, false, true, false, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(overviewApi.fetchOperationsOverview).toHaveBeenLastCalledWith(expect.objectContaining({ refresh: true }));
    expect(show).not.toHaveBeenCalledWith('daily fact V2 is disabled');
    expect(facts.getOrderDailyFacts).not.toHaveBeenCalled();

    await act(async () => { await vi.advanceTimersByTimeAsync(300000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenLastCalledWith(expect.objectContaining({ refresh: false }));
    expect(facts.getOrderDailyFacts).not.toHaveBeenCalled();
  });

  it('keeps a successful published refresh quiet when the optional fact endpoint is unsupported', async () => {
    const show = vi.fn();
    render(<OrdersSection show={show} canManage={false} />);
    await flush();
    facts.getOrderDailyFacts.mockRejectedValueOnce(new DailyFactUnsupportedError());
    overviewApi.fetchOperationsOverview.mockResolvedValueOnce(overview(80));

    fireEvent.click(screen.getByRole('button', { name: '刷新' }));
    await flush();

    expect(screen.getAllByText('¥80.00').length).toBeGreaterThan(0);
    expect(show).not.toHaveBeenCalledWith('daily fact endpoint is unsupported');
  });

  it('still reports a genuine optional fact failure after a manual refresh', async () => {
    const show = vi.fn();
    render(<OrdersSection show={show} canManage={false} />);
    await flush();
    facts.getOrderDailyFacts.mockRejectedValueOnce(new Error('日事实读取失败'));

    fireEvent.click(screen.getByRole('button', { name: '刷新' }));
    await flush();

    expect(show).toHaveBeenCalledWith('日事实读取失败');
  });

  it('revokes published data when an enabled optional fact refresh loses permission', async () => {
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    facts.getOrderDailyFacts.mockRejectedValueOnce(Object.assign(new Error('denied'), { status: 403 }));

    fireEvent.click(screen.getByRole('button', { name: '刷新' }));
    await flush();

    expect(screen.queryByText('实时测试店')).toBeNull();
    expect(screen.getByText('暂无权限查看经营数据')).toBeTruthy();
    const calls = overviewApi.fetchOperationsOverview.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(300000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(calls);
  });

  it('pauses in the background and revalidates immediately on return', async () => {
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    fireEvent(document, new Event('visibilitychange'));
    await act(async () => { await vi.advanceTimersByTimeAsync(600000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    fireEvent(document, new Event('visibilitychange'));
    await flush();
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(2);
  });

  it('aborts a pending refresh on unmount', async () => {
    const view = render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    overviewApi.fetchOperationsOverview.mockReturnValueOnce(new Promise(() => {}));
    await act(async () => { await vi.advanceTimersByTimeAsync(300000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(2);
    const signal = overviewApi.fetchOperationsOverview.mock.calls[1][0].signal as AbortSignal;
    view.unmount();
    expect(signal.aborted).toBe(true);
  });

  it('revokes visible data and stops polling after permission is withdrawn', async () => {
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    overviewApi.fetchOperationsOverview.mockRejectedValueOnce(Object.assign(new Error('denied'), { status: 403 }));
    await act(async () => { await vi.advanceTimersByTimeAsync(300000); });
    expect(screen.queryByText('实时测试店')).toBeNull();
    expect(screen.getByText('暂无权限查看经营数据')).toBeTruthy();
    const calls = overviewApi.fetchOperationsOverview.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(600000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(calls);
  });

  it('follows the Beijing calendar after midnight for the default date', async () => {
    vi.setSystemTime(new Date('2026-08-12T15:59:00Z'));
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(300000); });
    await flush();
    expect(overviewApi.fetchOperationsOverview).toHaveBeenLastCalledWith(expect.objectContaining({ filters: expect.objectContaining({ dateFrom: '2026-08-13', dateTo: '2026-08-13', includeCurrent: true }) }));
  });

  it('revalidates a fixed historical date every five minutes', async () => {
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: '◀' }));
    await flush();
    expect(overviewApi.fetchOperationsOverview).toHaveBeenLastCalledWith(expect.objectContaining({ filters: expect.objectContaining({ dateTo: '2026-08-11', includeCurrent: false }) }));
    const calls = overviewApi.fetchOperationsOverview.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(600000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(calls + 2);
    expect(overviewApi.fetchOperationsOverview).toHaveBeenLastCalledWith(expect.objectContaining({ filters: expect.objectContaining({ dateTo: '2026-08-11' }), refresh: false }));
  });

  it('passes the selected historical dates into a store detail', async () => {
    render(<OrdersSection show={vi.fn()} canManage={false} />); await flush();
    fireEvent.click(screen.getByRole('button', { name: '◀' })); await flush();
    fireEvent.click(screen.getAllByRole('button', { name: '实时测试店' })[0]); await flush();
    const dates = within(screen.getByRole('dialog')).getAllByRole('textbox').map(input => (input as HTMLInputElement).value);
    expect(dates.slice(0, 2)).toEqual(['2026-08-11', '2026-08-11']);
  });

  it('shows historical repair status and Beijing data time before the original KPI cards', async () => {
    overviewApi.fetchOperationsOverview.mockResolvedValue({ ...overview(), freshness: {
      mode: 'historical', provisional: true, status: 'repairing', snapshot_version: 'v1',
      data_as_of: '2026-08-11T04:34:56Z', generated_at: '2026-08-12T12:00:00+08:00', refresh_interval_seconds: 300,
    } });
    render(<OrdersSection show={vi.fn()} canManage={false} />); await flush();
    fireEvent.click(screen.getByRole('button', { name: '◀' })); await flush();
    expect(screen.getByText(/历史数据核对中/).textContent).toContain('12:34:56');
    expect(screen.getAllByText('¥50.00').length).toBeGreaterThan(0);
  });

  it('does not turn today partial coverage into a five-second repair loop', async () => {
    const partial = overview();
    partial.sections.orders.status = 'partial';
    partial.completeness.status = 'partial';
    overviewApi.fetchOperationsOverview.mockResolvedValue(partial);
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(290000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(2);
  });

  it('returns to the five-minute cadence after a historical partial period is left', async () => {
    const partial = overview();
    partial.sections.orders.status = 'partial';
    partial.completeness.status = 'partial';
    overviewApi.fetchOperationsOverview.mockResolvedValue(partial);
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: '◀' }));
    await flush();
    expect(screen.getByText('已发现快照不完整，等待后台修复')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '▶' }));
    await flush();
    const calls = overviewApi.fetchOperationsOverview.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(calls);
    expect(screen.queryByText('已发现快照不完整，等待后台修复')).toBeNull();
  });

  it('bounds an explicitly queued current-day repair recheck when only natural partial coverage remains', async () => {
    const partial = overview();
    partial.sections.orders.status = 'partial';
    partial.completeness.status = 'partial';
    overviewApi.fetchOperationsOverview.mockResolvedValue(partial);
    api.getOrders.mockResolvedValueOnce({ refresh_queued: true });
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: '刷新' }));
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(300000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(overviewApi.fetchOperationsOverview).toHaveBeenCalledTimes(3);
  });

  it('uses the new Beijing day when returning from a historical date after midnight', async () => {
    render(<OrdersSection show={vi.fn()} canManage={false} />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: '◀' }));
    await flush();
    vi.setSystemTime(new Date('2026-08-12T16:01:00Z'));
    fireEvent.click(screen.getByRole('button', { name: '今天' }));
    await flush();
    expect(overviewApi.fetchOperationsOverview).toHaveBeenLastCalledWith(expect.objectContaining({ filters: expect.objectContaining({ dateFrom: '2026-08-13', dateTo: '2026-08-13', includeCurrent: true }) }));
  });
});
