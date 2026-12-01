import { batches } from './data'
import type { SourceId } from './acceptanceCatalog'
import type { ConsumerLog } from './consumerData'
import type { getQuarterlyReports } from './quarterly'

export type Metric = {
  id: string
  group: string
  title: string
  target: string
  owner: string
  sources: SourceId[]
  method: string
  expect: string
}
const m = (
  id: string,
  group: string,
  title: string,
  target: string,
  owner: string,
  sources: SourceId[],
  method: string,
  expect: string,
): Metric => ({ id, group, title, target, owner, sources, method, expect })
export const metrics = [
  m(
    'control',
    '质量管控',
    '关键控制点 AI 监控覆盖率',
    '100%',
    '品控与自动化',
    ['MES', 'SCADA'],
    '启用 AI 监控且通过测点有效性检查的控制点数 ÷ 应监控控制点总数。',
    '有效测点、AI 启用记录及控制点总表',
  ),
  m(
    'alert',
    '质量管控',
    '异常预警准确率',
    '≥95%',
    '工艺工程师',
    ['SCADA', 'EAM', 'LIMS'],
    '按演示口径版本，以独立复核结果为真值，未复核记录单列。',
    '正常与异常复核样本及其工艺记录',
  ),
  m(
    'pass',
    '质量管控',
    '产品合格率稳定性',
    '稳定在 99.95% 以上',
    '质量检验中心',
    ['LIMS', 'MES'],
    '已检合格批数 ÷ 已完成终检批数；逐期复核长期稳定性。',
    '连续期间完整终检、放行与不合格记录',
  ),
  m(
    'raw',
    '质量管控',
    '原料奶质量标准比较',
    '持续优于国家与欧盟标准',
    '原奶质量负责人',
    ['RAW', 'LIMS'],
    '按检测项目、计量单位、限值方向分别比较实测与适用标准，跨报告期核验。',
    '双方适用标准版本与条款、同期原奶报告、抽样覆盖',
  ),
  m(
    'energy',
    '降本增效',
    '综合能耗降幅',
    '≥15%',
    '能源管理员',
    ['SCADA', 'MES'],
    '同产量、同工况和同折标口径下，(基线综合能耗 − 评价期综合能耗) ÷ 基线综合能耗。',
    '分项折标台账、同期产量和可比工况',
  ),
  m(
    'loss',
    '降本增效',
    '奶源损耗降幅',
    '≥3%',
    '奶源采购与生产',
    ['RAW', 'MES'],
    '相对降幅 = (基线损耗率 − 评价期损耗率) ÷ 基线损耗率；损耗率 = 损耗量 ÷ 交接量。',
    '统一质量单位的交接、投料、结余和损耗记录',
  ),
  m(
    'labor',
    '降本增效',
    '人工记录与统计工作量降幅',
    '≥80%',
    '生产管理岗',
    ['MES'],
    '同类、同量记录的人工工时降幅 = (基线人时 − 评价期人时) ÷ 基线人时。',
    '基线和评价期同范围工时日志',
  ),
  m(
    'report',
    '降本增效',
    '管理报表生成效率提升',
    '≥80%',
    '运营分析岗',
    ['MES'],
    '分别计算两期效率（完成报表份数 ÷ 总人时），再以基线效率为分母计算提升率。',
    '同类型管理报表份数、编制人时及流程版本',
  ),
  m(
    'coverage',
    '消费服务',
    '公众号溯源覆盖率',
    '100%',
    '追溯运营岗',
    ['WMS', 'CRM'],
    '微信公众号已验证有效溯源入口的上架产品数 ÷ 应覆盖上架产品数，同一产品去重。',
    '公众号上线/入口映射及同期上架产品清单',
  ),
  m(
    'timely',
    '消费服务',
    'AI 健康顾问响应及时率',
    '≥99%',
    '消费服务岗',
    ['CRM'],
    '在演示时限 3,000 ms 内返回的回答数 ÷ 有效回答数。',
    '问答时间戳、响应时限版本与匿名日志',
  ),
  m(
    'satisfaction',
    '消费服务',
    '用户满意度',
    '≥90%',
    '消费服务岗',
    ['CRM'],
    '满意评价数 ÷ 有效评价数，未评分问答不进入分母。',
    '关联问答的匿名评价与去重规则',
  ),
  m(
    'allergy',
    '消费服务',
    '过敏风险提示准确率',
    '≥95%',
    '标签复核员',
    ['CRM', 'LIMS'],
    '与标签证据一致的提示数 ÷ 已人工核验的过敏提示数。',
    '配料与过敏原声明、问答原文、独立核验真值',
  ),
  m(
    'quarter',
    '产品创新',
    '季度 AI4S 产品创新科学报告',
    '每季度 ≥1 期',
    '研发运营',
    ['CRM'],
    '按季度统计完成生成并登记的不同报告期次；同季度的筛选或修订仅计一期。',
    '季度报告、生成记录及现场交付凭据',
  ),
  m(
    'iteration',
    '产品创新',
    '新品迭代周期缩短',
    '≥20%',
    '新品研发负责人',
    ['CRM', 'MES'],
    '按同类新品比较从立项至上市的平均天数，以基线平均天数计算缩短率。',
    '可比新品的立项、打样和上市日期',
  ),
  m(
    'team',
    '产业带动',
    '引进 AI4S 相关技术团队',
    '1–2 个',
    '产学研协调人',
    ['CRM'],
    '以引进协议和到岗凭据去重统计独立团队。',
    '已签协议、到岗记录和唯一团队编号',
  ),
  m(
    'chain',
    '产业带动',
    '产业链协同数字化升级',
    '形成可核验的协同案例',
    '项目交付负责人',
    ['RAW', 'MES', 'WMS', 'CRM'],
    '按协同企业和场景登记升级前流程、上线范围、使用记录及双方签认材料。',
    '协同单位签认的应用案例与使用证据',
  ),
  m(
    'output',
    '产业带动',
    '实施后年新增产值',
    '≥2000 万元/年',
    '财务与项目负责人',
    ['MES', 'WMS', 'CRM'],
    '在相同核算范围内比较完整年度产值，扣除非项目因素，保留企业签认的归因说明。',
    '可比年度财务数据、归因口径、产销对账及签认材料',
  ),
]
export const metricGroups = [...new Set(metrics.map((x) => x.group))]
export type EvidenceRow = { id: string; period: string; detail: string }
export type MetricResult = {
  value: string
  state: '模拟测算' | '待补证' | '待复核'
  reason: string
  math: string
  rows: EvidenceRow[]
  base: string
  period: string
}
const row = (id: string, period: string, detail: string): EvidenceRow => ({ id, period, detail })
const nov = '2026-11'
const servicePeriod = '2026-11-01 至 2026-12-01'
export const inServicePeriod = (date: string) => date >= '2026-11-01' && date <= '2026-12-01'
const oct = '2026-10'
const pct = (n: number) => n.toFixed(2) + '%'
const result = (
  value: string,
  math: string,
  rows: EvidenceRow[],
  reason = '',
  base = '单期比例，无需对比基线',
  period = nov,
  state: MetricResult['state'] = '模拟测算',
): MetricResult => ({ value, math, rows, reason, base, period, state })
const missing = (
  why: string,
  rows: EvidenceRow[] = [],
  base = '待企业提供',
  period = nov,
  math = '原始量尚不齐备。',
): MetricResult => result('待补证', math, rows, why, base, period, '待补证')
const ratio = (n: number, d: number, rows: EvidenceRow[], reason = '', period = nov) =>
  d
    ? result(pct((n / d) * 100), n + ' ÷ ' + d + ' × 100%', rows, reason, undefined, period)
    : missing('分母为零。' + reason, rows, '单期比例，无需对比基线', period, n + ' ÷ 0')
