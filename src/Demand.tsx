import { useState } from 'react'
import { FileDown, FlaskConical, Tags } from 'lucide-react'
import { api, feedback, sales, type RecipeTask } from './data'
import {
  Badge,
  Btn,
  changeQuery,
  Details,
  Empty,
  Field,
  go,
  Head,
  Modal,
  Panel,
  Stat,
  useBusiness,
  useToast,
} from './ui'
import { SimpleChart } from './charts'
export function Demand({ q }: { q: URLSearchParams }) {
  const s = useBusiness(),
    toast = useToast(),
    product = q.get('product') || '',
    channel = q.get('channel') || '',
    from = q.get('from') || '2026-11-25',
    to = q.get('to') || '2026-11-30',
    tag = q.get('tag') || ''
  const [picked, setPicked] = useState<string[]>([]),
    [form, setForm] = useState(false),
    [target, setTarget] = useState('降低尖锐酸感，保留原味酸奶的顺滑度。'),
    [measure, setMeasure] = useState('酸感强度、顺滑度与整体接受度'),
    [recipe, setRecipe] = useState('RY-03'),
    [candidate, setCandidate] = useState('RY-04A'),
    [saved, setSaved] = useState<RecipeTask | null>(null)
  const scoped = <T extends { date: string; channel: string; product: string }>(rows: T[]) =>
    rows.filter(
      (r) =>
        (!product || r.product === product) &&
        (!channel || r.channel === channel) &&
        r.date >= from &&
        r.date <= to,
    )
  const base = scoped(feedback),
    volume = scoped(sales),
    shown = base.filter((f) => !tag || f.tag === tag),
    scopeIds = picked.filter((id) => shown.some((f) => f.id === id)),
    tags = Object.entries(
      base.reduce<Record<string, number>>((a, f) => ({ ...a, [f.tag]: (a[f.tag] || 0) + 1 }), {}),
    ).sort((a, b) => b[1] - a[1]),
    dates = [...new Set(volume.map((v) => v.date))].sort()
  const set = (k: string, v: string) => {
    setPicked([])
    changeQuery(q, k, v, 'demand')
  }
  const [quarter, setQuarter] = useState('2026-Q4'),
    [exporting, setExporting] = useState(false)
  async function report() {
    if (exporting) return
    setExporting(true)
    try {
      const { exportQuarterly } = await import('./quarterly')
      await exportQuarterly(quarter, product, channel, tag)
      toast('季度科学报告 PDF 已导出并登记')
    } catch (e) {
      toast(e instanceof Error ? e.message : '报告导出失败')
    } finally {
      setExporting(false)
    }
  }
  return (
    <>
      <Head title="需求分析" sub="从渠道销量和匿名口感反馈，追踪到下一轮配方打样。">
        <select aria-label="报告季度" value={quarter} onChange={(e) => setQuarter(e.target.value)}>
          {['2026-Q1', '2026-Q2', '2026-Q3', '2026-Q4'].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <Btn onClick={report} disabled={exporting} title="按完整季度和产品、渠道、口感筛选导出">
          <FileDown />
          {exporting ? '生成中…' : '导出季度科学报告（PDF）'}
        </Btn>
      </Head>
      <div className="panel filters">
        <select aria-label="筛选产品" value={product} onChange={(e) => set('product', e.target.value)}>
          <option value="">全部产品</option>
          {['原味酸奶', '轻甜酸奶'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select aria-label="筛选渠道" value={channel} onChange={(e) => set('channel', e.target.value)}>
          <option value="">全部渠道</option>
          {['商超', '订奶到户', '校园'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input
          aria-label="开始日期"
          type="date"
          value={from}
          max={to}
          onChange={(e) => set('from', e.target.value)}
        />
        <span>至</span>
        <input
          aria-label="结束日期"
          type="date"
          value={to}
          min={from}
          onChange={(e) => set('to', e.target.value)}
        />
      </div>
      <div className="statrow">
        <Stat label="区间销量" value={volume.reduce((a, b) => a + b.cases, 0)} unit="箱" />
        <Stat label="匿名反馈" value={base.length} unit="条" />
        <Stat
          label="打样任务"
          value={s.tasks.filter((t) => t.ids.some((i) => base.some((f) => f.id === i))).length}
          unit="项"
        />
      </div>
      <div className="grid wideleft">
        <Panel title="渠道销量" sub="按销售日期汇总 · 箱">
          {dates.length ? (
            <SimpleChart
              labels={dates.map((d) => d.slice(5))}
              values={dates.map((d) => volume.filter((r) => r.date === d).reduce((a, v) => a + v.cases, 0))}
              bars
              height={174}
            />
          ) : (
            <Empty>此区间暂无销量记录。</Empty>
          )}
        </Panel>
        <Panel title="口感标签" sub="选择标签查看对应的匿名原始反馈。">
          <div className="tags">
            <button className={!tag ? 'sel' : ''} onClick={() => set('tag', '')}>
              全部 {base.length}
            </button>
            {tags.map(([t, n]) => (
              <button key={t} className={tag === t ? 'sel' : ''} onClick={() => set('tag', t)}>
                {t} <b>{n}</b>
              </button>
            ))}
          </div>
          {tag && (
            <p className="evidencehint">
              <Tags size={16} />
              当前标签占本筛选范围的 {base.length ? Math.round((shown.length / base.length) * 100) : 0}%
            </p>
          )}
        </Panel>
      </div>
      <Panel
        title="匿名口感反馈"
        sub={'当前 ' + shown.length + ' 条 · 已选 ' + scopeIds.length + ' 条'}
        action={
          <Btn kind="primary" disabled={!scopeIds.length} onClick={() => setForm(true)}>
            <FlaskConical />
            发起配方打样
          </Btn>
        }
      >
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>选择</th>
                <th>产品 / 渠道</th>
                <th>原始反馈</th>
                <th>标签</th>
                <th>日期</th>
                <th>关联批次</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((f) => (
                <tr key={f.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={'选择 ' + f.id}
                      checked={scopeIds.includes(f.id)}
                      onChange={(e) =>
                        setPicked(e.target.checked ? [...picked, f.id] : picked.filter((x) => x !== f.id))
                      }
                    />
                  </td>
                  <td>
                    {f.product} / {f.channel}
                  </td>
                  <td>{f.body}</td>
                  <td>
                    <Badge tone={f.tag === '偏酸' ? 'amber' : 'mint'}>{f.tag}</Badge>
                  </td>
                  <td>{f.date.slice(5)}</td>
                  <td>
                    <button className="textbtn code" onClick={() => go('trace', { batch: f.batch })}>
                      {f.batch}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <Empty>此筛选范围暂无反馈。</Empty>}
        </div>
      </Panel>
      {form && (
        <Modal
          title="创建配方打样任务"
          sub={'关联匿名反馈 ' + scopeIds.length + ' 条'}
          close={() => setForm(false)}
        >
          <p className="infobox">
            消费与配方适配模型 1.0 · 根据所选口感标签，安排现行配方与候选配方的小试及感官对照。
          </p>
          <div className="grid">
            <Field label="当前配方">
              <select value={recipe} onChange={(e) => setRecipe(e.target.value)}>
                <option>RY-03</option>
                <option>RY-02</option>
              </select>
            </Field>
            <Field label="候选配方">
              <select value={candidate} onChange={(e) => setCandidate(e.target.value)}>
                <option>RY-04A</option>
                <option>RY-04B</option>
              </select>
            </Field>
          </div>
          <Field label="打样目标">
            <textarea value={target} onChange={(e) => setTarget(e.target.value)} />
          </Field>
          <Field label="感官评价指标">
            <input value={measure} onChange={(e) => setMeasure(e.target.value)} />
          </Field>
          <Btn
            kind="primary"
            disabled={!target.trim() || !measure.trim()}
            onClick={() => {
              const products = [
                ...new Set(shown.filter((f) => scopeIds.includes(f.id)).map((f) => f.product)),
              ]
              const t = api.newTask({
                ids: scopeIds,
                title: products.join('与') + '口感优化',
                recipe,
                candidate,
                target,
                measure,
              })
              setForm(false)
              setPicked([])
              setSaved(t)
              toast('打样任务已同步至科研工作台')
            }}
          >
            保存打样任务
          </Btn>
        </Modal>
      )}
      {saved && (
        <Modal title="打样任务已创建" sub={saved.id} close={() => setSaved(null)}>
          <Details
            rows={[
              ['研究任务', saved.title],
              ['候选配方', saved.candidate],
              ['样本量', saved.ids.length + ' 条反馈'],
            ]}
          />
          <Btn kind="primary" onClick={() => go('research', { tab: 'tasks' })}>
            在科研工作台查看
          </Btn>
        </Modal>
      )}
    </>
  )
}
