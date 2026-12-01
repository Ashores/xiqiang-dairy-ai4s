import { useEffect, useState, type ChangeEvent } from 'react'
import { ArrowUpRight, Download, FileText, Layers3, Search } from 'lucide-react'
import { Badge, Btn, Details, Empty, Field, Head, Modal, Panel, Stat, Tabs, go, useToast } from './ui'
import { batches, download, sourceDefs } from './data'
import { useConsumerLogs, reviewConsumerLog } from './consumerData'
import { getQuarterlyReports } from './quarterly'
import { deliverables, interfaceMap, type Deliverable, type SourceId } from './acceptanceCatalog'
import {
  inServicePeriod,
  measure,
  metrics,
  metricGroups,
  type Metric,
  type MetricResult,
} from './acceptanceMetrics'
import './acceptance.css'

const states = ['全部证据', '待补证', '可测算']
const key = 'xiqiang.ai4s.acceptance.v1'
window.addEventListener('xiqiang:reset', () => {
  try {
    localStorage.removeItem(key)
  } catch {}
})
type Attachment = { name: string; body: string }
type FileState = { version: string; owner: string; status: string; attachments: Attachment[] }
type RawLimit = { cn: string; eu: string; cnClause: string; euClause: string }
type LocalState = { items: Record<string, FileState>; alertMode: string; raw?: RawLimit }
const initial: LocalState = { items: {}, alertMode: 'accuracy' }
function loadLocal(): LocalState {
  try {
    const s = JSON.parse(localStorage.getItem(key) || 'null')
    return s && typeof s.items === 'object' && s.items ? { ...initial, ...s } : initial
  } catch {
    return initial
  }
}
const formatBytes = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
const periods = ['指标验收', '交付与推广', '接口依赖']
function RawStandards({ saved, save }: { saved?: RawLimit; save: (data: RawLimit) => void }) {
  const [d, set] = useState<RawLimit>(saved || { cn: '', eu: '', cnClause: '', euClause: '' })
  const valid =
    d.cn.trim() !== '' &&
    d.eu.trim() !== '' &&
    Number.isFinite(+d.cn) &&
    Number.isFinite(+d.eu) &&
    +d.cn > 0 &&
    +d.eu > 0 &&
    d.cnClause.trim() &&
    d.euClause.trim()
  return (
    <section className="ac-sub">
      <h3>模拟标准对照</h3>
      <p>检测项目为菌落总数，单位 CFU/mL，限值越低越严格。由质检岗核定标准适用范围、版本、条款与抽样方案。</p>
      <div className="ac-formgrid">
        {(
          [
            ['cnClause', '国家标准版本和条款'],
            ['cn', '国内模拟上限（CFU/mL）'],
            ['euClause', '欧盟文件版本和条款'],
            ['eu', '欧盟模拟上限（CFU/mL）'],
          ] as const
        ).map(([id, label]) => (
          <Field key={id} label={label}>
            <input
              type={id.endsWith('Clause') ? 'text' : 'number'}
              min={id.endsWith('Clause') ? undefined : 0}
              value={d[id]}
              onChange={(e) => set({ ...d, [id]: e.target.value })}
            />
          </Field>
        ))}
      </div>
      <Btn disabled={!valid} onClick={() => save(d)}>
        保存演示口径
      </Btn>
      {saved && (
        <p>
          按已保存的两项演示上限核算，2026-11-24 单次样本 18,000 CFU/mL{' '}
          {18000 < +saved.cn && 18000 < +saved.eu ? '均低于上限' : '未同时低于两项上限'}
          。连续周期与标准适用性仍待核验。
        </p>
      )}
    </section>
  )
}
function DeliveryView({
  d,
  stored,
  save,
  close,
}: {
  d: Deliverable
  stored?: FileState
  save: (v: FileState) => boolean
  close: () => void
}) {
  const [file, set] = useState<FileState>(
    stored || { owner: d.owner, version: d.version, status: '待核验', attachments: [] },
  )
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  async function add(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 350000 || file.attachments.length >= 3) {
      toast('每项最多 3 份附件，每份不超过 350 KB')
      return
    }
    setBusy(true)
    try {
      const body = await formatBytes(f)
      set((old) => ({ ...old, attachments: [...old.attachments, { name: f.name, body }] }))
    } catch {
      toast('附件读取失败，请重新选择')
    } finally {
      setBusy(false)
    }
  }
  const steps =
    d.id === 'IP-SW'
      ? ['待核验', '规划', '申请', '受理', '已登记']
      : d.id === 'IP-PT'
        ? ['待核验', '规划', '申请', '受理', '授权']
        : ['待核验', '草稿', '待审核', '已审核']
  const draft =
    '# ' +
    d.title +
    '\n\n' +
    d.id +
    ' · ' +
    file.version +
    ' · 模拟交付草稿\n\n' +
    d.draft.map((t, i) => i + 1 + '. ' + t).join('\n\n') +
    '\n\n应附材料：' +
    d.evidence
  return (
    <Modal title={d.title} sub={d.id + ' · 模拟交付台账'} close={close}>
      <Details
        rows={[
          ['榜单或交付要求', d.goal],
          ['验收凭证', d.evidence],
        ]}
      />
      <div className="ac-sub">
        <h3>交付草稿</h3>
        <ol>
          {d.draft.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <Btn
          onClick={() => download(d.id + '-' + file.version + '.md', draft, 'text/markdown;charset=utf-8')}
        >
          <Download />
          下载草稿
        </Btn>
      </div>
      <div className="ac-formgrid">
        <Field label="材料版本">
          <input
            value={file.version}
            maxLength={60}
            onChange={(e) => set({ ...file, version: e.target.value })}
          />
        </Field>
        <Field label="责任岗位">
          <input
            value={file.owner}
            maxLength={60}
            onChange={(e) => set({ ...file, owner: e.target.value })}
          />
        </Field>
        <Field label="演示审核状态">
          <select value={file.status} onChange={(e) => set({ ...file, status: e.target.value })}>
            {steps.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="本地佐证附件（单份 ≤350 KB）">
        <input type="file" onChange={add} disabled={busy} />
      </Field>
      {file.attachments.length > 0 && (
        <ul>
          {file.attachments.map((a, i) => (
            <li key={i}>
              <a download={a.name} href={a.body}>
                {a.name}
              </a>{' '}
              <button
                className="textbtn"
                onClick={() => set({ ...file, attachments: file.attachments.filter((_, n) => n !== i) })}
              >
                移除
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="ac-note">
        附件和审核状态仅保存在当前浏览器。切换为已审核、申请、受理、授权或已登记时，需要关联佐证附件。
      </p>
      <Btn
        kind="primary"
        disabled={busy || !file.owner.trim() || !file.version.trim()}
        onClick={() => {
          if (
            ['已审核', '申请', '受理', '授权', '已登记'].includes(file.status) &&
            !file.attachments.length
          ) {
            toast('请先关联佐证附件')
            return
          }
          if (save(file)) close()
        }}
      >
        保存模拟台账
      </Btn>
    </Modal>
  )
}
function MetricView({ m, r, children }: { m: Metric; r: MetricResult; children?: React.ReactNode }) {
  return (
    <>
      <div className="ac-summary">
        <div>
          <small>榜单目标</small>
          <b>{m.target}</b>
        </div>
        <div>
          <small>演示测算</small>
          <b>{r.value}</b>
        </div>
        <div>
          <small>企业实绩</small>
          <b>待现场审核</b>
        </div>
      </div>
      <Details
        rows={[
          ['责任岗位', m.owner],
          ['口径与算法', m.method],
          ['原始量与复算', r.math],
          ['基线期 / 评价期', r.base + ' / ' + r.period],
          ['来源与依赖', m.sources.join('、')],
          ['所需证据', m.expect],
          ['证据状态', r.reason || '本地模拟记录可复算；企业现场数据与验收签认待提供。'],
        ]}
      />
      {children}
      <h3 className="ac-section-title">
        参与核对的记录 <small>{r.rows.length} 条</small>
      </h3>
      {r.rows.length ? (
        <div className="tablewrap ac-record-table">
          <table>
            <thead>
              <tr>
                <th>编号</th>
                <th>报告期</th>
                <th>原始量 / 记录摘要</th>
              </tr>
            </thead>
            <tbody>
              {r.rows.map((v, i) => (
                <tr key={v.id + i}>
                  <td className="code">{v.id}</td>
                  <td>{v.period}</td>
                  <td>{v.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>暂无可核对记录。{m.expect}待提供。</Empty>
      )}
    </>
  )
}
export function Acceptance({ q }: { q: URLSearchParams }) {
  const [local, setLocal] = useState(loadLocal)
  useEffect(() => {
    function sync(e: Event) {
      if (!(e instanceof StorageEvent) || !e.key || e.key === key) setLocal(loadLocal())
    }
    window.addEventListener('storage', sync)
    window.addEventListener('xiqiang:reset', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('xiqiang:reset', sync)
    }
  }, [])
  const [group, setGroup] = useState('全部领域'),
    [search, setSearch] = useState(''),
    [batch, setBatch] = useState(''),
    [editing, setEditing] = useState<Deliverable | null>(null)
  const logs = useConsumerLogs(),
    quarterly = getQuarterlyReports(),
    toast = useToast()
  const scoped = batch ? logs.filter((l) => l.batch === batch) : logs
  const results = new Map(metrics.map((m) => [m.id, measure(m.id, scoped, quarterly, local.alertMode)]))
  const missingIds = metrics.filter((m) => results.get(m.id)?.state === '待补证')
  const filter =
    q.get('filter') === 'missing' ? '待补证' : q.get('filter') === 'ready' ? '可测算' : '全部证据'
  const tab = q.get('tab') || 'metrics',
    focus = metrics.find((m) => m.id === q.get('metric'))
  const update = (params: Record<string, string>) => go('acceptance', { ...Object.fromEntries(q), ...params })
  function persist(next: LocalState) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setLocal(next)
      toast('演示记录已保存')
      return true
    } catch {
      toast('浏览器未能保存，请缩小附件或允许本地存储')
      return false
    }
  }
  const rows = metrics.filter(
    (m) =>
      (group === '全部领域' || m.group === group) &&
      (!search ||
        [m.title, m.target, m.owner, ...m.sources]
          .join(' ')
          .toLowerCase()
          .includes(search.trim().toLowerCase())) &&
      (filter === '全部证据' || (filter === '待补证') === (results.get(m.id)?.state === '待补证')),
  )
  const [deliveryGroup, setDeliveryGroup] = useState('全部成果')
  return (
    <div className="accept-view">
      <Head
        title="项目考核与验收"
        sub="安徽曦强乳业集团有限公司 · AI4S 驱动乳业品质与生产微观机理研究及全链路智慧乳业示范项目"
      />
      <div className="statrow">
        <Stat label="榜单金额" value="1,500" unit="万元" />
        <Stat label="考核指标" value={metrics.length} unit="项" />
        <Stat label="模拟数据待补证" value={missingIds.length} unit="项" />
      </div>
      <Tabs
        items={['metrics', 'deliverables', 'interfaces'].map((v, i) => [v, periods[i]])}
        value={tab}
        on={(v) => update({ tab: v, metric: '' })}
      />
      {tab === 'deliverables' ? (
        <>
          <Panel title="成果、资质与履约台账" sub="查看技术草稿、维护材料版本与责任岗位，关联本机模拟佐证。">
            <div className="ac-filters">
              <Field label="交付类别">
                <select value={deliveryGroup} onChange={(e) => setDeliveryGroup(e.target.value)}>
                  {['全部成果', '成果交付', '人才与资质', '推广与运维'].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="ac-deliveries">
              {deliverables
                .filter((d) => deliveryGroup === '全部成果' || d.group === deliveryGroup)
                .map((d) => (
                  <button className="ac-delivery" key={d.id} onClick={() => setEditing(d)}>
                    <FileText />
                    <span>
                      <small>
                        {d.id} · {local.items[d.id]?.version || d.version}
                      </small>
                      <b>{d.title}</b>
                      <em>{d.goal}</em>
                      <small>
                        {local.items[d.id]?.owner || d.owner} · {local.items[d.id]?.status || '待核验'} · 附件{' '}
                        {local.items[d.id]?.attachments.length || 0} 份
                      </small>
                    </span>
                    <ArrowUpRight size={15} />
                  </button>
                ))}
            </div>
          </Panel>
          <Panel title="复制实施与运营交接" sub="机理模型订阅 ＋ 平台服务 ＋ 定制化运维">
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>交接事项</th>
                    <th>曦强示范产线</th>
                    <th>省内示例乳企</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['机理模型订阅', '记录 FERM-PH 版本、工况与验证批次', '复用同版本，重新建立现场留出批次'],
                    ['数据接入与映射', '核对 F-02、PH01、RY-03', '映射 V101、PH_VALUE 与本地配方版本'],
                    ['现场校准', '演示校准记录 CAL-1124', '提供参考批次、温度测点偏差与相同终点定义'],
                    ['培训与试运行', '核对值班岗位、训练记录和验收单', '实施本地岗位演练并归档培训签收'],
                    ['定制化运维', '故障核查与工单复核', '确定运维责任、响应时限和现场交接清单'],
                  ].map((a) => (
                    <tr key={a[0]}>
                      {a.map((c) => (
                        <td key={c}>{c}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Btn onClick={() => go('research', { tab: 'services' })}>查看模型订阅与校准</Btn>
          </Panel>
        </>
      ) : tab === 'interfaces' ? (
        <Panel
          title="七类企业数据接口"
          sub="按指标反查所需字段、来源岗位与补证责任。财务、法务及人资签认材料由责任部门单独提供。"
        >
          <div className="ac-interfaces">
            {sourceDefs.map((s) => {
              const ext = interfaceMap[s.id as SourceId]
              return (
                <article key={s.id}>
                  <div className="ac-line">
                    <Layers3 />
                    <h3>{s.name}</h3>
                    <span className="code">{s.id}</span>
                  </div>
                  <Details
                    rows={[
                      ['责任岗位', ext.owner],
                      ['关联键', s.key],
                      ['接入方式 / 周期', s.mode + ' / ' + s.freq],
                      ['关键字段', ext.extra],
                      ['示例记录', s.example],
                      ['缺失影响', ext.missing],
                    ]}
                  />
                  <div className="ac-tags">
                    {metrics
                      .filter((m) => m.sources.includes(s.id as SourceId))
                      .map((m) => (
                        <button key={m.id} onClick={() => update({ tab: 'metrics', metric: m.id })}>
                          {m.title}
                        </button>
                      ))}
                  </div>
                </article>
              )
            })}
          </div>
        </Panel>
      ) : (
        <Panel
          title="考核指标与原始记录"
          sub={
            '选择指标查看口径、基线和原始量。消费服务样本：' +
            (batch || '全部演示批次') +
            '。企业实绩待现场审核。'
          }
        >
          <div className="ac-filters">
            <Field label="业务领域">
              <select value={group} onChange={(e) => setGroup(e.target.value)}>
                {['全部领域', ...metricGroups].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="证据状态">
              <select
                value={filter}
                onChange={(e) =>
                  update({
                    filter:
                      e.target.value === '待补证' ? 'missing' : e.target.value === '可测算' ? 'ready' : '',
                  })
                }
              >
                {states.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="搜索指标">
              <div className="ac-search">
                <Search size={15} />
                <input
                  placeholder="指标、接口或责任岗位"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </Field>
          </div>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>指标 / 领域</th>
                  <th>榜单目标</th>
                  <th>演示测算</th>
                  <th>企业实绩</th>
                  <th>证据状态</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const v = results.get(m.id)!
                  return (
                    <tr key={m.id}>
                      <td>
                        <button className="textbtn ac-metric" onClick={() => update({ metric: m.id })}>
                          {m.title}
                        </button>
                        <small className="ac-dim">
                          {m.group} · {m.owner}
                        </small>
                      </td>
                      <td>{m.target}</td>
                      <td>
                        <button
                          className="textbtn numeric"
                          aria-label={'核对' + m.title + '原始记录'}
                          onClick={() => update({ metric: m.id })}
                        >
                          {v.value}
                        </button>
                      </td>
                      <td>待现场审核</td>
                      <td>
                        <Badge tone={v.state === '待补证' ? 'amber' : 'mint'}>{v.state}</Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {!rows.length && <Empty>当前筛选条件没有匹配指标。</Empty>}
        </Panel>
      )}
      {focus && (
        <Modal title={focus.title} sub={focus.group + ' · 考核证据明细'} close={() => update({ metric: '' })}>
          <MetricView m={focus} r={results.get(focus.id)!}>
            {focus.id === 'alert' && (
              <Field label="演示验收口径">
                <select
                  value={local.alertMode}
                  onChange={(e) => persist({ ...local, alertMode: e.target.value })}
                >
                  <option value="accuracy">V1　全部已复核样本准确率</option>
                  <option value="precision">V2　已发出预警命中率</option>
                </select>
              </Field>
            )}
            {focus.id === 'raw' && (
              <RawStandards saved={local.raw} save={(raw) => persist({ ...local, raw })} />
            )}
            {focus.group === '消费服务' && (
              <Field label="消费服务样本范围">
                <select value={batch} onChange={(e) => setBatch(e.target.value)}>
                  <option value="">全部演示批次</option>
                  {batches.map((b) => (
                    <option key={b.id}>{b.id}</option>
                  ))}
                </select>
              </Field>
            )}
            {focus.id === 'allergy' && (
              <section className="ac-sub">
                <h3>过敏提示人工核验</h3>
                {scoped
                  .filter((a) => a.kind === 'answer' && a.allergen && inServicePeriod(a.date))
                  .map((a) => (
                    <article className="ac-review" key={a.id}>
                      <b>
                        {a.id} · {a.labelId}
                      </b>
                      <p>{a.answer}</p>
                      <p>标签原文　{a.expectedAllergen || '待补标签原文'}</p>
                      <div>
                        <Btn
                          disabled={!a.expectedAllergen || a.correct === true}
                          onClick={() => reviewConsumerLog(a.id, true)}
                        >
                          核对一致
                        </Btn>{' '}
                        <Btn
                          disabled={!a.expectedAllergen || a.correct === false}
                          onClick={() => reviewConsumerLog(a.id, false)}
                        >
                          核对不一致
                        </Btn>
                      </div>
                    </article>
                  ))}
              </section>
            )}
            {focus.id === 'quarter' && <Btn onClick={() => go('demand')}>查看反馈与季度报告</Btn>}
            {focus.id === 'team' && (
              <Btn
                onClick={() => {
                  update({ tab: 'deliverables', metric: '' })
                  setEditing(deliverables.find((d) => d.id === 'TEAM-01')!)
                }}
              >
                查看团队引进材料清单
              </Btn>
            )}
          </MetricView>
        </Modal>
      )}
      {editing && (
        <DeliveryView
          d={editing}
          stored={local.items[editing.id]}
          close={() => setEditing(null)}
          save={(v) => persist({ ...local, items: { ...local.items, [editing.id]: v } })}
        />
      )}
    </div>
  )
}
