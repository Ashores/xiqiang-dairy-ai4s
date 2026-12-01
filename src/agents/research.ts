import {
  api,
  batchById,
  benchTrial,
  CLOCK,
  findExperimentFor,
  holdouts,
  LIVE,
  MODEL,
  selectedHoldoutIds,
  timeOf,
  validate,
} from '../data'
import { readLab } from '../labStore'
import type { Answer, Context, Intent, Link, Turn } from './catalog'

export function researchAnswer(
  ctx: Context,
  question: string,
  prior: Turn | undefined,
  intent: Intent,
): Answer {
  const text = question.normalize('NFKC').toUpperCase()
  const chosen = selectedHoldoutIds(ctx.query.samples)
  const link = (label: string, tab: string, extra: Record<string, string> = {}): Link => ({
    label,
    page: 'research',
    params: { tab, samples: ctx.query.samples || '', ...extra },
  })
  const a: Answer = { title: '', summary: '', steps: [], facts: [], links: [], actions: [] }
  if (ctx.query.scenario && /干实验|场景|参数/.test(text)) {
    const run = readLab().dry.find((r) => r.id === ctx.query.scenario)
    if (!run) {
      a.title = '干实验快照待核对'
      a.summary = '在机理模型页选择并保存需要解读的场景。'
      return a
    }
    a.title = '工艺干实验场景解释'
    a.summary =
      run.batch +
      ' · ' +
      run.model +
      ' 的场景终点为 ' +
      timeOf(run.end) +
      '，基准为 ' +
      timeOf(run.base) +
      '，差值 ' +
      (run.end - run.base) +
      ' 分钟。'
    a.steps = [{ tool: '读取已保存场景参数', result: run.id }]
    a.facts = [
      {
        source: run.hypothesis || 'H-01',
        value:
          '温度偏移 ' +
          run.temp +
          ' °C，pH 偏移 ' +
          run.ph +
          '，按简化局部线性规则估算。数据截点 ' +
          run.at +
          '。',
      },
    ]
    a.links = [{ label: '打开干实验快照', page: 'mechanisms', params: { model: 'alerts', view: 'history' } }]
    return a
  }
  if (/延后|预警/.test(text)) {
    const id = text.match(/YG-[0-9]{8}-[A-Z0-9]+/)?.[0] || LIVE,
      b = batchById(id)
    if (!b?.live) {
      a.title = '批次范围核对'
      a.summary = '当前在产预警对应 ' + LIVE + '。可打开批次记录核对状态。'
      a.links = [{ label: '查看在产预警', page: 'alerts' }]
      return a
    }
    const sample = api.batchSeries(id, 'pH').find((p) => p.t === 200)!
    a.title = '发酵终点预测依据'
    a.summary =
      CLOCK +
      ' 实测 pH ' +
      sample.actual!.toFixed(2) +
      '，历史参考上界 ' +
      sample.high.toFixed(2) +
      '。' +
      MODEL +
      ' 给出的终点为 ' +
      timeOf(b.estimated) +
      '，比计划 ' +
      timeOf(b.planned) +
      ' 晚 ' +
      (b.estimated - b.planned) +
      ' 分钟。'
    a.facts = [
      { source: 'F-02 / PH01 · ' + id, value: '本批实际终点尚待记录。温度因素待对照独立复测及小试验证。' },
    ]
    a.steps = [{ tool: '读取批次测点和版本预测', result: id + ' · ' + MODEL }]
    a.links = [
      { label: '查看原预警', page: 'alerts' },
      { label: '核对干实验参数', page: 'mechanisms', params: { model: 'alerts', batch: id } },
      link('核对 ST-01', 'validate', { evidence: 'ST-01' }),
    ]
    return a
  }

  if (intent === 'research.evidence') {
    const requested = text.match(/ST-[A-Z0-9]+/)?.[0]
    const entered = readLab().wet.find((w) => w.id === requested)
    if (entered) {
      a.title = entered.id + ' · 模拟湿实验'
      a.summary = entered.batch + '，对照组 ' + entered.a + '、比较组 ' + entered.b + ' 达到记录终点。'
      a.facts = [
        {
          source: entered.date + ' · ' + (entered.hypothesis || 'H-01'),
          value: entered.control + ' / ' + entered.comparison + '。' + entered.note,
        },
      ]
      a.links = [
        {
          label: '打开湿实验台账',
          page: 'mechanisms',
          params: {
            model: 'alerts',
            view: 'wet',
            hypothesis: entered.hypothesis || 'H-01',
            batch: entered.batch,
          },
        },
      ]
      return a
    }
    if (requested && requested !== benchTrial.id) {
      a.title = '未找到这项小试'
      a.summary = '小试台账中可核对 ' + benchTrial.id + ' 的两组终点记录。'
      a.links = [link('查看现有小试', 'validate', { evidence: benchTrial.id })]
      return a
    }
    a.title = benchTrial.id + ' · ' + benchTrial.title
    a.summary =
      '相同配方、相同目标酸度下，B 组达到终点的时间比 A 组晚 ' +
      (benchTrial.comparison - benchTrial.control) +
      ' 分钟。'
    a.steps = [
      { tool: '读取小试原始记录', result: benchTrial.date + ' · ' + benchTrial.id },
      { tool: '比较两组终点时间', result: 'A 组、B 组各 1 条记录' },
    ]
    a.facts = [
      { source: '小试目的', value: benchTrial.purpose },
      {
        source: '对照 A 组 / 对比 B 组',
        value: timeOf(benchTrial.control) + ' / ' + timeOf(benchTrial.comparison) + ' 达到示例目标酸度。',
      },
    ]
    a.hint = benchTrial.note
    if (!requested) {
      a.facts.push(
        ...readLab()
          .wet.filter((w) => (w.hypothesis || 'H-01') === 'H-01')
          .map((w) => ({
            source: w.id + ' · ' + w.date,
            value: w.batch + '，对照 ' + w.a + ' / 比较 ' + w.b + '。' + w.note,
          })),
        ...readLab()
          .references.filter((r) => r.hypothesis === 'H-01')
          .map((r) => ({ source: r.title + ' · ' + r.source, value: r.conclusion })),
      )
    }
    a.links = [link('打开小试原始记录', 'validate', { evidence: benchTrial.id })]
    return a
  }

  if (intent === 'research.records') {
    const { experiments } = api.getSnapshot()
    const id = text.match(/EXP-[A-Z0-9]+/)?.[0] || ctx.query.experiment
    const records = id ? experiments.filter((e) => e.id === id) : experiments
    a.title = id ? '实验快照查询' : '已保存的实验记录'
    a.summary = id
      ? records.length
        ? '已找到实验 ' + id + '，以下为保存时的验证结果。'
        : '当前实验台账没有编号为 ' + id + ' 的快照。'
      : records.length
        ? '台账共 ' +
          records.length +
          ' 个实验快照，按保存顺序列出最近 ' +
          Math.min(records.length, 5) +
          ' 个。'
        : '当前台账还没有实验快照。在模型验证中勾选批次，比较两组误差后即可保存。'
    a.steps = [{ tool: '读取本地实验台账', result: records.length + ' 条匹配记录' }]
    a.facts = records.slice(0, 5).map((e) => ({
      source: e.id + ' · ' + e.model,
      value:
        e.ids.length +
        ' 个留出批次，计划 MAE ' +
        e.planMAE.toFixed(2) +
        ' 分钟，模型 MAE ' +
        e.modelMAE.toFixed(2) +
        ' 分钟。',
      link: link('查看实验快照', 'records', { experiment: e.id }),
    }))
    a.links = [link('打开实验台账', 'records'), link('选择验证批次', 'validate')]
    return a
  }

  if (intent === 'research.tasks') {
    const { tasks } = api.getSnapshot()
    const id = text.match(/RD-[A-Z0-9]+/)?.[0] || ctx.query.task
    const found = id ? tasks.filter((t) => t.id === id) : tasks
    a.title = '配方打样任务'
    a.summary = found.length
      ? '有 ' + found.length + ' 项匹配任务，已登记评价 ' + found.filter((t) => t.evaluation).length + ' 项。'
      : id
        ? '当前台账没有编号为 ' + id + ' 的打样任务。'
        : '当前没有待打样任务。可在需求分析中根据匿名反馈创建。'
    a.steps = [{ tool: '查询配方打样台账', result: found.length + ' 项任务' }]
    a.facts = found.slice(0, 5).map((t) => ({
      source: t.id + ' · ' + t.title,
      value:
        t.recipe +
        ' 与 ' +
        t.candidate +
        '，来源为 ' +
        t.ids.length +
        ' 条反馈。打样目标为' +
        t.target +
        ' 评价指标为' +
        t.measure +
        '。',
      link: link('打开打样任务', 'tasks', { task: t.id }),
    }))
    a.links = [link('查看打样台账', 'tasks'), { label: '查看反馈样本', page: 'demand' }]
    return a
  }

  const specified = [...new Set(text.match(/YG-[0-9]{8}-[A-Z0-9]+/g) ?? [])]
  const previousIds =
    prior?.intent === 'research.validate' &&
    /这组|本次|上述|这些|刚才|继续|保存/.test(text) &&
    !/当前|勾选/.test(text)
      ? prior.answer.links.find((l) => l.params?.tab === 'validate')?.params?.samples
      : undefined
  const ids = specified.length
    ? specified
    : previousIds !== undefined
      ? selectedHoldoutIds(previousIds || null)
      : chosen
  const invalid = ids.filter((id) => !holdouts.some((b) => b.id === id))
  if (invalid.length || !ids.length) {
    a.title = invalid.length ? '所列批次超出验证范围' : '尚未选择验证批次'
    a.summary = invalid.length
      ? invalid.join('、') + ' 不属于 RY-03 的历史留出批次。请从模型验证表选择已有实测终点的留出批。'
      : '请在模型验证表至少勾选一个留出批次。选定后可比较计划和模型预测的平均绝对误差。'
    a.links = [link('选择验证批次', 'validate')]
    return a
  }
  const result = validate(ids)
  const samples = result.rows.map((b) => b.id)
  const delta = result.planMAE - result.modelMAE
  const worst = result.rows.reduce((a, b) =>
    Math.abs(b.estimated - b.actual!) > Math.abs(a.estimated - a.actual!) ? b : a,
  )
  const maxError = Math.abs(worst.estimated - worst.actual!)
  a.title = '发酵终点预测 · 留出批次验证'
  a.summary =
    '本次 ' +
    samples.length +
    ' 个留出批次的计划 MAE 为 ' +
    result.planMAE.toFixed(2) +
    ' 分钟，模型 MAE 为 ' +
    result.modelMAE.toFixed(2) +
    ' 分钟。' +
    (delta === 0
      ? '两组平均绝对误差相同。'
      : '模型的平均绝对误差' + (delta > 0 ? '减少' : '增加') + ' ' + Math.abs(delta).toFixed(2) + ' 分钟。')
  a.steps = [
    { tool: '核对配方与留出样本', result: 'RY-03 / F-02 · ' + samples.length + ' 批' },
    { tool: '按同一实测终点计算误差', result: MODEL },
  ]
  a.facts = [
    { source: '样本范围 · ' + MODEL, value: samples.join('、') },
    {
      source: '逐批核对 · ' + worst.id,
      value:
        '计划 ' +
        timeOf(worst.planned) +
        '，模型预测 ' +
        timeOf(worst.estimated) +
        '，实测 ' +
        timeOf(worst.actual!) +
        '。该批模型绝对误差 ' +
        maxError +
        ' 分钟，为所选批次中的最大值。',
    },
    {
      source: '计算口径',
      value:
        '分别将每批的计划终点、预测终点与实测终点相减，取绝对值后按批次求平均。均值和差值均在计算后保留两位小数。',
    },
  ]
  const selection = samples.join(',')
  a.links = [link('核对验证样本', 'validate', { samples: selection })]
  const existing = findExperimentFor(samples)
  if (existing) {
    a.hint = '同一模型与批次已保存为 ' + existing.id + '。'
    a.links.push(link('查看已存快照', 'records', { experiment: existing.id, samples: selection }))
  } else {
    a.actions = [
      {
        kind: 'experiment',
        label: '保存本次实验',
        ids: samples,
        detail:
          '将 ' +
          MODEL +
          ' 的 ' +
          samples.length +
          ' 个留出批次、计划 MAE ' +
          result.planMAE.toFixed(2) +
          ' 分钟和模型 MAE ' +
          result.modelMAE.toFixed(2) +
          ' 分钟写入实验记录。',
      },
    ]
  }
  return a
}
