import { useEffect, useRef, useState } from 'react'
import {
  Boxes,
  ClipboardCheck,
  Factory,
  FileDown,
  FlaskConical,
  GitBranch,
  Layers3,
  MapPin,
  Milk,
  Package,
  Pause,
  Play,
  Search,
  Truck,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ConsumerEntry } from './Consumer'
import { TraceConnections } from './TraceConnections'
import { batches, batchById, PRIMARY_RAW, searchTrace, SHIPPED, timeOf, type Batch } from './data'
import { Badge, Btn, changeQuery, Details, Empty, go, Head, Modal, Panel, Stat, Tabs, useToast } from './ui'
type Node = { id: string; name: string; icon: LucideIcon; rows: [string, string][]; pending?: boolean }
function nodes(b: Batch): Node[][] {
  const k = b.date.replaceAll('-', ''),
    hold = b.live,
    defaultRows = (id: string, time: string, amount: string): [string, string][] => [
      ['单据编号', id],
      ['记录时间', b.date + ' ' + time],
      ['记录数量', amount],
    ]
  return [
    b.raw.map((r, i) => ({
      id: r,
      name: i ? '南区奶站' : '北区奶站',
      icon: MapPin,
      rows: [
        ['原奶批号', r],
        ['牧场 / 奶站', i ? '南区奶站' : '北区奶站'],
        ['交接时间', r.slice(3, 7) + '-' + r.slice(7, 9) + '-' + r.slice(9, 11) + ' 05:50'],
        ['收奶量', i ? '3,100 L' : '4,200 L'],
        ['运输罐号', i ? 'MT-12' : 'MT-08'],
        ['来料检验', 'IQ-' + r.slice(3)],
      ],
    })),
    [
      {
        id: 'T-01',
        name: '储奶与投料',
        icon: Milk,
        rows: [
          ...defaultRows('MAT-' + k, '07:20', b.raw.length === 2 ? '5,000 L' : '3,000 L'),
          ['入罐批次', b.raw.join(' / ')],
          ['投料工单', 'MO-' + k],
          [
            '记录摘要',
            b.raw.length === 2 ? '两批原奶按投料单合并，保留各原奶批号。' : '按原奶交接记录投料。',
          ],
        ],
      },
    ],
    [
      {
        id: b.id,
        name: '发酵生产',
        icon: Factory,
        rows: [
          ...defaultRows('MO-' + k, '08:00', '1 罐'),
          ['生产设备', b.device],
          ['配方版本', b.recipe],
          ['工序终点', b.live ? '预测 ' + timeOf(b.estimated) : '实测 ' + timeOf(b.actual!)],
        ],
      },
      {
        id: 'SP-' + k,
        name: '过程取样',
        icon: FlaskConical,
        rows: [...defaultRows('SP-' + k, '10:30', '1 份'), ['关联生产批', b.id], ['检验项目', 'pH / 温度']],
      },
    ],
    [
      {
        id: 'PK-' + k,
        name: '灌装记录',
        icon: Package,
        pending: hold,
        rows: hold
          ? [['状态', '待生产工序结束']]
          : [...defaultRows('PK-' + k, '14:10', b.cases + ' 箱'), ['灌装机', 'PK-01']],
      },
      {
        id: 'QC-' + k,
        name: '成品检验与放行',
        icon: ClipboardCheck,
        pending: hold,
        rows: hold
          ? [['状态', '待终检取样']]
          : [
              ...defaultRows('QC-' + k, '15:20', '1 份成品样'),
              ['记录摘要', '检验人员复核合格，记录批次放行。'],
            ],
      },
    ],
    [
      {
        id: 'WH-' + k,
        name: '成品入库',
        icon: Boxes,
        pending: hold,
        rows: hold
          ? [['状态', '待发生']]
          : [...defaultRows('WH-' + k, '15:30', b.cases + ' 箱'), ['仓库', '成品冷藏库']],
      },
    ],
    ...(hold
      ? [
          [
            {
              id: '待发运',
              name: '发运记录',
              icon: Truck,
              pending: true,
              rows: [['状态', '待发生']] as [string, string][],
            },
          ],
        ]
      : [
          b.shipments.map<Node>((s, i) => ({
            id: s.id,
            name: s.client,
            icon: Truck,
            rows: [
              ...defaultRows(s.id, i ? '16:20' : '16:00', s.cases + ' 箱'),
              ['流向', s.client],
              ['冷链交接', '到车温度 3.8 °C，模拟记录'],
            ],
          })),
        ]),
  ]
}
export function Trace({ q }: { q: URLSearchParams }) {
  const b = batchById(q.get('batch')) ?? batchById(SHIPPED)!,
    tab = q.get('tab') || 'graph',
    query = q.get('find') || '',
    direction = q.get('direction') || 'batch',
    toast = useToast()
  const [input, setInput] = useState(query),
    [node, setNode] = useState<Node | null>(null),
    [exporting, setExporting] = useState(false)
  useEffect(() => setInput(query), [query])
  useEffect(() => setNode(null), [b.id])
  const graph = nodes(b),
    results = searchTrace(query).filter(
      (x) => direction !== 'raw' || !query || x.raw.some((r) => r.includes(query.toUpperCase())),
    )
  const graphRef = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(-1),
    [playing, setPlaying] = useState(false)
  useEffect(() => {
    setStep(-1)
    setPlaying(false)
  }, [tab, b.id])
  useEffect(() => {
    if (!playing) return
    const t = window.setTimeout(() => {
      if (step >= 5) {
        setPlaying(false)
      } else {
        setStep(step + 1)
      }
    }, 900)
    return () => clearTimeout(t)
  }, [playing, step])
  const focus = q.get('focus')
  useEffect(() => {
    if (focus !== null) {
      const group = nodes(b)[Number(focus)]
      if (group) setNode(group[focus === '3' ? 1 : 0])
    }
  }, [focus, b])
  const set = (key: string, v: string) => changeQuery(q, key, v, 'trace')
  async function report() {
    if (exporting || (tab === 'list' && !results.length)) return
    setExporting(true)
    try {
      const { downloadTracePdf } = await import('./report/tracePdf')
      await downloadTracePdf(
        tab === 'list'
          ? { kind: 'results', raw: direction === 'raw', query, batches: results }
          : { kind: 'batch', batch: b, stages: graph },
      )
      toast('PDF 追溯报告已导出')
    } catch (error) {
      console.error('追溯报告导出失败', error)
      toast('PDF 生成失败，请重新导出')
    } finally {
      setExporting(false)
    }
  }
  return (
    <>
      <Head title="品质溯源" sub="按成品反查原料，按原奶批号核对影响范围。">
        <Btn
          onClick={report}
          disabled={exporting || (tab === 'list' && !results.length)}
          title={tab === 'list' ? '导出当前查询结果为 PDF' : '导出当前批次的 PDF 报告'}
          aria-busy={exporting}
        >
          <FileDown />
          {exporting ? '正在生成 PDF…' : '导出追溯报告（PDF）'}
        </Btn>
      </Head>
      <section className="panel searchbar">
        <div className="seg">
          <button
            className={direction === 'batch' ? 'active' : ''}
            onClick={() => go('trace', { direction: 'batch', tab: 'list' })}
          >
            成品反查
          </button>
          <button
            className={direction === 'raw' ? 'active' : ''}
            onClick={() => go('trace', { direction: 'raw', find: PRIMARY_RAW, tab: 'list' })}
          >
            原奶正查
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            go('trace', { ...Object.fromEntries(q), find: input.trim(), tab: 'list' })
          }}
        >
          <Search size={17} />
          <input
            aria-label="查询批号"
            placeholder={direction === 'raw' ? '输入原奶批号 RM-…' : '输入成品批号 YG-…'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <Btn type="submit" kind="primary">
            查询批次
          </Btn>
        </form>
      </section>
      <Tabs
        items={[
          ['graph', '批次链路'],
          ['cause', '品质成因'],
          ['list', '批次台账'],
        ]}
        value={tab}
        on={(v) => set('tab', v)}
      />
      {tab === 'list' ? (
        <Panel
          title={direction === 'raw' ? '原奶影响范围' : '生产批次台账'}
          sub={(query ? query + ' · ' : '') + results.length + ' 个关联批次'}
        >
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>生产批次</th>
                  <th>产品</th>
                  <th>设备</th>
                  <th>生产日期</th>
                  <th>状态</th>
                  <th>发运量</th>
                </tr>
              </thead>
              <tbody>
                {results.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <button
                        className="textbtn code"
                        onClick={() => go('trace', { ...Object.fromEntries(q), batch: row.id, tab: 'graph' })}
                      >
                        {row.id}
                      </button>
                    </td>
                    <td>{row.product}</td>
                    <td>{row.device}</td>
                    <td>{row.date}</td>
                    <td>
                      <Badge tone={row.live ? 'amber' : 'mint'}>{row.live ? '在产' : '已发运'}</Badge>
                    </td>
                    <td>{row.cases.toLocaleString()} 箱</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!results.length && <Empty>没有匹配批次，试试 YG-20261125-01 或 RM-20261124-A。</Empty>}
          </div>
        </Panel>
      ) : (
        <>
          <section className="panel batch-banner">
            <div className="batchicon">
              <Layers3 />
            </div>
            <div>
              <small>当前生产批次</small>
              <h2 className="code">{b.id}</h2>
            </div>
            <Badge tone={b.live ? 'amber' : 'mint'}>{b.live ? '生产中' : '已放行 · 已发运'}</Badge>
            <select aria-label="切换追溯批次" value={b.id} onChange={(e) => set('batch', e.target.value)}>
              {batches.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.id}
                </option>
              ))}
            </select>
          </section>
          <ConsumerEntry batch={b.id} />
          {tab === 'graph' ? (
            <>
              <Panel
                title="全链路批次关系"
                sub="选择节点查看原始单据、交接时间和数量。"
                action={
                  <Btn
                    onClick={() => {
                      if (playing) {
                        setPlaying(false)
                      } else {
                        if (step < 0 || step >= 5) setStep(0)
                        setPlaying(true)
                      }
                    }}
                  >
                    {playing ? <Pause /> : <Play />}
                    {playing ? '暂停流向' : step > 0 && step < 5 ? '继续回放' : '回放流向'}
                  </Btn>
                }
              >
                <div className="graphScroll">
                  <div className="tracegraph" ref={graphRef}>
                    <TraceConnections root={graphRef} stage={step} running={playing} batch={b.id} />
                    {graph.map((group, i) => (
                      <div
                        className={'lane ' + (step === i ? 'currentlane' : step > i ? 'pastlane' : '')}
                        key={i}
                      >
                        <small>
                          {['奶源', '收储', '生产', '包装与检验', '仓储', '发运'][i]}
                          {step === i && <span className="traceflag">当前节点</span>}
                        </small>
                        {group.map((n) => (
                          <button
                            className={'tracenode ' + (n.pending ? 'waiting' : '')}
                            key={n.id}
                            onClick={() => setNode(n)}
                          >
                            <n.icon size={20} />
                            <b>{n.name}</b>
                            <span>{n.pending ? '待发生' : n.id}</span>
                            {i === 5 && !n.pending && (
                              <em className="nodeamount">
                                {n.rows.find((row) => row[0] === '记录数量')?.[1]}
                              </em>
                            )}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>
              <div className="statrow">
                <Stat label="关联原奶" value={b.raw.length} unit="批" />
                <Stat label="发运单据" value={b.shipments.length} unit="张" />
                <Stat label="累计发运" value={b.cases.toLocaleString()} unit="箱" />
              </div>
            </>
          ) : (
            <Panel title="品质成因与研究证据" sub="查看变量之间的关系及支持它的批次或模拟小试。">
              {[
                ['原奶理化特性', '发酵过程', '待验证假设', '需联合原奶检测与生产曲线检验这一关系。'],
                [
                  '工艺温度稳定性',
                  '终点酸度',
                  '已有试验支持',
                  '模拟小试 ST-01 将同版配方分组比较，详见科研工作台。',
                ],
                ['终点时间偏差', '口感反馈', '待验证假设', '需要结合感官评价及匿名客户反馈继续验证。'],
              ].map(([a, c, status, why]) => (
                <div className="evidence" key={a}>
                  <GitBranch />
                  <div>
                    <b>
                      {a} → {c}
                    </b>
                    <p>{why}</p>
                  </div>
                  <Badge tone={status === '待验证假设' ? 'amber' : 'mint'}>{status}</Badge>
                </div>
              ))}
              <Btn onClick={() => go('research', { tab: 'validate' })}>查看验证记录</Btn>
            </Panel>
          )}
        </>
      )}
      {node && (
        <Modal title={node.name} sub={b.id + ' · 模拟业务单据'} close={() => setNode(null)}>
          <Details rows={node.rows} />
          {b.raw.includes(node.id) && (
            <Btn
              kind="primary"
              onClick={() => {
                go('trace', { direction: 'raw', find: node.id, tab: 'list' })
                setNode(null)
              }}
            >
              查看此原奶批的影响范围
            </Btn>
          )}
        </Modal>
      )}
    </>
  )
}
