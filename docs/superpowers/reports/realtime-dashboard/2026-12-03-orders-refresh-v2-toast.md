# 订单刷新误报 V2 禁用修复

业务日期：2026-12-03，北京时间。基线为实际前端生产提交 `9d9bdda3c41fa883adb73a3832cbdc55ace0a77f`，开发分支为 `codex/fix-orders-refresh-v2-toast-20261203`，使用独立工作树。本文记录本地实现与验证，未合并 main、部署或代替真实浏览器验收。

## 根因与修复

订单统计点击刷新后，已有 `load(true)` 正确读取经营概览并调用 GET `/api/v1/analytics/orders?refresh=true`。同一次点击还递增日事实刷新序号，可选 effect 无条件调用 `getOrderDailyFacts()`。当 `VITE_ANALYTICS_DAILY_FACT_V2=false` 时，该函数在发 HTTP 前抛出 `DailyFactUnsupportedError('daily fact V2 is disabled')`，effect 将其当成手动刷新失败显示。因此主 KPI 可以更新，同时出现错误提示。

仅修改 `OrdersSection.tsx`：

- 关闭 V2 时，日事实 effect 先取消旧请求、清空请求引用及可选事实，再返回；五分钟轮询也跳过此可选请求。
- 开启 V2 但接口不支持时，保留既有概览路径，将 `DailyFactUnsupportedError` 作为预期降级，不显示失败提示。
- 原 `load(true)`、刷新成功通知、真实日事实错误提示，以及 401/403 撤权清理保持原处理顺序。

另外三份既有订单组件测试的 mock 显式表明其 V2 已开启场景，并保留真实错误类型。未改变日期控件、92% 进度动画、金额、门店范围或后台逻辑。

## 验证

TDD 首先在原实现观察到两项失败：V2 关闭时，主概览已更新而仍显示英文禁用错误；V2 开启但接口不支持时仍显示可选接口错误。最小修改后，这两项及真实错误、日事实 403 撤权和停轮询用例均通过。

| 检查 | 实际结果 |
| --- | --- |
| 订单实时、日期草稿、订单组件、已发布数据、日事实 API 和 analytics API 六文件 | 89 passed，4.70 秒 |
| `npm test -- --maxWorkers=4 --minWorkers=1` | 95 文件，874 passed，37.14 秒 |
| `npm run build` | TypeScript 检查和 Vite 构建退出 0；Vite 9.98 秒 |
| 独立只读 diff 复核 | 无阻断，取消、权限撤销和真实失败处理保留 |

测试仍出现现有组件库及 React 测试环境警告；构建仍提示 Browserslist 数据过期与大 chunk。这些不是本次新增的依赖或构建失败。

## 资源与回退

V2 关闭时省去无用的本地拒绝 Promise，不新增网络调用、轮询、定时器、后台任务或数据库查询。主概览及现有快照刷新请求数量保持原流程；后端单机资源配置和队列不变。V2 开启时沿用原请求取消与权限处理。

回退本次前端提交即可恢复原行为，不需要回退后端或修改数据库。真实用户刷新流程与部署 SHA 由主流程在批准发布后独立验收。
