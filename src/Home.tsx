import {
  Activity,
  CheckCircle2,
  ChevronRight,
  Database,
  Factory,
  FlaskConical,
  Focus,
  Layers3,
  ListChecks,
  Maximize2,
  Microscope,
  Network,
  Play,
  ShieldCheck,
  TriangleAlert,
  Workflow,
  Wrench,
} from 'lucide-react'
import { batches, batchSeries, LIVE, machines, mappedCount, SHIPPED } from './data'
import { Btn, chain, go, Head, Panel, useBusiness } from './ui'
import { MiniTrend } from './charts'
import { TrendPanel } from './Operations'
import { profiles, type AgentId } from './agents/catalog'
import { Bot } from 'lucide-react'
import PlantScene from './visual/PlantScene'
export function Home({
  startTour,
  showTwin,
  launchAgent,
}: {
  startTour: () => void
  showTwin: () => void
  launchAgent: (id: AgentId) => void
}) {
  const s = useBusiness(),
    c = mappedCount(s),
    pct = ((100 * c.ok) / c.total).toFixed(1),
    open = s.stage !== '已关闭'
  const tasks = [
    ...(open
      ? [
          {
            name: s.stage === '待复核' ? '复核 F-02 设备检查结果' : '发酵终点预计延后',
            sub: 'F-02 · ' + (s.stage === '待确认' ? '预计偏差 18 分钟' : s.stage),
            icon: TriangleAlert,
            tone: 'gold',
            status: s.stage,
            act: () => go('alerts'),
          },
        ]
      : []),
    ...(!s.mapped
      ? [
          {
            name: '历史设备编码待映射',
            sub: '设备台账 · F02',
            icon: Network,
            tone: 'blue',
            status: '待映射',
            act: () => go('data', { tab: 'quality' }),
          },
        ]
      : []),
    ...(s.orderId && ['待接单', '核查中'].includes(s.stage)
      ? [
          {
            name: '核查 F-02 温度测点',
            sub: s.orderId,
            icon: Wrench,
            tone: 'mint',
            status: s.stage,
            act: () => go('assets', { tab: 'orders' }),
          },
        ]
      : []),
    ...s.tasks.slice(0, 1).map((t) => ({
      name: t.title,
      sub: t.id,
      icon: FlaskConical,
      tone: 'mint',
      status: '待打样',
      act: () => go('research', { tab: 'tasks' }),
    })),
  ]
  const samples = batchSeries(LIVE, 'pH').filter((x) => x.actual !== null),
    latestPH = samples.at(-1)!.actual!,
    latestTemp = batchSeries(LIVE, '温度').find((x) => x.t === 200)!.actual!
  const daily = [
    '2026-11-25',
    '2026-11-26',
    '2026-11-27',
    '2026-11-28',
    '2026-11-29',
    '2026-11-30',
    '2026-12-01',
  ]
  const metrics = [
    {
      name: '生产批次',
      val: String(batches.length).padStart(2, '0'),
      unit: '批',
      sub: '已完成 ' + (batches.length - 1) + ' 批',
      icon: Layers3,
      color: '#198c75',
      vals: daily.map((day) => batches.filter((b) => b.date <= day).length),
      act: () => go('trace', { tab: 'list' }),
    },
    {
      name: '在册设备',
      val: String(machines.length).padStart(2, '0'),
      unit: '台',
      sub: '运行与监测 4 台',
      icon: Factory,
      color: '#4d8fbb',
      vals: machines.map((m) => (m.status === '待机' ? 0 : 1)),
      act: () => go('assets', { tab: 'list' }),
    },
    {
      name: '待处理预警',
      val: open ? '01' : '00',
      unit: '条',
      sub: open ? '1 条工艺趋势预警' : '本班预警已处理',
      icon: Activity,
      color: '#c38436',
      vals: samples.slice(-12).map((x) => x.actual! - x.high),
      act: () => go('alerts', { filter: 'open' }),
    },
    {
      name: '编码完整率',
      val: pct,
      unit: '%',
      sub: c.ok + ' / ' + c.total + ' 条记录有效',
      icon: ShieldCheck,
      color: '#568e83',
      vals: daily.map((day) => {
        const n = batches.filter((b) => b.date <= day).length
        return (100 * (n + (s.mapped && day === '2026-12-01' ? 1 : 0))) / (n + 1)
      }),
      act: () => go('data', { tab: 'quality' }),
    },
  ]
  return (
    <>
      <Head title="工作总览" sub="AI4S 驱动乳业品质与生产微观机理研究及全链路智慧乳业示范平台">
        <Btn onClick={startTour}>
          <Play size={15} />
          评审演示导览
        </Btn>
      </Head>
      <section className="hero">
        <div className="herogrid" />
        <PlantScene onInspect={() => go('assets', { tab: 'detail', id: 'F-02' })} />
        <div className="herocopy">
          <div className="herokicker">
            <span className="livepoint" />
            产线数字孪生
            <span className="herorule" />
            一号车间
          </div>
          <h2>原味酸奶发酵线</h2>
          <div className="herometa">
            发酵罐 F-02 <i /> <span>{LIVE}</span>
          </div>
          <button className="herobutton" onClick={showTwin}>
            <Focus size={16} />
            查看产线
          </button>
        </div>
        <div className="telemetry">
          <div>
            <small>实测 pH</small>
            <strong>{latestPH.toFixed(2)}</strong>
          </div>
          <div>
            <small>罐体温度</small>
            <strong>
              {latestTemp.toFixed(1)}
              <em> °C</em>
            </strong>
          </div>
        </div>
        <button className="herofull" title="展开数字孪生" aria-label="展开数字孪生" onClick={showTwin}>
          <Maximize2 size={15} />
        </button>
      </section>
      <div className="metricgrid">
        {metrics.map((m, i) => (
          <button className={'metric metric' + i} key={m.name} onClick={m.act}>
            <div className="metriclabel">
              <m.icon size={17} />
              <span>{m.name}</span>
            </div>
            <strong>
              {m.val}
              <em>{m.unit}</em>
            </strong>
            <div className="metricbottom">
              <small>{m.sub}</small>
            </div>
            <MiniTrend values={m.vals} color={m.color} bars={i === 1} />
          </button>
        ))}
      </div>
      <div className="grid overviewgrid">
        <TrendPanel compact />
        <section className="panel todos">
          <div className="panelhead">
            <div className="titleline">
              <h2>当班待办</h2>
              <span className="count">{tasks.length}</span>
            </div>
            <ListChecks className="panelicon" />
          </div>
          <div className="todolist">
            {tasks.length ? (
              tasks.map((t) => (
                <button key={t.name} onClick={t.act} className="todorow">
                  <span className={'todoicon ' + t.tone}>
                    <t.icon size={19} />
                  </span>
                  <div>
                    <b>{t.name}</b>
                    <small>{t.sub}</small>
                  </div>
                  <ChevronRight size={15} />
                </button>
              ))
            ) : (
              <div className="clean">
                <CheckCircle2 />
                本班已完成所有待办
              </div>
            )}
          </div>
          <button className="todofeet" onClick={() => go('research')}>
            <FlaskConical size={16} />
            科研验证工作台
            <ChevronRight size={14} />
          </button>
        </section>
      </div>
      <Panel
        title="全链路品质追溯"
        sub={'已发运批次 ' + SHIPPED}
        className="chainpanel"
        action={
          <button className="textbtn" onClick={() => go('trace', { batch: SHIPPED })}>
            查看批次详情
          </button>
        }
      >
        <div className="chain">
          {chain.map((c, i) => (
            <button
              key={c.name}
              onClick={() => go('trace', { batch: SHIPPED, focus: String([0, 1, 2, 3, 5][i]) })}
            >
              <span>
                <c.icon size={18} />
              </span>
              <b>{c.name}</b>
              {i < 4 && <i />}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="科研与考核待办">
        <div className="science-launch">
          <button onClick={() => go('mechanisms', { model: 'alerts' })}>
            <FlaskConical />
            <span>
              <b>待验证的科学问题</b>
              <small>温度轨迹能否解释发酵终点偏差？</small>
            </span>
            <ChevronRight />
          </button>
          <button onClick={() => go('acceptance', { filter: 'missing' })}>
            <ListChecks />
            <span>
              <b>待补证的考核指标</b>
              <small>查看缺少现场证据的指标与责任岗位</small>
            </span>
            <ChevronRight />
          </button>
        </div>
      </Panel>
      <Panel
        title="岗位智能体"
        sub="选择岗位，结合当前业务记录查询依据或准备操作。"
        action={<Bot className="panelicon" />}
      >
        <div className="agenthomegrid">
          {(Object.keys(profiles) as AgentId[]).map((id) => {
            const A = {
              trace: Workflow,
              alerts: Activity,
              assets: Wrench,
              data: Database,
              demand: FlaskConical,
              research: Microscope,
            }[id]
            return (
              <button key={id} onClick={() => launchAgent(id)}>
                <A size={18} />
                <b>{profiles[id].name}</b>
                <ChevronRight size={13} />
              </button>
            )
          })}
        </div>
      </Panel>
    </>
  )
}
