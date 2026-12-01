import { useState } from 'react'
import { Activity, Beaker, Database, GitBranch, Microscope, Settings2 } from 'lucide-react'
import {
  batches,
  batchById,
  batchSeries,
  benchTrial,
  CLOCK,
  equipmentSeries,
  feedback,
  LIVE,
  mappedCount,
  MODEL,
  SHIPPED,
  timeOf,
} from './data'
import {
  Badge,
  Btn,
  Details,
  Empty,
  Field,
  go,
  Head,
  Modal,
  Panel,
  Stat,
  Tabs,
  useBusiness,
  useToast,
} from './ui'
import { Chart, SimpleChart } from './charts'
import { newId, previousModel, saveScenario, simulate, updateLab, useLab, type Scenario } from './labStore'
import './mechanisms.css'

const catalog = {
  trace: {
    name: '品质成因图谱',
    full: '乳品品质成因机理图谱',
    icon: GitBranch,
    version: 'KG-Q 1.0',
    question: '温度、原料和成品口感之间，有哪些关系得到记录支持？',
    input: '原奶检验单、温度轨迹（°C）、过程 pH、匿名感官反馈',
    scope: '可追溯批号对应的酸奶生产记录',
    method: '按原奶批、生产批和试验编号连接，逐条核对关系证据。',
  },
  alerts: {
    name: '工艺参数耦合',
    full: '工艺参数耦合机理模型',
    icon: Activity,
    version: MODEL,
    question: '同一配方在不同工况下，何时达到目标酸度？',
    input: '温度偏移（°C）、pH 偏移、基准批号、模型版本',
    scope: 'RY-03 配方、F-02 发酵罐',
    method: '以版本预测终点为基线，对温度与 pH 偏移进行局部线性敏感性演示。',
  },
  assets: {
    name: '设备劣化',
    full: '设备劣化机理模型',
    icon: Settings2,
    version: 'HX-EFF 1.0',
    question: '同工况下，换热效率的偏离是否值得安排复测？',
    input: '采集效率（%）、负荷（%）、温差（°C）、维护记录',
    scope: 'HX-01 板式换热器，示例工况',
    method: '比较采集效率与同工况参考值，再评估负荷和温差假设对效率的影响。',
  },
  data: {
    name: '融合决策',
    full: '数据融合决策模型',
    icon: Database,
    version: 'FUSE 1.0',
    question: '一条维护记录能否作为发酵测点诊断的证据？',
    input: '设备别名、工单号、维护日期、采集时刻、观察窗口（天）',
    scope: 'EAM-1122 与 F-02 的历史维护关联',
    method: '依次检验编码匹配、时间窗口和必要字段，显示可采用的证据及理由。',
  },
  demand: {
    name: '消费与配方',
    full: '消费－配方适配机理模型',
    icon: Beaker,
    version: 'TASTE 1.0',
    question: '哪些渠道的口感记录支持启动候选配方打样？',
    input: '产品、渠道、口感标签、反馈数量（条）、现行配方',
    scope: '匿名反馈涉及的两种酸奶产品',
    method: '计算同产品、同渠道内目标标签占比，生成待验证的打样方向。',
  },
}
type Model = keyof typeof catalog
export function Mechanisms({ q }: { q: URLSearchParams }) {
  const key = q.get('model') || 'alerts'
  const model: Model = Object.hasOwn(catalog, key) ? (key as Model) : 'alerts'
  const item = catalog[model],
    Icon = item.icon
  return (
    <>
      <Head title="机理图谱与模型" sub="从同一条业务记录检验研究假设，再把结果带回现场。">
        <Btn onClick={() => go('research')}>科研工作台</Btn>
      </Head>
      <Tabs
        items={Object.entries(catalog).map(([k, v]) => [k, v.name])}
        value={model}
        on={(m) => go('mechanisms', { model: m })}
      />
      <section className="researchhero">
        <span className="researchicon">
          <Icon />
        </span>
        <div>
          <small>
            {item.full} · {item.version}
          </small>
          <h2>{item.question}</h2>
          <p>{item.scope} · 模拟研究</p>
        </div>
      </section>
      <div className="mechMeta">
        <div>
          <b>输入与单位</b>
          <span>{item.input}</span>
        </div>
        <div>
          <b>分析方法</b>
          <span>{item.method}</span>
        </div>
      </div>
      {model === 'alerts' ? (
        <ProcessLab key={q.toString()} q={q} />
      ) : model === 'trace' ? (
        <QualityGraph q={q} />
      ) : model === 'assets' ? (
        <AssetLab />
      ) : model === 'data' ? (
        <FusionLab />
      ) : (
        <TasteLab key={q.toString()} q={q} />
      )}
    </>
  )
}
function QualityGraph({ q }: { q: URLSearchParams }) {
  const [edge, select] = useState(1)
  const batch = batchById(q.get('batch')) ?? batchById(SHIPPED)!
  const relations = [
    {
      a: '原奶理化特性',
      b: '发酵过程',
      status: '待验证假设',
      notes: '需补采同一原奶批次的理化检测值、投料比例及对应发酵曲线。',
      ref: batch.raw.join('、'),
    },
    {
      a: '工艺温度轨迹',
      b: '酸化终点',
      status: '模拟小试支持',
      notes:
        '同配方 A、B 组分别于 ' +
        timeOf(benchTrial.control) +
        '、' +
        timeOf(benchTrial.comparison) +
        ' 达到相同示例目标。',
      ref: benchTrial.id,
    },
    {
      a: '灌装成品批次',
      b: '口感反馈',
      status: '批次观察关联',
      notes:
        '按批号找到 ' +
        feedback.filter((f) => f.batch === batch.id).length +
        ' 条反馈。口感反馈的产生原因仍需打样检验。',
      ref: batch.id,
    },
  ]
  const rel = relations[edge]
  return (
    <Panel title="品质关系与证据" sub={'观察批次 ' + batch.id}>
      <div className="graphEdges">
        {relations.map((x, i) => (
          <button key={x.a} className={i === edge ? 'picked' : ''} onClick={() => select(i)}>
            <span>
              {x.a} → {x.b}
            </span>
            <small>{x.status}</small>
          </button>
        ))}
      </div>
      <Details
        rows={[
          ['证据等级', rel.status],
          ['关联记录', rel.ref],
          ['研究说明', rel.notes],
        ]}
      />
      <div className="actions">
        {edge === 1 && (
          <Btn kind="primary" onClick={() => go('research', { tab: 'validate', evidence: benchTrial.id })}>
            打开 ST-01 小试记录
          </Btn>
        )}
        <Btn onClick={() => go('trace', { batch: batch.id, tab: edge === 0 ? 'graph' : 'cause' })}>
          打开品质溯源
        </Btn>
      </div>
    </Panel>
  )
}
function ProcessLab({ q }: { q: URLSearchParams }) {
  const [batchId, setBatch] = useState(q.get('batch') || LIVE),
    [version, setVersion] = useState(MODEL)
  const [temp, setTemp] = useState(0),
    [ph, setPh] = useState(0)
  const [run, setRun] = useState<Scenario | null>(null),
    [tab, setTab] = useState(q.get('view') || 'dry'),
    [hypothesis, setHypothesis] = useState(q.get('hypothesis') || 'H-01'),
    [proposing, setProposing] = useState(false)
  const lab = useLab(),
    toast = useToast()
  const batch = batches.find((b) => b.recipe === 'RY-03' && b.id === batchId) ?? batchById(LIVE)!
  const fresh = simulate(batch, version, temp, ph, hypothesis)
  const shown = run?.id === fresh.id ? run : null
  const samples = batchSeries(batch.id, 'pH')
  const last = samples.find((s) => s.t === 200)!
  const minutes = Array.from({ length: 81 }, (_, i) => 200 + i)
  function curve(end: number) {
    return minutes.map((t) =>
      t > end ? null : +(last.actual! + ((4.6 - last.actual!) * (t - 200)) / (end - 200)).toFixed(3),
    )
  }
  return (
    <>
      <div className="hypothesisbar">
        <Field label="本次研究假设">
          <select value={hypothesis} onChange={(e) => setHypothesis(e.target.value)}>
            <option value="H-01">H-01 · 温度轨迹与酸化终点</option>
            {lab.hypotheses.map((h) => (
              <option value={h.id} key={h.id}>
                {h.id} · {h.title}
              </option>
            ))}
          </select>
        </Field>
        <Btn onClick={() => setProposing(true)}>提出研究假设</Btn>
      </div>
      {proposing && (
        <Modal
          title="提出研究假设"
          sub={'研究范围 RY-03 / F-02 · ' + batch.id}
          close={() => setProposing(false)}
        >
          <form
            className="mechForm"
            onSubmit={(e) => {
              e.preventDefault()
              const title = String(new FormData(e.currentTarget).get('hypothesis') || '').trim()
              if (!title) return
              const h = { id: newId('H'), title, batch: batch.id }
              updateLab((s) => ({ ...s, hypotheses: [h, ...s.hypotheses] }))
              setHypothesis(h.id)
              setProposing(false)
            }}
          >
            <Field label="拟检验的温度或 pH 因素与终点时间关系">
              <textarea name="hypothesis" required maxLength={160} />
            </Field>
            <Btn type="submit" kind="primary">
              保存待验证假设
            </Btn>
          </form>
        </Modal>
      )}
      <Tabs
        value={tab}
        on={setTab}
        items={[
          ['dry', '干实验模拟'],
          ['wet', '湿实验与文献'],
          ['history', '场景快照'],
        ]}
      />
      {tab === 'dry' ? (
        <div className="grid wideleft">
          <Panel title="对照干实验" sub="改变假设输入后重新运行，产线测点保留原记录。">
            <div className="grid">
              <Field label="基准生产批次">
                <select value={batch.id} onChange={(e) => setBatch(e.target.value)}>
                  {batches
                    .filter((b) => b.recipe === 'RY-03')
                    .map((b) => (
                      <option key={b.id}>{b.id}</option>
                    ))}
                </select>
              </Field>
              <Field label="场景模型版本">
                <select value={version} onChange={(e) => setVersion(e.target.value)}>
                  <option>{MODEL}</option>
                  <option>{previousModel}</option>
                </select>
              </Field>
              <Field label={'温度偏移 ' + temp.toFixed(1) + ' °C'}>
                <input
                  type="range"
                  aria-label="温度偏移"
                  min="-1"
                  max="1"
                  step=".1"
                  value={temp}
                  onChange={(e) => setTemp(Number(e.target.value))}
                />
              </Field>
              <Field label={'pH 偏移 ' + ph.toFixed(2)}>
                <input
                  type="range"
                  aria-label="pH 偏移"
                  min="-.15"
                  max=".15"
                  step=".01"
                  value={ph}
                  onChange={(e) => setPh(Number(e.target.value))}
                />
              </Field>
            </div>
            <div className="actions">
              <Btn kind="primary" onClick={() => setRun(fresh)}>
                运行干实验
              </Btn>
              {shown && (
                <Btn
                  disabled={lab.dry.some((r) => r.id === shown.id)}
                  onClick={() => {
                    saveScenario(shown)
                    toast('场景参数与预测结果已归档')
                  }}
                >
                  {lab.dry.some((r) => r.id === shown.id) ? '场景已归档' : '保存场景快照'}
                </Btn>
              )}
              {shown && lab.dry.some((r) => r.id === shown.id) && (
                <Btn
                  onClick={() =>
                    go('research', {
                      agent: '1',
                      scenario: shown.id,
                      version: shown.model,
                      batch: shown.batch,
                    })
                  }
                >
                  请科研智能体解读场景
                </Btn>
              )}
            </div>
            {shown && (
              <>
                <div className="statrow">
                  <Stat label="基准预测" value={timeOf(shown.base)} />
                  <Stat label="场景预测" value={timeOf(shown.end)} />
                  <Stat label="场景减基准" value={shown.end - shown.base} unit="分钟" />
                </div>
                <Chart
                  label="从 11:20 实测 pH 向目标酸度的基准与场景线性示意"
                  option={{
                    animation: false,
                    tooltip: { trigger: 'axis' },
                    legend: { data: ['版本基准', '假设场景'] },
                    grid: { left: 48, right: 20, top: 45, bottom: 30 },
                    xAxis: { type: 'category', data: minutes.map(timeOf) },
                    yAxis: { type: 'value', scale: true, name: 'pH' },
                    series: [
                      {
                        name: '版本基准',
                        type: 'line',
                        data: curve(shown.base),
                        itemStyle: { color: '#3c7188' },
                      },
                      {
                        name: '假设场景',
                        type: 'line',
                        data: curve(shown.end),
                        itemStyle: { color: '#159573' },
                        lineStyle: { type: 'dashed' },
                      },
                    ],
                  }}
                />
              </>
            )}
          </Panel>
          <Panel title="运行依据" action={<Badge tone="gray">模拟预测</Badge>}>
            <Details
              rows={[
                ['数据截点', batch.live ? CLOCK : batch.date + ' 历史批次'],
                ['基准终点', timeOf(fresh.base)],
                [
                  '演示规则',
                  '场景终点（分钟）= 基准终点 − 6 × 温度偏移 + 40 × pH 偏移，四舍五入到分钟。系数用于敏感性演示。',
                ],
                ['曲线口径', '从 11:20 样本线性插值至示例目标 pH 4.60。'],
                [
                  '版本依据',
                  version === MODEL
                    ? '固定版本的模拟预测样例。'
                    : '旧版示例采用计划终点与 2.1 样例预测的中点。',
                ],
              ]}
            />
            <div className="actions">
              <Btn onClick={() => go('alerts')}>核对原预警</Btn>
              <Btn onClick={() => setTab('wet')}>对照小试证据</Btn>
              <Btn onClick={() => go('research', { tab: 'validate' })}>用留出批验证</Btn>
            </div>
          </Panel>
        </div>
      ) : tab === 'wet' ? (
        <EvidenceLab batch={batch.id} hypothesis={hypothesis} />
      ) : (
        <Panel title="已保存场景" sub="选择快照恢复该次参数与预测结果。">
          {lab.dry.length ? (
            lab.dry.map((r) => (
              <button
                className="eventrow linkrow"
                key={r.id}
                onClick={() => {
                  setBatch(r.batch)
                  setHypothesis(r.hypothesis || 'H-01')
                  setVersion(r.model)
                  setTemp(r.temp)
                  setPh(r.ph)
                  setRun(r)
                  setTab('dry')
                }}
              >
                <Microscope />
                <div>
                  <b>
                    {r.batch} · {r.model}
                  </b>
                  <p>
                    温度偏移 {r.temp} °C，pH 偏移 {r.ph} · 预测终点 {timeOf(r.end)}
                  </p>
                </div>
              </button>
            ))
          ) : (
            <Empty>运行干实验并保存场景快照后可在此复现。</Empty>
          )}
        </Panel>
      )}
    </>
  )
}
function EvidenceLab({ batch, hypothesis }: { batch: string; hypothesis: string }) {
  const lab = useLab(),
    toast = useToast(),
    [form, setForm] = useState(''),
    [error, setError] = useState('')
  return (
    <>
      <div className="grid">
        <Panel title="模拟湿实验记录" sub={hypothesis + ' · 当前假设的对照证据'}>
          {hypothesis === 'H-01' && (
            <button className="eventrow linkrow" onClick={() => go('research', { evidence: 'ST-01' })}>
              <Beaker />
              <div>
                <b>ST-01 · 基准小试</b>
                <p>同配方 A、B 组 · {benchTrial.date}</p>
              </div>
            </button>
          )}
          {lab.wet
            .filter((w) => (w.hypothesis || 'H-01') === hypothesis)
            .map((w) => (
              <details key={w.id} className="mechRecord">
                <summary>
                  {w.id} · {w.batch} · {w.date}
                </summary>
                <Details
                  rows={[
                    ['关联假设', w.hypothesis || 'H-01'],
                    ['对照条件', w.control],
                    ['比较条件', w.comparison],
                    ['A / B 组终点', w.a + ' / ' + w.b],
                    ['观测与局限', w.note],
                  ]}
                />
              </details>
            ))}
          <Btn
            onClick={() => {
              setError('')
              setForm('wet')
            }}
          >
            录入模拟小试
          </Btn>
        </Panel>
        <Panel title="科学问题与资料" sub={hypothesis + ' · 原味酸奶 RY-03 / F-02'}>
          <p>
            待解释变量为实测终点时间，待检验因素为同版配方的温度轨迹。现场重复验证与混杂因素控制仍待补采。
          </p>
          {lab.references
            .filter((r) => r.hypothesis === hypothesis)
            .map((r) => (
              <details className="mechRecord" key={r.id}>
                <summary>{r.title}</summary>
                <Details
                  rows={[
                    ['出处', r.source],
                    ['关联假设', r.hypothesis],
                    ['结论', r.conclusion],
                    [
                      '资料链接',
                      r.url ? (
                        <a href={r.url} rel="noreferrer" target="_blank">
                          打开来源
                        </a>
                      ) : (
                        '内部资料无链接'
                      ),
                    ],
                  ]}
                />
              </details>
            ))}
          <Btn
            onClick={() => {
              setError('')
              setForm('ref')
            }}
          >
            登记文献或业务证据
          </Btn>
        </Panel>
      </div>
      {form && (
        <Modal
          title={form === 'wet' ? '录入模拟小试' : '登记研究资料'}
          sub={'关联假设 ' + hypothesis + ' · ' + batch}
          close={() => setForm('')}
        >
          <form
            className="mechForm"
            onSubmit={(e) => {
              e.preventDefault()
              const d = new FormData(e.currentTarget),
                val = (k: string) => String(d.get(k) || '').trim()
              if (form === 'wet') {
                if (!val('control') || !val('comparison') || !val('note')) {
                  setError('请填写两组条件与观测说明。')
                  return
                }
                const rec = {
                  id: newId('ST'),
                  hypothesis,
                  batch,
                  date: val('date'),
                  control: val('control'),
                  comparison: val('comparison'),
                  a: val('a'),
                  b: val('b'),
                  note: val('note'),
                }
                updateLab((s) => ({ ...s, wet: [rec, ...s.wet] }))
              } else {
                if (!val('title') || !val('source') || !val('conclusion')) {
                  setError('请完整填写题名、出处与结论。')
                  return
                }
                if (val('url') && !/^https?:\/\//i.test(val('url'))) {
                  setError('来源链接须使用 HTTP 或 HTTPS。')
                  return
                }
                const rec = {
                  id: newId('REF'),
                  title: val('title'),
                  source: val('source'),
                  url: val('url'),
                  conclusion: val('conclusion'),
                  hypothesis,
                }
                updateLab((s) => ({ ...s, references: [rec, ...s.references] }))
              }
              setForm('')
              toast('研究记录已保存')
            }}
          >
            {form === 'wet' ? (
              <>
                <Field label="记录日期">
                  <input required type="date" name="date" defaultValue="2026-12-01" />
                </Field>
                <Field label="对照条件">
                  <input required name="control" />
                </Field>
                <Field label="比较条件">
                  <input required name="comparison" />
                </Field>
                <div className="grid">
                  <Field label="A 组终点">
                    <input type="time" required name="a" />
                  </Field>
                  <Field label="B 组终点">
                    <input type="time" required name="b" />
                  </Field>
                </div>
                <Field label="观测结果与证据局限">
                  <textarea required name="note" />
                </Field>
              </>
            ) : (
              <>
                <Field label="题名">
                  <input required name="title" />
                </Field>
                <Field label="出处或业务单据编号">
                  <input required name="source" />
                </Field>
                <Field label="来源链接（可选）">
                  <input type="url" name="url" />
                </Field>
                <Field label="相关结论与局限">
                  <textarea required name="conclusion" />
                </Field>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <Btn type="submit" kind="primary">
              保存记录
            </Btn>
          </form>
        </Modal>
      )}
    </>
  )
}
export function HxOrderPanel({ draft }: { draft?: { load: number; deltaT: number; efficiency: number } }) {
  const { hx } = useLab(),
    [preview, setPreview] = useState(false),
    [finding, setFinding] = useState('')
  if (!hx && !draft) return null
  return (
    <Panel title="HX-01 换热效率复核工单" sub={hx?.id || '待设备工程师复核'}>
      {hx ? (
        <>
          <Details
            rows={[
              ['关联设备', 'HX-01'],
              ['工况快照', hx.load + '% 负荷 / ' + hx.deltaT + ' °C 温差 / 估算效率 ' + hx.efficiency + '%'],
              ['检查结果', hx.finding || '待现场复测'],
            ]}
          />
          {!hx.finding && (
            <form
              className="mechForm"
              onSubmit={(e) => {
                e.preventDefault()
                if (finding.trim())
                  updateLab((s) => ({ ...s, hx: s.hx ? { ...s.hx, finding: finding.trim() } : null }))
              }}
            >
              <Field label="模拟复测记录">
                <input required value={finding} onChange={(e) => setFinding(e.target.value)} />
              </Field>
              <Btn type="submit" disabled={!finding.trim()}>
                登记检查结果
              </Btn>
            </form>
          )}
        </>
      ) : (
        <Btn onClick={() => setPreview(true)}>预览设备核查工单</Btn>
      )}
      {preview && draft && (
        <Modal
          title="确认 HX-01 核查工单"
          sub="检查换热温差、负荷和测点，再作原因判断。"
          close={() => setPreview(false)}
        >
          <Details
            rows={[
              ['设备', 'HX-01'],
              ['拟复测负荷', draft.load + '%'],
              ['工况估算', draft.efficiency + '%'],
            ]}
          />
          <Btn
            kind="primary"
            onClick={() => {
              updateLab((s) => (s.hx ? s : { ...s, hx: { id: 'WO-HX-20261201', ...draft, finding: '' } }))
              setPreview(false)
            }}
          >
            确认生成核查工单
          </Btn>
        </Modal>
      )}
    </Panel>
  )
}
function AssetLab() {
  const [load, setLoad] = useState(100),
    [deltaT, setT] = useState(5),
    series = equipmentSeries('HX-01')
  const observed = series.values.at(-1)!,
    base = series.reference.at(-1)!
  const efficiency = +(observed - 0.12 * (load - 100) + 0.5 * (deltaT - 5)).toFixed(2)
  return (
    <>
      <div className="grid wideleft">
        <Panel title="换热效率时序" sub="实线为模拟采集记录，虚线为同工况基线。">
          <SimpleChart {...series} unit="%" />
          <Details
            rows={[
              ['维护单据', 'WO-20261119-01 · 换热板清洗与复测'],
              ['待核查原因', '负荷变化、换热面状态及温度测点偏差均须检验。'],
            ]}
          />
          <Btn onClick={() => go('assets', { tab: 'detail', id: 'HX-01' })}>打开设备档案</Btn>
        </Panel>
        <Panel title="模拟工况" sub="范围内演示灵敏度，系数尚待现场标定。">
          <Field label={'运行负荷 ' + load + ' %'}>
            <input
              type="range"
              min="80"
              max="120"
              step="1"
              value={load}
              onChange={(e) => setLoad(+e.target.value)}
            />
          </Field>
          <Field label={'换热温差 ' + deltaT + ' °C'}>
            <input
              type="range"
              min="3"
              max="7"
              step=".5"
              value={deltaT}
              onChange={(e) => setT(+e.target.value)}
            />
          </Field>
          <Details
            rows={[
              ['估算公式', '最新采集效率 − 0.12 × (负荷 − 100) + 0.5 × (温差 − 5)'],
              ['当前采集 / 基线', observed + '% / ' + base + '%'],
              ['工况估算效率', efficiency + '%'],
              ['较基线偏离', (efficiency - base).toFixed(2) + ' 个百分点'],
            ]}
          />
        </Panel>
      </div>
      <HxOrderPanel draft={{ load, deltaT, efficiency }} />
    </>
  )
}
function FusionLab() {
  const s = useBusiness(),
    [days, setDays] = useState(14),
    count = mappedCount(s),
    inside = days >= 9
  return (
    <Panel title="维护证据匹配" sub="EAM-1122 · 11 月 22 日的维护记录与 12 月 1 日的采集截点相距 9 天。">
      <Field label="观察窗口">
        <select value={days} onChange={(e) => setDays(+e.target.value)}>
          <option value={7}>近 7 天</option>
          <option value={14}>近 14 天</option>
          <option value={30}>近 30 天</option>
        </select>
      </Field>
      <Details
        rows={[
          ['编码核对', s.mapped ? '别名 F02 已映射到 F-02' : 'F02 与 F-02 冲突，待数据管理员确认'],
          ['时间核对', inside ? '在观察窗口内' : '早于窗口起点，排除'],
          [
            '主数据完整率',
            count.ok + ' / ' + count.total + '（' + ((count.ok / count.total) * 100).toFixed(1) + '%）',
          ],
          ['可用证据', s.mapped && inside ? 'EAM-1122 已纳入维护背景。' : '该历史单据暂未纳入。'],
          [
            '决策建议',
            s.mapped && inside
              ? '优先对照上次校验记录并复测本次测点，真实原因仍待现场检查。'
              : '由设备员核对独立测温与过程取样，同时补齐证据缺口。',
          ],
          ['缺失字段', '本次独立复测数值待录入，诊断保留待核查。'],
        ]}
      />
      <div className="actions">
        <Btn kind="primary" onClick={() => go('data', { tab: 'quality' })}>
          核对设备编码映射
        </Btn>
        <Btn onClick={() => go('assets', { id: 'F-02', tab: 'detail' })}>打开关联设备记录</Btn>
      </div>
    </Panel>
  )
}
function TasteLab({ q }: { q: URLSearchParams }) {
  const [product, setProduct] = useState(q.get('product') === '轻甜酸奶' ? '轻甜酸奶' : '原味酸奶'),
    [channel, setChannel] = useState(feedback.find((f) => f.channel === q.get('channel'))?.channel || ''),
    [tag, setTag] = useState(feedback.find((f) => f.tag === q.get('tag'))?.tag || '偏酸')
  const population = feedback.filter((f) => f.product === product && (!channel || channel === f.channel)),
    hits = population.filter((f) => f.tag === tag)
  return (
    <Panel title="口感样本与配方方向" sub="匹配记录作为打样依据，候选配方需完成感官评价。">
      <div className="grid">
        <Field label="观察产品">
          <select value={product} onChange={(e) => setProduct(e.target.value)}>
            {['原味酸奶', '轻甜酸奶'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="渠道">
          <select aria-label="渠道" value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">所有渠道</option>
            {['商超', '校园', '订奶到户'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="口感标签">
          <select value={tag} onChange={(e) => setTag(e.target.value)}>
            {['偏酸', '偏甜', '顺滑', '甜度适中'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
      </div>
      <Details
        rows={[
          [
            '标签占比',
            hits.length +
              ' / ' +
              population.length +
              (population.length
                ? '（' + ((100 * hits.length) / population.length).toFixed(1) + '%）'
                : ' · 当前范围无反馈'),
          ],
          ['渠道样本', hits.map((f) => f.id + ' / ' + f.channel).join('、') || '没有匹配样本'],
          ['现行配方', product === '原味酸奶' ? 'RY-03' : 'RY-02'],
          [
            '打样方向',
            hits.length
              ? '验证候选方案对“' + tag + '”的影响，采用酸感、甜度和整体接受度进行同条件对照。'
              : '需补充当前条件下的匿名反馈。',
          ],
        ]}
      />
      <Btn onClick={() => go('demand', { product, channel, tag })}>打开反馈并准备打样</Btn>
    </Panel>
  )
}
