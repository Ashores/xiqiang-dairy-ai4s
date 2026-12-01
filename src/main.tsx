import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Clock3,
  Factory,
  Layers3,
  Menu,
  Play,
  Radio,
  RotateCcw,
  Search,
  UserRound,
  X,
} from 'lucide-react'
import { api, batches, batchSeries, CLOCK, LIVE, machines, roles, SHIPPED, type Page } from './data'
import {
  AgentLaunchContext,
  Brand,
  Btn,
  Details,
  go,
  Modal,
  navItems,
  ToastContext,
  useBusiness,
  useRoute,
} from './ui'
import { Mechanisms, HxOrderPanel } from './Mechanisms'
import { Acceptance } from './Acceptance'
import { resetConsumerLogs } from './consumerData'
import { Consumer } from './Consumer'
import { Home } from './Home'
import { Trace } from './Trace'
import { Alerts, Assets } from './Operations'
import { Governance } from './Governance'
import { Demand } from './Demand'
import { Research } from './Research'
import PlantScene from './visual/PlantScene'
import { AgentDrawer, clearAgentHistory } from './agents/AgentDrawer'
import { isAgent, profiles } from './agents/catalog'
import './styles.css'
import './agents/agents.css'
type Jump = { label: string; detail: string; icon: typeof Factory; run: () => void }
const businessTour = [
  {
    name: '已发运批次追溯',
    text: '沿关系图核对两批原奶和 600 / 400 箱的两张发运单。',
    page: 'trace' as Page,
    p: { batch: SHIPPED },
  },
  {
    name: '在产批次预警',
    text: '查看实测曲线，再确认预警并生成设备核查工单。',
    page: 'alerts' as Page,
    p: {},
  },
  {
    name: '设备工单核查',
    text: '接单、填写检查结果，然后返回工艺预警完成复核。',
    page: 'assets' as Page,
    p: { tab: 'orders' },
  },
  {
    name: '验证模型误差',
    text: '选择留出批次，运行演示验证，对比计划和模型的平均误差。',
    page: 'research' as Page,
    p: { tab: 'validate' },
  },
]
const reviewTour: { name: string; text: string; page: Page; p: Record<string, string> }[] = [
  { name: '核对终点偏差', text: '查看在产批次的观测截点、计划终点和预测终点。', page: 'alerts', p: {} },
  {
    name: '检验工艺假设',
    text: '调整模拟工况，对比基准和场景，保存干实验参数。',
    page: 'mechanisms',
    p: { model: 'alerts' },
  },
  {
    name: '复核小试记录',
    text: '对照 ST-01 两组终点，核对假设的证据边界。',
    page: 'research',
    p: { tab: 'validate', evidence: 'ST-01' },
  },
  {
    name: '验证与归档',
    text: '关闭小试记录，选择留出批次运行验证，再保存实验。',
    page: 'research',
    p: { tab: 'validate' },
  },
  { name: '返回现场', text: '核对本批关联的研究证据，查看设备核查进度。', page: 'alerts', p: {} },
]
function App() {
  const { page, q } = useRoute(),
    state = useBusiness(),
    [modal, setModal] = useState(''),
    [keyword, setKeyword] = useState(''),
    [mobile, setMobile] = useState(false),
    [notice, setNotice] = useState(''),
    [tour, setTour] = useState(-1),
    [legacy, setLegacy] = useState(false)
  const tours = legacy ? businessTour : reviewTour
  const timeout = useRef<number | undefined>(undefined)
  const toast = useCallback((msg: string) => {
    setNotice(msg)
    window.clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => setNotice(''), 2900)
  }, [])
  const active = navItems.find((n) => n.id === page)!
  const agentEntry = q.get('agent')
  useEffect(() => {
    if (agentEntry === '1' && isAgent(page)) setModal('agent')
  }, [page, agentEntry])
  useEffect(() => {
    setMobile(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.title = active.name + ' · 曦强乳业 AI4S'
  }, [page, active.name])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setKeyword('')
        setModal((m) => (m === 'search' ? '' : 'search'))
      }
      if (e.key === 'Escape') setMobile(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const jump = (i: number) => {
    setTour(i)
    if (i >= 0) {
      const t = tours[i]
      go(t.page, t.p as Record<string, string>)
    }
  }
  const results: Jump[] = [
    ...batches.map((b) => ({
      label: b.id,
      detail: b.product + ' · ' + (b.live ? '在产' : '已发运'),
      icon: Boxes,
      run: () => go('trace', { batch: b.id }),
    })),
    ...machines.map((m) => ({
      label: m.id,
      detail: m.name,
      icon: Factory,
      run: () => go('assets', { tab: 'detail', id: m.id }),
    })),
    ...navItems.map((n) => ({ label: n.name, detail: '平台模块', icon: n.icon, run: () => go(n.id) })),
  ]
    .filter((r) => (r.label + ' ' + r.detail).toLowerCase().includes(keyword.trim().toLowerCase()))
    .slice(0, 8)
  const shortcuts = keyword
    ? results
    : [
        results[0],
        {
          label: SHIPPED,
          detail: '原味酸奶 · 已发运',
          icon: Boxes,
          run: () => go('trace', { batch: SHIPPED }),
        },
        {
          label: 'F-02',
          detail: '二号发酵罐',
          icon: Factory,
          run: () => go('assets', { tab: 'detail', id: 'F-02' }),
        },
      ].filter(Boolean)
  const nav = (id: Page) => {
    go(id)
    setMobile(false)
  }
  const navbutton = (n: (typeof navItems)[number]) => (
    <button
      className={'navitem ' + (page === n.id ? 'sel' : '')}
      aria-current={page === n.id ? 'page' : undefined}
      onClick={() => nav(n.id)}
      key={n.id}
    >
      <n.icon size={19} />
      <span>{n.name}</span>
      {n.id === 'alerts' && state.stage !== '已关闭' && <small>1</small>}
    </button>
  )

  return (
    <ToastContext.Provider value={toast}>
      <AgentLaunchContext.Provider
        value={isAgent(page) ? { title: profiles[page].name, open: () => setModal('agent') } : null}
      >
        <div className="shell">
          {mobile && <button className="navshade" aria-label="收起导航" onClick={() => setMobile(false)} />}
          <aside className={'sidebar ' + (mobile ? 'mobileopen' : '')}>
            <Brand />
            <nav>
              <div className="navgroup">工作空间</div>
              {navItems.slice(0, 1).map(navbutton)}
              <div className="navgroup">业务模块</div>
              {navItems.slice(1, 6).map(navbutton)}
              <div className="navgroup">科研应用</div>
              {navItems.slice(6, 9).map(navbutton)}
              <div className="navgroup">消费服务</div>
              {navItems.slice(9).map(navbutton)}
            </nav>
            <div className="sidebottom">
              <button className="gateway" onClick={() => nav('data')}>
                <div className="gatewayicon">
                  <Radio size={19} />
                </div>
                <div>
                  <b>模拟数据网关</b>
                  <small>7 个数据源已连接</small>
                </div>
                <i />
              </button>
              <button className="profile" onClick={() => setModal('role')}>
                <span className="avatar">
                  <UserRound size={19} />
                </span>
                <div>
                  <strong>{state.role}</strong>
                  <small>曦强示范工作区</small>
                </div>
                <ChevronDown size={15} />
              </button>
            </div>
          </aside>
          <div className="workspace">
            <header className="topbar">
              <div className="crumb">
                <button
                  className="mobiletoggle iconbtn"
                  onClick={() => setMobile(!mobile)}
                  aria-label="打开导航"
                >
                  <Menu />
                </button>
                <Layers3 size={17} />
                <span>科研管理平台</span>
                <ChevronRight size={13} />
                <b>{active.name}</b>
              </div>
              <div className="toptools">
                <button
                  className="searchtrigger"
                  onClick={() => {
                    setKeyword('')
                    setModal('search')
                  }}
                >
                  <Search size={16} />
                  <span>搜索批次、设备</span>
                  <kbd>Ctrl K</kbd>
                </button>
                <span className="demobadge">
                  <i />
                  模拟数据
                </span>
                <button
                  className="iconbtn settings"
                  aria-label="演示设置"
                  title="演示设置"
                  onClick={() => setModal('settings')}
                >
                  <Clock3 size={18} />
                </button>
                <span className="topclock">{CLOCK.slice(5).replace('-', '/')}</span>
                <button
                  className="toprole"
                  title={'切换岗位视角 · ' + state.role}
                  aria-label="切换岗位视角"
                  onClick={() => setModal('role')}
                >
                  <UserRound size={16} />
                </button>
              </div>
            </header>
            <main>
              <section key={page} className="pageenter">
                {page === 'home' ? (
                  <Home
                    launchAgent={(id) => {
                      go(id)
                      setModal('agent')
                    }}
                    startTour={() => {
                      setLegacy(false)
                      setTour(0)
                      go(reviewTour[0].page, reviewTour[0].p)
                    }}
                    showTwin={() => setModal('twin')}
                  />
                ) : page === 'trace' ? (
                  <Trace q={q} />
                ) : page === 'alerts' ? (
                  <Alerts onlyOpen={q.get('filter') === 'open'} />
                ) : page === 'assets' ? (
                  <>
                    <Assets q={q} />
                    {q.get('tab') === 'orders' && <HxOrderPanel />}
                  </>
                ) : page === 'data' ? (
                  <Governance q={q} />
                ) : page === 'demand' ? (
                  <Demand q={q} />
                ) : page === 'mechanisms' ? (
                  <Mechanisms q={q} />
                ) : page === 'acceptance' ? (
                  <Acceptance q={q} />
                ) : (
                  <Research q={q} />
                )}
                {(['trace', 'alerts', 'assets', 'data', 'demand'] as Page[]).includes(page) && (
                  <div className="panel science-link">
                    <div>
                      <b>
                        {
                          (
                            {
                              trace: '乳品品质成因机理图谱',
                              alerts: '工艺参数耦合机理模型',
                              assets: '设备劣化机理模型',
                              data: '数据融合决策模型',
                              demand: '消费－配方适配机理模型',
                            } as Record<string, string>
                          )[page]
                        }
                      </b>
                      <p>核对当前业务的模型输入、假设和验证记录</p>
                    </div>
                    <Btn onClick={() => go('mechanisms', { ...Object.fromEntries(q), model: page })}>
                      查看机理与依据
                    </Btn>
                  </div>
                )}
              </section>
            </main>
          </div>
        </div>
        {notice && (
          <div className="toast" role="status">
            <Check size={17} />
            {notice}
          </div>
        )}
        {tour >= 0 && (
          <div className="tourbar">
            <div className="tournum">
              {tour + 1}
              <small>/{tours.length}</small>
            </div>
            <div>
              <b>{tours[tour].name}</b>
              <p>{tours[tour].text}</p>
            </div>
            <div className="touractions">
              {tour > 0 && (
                <button className="iconbtn" aria-label="上一步导览" onClick={() => jump(tour - 1)}>
                  <ChevronLeft />
                </button>
              )}
              <Btn
                kind="primary"
                onClick={() => (tour === tours.length - 1 ? (setTour(-1), go('home')) : jump(tour + 1))}
              >
                {tour === tours.length - 1 ? '完成导览' : '下一步'}
              </Btn>
              <button className="iconbtn" aria-label="结束导览" onClick={() => setTour(-1)}>
                <X size={16} />
              </button>
            </div>
          </div>
        )}
        {modal === 'search' && (
          <Modal title="搜索工作空间" close={() => setModal('')}>
            <div className="searchfield">
              <Search size={17} />
              <input
                data-autofocus
                value={keyword}
                placeholder="输入批号、设备编号或模块名称"
                onChange={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && shortcuts[0]) {
                    shortcuts[0].run()
                    setModal('')
                  }
                }}
              />
            </div>
            <div className="resultlist">
              {shortcuts.map((r, i) => (
                <button
                  key={r.label + i}
                  onClick={() => {
                    r.run()
                    setModal('')
                  }}
                >
                  <r.icon size={18} />
                  <div>
                    <b>{r.label}</b>
                    <small>{r.detail}</small>
                  </div>
                  <ChevronRight size={14} />
                </button>
              ))}
              {!shortcuts.length && <p>没有匹配结果，请试试 F-02 或批号。</p>}
            </div>
          </Modal>
        )}
        {modal === 'role' && (
          <Modal title="切换工作视角" sub="选择岗位后进入相应工作区。" close={() => setModal('')}>
            <div className="rolelist">
              {roles.map((r, i) => (
                <button
                  key={r}
                  onClick={() => {
                    api.setRole(r)
                    setModal('')
                    go((['home', 'trace', 'alerts', 'assets', 'research', 'data'] as Page[])[i])
                    toast('已切换到' + r + '视角')
                  }}
                >
                  <UserRound size={17} />
                  {r}
                  {state.role === r && <Check size={16} />}
                </button>
              ))}
            </div>
          </Modal>
        )}
        {modal === 'settings' && (
          <Modal title="演示设置" close={() => setModal('')}>
            <Details
              rows={[
                ['演示时钟', CLOCK + ' · 北京时间'],
                ['数据环境', '浏览器本地 · 模拟业务记录'],
                ['当前岗位', state.role],
              ]}
            />
            <div className="actions">
              <Btn
                onClick={() => {
                  setModal('')
                  jump(0)
                }}
              >
                <Play />
                开始导览
              </Btn>
              <Btn
                onClick={() => {
                  setModal('')
                  setLegacy(true)
                  setTour(0)
                  go('trace', { batch: SHIPPED })
                }}
              >
                原业务导览
              </Btn>
              <Btn onClick={() => setModal('reset')}>
                <RotateCcw />
                重置演示
              </Btn>
            </div>
          </Modal>
        )}
        {modal === 'reset' && (
          <Modal title="还原初始演示？" close={() => setModal('')}>
            <p>本浏览器保存的工单、映射、打样和实验记录将还原到初始样例。</p>
            <div className="actions">
              <Btn onClick={() => setModal('')}>取消</Btn>
              <Btn
                kind="primary"
                onClick={() => {
                  api.reset()
                  resetConsumerLogs()
                  clearAgentHistory()
                  setModal('')
                  setTour(-1)
                  go('home')
                  toast('已还原初始演示')
                }}
              >
                确认重置
              </Btn>
            </div>
          </Modal>
        )}
        {modal === 'twin' && (
          <Modal title="原味酸奶发酵线" sub="一号车间 · 数字孪生" close={() => setModal('')}>
            <div className="twinzoom">
              <PlantScene
                expanded
                onInspect={() => {
                  setModal('')
                  go('assets', { tab: 'detail', id: 'F-02' })
                }}
              />
            </div>
            <Details
              rows={[
                ['监测批次', LIVE],
                [
                  '实时测点',
                  batchSeries(LIVE, 'pH')
                    .find((x) => x.t === 200)
                    ?.actual?.toFixed(2) + ' pH',
                ],
                ['数据截点', CLOCK],
                ['关联设备', 'F-02 · 二号发酵罐'],
              ]}
            />
            <Btn
              kind="primary"
              onClick={() => {
                setModal('')
                go('alerts')
              }}
            >
              <Activity />
              查看工艺趋势
            </Btn>
          </Modal>
        )}
        {modal === 'agent' && isAgent(page) && (
          <AgentDrawer
            key={page + q.toString()}
            ctx={{ module: page, query: Object.fromEntries(q) }}
            close={() => setModal('')}
          />
        )}
      </AgentLaunchContext.Provider>
    </ToastContext.Provider>
  )
}
function Platform() {
  const { page, q } = useRoute()
  useEffect(() => {
    if (page === 'consumer') document.title = '消费者溯源 · 曦强乳业'
  }, [page])
  return page === 'consumer' ? <Consumer q={q} /> : <App />
}
createRoot(document.getElementById('root')!).render(<Platform />)
