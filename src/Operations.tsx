import { useEffect, useState } from 'react'
import {
  Check,
  ClipboardCheck,
  ClipboardList,
  Factory,
  FileCheck2,
  History,
  Play,
  ScanLine,
  ShieldCheck,
  TriangleAlert,
  Wrench,
} from 'lucide-react'
import { api, equipmentSeries, LIVE, machines, MODEL, type State } from './data'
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
import { Legend, SimpleChart, Trend } from './charts'
export function TrendPanel({ compact = false }: { compact?: boolean }) {
  const [metric, setMetric] = useState<'pH' | '温度'>('pH'),
    [replay, setReplay] = useState(100)
  useEffect(() => {
    if (replay >= 100) return
    const t = window.setTimeout(() => setReplay((p) => Math.min(100, p + 12)), 135)
    return () => clearTimeout(t)
  }, [replay])
  return (
    <Panel
      className="trendpanel"
      title={compact ? '发酵过程监测' : '发酵批次过程曲线'}
      sub={'F-02 · ' + LIVE}
      action={
        <div className="seg small">
          {(['pH', '温度'] as const).map((m) => (
            <button key={m} onClick={() => setMetric(m)} className={metric === m ? 'active' : ''}>
              {m}
            </button>
          ))}
        </div>
      }
    >
      <div className="charttools">
        <Legend metric={metric} />
        <button
          className="chartplay"
          onClick={() => setReplay(0)}
          disabled={replay < 100}
          aria-label="回放趋势"
        >
          <Play size={12} />
          {replay < 100 ? '回放中' : '回放'}
        </button>
      </div>
      <Trend metric={metric} height={compact ? 155 : 265} replay={replay} />
    </Panel>
  )
}
export function Alerts({ onlyOpen = false }: { onlyOpen?: boolean }) {
  const s = useBusiness(),
    toast = useToast(),
    [review, setReview] = useState(false),
    [note, setNote] = useState('')
  if (onlyOpen && s.stage === '已关闭')
    return (
      <>
        <Head title="工艺预警" sub="当前筛选为待处理预警。" />
        <Panel title="待处理预警">
          <Empty>当前班次的预警已全部处置。</Empty>
          <Btn onClick={() => go('alerts')}>查看已关闭记录</Btn>
        </Panel>
      </>
    )
  const action = () => {
    if (s.stage === '待确认') {
      api.confirm()
      toast('已确认预警，可以派发设备核查工单')
    } else if (s.stage === '待派单') {
      api.createOrder()
      toast('已生成工单 ' + api.getSnapshot().orderId)
    } else if (s.stage === '待复核') setReview(true)
    else go('assets', { tab: 'orders', id: 'F-02' })
  }
  const label =
    s.stage === '待确认'
      ? '确认预警'
      : s.stage === '待派单'
        ? '生成设备核查工单'
        : s.stage === '待复核'
          ? '填写复核意见'
          : '查看关联工单'
  return (
    <>
      <Head title="工艺预警" sub="查看异常的观测依据，跟踪设备核查与工艺复核。">
        <Btn onClick={() => go('mechanisms', { model: 'alerts', batch: LIVE })}>查看预测依据</Btn>
      </Head>
      <Panel title="本批关联研究证据" sub={LIVE + ' · 当前模型 ' + MODEL}>
        <div className="actions">
          <Btn onClick={() => go('research', { tab: 'validate', evidence: 'ST-01' })}>ST-01 模拟小试</Btn>
          <Btn onClick={() => go('research', { tab: 'records' })}>
            查看留出验证快照（{s.experiments.filter((e) => e.model === MODEL).length}）
          </Btn>
        </div>
        <p>同配方与设备的历史验证提供模型依据。本批实测终点待补录，设备核查状态为{s.stage}。</p>
      </Panel>
      <div className={'notice ' + (s.stage === '已关闭' ? 'ok' : '')}>
        <div className="noticeicon">{s.stage === '已关闭' ? <ShieldCheck /> : <TriangleAlert />}</div>
        <div>
          <div className="titleline">
            <h2>发酵终点预计延后 18 分钟</h2>
            <Badge tone={s.stage === '已关闭' ? 'mint' : 'amber'}>{s.stage}</Badge>
          </div>
          <p>一号车间 · F-02　|　{LIVE}　|　11:20 触发</p>
        </div>
        <Btn kind="primary" onClick={action}>
          {label}
        </Btn>
      </div>
      <div className="statrow">
        <Stat label="计划终点" value="12:00" />
        <Stat label="模型预测终点" value="12:18" />
        <Stat label="已观测至" value="11:20" />
      </div>
      <div className="grid wideleft">
        <TrendPanel />
        <Panel title="预警依据" action={<ScanLine className="panelicon" />}>
          <Details
            rows={[
              ['模型版本', MODEL],
              ['已观测事实', '实测 pH 下降速度慢于历史参考带。'],
              ['模型推断', '按当前轨迹达到目标酸度的时间将晚于计划。'],
              ['待核查因素', '温度测点偏差、原奶批次差异或工况波动。'],
              ['复核建议', '对比独立温度记录及过程样品。'],
            ]}
          />
        </Panel>
      </div>
      <Panel
        title="处置时间线"
        sub="检验放行状态独立记录在对应生产批次中。"
        action={<History className="panelicon" />}
      >
        <div className="timeline">
          {s.logs.map((e, i) => (
            <div key={i}>
              <i />
              <time>{e.at}</time>
              <span>
                <b>{e.by}</b>
                <p>{e.text}</p>
              </span>
            </div>
          ))}
        </div>
      </Panel>
      {review && (
        <Modal title="工艺复核" sub={'关联工单 ' + s.orderId} close={() => setReview(false)}>
          <Details rows={[['设备检查结果', s.finding]]} />
          <Field label="复核意见">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="记录判断依据及后续观察安排"
            />
          </Field>
          <Btn
            kind="primary"
            disabled={!note.trim()}
            onClick={() => {
              api.review(note)
              setReview(false)
              toast('预警已关闭，复核意见已归档')
            }}
          >
            <Check />
            完成复核并关闭预警
          </Btn>
        </Modal>
      )}
    </>
  )
}
export function orderStage(s: State) {
  return s.stage === '已关闭'
    ? '已归档'
    : s.stage === '待复核'
      ? '待工艺复核'
      : s.stage === '核查中'
        ? '执行中'
        : '待接单'
}
export function Assets({ q }: { q: URLSearchParams }) {
  const s = useBusiness(),
    toast = useToast(),
    tab = q.get('tab') || 'list',
    id = q.get('id') || 'F-02',
    m = machines.find((x) => x.id === id) || machines[0]
  const [inspect, setInspect] = useState(false),
    [note, setNote] = useState(''),
    [hist, setHist] = useState(false)
  const set = (t: string, machine = m.id) => go('assets', { tab: t, id: machine })
  const { labels, values: vals, reference: ref } = equipmentSeries(m.id)
  return (
    <>
      <Head title="设备运维" sub="按设备查看运行状态、关联批次和维护工单。" />
      <Tabs
        items={[
          ['list', '设备台账'],
          ['detail', '设备详情'],
          ['orders', '运维工单'],
        ]}
        value={tab}
        on={(v) => set(v)}
      />
      {tab === 'list' ? (
        <div className="machinegrid">
          {machines.map((x) => (
            <button className="machinecard" key={x.id} onClick={() => set('detail', x.id)}>
              <div className="cardtop">
                <span className="tileicon">
                  <Factory />
                </span>
                <Badge tone={x.status === '待机' ? 'gray' : 'mint'} dot>
                  {x.status}
                </Badge>
              </div>
              <h2>{x.name}</h2>
              <span className="code muted">
                {x.id} · {x.zone}
              </span>
              <div className="machinefoot">
                <small>{x.metric}</small>
                <b>
                  {equipmentSeries(x.id).values.at(-1)?.toFixed(1)} {x.unit}
                </b>
              </div>
            </button>
          ))}
        </div>
      ) : tab === 'detail' ? (
        <>
          <div className="panel batch-banner">
            <span className="tileicon">
              <Factory />
            </span>
            <div>
              <small>
                {m.zone} · {m.type}
              </small>
              <h2>
                {m.name} <span className="code">{m.id}</span>
              </h2>
            </div>
            <select aria-label="选择设备" value={m.id} onChange={(e) => set('detail', e.target.value)}>
              {machines.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.id} · {x.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid wideleft">
            <Panel
              title={m.id === 'HX-01' ? '换热效率与劣化趋势' : '设备运行趋势'}
              sub={m.metric + ' · ' + m.unit + '　实线为实测，虚线为同工况参考基线'}
            >
              <SimpleChart labels={labels} values={vals} reference={ref} unit={m.unit} />
            </Panel>
            <Panel title="运行档案">
              <Details
                rows={[
                  ['设备编码', m.id],
                  ['运行状态', <Badge>{m.status}</Badge>],
                  ['监测模型', m.id === 'HX-01' ? '换热效率劣化模型 1.2' : '工况监测 1.0'],
                  [
                    '关联批次',
                    m.id === 'F-02' ? (
                      <button className="textbtn" onClick={() => go('trace', { batch: LIVE })}>
                        {LIVE}
                      </button>
                    ) : (
                      '本演示无在产批次'
                    ),
                  ],
                  [
                    '核查工单',
                    m.id === 'F-02' && s.orderId ? (
                      <button className="textbtn" onClick={() => set('orders')}>
                        {s.orderId}
                      </button>
                    ) : (
                      '无待办'
                    ),
                  ],
                ]}
              />
            </Panel>
          </div>
          <Panel title="保养与设备历史">
            {m.id === 'F-02' ? (
              <>
                <div className="eventrow">
                  <Wrench />
                  <div>
                    <b>温控组件例行检查</b>
                    <p>2026-11-18 · 基准探头和接线复核完成</p>
                  </div>
                </div>
                {s.mapped && (
                  <div className="eventrow">
                    <FileCheck2 />
                    <div>
                      <b>历史测点校验已关联</b>
                      <p>2026-11-22 · 原导入编码 F02 · EAM-1122</p>
                    </div>
                  </div>
                )}
                {s.orderId && (
                  <div className="eventrow">
                    <ClipboardCheck />
                    <button className="textbtn" onClick={() => set('orders')}>
                      {s.orderId} · 温度测点核查
                    </button>
                  </div>
                )}
              </>
            ) : m.id === 'HX-01' ? (
              <button className="eventrow linkrow" onClick={() => setHist(true)}>
                <Wrench />
                <div>
                  <b>换热板清洗</b>
                  <p>2026-11-19 · WO-20261119-01</p>
                </div>
              </button>
            ) : (
              <p className="muted">已完成基础建档，当前无维护事件。</p>
            )}
          </Panel>
        </>
      ) : (
        <Panel title="运维工单" sub={'共 ' + (s.orderId ? 2 : 1) + ' 张工单'}>
          <div className="orderlist">
            {s.orderId && (
              <div className="orderbox">
                <div className="titleline">
                  <ClipboardList />
                  <h3>核查 F-02 温度测点</h3>
                  <Badge tone={s.stage === '已关闭' ? 'mint' : 'amber'}>{orderStage(s)}</Badge>
                </div>
                <p className="code muted">
                  {s.orderId} · {LIVE}
                </p>
                {s.finding && <p>设备检查结果　{s.finding}</p>}
                {s.review && <p>工艺复核　{s.review}</p>}
                {s.stage === '待接单' ? (
                  <Btn
                    kind="primary"
                    onClick={() => {
                      api.accept()
                      toast('已接单，等待录入检查结果')
                    }}
                  >
                    接单
                  </Btn>
                ) : s.stage === '核查中' ? (
                  <Btn kind="primary" onClick={() => setInspect(true)}>
                    录入检查结果
                  </Btn>
                ) : (
                  <Btn onClick={() => go('alerts')}>
                    {s.stage === '待复核' ? '前往工艺复核' : '查看处置记录'}
                  </Btn>
                )}
              </div>
            )}
            <button className="orderbox linkrow" onClick={() => setHist(true)}>
              <div>
                <div className="titleline">
                  <Wrench />
                  <h3>换热板清洗</h3>
                  <Badge tone="gray">已归档</Badge>
                </div>
                <p className="code muted">WO-20261119-01 · HX-01</p>
              </div>
            </button>
          </div>
        </Panel>
      )}
      {inspect && (
        <Modal title="设备检查结果" sub={s.orderId + ' · F-02'} close={() => setInspect(false)}>
          <Field label="现场检查结果">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="录入独立复测结果、观察事实与处理记录"
            />
          </Field>
          <Btn
            kind="primary"
            disabled={!note.trim()}
            onClick={() => {
              api.inspect(note)
              setInspect(false)
              toast('已提交设备检查结果，等待工艺复核')
            }}
          >
            提交检查结果
          </Btn>
        </Modal>
      )}
      {hist && (
        <Modal title="换热板清洗" sub="历史维护记录" close={() => setHist(false)}>
          <Details
            rows={[
              ['工单', 'WO-20261119-01'],
              ['设备', 'HX-01 · 一号板式换热器'],
              ['日期', '2026-11-19'],
              ['结果', '完成换热板清洗并复测换热效率。'],
              ['复核人', '设备工程师 · 示范班组'],
            ]}
          />
        </Modal>
      )}
    </>
  )
}