const controlPoints = [
  ['CP-01', '收奶温度', true],
  ['CP-02', '热处理温度', true],
  ['CP-03', '发酵 pH', true],
  ['CP-04', '灌装检验', false],
] as const
const alerts = [
  ['HV-01', '异常', '异常'],
  ['HV-02', '异常', '异常'],
  ['HV-03', '异常', '异常'],
  ['HV-04', '正常', '正常'],
  ['HV-05', '正常', '正常'],
  ['HV-06', '异常', '正常'],
  ['HV-07', '正常', '异常'],
  ['HV-08', '异常', '待复核'],
] as const
const energy = [
  { id: 'EN-10', period: oct, kgce: [620, 250, 130], tonnes: 20 },
  { id: 'EN-11', period: nov, kgce: [530, 210, 110], tonnes: 20 },
]
const milk = [
  { id: 'MAT-10', period: oct, received: 10000, used: 9900, closing: 20 },
  { id: 'MAT-11', period: nov, received: 10000, used: 9915, closing: 10 },
]
const reports = [
  { id: 'REP-10', period: oct, number: 8, hours: 16 },
  { id: 'REP-11', period: nov, number: 8, hours: 8 },
]
export function measure(
  id: string,
  logs: ConsumerLog[],
  quarterReports: ReturnType<typeof getQuarterlyReports>,
  alertMode = 'accuracy',
): MetricResult {
  const answers = logs.filter((l) => l.kind === 'answer' && inServicePeriod(l.date))
  switch (id) {
    case 'control':
      return ratio(
        controlPoints.filter((c) => c[2]).length,
        controlPoints.length,
        controlPoints.map(([k, title, valid]) =>
          row(k, nov, title + ' · ' + (valid ? 'AI 监控与测点有效' : '待接入 AI 监控')),
        ),
      )
    case 'alert': {
      const reviewed = alerts.filter((a) => a[2] !== '待复核')
      const tp = reviewed.filter((a) => a[1] === '异常' && a[2] === '异常').length,
        tn = reviewed.filter((a) => a[1] === '正常' && a[2] === '正常').length
      const fp = reviewed.filter((a) => a[1] === '异常' && a[2] === '正常').length,
        fn = reviewed.filter((a) => a[1] === '正常' && a[2] === '异常').length
      const precision = alertMode === 'precision'
      return ratio(
        precision ? tp : tp + tn,
        precision ? tp + fp : reviewed.length,
        alerts.map(([k, p, t]) => row(k, nov, '预测 ' + p + ' / 复核 ' + t)),
        '真阳 ' +
          tp +
          '，真阴 ' +
          tn +
          '，误报 ' +
          fp +
          '，漏报 ' +
          fn +
          '，未复核 ' +
          (alerts.length - reviewed.length) +
          '。' +
          (precision ? '口径 V2 · 已发出预警命中率。' : '口径 V1 · 全体已复核样本准确率。') +
          '企业验收口径待确认。',
      )
    }
    case 'pass': {
      const history = batches.filter((b) => !b.live && b.date.startsWith(nov))
      return ratio(
        history.length,
        history.length,
        history.map((b) => row(b.id, b.date, '模拟放行记录 · 成品检验已复核合格')),
        '仅含本演示历史批次；判定“稳定”仍需完整、连续的多个检验周期。',
      )
    }
    case 'raw':
      return missing(
        '缺少适用标准版本、条款、限值和连续检测周期。待企业质检负责人核实。',
        [row('IQ-20261124-A', '2026-11-24', '模拟来料检验 · 菌落总数 18,000 CFU/mL；限值方向为上限。')],
        '待提供连续历史报告',
      )
    case 'energy': {
      const totals = energy.map((e) => e.kgce.reduce((a, b) => a + b, 0))
      return result(
        pct((100 * (totals[0] - totals[1])) / totals[0]),
        '(' + totals[0] + ' − ' + totals[1] + ') ÷ ' + totals[0] + ' × 100%',
        energy.map((e) =>
          row(
            e.id,
            e.period,
            '电 / 汽 / 冷折标量 ' + e.kgce.join(' / ') + ' kgce，产量 ' + e.tonnes + ' t。',
          ),
        ),
        '同一演示产线、同产量；使用同版折标汇总 EN-V1。',
        oct,
      )
    }
    case 'loss': {
      const losses = milk.map((x) => (x.received - x.used - x.closing) / x.received)
      return result(
        pct(((losses[0] - losses[1]) / losses[0]) * 100),
        '(' + pct(losses[0] * 100) + ' − ' + pct(losses[1] * 100) + ') ÷ ' + pct(losses[0] * 100),
        milk.map((x) =>
          row(
            x.id,
            x.period,
            '交接 ' + x.received + ' kg，实际投料 ' + x.used + ' kg，净结余 ' + x.closing + ' kg。',
          ),
        ),
        '损耗量 = 交接 − 投料 − 净结余。',
        oct,
      )
    }
    case 'labor':
      return missing(
        '缺少基线期同量工单的人工记录工时。',
        [row('LAB-11', nov, '评价期 80 张同类工单，人工记录与统计共 6 人时。')],
        oct + ' · 待补工时',
      )
    case 'report': {
      const a = reports[0],
        b = reports[1],
        base = a.number / a.hours,
        current = b.number / b.hours
      return result(
        pct(((current - base) / base) * 100),
        '(' + current + ' − ' + base + ') ÷ ' + base + ' × 100%',
        reports.map((e) => row(e.id, e.period, e.number + ' 份同类报表，合计 ' + e.hours + ' 人时。')),
        '效率单位为份/人时。相同份数下，总用时减少 ' + pct(((a.hours - b.hours) / a.hours) * 100) + '。',
        oct,
      )
    }
    case 'coverage':
      return missing(
        '公众号应用尚未接入，缺少公众号已验证入口和应覆盖上架产品总表。',
        logs
          .filter((l) => l.kind === 'scan' && inServicePeriod(l.date))
          .map((l) => row(l.id, l.date, '演示扫码 ' + l.batch)),
        '单期比例，无需对比基线',
        servicePeriod,
        '模拟扫码访问次数不能推算公众号覆盖率。',
      )
    case 'timely': {
      const set = answers.filter((a) => typeof a.responseMs === 'number' && a.responseMs >= 0)
      return ratio(
        set.filter((a) => a.responseMs! <= 3000).length,
        set.length,
        set.map((a) => row(a.id, a.date, a.batch + ' · ' + a.responseMs + ' ms')),
        '演示及时阈值为 3,000 ms。',
        servicePeriod,
      )
    }
    case 'satisfaction': {
      const set = answers.filter((a) => typeof a.satisfied === 'boolean')
      return ratio(
        set.filter((a) => a.satisfied).length,
        set.length,
        set.map((a) => row(a.id, a.date, a.satisfied ? '满意' : '不满意')),
        '共 ' + answers.length + ' 条回答，有效评价 ' + set.length + ' 条。',
        servicePeriod,
      )
    }
    case 'allergy': {
      const set = answers.filter((a) => a.allergen),
        verified = set.filter((a) => typeof a.correct === 'boolean')
      return ratio(
        verified.filter((a) => a.correct).length,
        verified.length,
        set.map((a) =>
          row(
            a.id,
            a.date,
            a.batch +
              ' · ' +
              (a.correct === undefined ? '待人工核验' : a.correct ? '核验一致' : '核验不一致'),
          ),
        ),
        '未复核 ' + (set.length - verified.length) + ' 条。请核对回答与原始产品标签。',
        servicePeriod,
      )
    }
    case 'quarter': {
      const items = quarterReports.filter((x) => x.quarter === '2026-Q4')
      return result(
        items.length ? '1 期' : '0 期',
        items.length + ' 条导出记录，按季度去重为 ' + (items.length ? 1 : 0) + ' 期。',
        items.map((i) =>
          row(i.id, i.at, i.quarter + ' · ' + i.samples + ' 条反馈 · ' + i.from + ' 至 ' + i.to),
        ),
        '未结束季度仅统计截至演示截点的本地生成记录。',
        '单季度计数',
        '2026-Q4',
      )
    }
    case 'iteration':
      return missing(
        '现阶段只有打样任务。需基线期与评价期可比新品的立项和上市日期。',
        [],
        '待提供历史产品',
        '待新品上市',
      )
    case 'team':
      return missing('须补充已签认的引进协议与到岗凭据。', [], '项目立项前', '验收期')
    case 'chain':
      return missing('须提供协同企业跨环节上线范围、使用记录与双方签认。', [], '上线前流程', '现场推广期')
    default:
      return missing(
        '尚无企业签认的财务年度产值与项目归因核算材料。',
        [],
        '可比完整会计年度',
        '实施后完整会计年度',
      )
  }
}
