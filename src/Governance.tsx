import { useState } from 'react'
import { Cable, CheckCircle2, FileJson, GitMerge, Network, ShieldCheck, TriangleAlert } from 'lucide-react'
import { api, LIVE, mappedCount, sourceCounts, sourceDefs } from './data'
import {
  Badge,
  Btn,
  changeQuery,
  Details,
  go,
  Head,
  Modal,
  Panel,
  Stat,
  Tabs,
  useBusiness,
  useToast,
} from './ui'
export function Governance({ q }: { q: URLSearchParams }) {
  const s = useBusiness(),
    toast = useToast(),
    tab = q.get('tab') || 'sources',
    counts = sourceCounts(s),
    c = mappedCount(s),
    [detail, setDetail] = useState<number | null>(null),
    [confirm, setConfirm] = useState(false),
    [selected, setSelected] = useState('F-02')
  const d = detail === null ? null : sourceDefs[detail]
  return (
    <>
      <Head title="数据治理" sub="检查数据接入、跨系统编码和模型决策依据。" />
      <div className="statrow">
        <Stat label="已模拟接入" value="7" unit="类数据源" />
        <Stat label="设备编码完整率" value={((c.ok / c.total) * 100).toFixed(1)} unit="%" />
        <Stat label="待处理问题" value={s.mapped ? '0' : '1'} unit="项" />
      </div>
      <Tabs
        items={[
          ['sources', '数据接入'],
          ['quality', '质量与映射'],
          ['interfaces', '接口清单'],
          ['evidence', '融合证据'],
        ]}
        value={tab}
        on={(v) => changeQuery(q, 'tab', v, 'data')}
      />
      {tab === 'sources' ? (
        <Panel title="数据源运行状态" sub="网关使用本地模拟适配器。选择数据源查看接口字段及样例。">
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>数据源</th>
                  <th>来源类型</th>
                  <th>同步频率</th>
                  <th>最近同步</th>
                  <th>记录数</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {sourceDefs.map((d, i) => (
                  <tr key={d.id}>
                    <td>
                      <button className="textbtn" onClick={() => setDetail(i)}>
                        {d.id} · {d.name}
                      </button>
                    </td>
                    <td>{d.type}</td>
                    <td>{d.freq}</td>
                    <td className="code">{d.time}</td>
                    <td className="numeric">{counts[i].toLocaleString()}</td>
                    <td>
                      <Badge dot>已连接</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : tab === 'quality' ? (
        <>
          <Panel title="设备编码映射" sub="核对历史导入记录的设备别名，关联后同步更新设备档案。">
            <div className="issue">
              <span className={'tileicon ' + (s.mapped ? '' : 'gold')}>
                {s.mapped ? <ShieldCheck /> : <TriangleAlert />}
              </span>
              <div>
                <h3>历史校验记录的设备别名</h3>
                <p>EAM-1122 · 2026-11-22 · 原始编码 F02</p>
              </div>
              <Badge tone={s.mapped ? 'mint' : 'amber'}>{s.mapped ? '已修复' : '待映射'}</Badge>
            </div>
            <Details
              rows={[
                ['来源', '设备与维修台账'],
                ['标准设备', s.mapped ? 'F-02 · 二号发酵罐' : '等待映射'],
                ['编码口径', c.ok + ' / ' + c.total + ' 条设备关联记录有效'],
              ]}
            />
            <Btn
              kind="primary"
              onClick={() => (s.mapped ? go('assets', { tab: 'detail', id: 'F-02' }) : setConfirm(true))}
            >
              {s.mapped ? '查看已关联设备记录' : '修复编码映射'}
            </Btn>
          </Panel>
          <Panel title="核心数据字典">
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>字段</th>
                    <th>业务含义</th>
                    <th>示例</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['batchId', '生产批号', LIVE],
                    ['equipmentId', '标准设备编码', 'F-02'],
                    ['sampleTime', '采样时间（北京时间）', '2026-12-01 11:20'],
                    ['quantityUnit', '物料计量单位', 'L / 箱'],
                    ['qualityFlag', '数据质量标记', '有效 / 缺失 / 待映射'],
                  ].map((r) => (
                    <tr key={r[0]}>
                      {r.map((v, i) => (
                        <td key={i}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      ) : tab === 'interfaces' ? (
        <Panel title="拟对接接口清单" sub="当前使用模拟数据，企业系统、供应商和字段将在接入时确认。">
          <div className="sourcegrid">
            {sourceDefs.map((x, i) => (
              <button key={x.id} className="sourcecard" onClick={() => setDetail(i)}>
                <span className="tileicon">
                  <Cable />
                </span>
                <small className="code">{x.id}</small>
                <h3>{x.name}</h3>
                <p>
                  {x.mode} · {x.freq}
                </p>
                <b>关联键　{x.key}</b>
              </button>
            ))}
          </div>
        </Panel>
      ) : (
        <Panel title="跨源证据核对" sub={'融合决策模型 1.0 · ' + LIVE}>
          <div className="evidence">
            <Network />
            <div>
              <b>工艺记录已对齐</b>
              <p>按生产批号与 F-02 的工序起止时间匹配 pH、温度序列。</p>
            </div>
            <Badge>已关联</Badge>
          </div>
          <div className="evidence">
            <GitMerge />
            <div>
              <b>设备档案与工单</b>
              <p>{s.orderId ? '关联 ' + s.orderId : '当前尚无本次预警的检查工单。'}</p>
            </div>
            <Badge tone={s.orderId ? 'mint' : 'gray'}>{s.orderId ? '已关联' : '待补充'}</Badge>
          </div>
          <div className="evidence">
            <FileJson />
            <div>
              <b>当前批次成品检验</b>
              <p>批次仍在生产中，终检报告待生成。可对照相关历史批次和过程样品。</p>
            </div>
            <Badge tone="amber">待采集</Badge>
          </div>
        </Panel>
      )}
      {d && (
        <Modal title={d.name + ' · ' + d.id} sub="拟对接接口 · 本地模拟适配器" close={() => setDetail(null)}>
          <Details
            rows={[
              ['业务来源', d.type],
              ['必需字段', d.fields],
              ['关联键', d.key],
              ['接入方式', d.mode],
              ['更新频率', d.freq],
              ['样例记录', d.example],
            ]}
          />
        </Modal>
      )}
      {confirm && (
        <Modal title="修复设备编码" sub="将历史记录归入标准设备档案" close={() => setConfirm(false)}>
          <Details
            rows={[
              ['原始编码', 'F02'],
              ['来源单据', 'EAM-1122'],
            ]}
          />
          <label className="field">
            <span>目标标准设备</span>
            <select value={selected} onChange={(e) => setSelected(e.target.value)}>
              <option>F-02</option>
            </select>
          </label>
          <Btn
            kind="primary"
            onClick={() => {
              api.mapAlias()
              setConfirm(false)
              toast('编码已修复，历史记录已关联到 F-02')
            }}
          >
            <CheckCircle2 />
            确认映射
          </Btn>
        </Modal>
      )}
    </>
  )
}
