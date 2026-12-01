import { api, CLOCK, feedback } from './data'
import { downloadScientificPdf } from './report/tracePdf'
export type QuarterlyRecord = {
  id: string
  quarter: string
  at: string
  from: string
  to: string
  product: string
  channel: string
  tag: string
  samples: number
}
const key = 'xiqiang.quarterly.v1'
export function getQuarterlyReports(): QuarterlyRecord[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}
window.addEventListener('xiqiang:reset', () => localStorage.removeItem(key))
export async function exportQuarterly(quarter: string, product: string, channel: string, tag: string) {
  const [year, q] = quarter.split('-Q').map(Number)
  if (!Number.isInteger(year) || !(q >= 1 && q <= 4)) throw Error('请选择有效季度')
  const start = (q - 1) * 3 + 1
  const from = year + '-' + String(start).padStart(2, '0') + '-01'
  const to = new Date(Date.UTC(year, start + 2, 0)).toISOString().slice(0, 10)
  const rows = feedback.filter(
    (f) =>
      f.date >= from &&
      f.date <= to &&
      (!product || f.product === product) &&
      (!channel || f.channel === channel) &&
      (!tag || f.tag === tag),
  )
  if (!rows.length) throw Error('该季度及筛选范围缺少反馈样本，暂无可归档报告')
  const ids = new Set(rows.map((f) => f.id))
  const tasks = api
    .getSnapshot()
    .tasks.filter((t) => t.date >= from && t.date <= to && t.ids.some((id) => ids.has(id)))
  const labels = new Map<string, number>()
  rows.forEach((f) => labels.set(f.tag, (labels.get(f.tag) || 0) + 1))
  const dominant = [...labels].sort((a, b) => b[1] - a[1])[0][0]
  const existing = getQuarterlyReports(),
    prior = existing.find(
      (r) => r.quarter === quarter && r.product === product && r.channel === channel && r.tag === tag,
    )
  const id = prior?.id ?? 'XQ-RD-' + quarter + '-' + String(existing.length + 1).padStart(3, '0')
  const tables = [
    {
      title: '一、渠道反馈与待验证问题',
      headers: ['样本编号', '产品与渠道', '口感', '原始意见'],
      widths: [18, 23, 13, 46],
      rows: rows.map((f) => [f.id, f.product + ' / ' + f.channel, f.tag, f.body]),
    },
    {
      title: '二、配方假设与打样验证',
      headers: ['任务与编号', '现行与候选配方', '打样目标与评价指标', '模拟评价'],
      widths: [20, 20, 30, 30],
      rows: tasks.length
        ? tasks.map((t) => [
            t.title + ' ' + t.id,
            t.recipe + ' / ' + t.candidate,
            t.target + '；评价指标 ' + t.measure,
            t.evaluation || '待验证',
          ])
        : [['尚未打样', '待选择', '依据反馈提出候选配方', '待验证']],
    },
    {
      title: '三、下一季度研究安排',
      headers: ['研究问题', '验证安排'],
      widths: [38, 62],
      rows: [
        [dominant + '反馈与配方的关系', '按产品及渠道分层，对现行与候选配方做感官对照，记录评价和样本范围。'],
        ['证据边界', '本期为模拟样本，候选配方结论需结合现场打样及独立评价复核。'],
      ],
    },
  ]
  await downloadScientificPdf({
    title: 'AI4S 产品创新科学报告',
    ref: id,
    notes: [
      quarter + ' 季度 · ' + from + ' 至 ' + to + ' · 模拟数据截点 ' + CLOCK,
      '统计范围 ' +
        [product || '全部产品', channel || '全部渠道', tag || '全部口感'].join(' / ') +
        '。共 ' +
        rows.length +
        ' 条反馈，' +
        tasks.length +
        ' 项打样。',
      '口感分布 ' + [...labels].map(([k, n]) => k + ' ' + n + ' 条').join('，') + '。',
    ],
    tables,
  })
  const record = { id, quarter, at: CLOCK, from, to, product, channel, tag, samples: rows.length }
  localStorage.setItem(key, JSON.stringify([record, ...getQuarterlyReports().filter((r) => r.id !== id)]))
}
