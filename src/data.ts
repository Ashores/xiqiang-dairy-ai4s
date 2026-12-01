export const LIVE = 'YG-20261201-02'
export const SHIPPED = 'YG-20261125-01'
export const PRIMARY_RAW = 'RM-20261124-A'
export const MODEL = 'FERM-PH 2.1'
export const CLOCK = '2026-12-01 11:20'
export const roles = ['运营主管', '品控专员', '工艺工程师', '设备工程师', '科研人员', '数据管理员'] as const
export type Role = (typeof roles)[number]
export type Page =
  | 'home'
  | 'trace'
  | 'alerts'
  | 'assets'
  | 'data'
  | 'demand'
  | 'research'
  | 'mechanisms'
  | 'acceptance'
  | 'consumer'
export type Stage = '待确认' | '待派单' | '待接单' | '核查中' | '待复核' | '已关闭'
export type Sample = { t: number; actual: number | null; forecast: number | null; low: number; high: number }
export type Batch = {
  id: string
  date: string
  product: string
  recipe: string
  device: string
  live: boolean
  raw: string[]
  cases: number
  planned: number
  estimated: number
  actual: number | null
  split: '校准' | '留出' | '在产'
  shipments: { id: string; client: string; cases: number }[]
}
export const timeOf = (m: number) =>
  String(8 + Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0')
const offsets = [-6, 12, -13, 4, 17, -9, 6, 22, -8, 14, -4, 19, -10, 8, 16, -7, 11, 3]
const errors = [2, -4, 3, -1, 5, 3, -2, -4, 2, 1, -3, 4, -2, 3, -4, 1, -2, 2]
const history: Batch[] = offsets.map((off, i) => {
  const day = 13 + i,
    iso = '2026-11-' + day,
    key = '202611' + day
  const id = 'YG-' + key + '-01',
    product = i % 6 === 1 ? '轻甜酸奶' : '原味酸奶'
  const cases = day === 25 ? 1000 : 640 + (i % 6) * 60
  const raw =
    day === 25
      ? [PRIMARY_RAW, 'RM-20261124-B']
      : day === 26
        ? [PRIMARY_RAW, 'RM-20261125-B']
        : ['RM-' + key + (day === 24 ? '-C' : '-A')]
  return {
    id,
    date: iso,
    product,
    recipe: product === '原味酸奶' ? 'RY-03' : 'RY-02',
    device: 'F-02',
    live: false,
    raw,
    cases,
    planned: 240,
    estimated: 240 + off + errors[i],
    actual: 240 + off,
    split: i >= 9 ? '留出' : '校准',
    shipments: [
      { id: 'DN-' + key + '-A', client: '淮北城区配送中心', cases: Math.round(cases * 0.6) },
      { id: 'DN-' + key + '-B', client: '皖北区域配送中心', cases: cases - Math.round(cases * 0.6) },
    ],
  }
})
export const batches: Batch[] = [
  {
    id: LIVE,
    date: '2026-12-01',
    product: '原味酸奶',
    recipe: 'RY-03',
    device: 'F-02',
    live: true,
    raw: ['RM-20261201-A'],
    cases: 0,
    planned: 240,
    estimated: 258,
    actual: null,
    split: '在产',
    shipments: [],
  },
  ...history.slice().reverse(),
]
export const machines = [
  {
    id: 'F-02',
    name: '二号发酵罐',
    type: '发酵设备',
    zone: '发酵车间',
    status: '生产中',
    metric: '罐体温度',
    unit: '°C',
    base: 42.1,
  },
  {
    id: 'HX-01',
    name: '一号板式换热器',
    type: '换热设备',
    zone: '热处理间',
    status: '监测中',
    metric: '换热效率',
    unit: '%',
    base: 86.2,
  },
  {
    id: 'T-01',
    name: '一号储奶罐',
    type: '储奶设备',
    zone: '原奶接收区',
    status: '运行中',
    metric: '储存温度',
    unit: '°C',
    base: 3.6,
  },
  {
    id: 'F-03',
    name: '三号发酵罐',
    type: '发酵设备',
    zone: '发酵车间',
    status: '待机',
    metric: '罐体温度',
    unit: '°C',
    base: 21.2,
  },
  {
    id: 'PK-01',
    name: '一号灌装机',
    type: '灌装设备',
    zone: '灌装车间',
    status: '待机',
    metric: '设备温度',
    unit: '°C',
    base: 23.5,
  },
  {
    id: 'CIP-01',
    name: '一号清洗站',
    type: '清洗设备',
    zone: '辅助设备间',
    status: '运行中',
    metric: '回流温度',
    unit: '°C',
    base: 61.4,
  },
]
export function equipmentSeries(id: string) {
  const m = machines.find((row) => row.id === id) ?? machines[0]
  const labels = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:20']
  const liveTemperature = m.id === 'F-02' ? batchSeries(LIVE, '温度') : null
  const values = labels.map((_, i) =>
    liveTemperature
      ? liveTemperature.find((sample) => sample.t === [0, 30, 60, 90, 120, 150, 180, 200][i])!.actual!
      : +(m.id === 'HX-01' ? 91.5 - i * 0.74 : m.base + Math.sin(i * 1.4) * 0.22).toFixed(2),
  )
  const reference = labels.map(() => (m.id === 'HX-01' ? 91.3 : m.base))
  return { labels, values, reference }
}
export const sourceDefs = [
  {
    id: 'RAW',
    name: '奶源与收运',
    type: '奶源台账',
    key: '原奶批号',
    fields: '奶站、原奶批号、收奶时间、运输罐号、交接量、来料检验号',
    mode: 'API / CSV',
    freq: '按收奶批次',
    time: '08:10',
    example: 'RM-20261124-A · 北区奶站 · 4,200 L',
  },
  {
    id: 'MES',
    name: '生产执行',
    type: '生产台账',
    key: '工单号、生产批号',
    fields: '生产工单、生产批、原奶批、并拆批关系、配方版本、工序时间、灌装量',
    mode: '业务事件接口',
    freq: '按工序事件',
    time: '11:18',
    example: 'YG-20261201-02 · RY-03 · F-02',
  },
  {
    id: 'SCADA',
    name: '工艺采集',
    type: '历史数据库',
    key: '设备号、测点、时间',
    fields: '设备编码、测点、采样时间、实测值、单位、质量标记',
    mode: '只读时间序列适配器',
    freq: '每 5 分钟',
    time: '11:20',
    example: 'F-02 · PH01 · 11:20 · pH',
  },
  {
    id: 'LIMS',
    name: '实验室质检',
    type: '质检台账',
    key: '样品号、批号',
    fields: '样品号、批号、项目、方法、实测值、报告时间、报告号、放行状态',
    mode: '报告接口 / CSV',
    freq: '按报告修订',
    time: '10:45',
    example: 'QC-20261125 · YG-20261125-01 · 合格',
  },
  {
    id: 'EAM',
    name: '设备与维修',
    type: '维修台账',
    key: '工单号、设备编码',
    fields: '设备号、保养项目、清洗记录、故障现象、执行人、检查结果、复核意见',
    mode: '工单事件接口',
    freq: '按状态变化',
    time: '10:58',
    example: 'WO-20261119-01 · HX-01 · 换热板清洗',
  },
  {
    id: 'WMS',
    name: '仓储与发运',
    type: '发运系统',
    key: '成品批、出库单',
    fields: '成品批号、出入库单、时间、箱数、渠道、匿名客户、冷链记录',
    mode: 'API / CSV',
    freq: '按出入库事件',
    time: '09:32',
    example: 'DN-20261125-A · 淮北城区配送中心 · 600 箱',
  },
  {
    id: 'CRM',
    name: '销售与研发',
    type: '反馈及试验记录',
    key: '产品、配方、试验编号',
    fields: '产品、渠道、日期、销量、匿名反馈、配方版本、试验号、感官评价',
    mode: '日汇总 / 试验接口',
    freq: '每日或按试验',
    time: '09:00',
    example: 'FB-007 · 商超 · 原味酸奶 · 偏酸',
  },
]
export const feedback = [
  ['11-25', '原味酸奶', '商超', '偏酸', '入口的酸感比平时强，希望柔和一些。'],
  ['11-25', '原味酸奶', '订奶到户', '顺滑', '质地细腻，早餐搭配正好。'],
  ['11-26', '轻甜酸奶', '商超', '甜度适中', '甜度保持现在这样就好。'],
  ['11-26', '原味酸奶', '校园', '偏酸', '酸味收尾有些明显。'],
  ['11-27', '原味酸奶', '商超', '顺滑', '杯底质地也均匀。'],
  ['11-27', '轻甜酸奶', '订奶到户', '偏甜', '更喜欢低甜度的版本。'],
  ['11-28', '原味酸奶', '商超', '偏酸', '回味偏酸，期待口感更温和。'],
  ['11-28', '原味酸奶', '校园', '顺滑', '口感顺滑，稠度合适。'],
  ['11-29', '轻甜酸奶', '校园', '甜度适中', '甜味和酸味平衡。'],
  ['11-29', '原味酸奶', '订奶到户', '偏酸', '习惯淡一点的酸感。'],
  ['11-30', '原味酸奶', '商超', '顺滑', '味道浓，口感细腻。'],
  ['11-30', '轻甜酸奶', '订奶到户', '偏甜', '希望增加清淡口味。'],
].map(([date, product, channel, tag, body], i) => ({
  id: 'FB-' + String(i + 1).padStart(3, '0'),
  date: '2026-' + date,
  product,
  channel,
  tag,
  body,
  batch: product === '原味酸奶' ? SHIPPED : 'YG-20261120-01',
}))
export const sales = Array.from({ length: 12 }, (_, i) => ({
  date: feedback[i].date,
  product: feedback[i].product,
  channel: feedback[i].channel,
  cases: 50 + ((i * 27) % 90),
}))
export function batchById(id?: string | null) {
  return batches.find((b) => b.id === id)
}
export function searchTrace(raw: string) {
  const q = raw.trim().toUpperCase()
  return batches.filter((b) => b.id.includes(q) || b.raw.some((r) => r.includes(q)))
}
export function batchSeries(id: string, metric: 'pH' | '温度'): Sample[] {
  const b = batchById(id)!,
    end = b.live ? 200 : (b.actual ?? 240),
    last = Math.max(270, end)
  const curve = (t: number, term: number) => {
    const x = Math.min(t / term, 1.09)
    return 6.56 - 1.96 * (x * x * (3 - 2 * x) * 0.68 + x * 0.32)
  }
  const times = [
    ...new Set([...Array.from({ length: Math.floor(last / 5) + 1 }, (_, i) => i * 5), b.estimated, end, 240]),
  ].sort((a, c) => a - c)
  return times.map((t) => {
    const ph = metric === 'pH',
      center = ph ? curve(t, 240) : 42.05 + Math.sin(t / 34) * 0.09
    const actual = ph
      ? curve(t, b.live ? 267 : end) + (t === end && !b.live ? 0 : Math.sin(t / 17) * 0.007)
      : 42.07 + Math.sin(t / 26) * 0.18 + (b.live && t > 150 ? 0.13 : 0)
    const at200 = curve(200, 267) + Math.sin(200 / 17) * 0.007
    const pred = ph ? at200 + (4.6 - at200) * ((t - 200) / 58) : 42.16 + Math.sin(t / 26) * 0.08
    return {
      t,
      actual: t <= end ? +actual.toFixed(3) : null,
      forecast: b.live && t >= 200 && t <= 258 ? +(t === 200 ? actual : pred).toFixed(3) : null,
      low: +(center - (ph ? 0.045 : 0.12)).toFixed(3),
      high: +(center + (ph ? 0.045 : 0.12)).toFixed(3),
    }
  })
}
export type EventLog = { at: string; by: string; text: string }
export type RecipeTask = {
  id: string
  ids: string[]
  title: string
  recipe: string
  evaluation?: string
  candidate: string
  target: string
  measure: string
  date: string
}
export type Experiment = {
  id: string
  ids: string[]
  model: string
  planMAE: number
  modelMAE: number
  at: string
}
export type State = {
  v: 1
  role: Role
  stage: Stage
  orderId: string | null
  finding: string
  review: string
  logs: EventLog[]
  mapped: boolean
  tasks: RecipeTask[]
  experiments: Experiment[]
  subs: Record<string, string>
}
const seed = (): State => ({
  v: 1,
  role: '运营主管',
  stage: '待确认',
  orderId: null,
  finding: '',
  review: '',
  logs: [{ at: '11:20:00', by: MODEL, text: '发酵终点预测延后 18 分钟，触发趋势预警。' }],
  mapped: false,
  tasks: [],
  experiments: [],
  subs: {},
})
const KEY = 'xiqiang.ai4s.demo.v1'
function read(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (s?.v === 1 && Array.isArray(s.logs)) return { ...seed(), ...s }
  } catch {}
  return seed()
}
let snapshot = read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    snapshot = read()
    emit()
  }
})
function write(s: State) {
  snapshot = s
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {}
  emit()
}
const stamp = (s: State) => '11:20:' + String(Math.min(59, s.logs.length + 4)).padStart(2, '0')
function step(allowed: Stage[], to: Stage, text: string, by: string, extra: Partial<State> = {}) {
  const s = snapshot
  if (!allowed.includes(s.stage)) return
  write({ ...s, ...extra, stage: to, logs: [...s.logs, { at: stamp(s), by, text }] })
}
export const holdouts = batches.filter((b) => b.split === '留出' && b.recipe === 'RY-03')
export function selectedHoldoutIds(samples?: string | null) {
  const chosen = samples == null ? null : new Set(samples.split(','))
  return holdouts.filter((b) => !chosen || chosen.has(b.id)).map((b) => b.id)
}
export const benchTrial = {
  id: 'ST-01',
  title: '温度轨迹与终点酸度',
  date: '2026-11-12',
  purpose: '检验同版配方在不同温度轨迹下的终点差异。',
  control: 241,
  comparison: 252,
  note: '这组模拟小试支持继续研究温度轨迹，现场批次仍需独立验证。',
} as const
export function findExperimentFor(ids: string[], experiments = snapshot.experiments) {
  const chosen = new Set(ids)
  return experiments.find(
    (e) => e.model === MODEL && e.ids.length === chosen.size && e.ids.every((id) => chosen.has(id)),
  )
}
export function validate(ids: string[]) {
  const rows = holdouts.filter((b) => ids.includes(b.id))
  const mae = (which: 'planned' | 'estimated') =>
    rows.length ? rows.reduce((sum, b) => sum + Math.abs(b[which] - b.actual!), 0) / rows.length : 0
  return { rows, planMAE: mae('planned'), modelMAE: mae('estimated') }
}
const slugId = (prefix: string) =>
  prefix + '-' + (globalThis.crypto?.randomUUID?.().slice(0, 8) ?? String(Date.now()).slice(-8)).toUpperCase()
