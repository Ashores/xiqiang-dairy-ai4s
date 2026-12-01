import {
  api,
  batchById,
  equipmentSeries,
  feedback,
  findExperimentFor,
  LIVE,
  machines,
  mappedCount,
  MODEL,
  PRIMARY_RAW,
  SHIPPED,
  sourceDefs,
  timeOf,
} from '../data'
import {
  profiles,
  type Action,
  type AgentId,
  type Answer,
  type Context,
  type Intent,
  type Link,
  type Turn,
} from './catalog'
import { researchAnswer } from './research'
const pageLink = (label: string, page: Link['page'], params: Record<string, string> = {}): Link => ({
  label,
  page,
  params,
})
const fresh = (): Answer => ({ title: '', summary: '', facts: [], steps: [], links: [], actions: [] })
const filterWords = (s: string) => s.normalize('NFKC').trim()
function extractBatch(text: string) {
  return text.toUpperCase().match(/(?:YG|RM)-[0-9]{8}-[A-Z0-9]+/)?.[0]
}
const words: Record<AgentId, RegExp> = {
  trace: /批|奶源|原料|去向|数量|客户|追溯|发货|发运|出库|影响|合计|流向|核对|产品/,
  alerts: /预警|报警|延后|分钟|偏差|发酵|终点|异常|工单|原因|温度|pH|依据|处理|核查|预计/i,
  assets: /设备|温度|工单|接单|任务|罐|换热|维修|趋势|效率|检查|核查|保养|运行|F-0|HX-/i,
  data: /缺失|编码|映射|质量|记录|完整|字段|对接|采集|接口|系统|数据源|修复|网关|SCADA|MES|LIMS/i,
  demand: /反馈|客户|偏酸|酸奶|销量|渠道|口感|样本|打样|配方|研发|偏甜|顺滑|分析|任务/,
  research:
    /科研|实验|场景|试验|验证|预测|延后|预警|误差|模型|批次|留出|小试|机理|假设|证据|温度|快照|保存|打样|任务|配方|样本|MAE|ST-|EXP-|RD-|YG-/i,
}
export function infer(ctx: Context, text: string, prior?: Turn): Intent | null {
  const t = filterWords(text),
    m = ctx.module
  if (!words[m].test(t)) {
    if (prior?.intent && /然后|继续|下一步|为什么|依据|展开|再看|详细|这些|这条/.test(t)) return prior.intent
    return null
  }
  if (m === 'trace') return /影响|原奶流|哪些客户|正查|流向了|^RM-/i.test(t) ? 'trace.impact' : 'trace.batch'
  if (m === 'alerts') return /工单|派单|开单|准备核查/.test(t) ? 'alerts.dispatch' : 'alerts.explain'
  if (m === 'assets') return /工单|接单|下一步|待办/.test(t) ? 'assets.work' : 'assets.inspect'
  if (m === 'data') return /字段|接口|采集|系统|对接|网关/.test(t) ? 'data.interface' : 'data.quality'
  if (m === 'research') {
    if (/打样|配方任务|待办任务|RD-/i.test(t)) return 'research.tasks'
    if (/小试|机理|假设|温度轨迹|ST-|试验证据/i.test(t)) return 'research.evidence'
    if (/已存|已保存|历史实验|查询.*记录|查看.*记录|记录列表|EXP-/i.test(t)) return 'research.records'
    if (!/保存|生成|归档/.test(t) && /实验记录|实验快照/.test(t)) return 'research.records'
    return 'research.validate'
  }
  return /打样|建.*任务|准备.*任务|配方改进/.test(t) ? 'demand.trial' : 'demand.analyze'
}
function trace(ctx: Context, text: string, prior: Turn | undefined, intent: Intent) {
  const a = fresh(),
    q = ctx.query
  const last = prior?.answer.links.find((l) => l.page === 'trace')?.params
  const token =
    extractBatch(text) ||
    (intent === 'trace.impact'
      ? q.find || q.batch || last?.find || last?.batch
      : q.batch || last?.batch || (q.find?.startsWith('YG-') ? q.find : undefined)) ||
    SHIPPED
  if (token.startsWith('RM') || intent === 'trace.impact') {
    const raw = token.startsWith('RM') ? token : batchById(token)?.raw[0]
    const rows = raw ? api.searchTrace(raw).filter((b) => b.raw.includes(raw)) : []
    if (!rows.length) {
      a.title = '没有匹配的原奶批'
      a.summary = '请核对原奶批号，例如 ' + PRIMARY_RAW + '。'
      return a
    }
    const flow = rows.flatMap((b) => b.shipments.map((d) => ({ ...d, batch: b.id }))),
      customers = [...new Set(flow.map((x) => x.client))]
    a.title = '原奶批的下游流向'
    a.summary =
      raw +
      ' 关联 ' +
      rows.length +
      ' 个生产批次、' +
      flow.length +
      ' 张发运单，已发运 ' +
      flow.reduce((n, x) => n + x.cases, 0).toLocaleString() +
      ' 箱，涉及 ' +
      customers.length +
      ' 个配送客户。'
    a.steps = [
      { tool: '检索原奶批次关系', result: rows.length + ' 个关联生产批' },
      { tool: '合并下游发运记录', result: flow.length + ' 张单据' },
    ]
    a.links = [pageLink('打开原奶影响范围', 'trace', { tab: 'list', direction: 'raw', find: raw! })]
    a.facts = rows.map((b) => ({
      source: b.id,
      value:
        b.product +
        ' · ' +
        (b.live ? '在产，尚未发运' : b.shipments.map((d) => d.client + ' ' + d.cases + ' 箱').join('、')),
      link: pageLink('打开批次', 'trace', { batch: b.id }),
    }))
    return a
  }
  const b = batchById(token)
  if (!b) {
    a.title = '未找到对应生产批次'
    a.summary = '请核对批号。可用 ' + SHIPPED + ' 查看已发运记录。'
    return a
  }
  const sum = b.shipments.reduce((n, x) => n + x.cases, 0)
  a.title = b.live ? '在产批次核对' : '发运数量核对'
  a.summary =
    b.id +
    ' 使用 ' +
    b.raw.length +
    ' 批原奶。' +
    (b.live
      ? '当前终检与发运待发生。'
      : '产出 ' +
        b.cases.toLocaleString() +
        ' 箱，发运 ' +
        sum.toLocaleString() +
        ' 箱，差额 ' +
        (b.cases - sum) +
        ' 箱。')
  a.steps = [
    { tool: '读取生产批次', result: b.id },
    { tool: '核对发运单明细', result: b.shipments.length + ' 张单据' },
  ]
  a.links = [
    pageLink('查看批次链路', 'trace', { batch: b.id }),
    pageLink('正查首批原奶', 'trace', { tab: 'list', direction: 'raw', find: b.raw[0] }),
  ]
  a.facts = [
    { source: '投料记录 · ' + b.recipe, value: b.raw.join('、') },
    ...b.shipments.map((x) => ({ source: x.id, value: x.client + ' · ' + x.cases + ' 箱' })),
  ]
  return a
}
function alerts(intent: Intent) {
  const a = fresh(),
    b = batchById(LIVE)!,
    s = api.getSnapshot(),
    sample = api.batchSeries(LIVE, 'pH').find((p) => p.t === 200)!,
    diff = sample.actual! - sample.high
  a.title = intent === 'alerts.dispatch' ? '设备核查建议' : '发酵终点偏差解释'
  a.summary =
    '11:20 实测 pH ' +
    sample.actual!.toFixed(2) +
    '，高于同阶段参考上界 ' +
    diff.toFixed(2) +
    '。' +
    MODEL +
    ' 预计 ' +
    timeOf(b.estimated) +
    ' 到达目标酸度，比 ' +
    timeOf(b.planned) +
    ' 的计划晚 ' +
    (b.estimated - b.planned) +
    ' 分钟。'
  a.steps = [
    { tool: '读取当前批次测点', result: 'pH 与历史参考带' },
    { tool: '核对模型与工单状态', result: MODEL + ' · ' + s.stage },
  ]
  a.facts = [
    {
      source: '已观测 · F-02 / PH01',
      value: '参考范围 ' + sample.low.toFixed(2) + '–' + sample.high.toFixed(2) + ' pH，数据截点 11:20。',
    },
    { source: '模型预测 · ' + b.id, value: '对照同配方 RY-03 的历史轨迹。偏差是终点预测结果。' },
    {
      source: '人工核查 · ' + (s.orderId || '待派单'),
      value: s.review || s.finding || '建议用独立温度记录和过程取样交叉核对。温度测点偏差仍是待验证假设。',
    },
  ]
  if (['待确认', '待派单'].includes(s.stage))
    a.actions = [
      {
        kind: 'dispatch',
        label: '准备核查工单',
        detail: '确认本条工艺预警，并向设备岗位派发“核查 F-02 温度测点”工单。',
      },
    ]
  a.links = s.orderId
    ? [
        pageLink('查看关联工单', 'assets', { tab: 'orders', id: 'F-02' }),
        pageLink('查看工艺时间线', 'alerts'),
      ]
    : [
        pageLink('查看过程曲线', 'alerts'),
        pageLink('查看 F-02 档案', 'assets', { tab: 'detail', id: 'F-02' }),
      ]
  return a
}
function assets(ctx: Context, text: string, intent: Intent, prior?: Turn) {
  const a = fresh(),
    s = api.getSnapshot(),
    specified = text.toUpperCase().match(/(?:HX|F|T|PK|CIP)-\d{2}/)?.[0]
  const m = machines.find(
    (x) =>
      x.id ===
      (specified ||
        prior?.answer.links.find((l) => l.page === 'assets' && l.params?.tab === 'detail')?.params?.id ||
        ctx.query.id ||
        'F-02'),
  )
  if (!m) {
    a.title = '设备编码未匹配'
    a.summary = '请输入台账中的设备编码，例如 F-02 或 HX-01。'
    return a
  }
  a.title = m.name + ' · ' + (intent === 'assets.work' ? '当前工单' : '运行核对')
  a.steps = [
    { tool: '查询设备台账与运行指标', result: m.id + ' · ' + m.zone },
    {
      tool: '核对维护与工单记录',
      result:
        m.id === 'F-02' ? s.orderId || '暂无本次核查单' : m.id === 'HX-01' ? '1 张历史维护单' : '无维护事件',
    },
  ]
  if (m.id === 'F-02') {
    const temp = api.batchSeries(LIVE, '温度').find((r) => r.t === 200)!
    a.summary =
      'F-02 正参与 ' +
      LIVE +
      ' 的生产，11:20 温度实测 ' +
      temp.actual!.toFixed(2) +
      ' °C。' +
      (s.orderId
        ? '当前核查单 ' + s.orderId + '，状态为' + s.stage + '。'
        : '设备台账已有例行检查记录。可从工艺预警准备本次温度测点核查单。')
    a.facts = [
      {
        source: '温度测点 · 11:20',
        value: '历史参考 ' + temp.low.toFixed(2) + '–' + temp.high.toFixed(2) + ' °C。',
      },
      {
        source: '维护台账 · F-02',
        value:
          '11 月 18 日进行温控组件例行检查。' +
          (s.mapped ? '11 月 22 日的别名记录已归入。' : '别名 F02 的历史单据等待对齐。'),
      },
      { source: '人工检查结果', value: s.finding || '等待设备员录入现场复测结果。' },
    ]
    if (s.stage === '待接单')
      a.actions = [
        {
          kind: 'accept',
          label: '准备接单',
          detail: '由设备岗位接收现有核查工单 ' + s.orderId + '。现场检查结果由设备员填写。',
        },
      ]
  } else if (m.id === 'HX-01') {
    const series = equipmentSeries(m.id),
      latest = series.values.at(-1)!,
      baseline = series.reference.at(-1)!
    a.summary =
      '换热效率从 ' +
      series.values[0] +
      '% 降至 ' +
      latest +
      '%，同工况基线为 ' +
      baseline +
      '%。趋势提示需复核换热效果，具体原因待现场检查。'
    a.facts = [
      {
        source: '运行序列 · HX-01',
        value: '08:00–11:20，最近测点低于同工况基线 ' + (baseline - latest).toFixed(2) + ' 个百分点。',
      },
      { source: 'WO-20261119-01', value: '11 月 19 日换热板清洗与复测，工单已归档。' },
    ]
  } else {
    a.summary = m.name + ' 当前' + m.status + '，位于' + m.zone + '。'
    a.facts = [{ source: '设备档案 · ' + m.id, value: m.metric + '参考读数 ' + m.base + ' ' + m.unit + '。' }]
  }
  a.links = [
    pageLink('打开设备档案', 'assets', { id: m.id, tab: 'detail' }),
    m.id === 'F-02' && !s.orderId
      ? pageLink('到工艺预警核查', 'alerts')
      : pageLink('查看工单台账', 'assets', { tab: 'orders', id: m.id }),
  ]
  return a
}
function governance(text: string, intent: Intent) {
  const a = fresh(),
    s = api.getSnapshot()
  if (intent === 'data.interface') {
    const aliases = [
        /奶源|收运|原奶|RAW/i,
        /生产执行|工单计划|MES/i,
        /工艺|历史库|测点|工艺采集|SCADA/i,
        /质检|实验室|LIMS/i,
        /设备维护|维修|EAM/i,
        /仓储|发运|WMS/i,
        /销售|客户|CRM/i,
      ],
      idx = aliases.findIndex((re) => re.test(text))
    const list = idx < 0 ? sourceDefs : [sourceDefs[idx]]
    a.title = '接口与字段核对'
    a.summary =
      idx < 0
        ? '本地适配层模拟了七类数据源。下方可逐项核对企业需要提供的字段。'
        : list[0].name + ' 通过' + list[0].mode + '拟接入，按“' + list[0].freq + '”更新。'
    a.steps = [{ tool: '查询接口字典', result: list.length + ' 个来源' }]
    a.facts = list.map((d) => ({
      source: d.id + ' · ' + d.name,
      value: '关联键为' + d.key + '。字段包括' + d.fields + '。',
    }))
    a.links = [pageLink('查看接口清单', 'data', { tab: 'interfaces' })]
    return a
  }
  const c = mappedCount(s)
  a.title = '设备编码完整率核对'
  a.summary =
    c.ok +
    ' / ' +
    c.total +
    ' 条记录已关联，完整率 ' +
    ((c.ok / c.total) * 100).toFixed(1) +
    '%。' +
    (s.mapped ? '历史记录 EAM-1122 已归入 F-02。' : '历史单据 EAM-1122 使用别名 F02，还未关联标准设备 F-02。')
  a.steps = [
    { tool: '统计数据质量', result: c.total + ' 条记录' },
    { tool: '匹配标准设备台账', result: 'F02 → F-02' },
  ]
  a.facts = [
    { source: 'EAM-1122 · 2026-11-22', value: '原始编码 F02，记录类型为历史测点校验。' },
    {
      source: '设备主数据 · F-02',
      value: '二号发酵罐，发酵车间。' + (s.mapped ? '历史记录可在设备档案查看。' : '拟关联的标准设备。'),
    },
  ]
  if (!s.mapped)
    a.actions = [
      {
        kind: 'map',
        label: '准备修复映射',
        detail: '把 EAM-1122 的 F02 关联到 F-02，更新完整率并写入设备历史。',
      },
    ]
  a.links = [
    pageLink('打开编码映射', 'data', { tab: 'quality' }),
    pageLink('查看设备档案', 'assets', { tab: 'detail', id: 'F-02' }),
  ]
  return a
}
function demand(ctx: Context, text: string, prior: Turn | undefined, intent: Intent) {
  const a = fresh(),
    q = ctx.query
  const last = prior?.answer.links.find((l) => l.page === 'demand')?.params || {}
  const tag = ['偏酸', '偏甜', '顺滑', '甜度适中'].find((x) => text.includes(x)) || q.tag || last.tag || ''
  const product = ['原味酸奶', '轻甜酸奶'].find((x) => text.includes(x)) || q.product || last.product || ''
  const channel =
    ['商超', '订奶到户', '校园'].find((x) => text.includes(x)) || q.channel || last.channel || ''
  const from = q.from || '2026-11-25',
    to = q.to || '2026-11-30'
  const base = feedback.filter(
      (f) =>
        (!channel || f.channel === channel) &&
        (!product || f.product === product) &&
        f.date >= from &&
        f.date <= to,
    ),
    set = base.filter((f) => !tag || f.tag === tag)
  const by = set.reduce<Record<string, number>>(
    (o, f) => ({ ...o, [f.channel]: (o[f.channel] || 0) + 1 }),
    {},
  )
  a.title = intent === 'demand.trial' ? '配方打样建议' : '口感反馈与渠道分布'
  a.summary =
    '在 ' +
    from.slice(5) +
    ' 至 ' +
    to.slice(5) +
    ' 的 ' +
    base.length +
    ' 条反馈中，' +
    (tag ? '“' + tag + '”' : '所选条件') +
    '匹配 ' +
    set.length +
    ' 条。' +
    Object.entries(by)
      .map(([k, n]) => k + ' ' + n + ' 条')
      .join('，') +
    '。'
  a.steps = [
    { tool: '筛选匿名反馈', result: set.length + ' 条样本' },
    { tool: '按产品和渠道汇总', result: Object.keys(by).length + ' 个渠道' },
  ]
  a.facts = set.slice(0, 4).map((f) => ({
    source: f.id + ' · ' + f.channel,
    value: '“' + f.body + '”',
    link: pageLink('查看关联批次', 'trace', { batch: f.batch }),
  }))
  a.links = [
    pageLink('打开筛选后的反馈', 'demand', { from, to, product, channel, tag }),
    pageLink('查看打样任务', 'research', { tab: 'tasks' }),
  ]
  if (set.length && new Set(set.map((f) => f.product)).size === 1 && tag) {
    const title = set[0].product + '口感优化'
    const ids = set.map((f) => f.id)
    a.actions = [
      {
        kind: 'trial',
        label: '准备配方打样任务',
        ids,
        detail:
          '将 ' + ids.join('、') + ' 关联到“' + title + '”。比较现用配方与候选配方 RY-04A，记录感官评价。',
      },
    ]
  } else
    a.hint = set.length
      ? '指定一个口感标签及产品，可以生成一项有样本依据的打样任务。'
      : '可扩大日期区间或切换产品继续分析。'
  return a
}
export function answer(ctx: Context, text: string, prior: Turn | undefined, intent: Intent | null): Answer {
  if (!intent || !(profiles[ctx.module].intents as readonly string[]).includes(intent))
    return {
      ...fresh(),
      title: '可从当前业务记录继续查询',
      summary: profiles[ctx.module].desc + '。试试“' + profiles[ctx.module].prompts[0] + '”。',
    }
  if (ctx.module === 'trace') return trace(ctx, text, prior, intent)
  if (ctx.module === 'alerts') return alerts(intent)
  if (ctx.module === 'assets') return assets(ctx, text, intent, prior)
  if (ctx.module === 'data') return governance(text, intent)
  if (ctx.module === 'research') return researchAnswer(ctx, text, prior, intent)
  return demand(ctx, text, prior, intent)
}
export function execute(action: Action): string {
  const s = api.getSnapshot()
  if (action.kind === 'dispatch') {
    if (s.orderId) return '已有关联工单 ' + s.orderId + '，当前状态为' + s.stage + '。'
    if (s.stage === '待确认') api.confirm()
    api.createOrder()
    return '已派发 ' + api.getSnapshot().orderId + '，设备岗位可在工单台账接单。'
  }
  if (action.kind === 'accept') {
    if (s.stage !== '待接单') return '工单当前状态为' + s.stage + '，请查看最新记录。'
    api.accept()
    return '设备员已接单。请在设备运维录入实际检查结果。'
  }
  if (action.kind === 'map') {
    if (s.mapped) return 'EAM-1122 已经关联到 F-02。'
    api.mapAlias()
    return '已修复 EAM-1122 的设备映射，设备编码完整率为 100.0%。'
  }
  if (action.kind === 'experiment') {
    const ids = action.ids ?? []
    const previous = findExperimentFor(ids)
    const record = api.saveExperiment(ids)
    if (!record) return '当前批次无法组成有效的留出样本，请重新运行验证。'
    return previous
      ? '相同模型和批次已保存为 ' + record.id + '。'
      : '已保存实验 ' + record.id + '，包含 ' + record.ids.length + ' 个留出批次及两组误差。'
  }
  const rows = feedback.filter((f) => action.ids?.includes(f.id)),
    ids = rows.map((f) => f.id)
  if (!rows.length || new Set(rows.map((f) => f.product)).size !== 1)
    return '样本范围发生变化，请重新选择同一产品的反馈。'
  const existing = s.tasks.find(
    (t) => t.candidate === 'RY-04A' && [...t.ids].sort().join() === [...ids].sort().join(),
  )
  if (existing) return '相同样本已有打样任务 ' + existing.id + '，可到科研工作台查看。'
  const product = rows[0].product,
    tag = rows[0].tag
  const t = api.newTask({
    ids,
    title: product + '口感优化',
    recipe: product === '原味酸奶' ? 'RY-03' : 'RY-02',
    candidate: 'RY-04A',
    target: '验证候选配方对“' + tag + '”反馈的改善。',
    measure: '酸感、甜度、顺滑度和整体接受度',
  })
  return '已创建 ' + t.id + '，关联 ' + ids.length + ' 条模拟反馈。任务已同步至科研工作台。'
}
