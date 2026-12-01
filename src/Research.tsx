import { useEffect, useState } from 'react'
import { Beaker, ChevronRight, FileCheck2, FlaskConical, Microscope, Play, Save } from 'lucide-react'
import {
  api,
  batches,
  benchTrial,
  feedback,
  findExperimentFor,
  holdouts,
  MODEL,
  selectedHoldoutIds,
  timeOf,
  validate,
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
export function Research({ q }: { q: URLSearchParams }) {
  const s = useBusiness(),
    toast = useToast(),
    tab = q.get('tab') || 'validate'
  const ids = selectedHoldoutIds(q.get('samples'))
  const open = (target: string, params: Record<string, string> = {}) =>
    go('research', { tab: target, samples: q.get('samples') || '', ...params })
  const [ran, setRan] = useState(false),
    [busy, setBusy] = useState(false),
    [site, setSite] = useState('曦强示范产线'),
    [version, setVersion] = useState(MODEL)
  const result = validate(ids)
  const evidence = q.get('evidence') === benchTrial.id,
    experiment = s.experiments.find((e) => e.id === q.get('experiment')),
    task = s.tasks.find((t) => t.id === q.get('task'))
  function setIds(next: string[]) {
    setBusy(false)
    const canonical = selectedHoldoutIds(next.join(','))
    open('validate', { samples: canonical.length === holdouts.length ? '' : canonical.join(',') || 'none' })
  }
  useEffect(() => {
    if (!busy) return
    const timer = window.setTimeout(() => {
      setBusy(false)
      setRan(true)
      toast('验证完成，已计算同批次的两组误差')
    }, 620)
    return () => clearTimeout(timer)
  }, [busy, toast])
  const saved = Boolean(findExperimentFor(ids, s.experiments))
  return (
    <>
      <Head title="科研工作台" sub="将机理假设、批次数据和小试证据连接到模型版本。" />
      <Tabs
        items={[
          ['validate', '模型验证'],
          ['records', '实验记录'],
          ['tasks', '配方打样'],
          ['services', '模型服务'],
        ]}
        value={tab}
        on={(v) => open(v)}
      />
      {tab === 'validate' ? (
        <>
          <div className="researchhero">
            <span className="researchicon">
              <Microscope />
            </span>
            <div>
              <small>工艺参数耦合模型 · {MODEL}</small>
              <h2>相同配方的酸奶，为什么到达目标酸度的时间不同？</h2>
              <p>基于 RY-03 配方与 F-02 发酵罐，对照计划终点、模型预测和实测记录。</p>
            </div>
          </div>
          <div className="grid wideleft">
            <Panel
              title="留出批次验证"
              sub={
                '校准批次 ' +
                batches.filter((b) => b.split === '校准' && b.recipe === 'RY-03').length +
                ' 个 · 当前可验证 ' +
                holdouts.length +
                ' 个，同批次计算平均绝对误差。'
              }
              action={<Badge tone="gray">模拟实验</Badge>}
            >
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>选择</th>
                      <th>留出批次</th>
                      <th>工艺计划</th>
                      <th>模型预测</th>
                      <th>实际终点</th>
                    </tr>
                  </thead>
                  <tbody>
                    {holdouts.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={'验证 ' + b.id}
                            checked={ids.includes(b.id)}
                            onChange={(e) =>
                              setIds(e.target.checked ? [...ids, b.id] : ids.filter((i) => i !== b.id))
                            }
                          />
                        </td>
                        <td className="code">{b.id}</td>
                        <td>{timeOf(b.planned)}</td>
                        <td>{timeOf(b.estimated)}</td>
                        <td>{timeOf(b.actual!)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="actions">
                <Btn kind="primary" disabled={!ids.length || busy} onClick={() => setBusy(true)}>
                  <Play />
                  {busy ? '正在校验批次…' : '运行演示验证'}
                </Btn>
                {ran && (
                  <Btn
                    disabled={!ids.length || saved || busy}
                    onClick={() => {
                      const e = api.saveExperiment(ids)
                      if (e) toast('实验记录已保存 · ' + e.id)
                    }}
                  >
                    <Save />
                    {saved ? '该组记录已保存' : '保存实验记录'}
                  </Btn>
                )}
              </div>
              {ran && (
                <div className="results" aria-live="polite">
                  <Stat label="所选样本" value={result.rows.length} unit="批" />
                  <Stat label="计划 MAE" value={ids.length ? result.planMAE.toFixed(2) : '—'} unit="分钟" />
                  <Stat label="模型 MAE" value={ids.length ? result.modelMAE.toFixed(2) : '—'} unit="分钟" />
                </div>
              )}
            </Panel>
            <Panel title="模型与试验证据" action={<FlaskConical className="panelicon" />}>
              <Details
                rows={[
                  ['机理假设', '温度轨迹与酸化进程有关，实际终点随批次条件变化。'],
                  ['输入', '过程 pH、温度、时间、配方版本'],
                  ['输出', '到达目标酸度的预测时刻'],
                  ['适用条件', '原味酸奶 · RY-03 · F-02 同类工况'],
                  ['预测来源', '固定版本的模拟预测样例'],
                  [
                    '小试证据',
                    <button className="textbtn" onClick={() => open('validate', { evidence: benchTrial.id })}>
                      ST-01 · 查看模拟小试
                    </button>,
                  ],
                ]}
              />
            </Panel>
          </div>
        </>
      ) : tab === 'records' ? (
        <Panel title="已保存实验" sub="实验快照保存所选批次、模型版本及两组误差。">
          {s.experiments.length ? (
            s.experiments.map((e) => (
              <button
                className="eventrow linkrow"
                key={e.id}
                onClick={() => open('records', { experiment: e.id })}
              >
                <FileCheck2 />
                <div>
                  <b>{e.id}</b>
                  <p>
                    {e.model} · {e.ids.length} 个验证批次 · 模型 MAE {e.modelMAE.toFixed(2)} 分钟
                  </p>
                </div>
                <ChevronRight size={18} />
              </button>
            ))
          ) : (
            <Empty>运行一次模型验证并保存，即可在这里查看实验快照。</Empty>
          )}
        </Panel>
      ) : tab === 'tasks' ? (
        <Panel
          title="配方打样任务"
          action={<Btn onClick={() => go('demand', { tag: '偏酸' })}>从反馈发起打样</Btn>}
        >
          {s.tasks.length ? (
            s.tasks.map((t) => (
              <button className="eventrow linkrow" key={t.id} onClick={() => open('tasks', { task: t.id })}>
                <Beaker />
                <div>
                  <b>{t.title}</b>
                  <p>
                    {t.id} · {t.recipe} 与 {t.candidate} · {t.ids.length} 条反馈
                  </p>
                </div>
                <Badge tone="amber">待打样</Badge>
              </button>
            ))
          ) : (
            <Empty>尚无打样任务。选择匿名口感反馈即可创建。</Empty>
          )}
        </Panel>
      ) : (
        <>
          <div className="grid wideleft">
            <Panel title="模型订阅与现场适配" sub="比较两套产线配置，记录当前订阅版本。">
              <div className="grid">
                <Field label="应用产线">
                  <select value={site} onChange={(e) => setSite(e.target.value)}>
                    <option>曦强示范产线</option>
                    <option>省内示例乳企</option>
                  </select>
                </Field>
                <Field label="可订阅版本">
                  <select value={version} onChange={(e) => setVersion(e.target.value)}>
                    <option>{MODEL}</option>
                    <option>FERM-PH 2.0</option>
                  </select>
                </Field>
              </div>
              <Details
                rows={[
                  ['可复用模型', '发酵终点预测 · 工艺参数耦合'],
                  [
                    '本地字段映射',
                    site === '曦强示范产线'
                      ? 'PH01 → 过程 pH，F-02 → 发酵罐'
                      : 'PH_VALUE → 过程 pH，V101 → 发酵罐',
                  ],
                  [
                    '校准记录',
                    site === '曦强示范产线'
                      ? 'CAL-1124 · 已用历史校准批次标定'
                      : '待现场提供配方、参考批次和传感器偏差',
                  ],
                  [
                    '运维工单',
                    site === '曦强示范产线' && s.orderId ? (
                      <button className="textbtn" onClick={() => go('assets', { tab: 'orders' })}>
                        {s.orderId}
                      </button>
                    ) : (
                      '当前无关联工单'
                    ),
                  ],
                  ['当前订阅', s.subs[site] || '尚未订阅'],
                ]}
              />
              <Btn
                kind="primary"
                disabled={s.subs[site] === version}
                onClick={() => {
                  api.subscribeModel(site, version)
                  toast('已更新当前产线的模型订阅')
                }}
              >
                {s.subs[site] === version ? '当前版本已订阅' : '订阅此版本'}
              </Btn>
            </Panel>
            <Panel title="项目成果规划" sub="以下为建设目标">
              <Details
                rows={[
                  ['平台', '1 套科研与智能管理平台'],
                  ['软件著作权申请', '2–3 项'],
                  ['发明专利申请', '1–2 项'],
                  ['科研与应用骨干', '8–10 名'],
                ]}
              />
            </Panel>
          </div>
        </>
      )}
      {evidence && (
        <Modal
          title={benchTrial.id + ' · ' + benchTrial.title}
          sub={'模拟小试记录 · ' + benchTrial.date}
          close={() => open('validate')}
        >
          <Details
            rows={[
              ['试验目的', benchTrial.purpose],
              ['对照记录', 'A 组 ' + timeOf(benchTrial.control) + ' 达到示例目标酸度'],
              ['对比记录', 'B 组 ' + timeOf(benchTrial.comparison) + ' 达到相同目标'],
              ['终点时间差', benchTrial.comparison - benchTrial.control + ' 分钟'],
              ['证据说明', benchTrial.note],
            ]}
          />
        </Modal>
      )}
      {experiment && (
        <Modal title="实验快照" sub={experiment.id} close={() => open('records')}>
          <Details
            rows={[
              ['时间', experiment.at],
              ['模型版本', experiment.model],
              ['留出批次', experiment.ids.join('、')],
              ['工艺计划 MAE', experiment.planMAE.toFixed(2) + ' 分钟'],
              ['模型 MAE', experiment.modelMAE.toFixed(2) + ' 分钟'],
            ]}
          />
        </Modal>
      )}
      {task && (
        <Modal title={task.title} sub={task.id + ' · 待打样'} close={() => open('tasks')}>
          <Details
            rows={[
              ['创建日期', task.date],
              ['当前 / 候选配方', task.recipe + ' / ' + task.candidate],
              ['打样目标', task.target],
              ['评价指标', task.measure],
              ['反馈证据', task.ids.map((i) => feedback.find((f) => f.id === i)?.body).join('　')],
            ]}
          />
        </Modal>
      )}
    </>
  )
}