export const api = {
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },
  getSnapshot: () => snapshot,
  batches,
  searchTrace,
  batchSeries,
  validate,
  setRole(role: Role) {
    write({ ...snapshot, role })
  },
  confirm() {
    step(['待确认'], '待派单', '工艺员已确认趋势偏差。', '工艺工程师')
  },
  createOrder() {
    step(['待派单'], '待接单', '已派发 F-02 温度测点核查工单。', '工艺工程师', { orderId: 'WO-20261201-01' })
  },
  accept() {
    step(['待接单'], '核查中', '设备人员已接单，开始核查测点。', '设备工程师')
  },
  inspect(finding: string) {
    if (finding.trim())
      step(['核查中'], '待复核', '已提交检查结果：' + finding.trim(), '设备工程师', {
        finding: finding.trim(),
      })
  },
  review(review: string) {
    if (review.trim())
      step(['待复核'], '已关闭', '工艺复核完成：' + review.trim(), '工艺工程师', { review: review.trim() })
  },
  mapAlias() {
    if (!snapshot.mapped) write({ ...snapshot, mapped: true })
  },
  newTask(t: Omit<RecipeTask, 'id' | 'date'>) {
    const task = { ...t, id: slugId('RD'), date: '2026-12-01' }
    write({ ...snapshot, tasks: [task, ...snapshot.tasks] })
    return task
  },
  evaluateTask(id: string, value: string) {
    if (!value.trim()) return
    write({
      ...snapshot,
      tasks: snapshot.tasks.map((t) => (t.id === id ? { ...t, evaluation: value.trim() } : t)),
    })
  },
  saveExperiment(ids: string[]) {
    const r = validate(ids)
    if (!r.rows.length || r.rows.length !== new Set(ids).size) return
    const existing = findExperimentFor(ids)
    if (existing) return existing
    const ex = {
      id: slugId('EXP'),
      ids: r.rows.map((b) => b.id),
      model: MODEL,
      planMAE: r.planMAE,
      modelMAE: r.modelMAE,
      at: CLOCK,
    }
    write({ ...snapshot, experiments: [ex, ...snapshot.experiments] })
    return ex
  },
  subscribeModel(site: string, model: string) {
    write({ ...snapshot, subs: { ...snapshot.subs, [site]: model } })
  },
  reset() {
    window.dispatchEvent(new Event('xiqiang:reset'))
    write(seed())
  },
}
export function sourceCounts(s: State) {
  return [
    new Set(batches.flatMap((b) => b.raw)).size,
    batches.length,
    batches.reduce((sum, b) => sum + batchSeries(b.id, 'pH').filter((x) => x.actual !== null).length * 2, 0),
    batches.filter((b) => !b.live).length,
    3 + (s.orderId ? 1 : 0),
    batches.flatMap((b) => b.shipments).length,
    feedback.length + sales.length + s.tasks.length + s.experiments.length,
  ]
}
export const mappedCount = (s: State) => ({
  total: batches.length + 1,
  ok: batches.length + (s.mapped ? 1 : 0),
})
export function download(name: string, content: string, mime = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['\ufeff', content], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
