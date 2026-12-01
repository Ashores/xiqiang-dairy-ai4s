import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import QRCode from 'qrcode-generator'
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  ClipboardList,
  FileText,
  Leaf,
  MapPin,
  MessageCircle,
  Milk,
  QrCode,
  ScanLine,
  ShieldCheck,
} from 'lucide-react'
import { SHIPPED } from './data'
import { Btn } from './ui'
import {
  labelAnswer,
  nutritionReference,
  publicBatch,
  rateConsumerLog,
  recordConsumerEvent,
  useConsumerLogs,
  type LabelAnswer,
  type PublicBatch,
} from './consumerData'
import './consumer.css'

function visitUrl(base: string, batch: string, via: string) {
  const url = new URL(base)
  url.search = ''
  url.hash = '/consumer?' + new URLSearchParams({ batch, via }).toString()
  return url.href
}
function canScan(base: string) {
  try {
    const u = new URL(base)
    return (
      ['http:', 'https:'].includes(u.protocol) &&
      !u.username &&
      !u.password &&
      !/^(localhost|127\.|\[::1\]|0\.0\.0\.0$)/i.test(u.hostname)
    )
  } catch {
    return false
  }
}
export function ConsumerEntry({ batch }: { batch: string }) {
  const [expanded, setExpanded] = useState(false)
  const [address, setAddress] = useState('')
  const hosted = canScan(location.href)
  const base = hosted ? location.href : address.trim()
  const url = canScan(base) ? visitUrl(base, batch, 'qr') : ''
  const code = useMemo(() => {
    if (!url || !expanded || url.length > 1200) return ''
    try {
      const qr = QRCode(0, 'M')
      qr.addData(url)
      qr.make()
      return qr.createDataURL(5, 20)
    } catch {
      return ''
    }
  }, [url, expanded])
  return (
    <div className="cx-entry">
      <div className="cx-entry-line">
        <QrCode size={22} />
        <div>
          <strong>消费者扫码溯源</strong>
          <small>批次 {batch} · 公众号真实接入待配置</small>
        </div>
        <Btn aria-expanded={expanded} onClick={() => setExpanded((x) => !x)}>
          {expanded ? '收起二维码' : '查看二维码'}
        </Btn>
        <a
          className="btn secondary"
          href={visitUrl(location.href, batch, 'preview')}
          target="_blank"
          rel="noreferrer"
        >
          体验消费者页面 <ArrowUpRight size={15} />
        </a>
      </div>
      {expanded && (
        <div className="cx-qr">
          {!hosted && (
            <label>
              手机可访问的本站部署地址
              <input
                value={address}
                placeholder="https://域名/项目子路径/"
                onChange={(e) => setAddress(e.target.value)}
              />
              <small>当前为本机预览。填写已部署新版本的地址，或同一网络内可访问的预览地址。</small>
            </label>
          )}
          {url && code && (
            <>
              <img src={code} alt={'批次 ' + batch + ' 的溯源二维码'} />
              <div>
                <b>手机扫码查看本批产品</b>
                <a href={url} target="_blank" rel="noreferrer">
                  {url}
                </a>
              </div>
            </>
          )}
          {!hosted && address && !url && <small>请输入完整的 HTTP 或 HTTPS 地址。</small>}
          {url && !code && <small>地址过长，请使用较短的部署地址。</small>}
        </div>
      )}
    </div>
  )
}
function ConsumerLookup({ initial = '', error = false }: { initial?: string; error?: boolean }) {
  const [input, setInput] = useState(initial)
  function search(e: FormEvent) {
    e.preventDefault()
    if (input.trim())
      location.hash =
        '/consumer?' + new URLSearchParams({ batch: input.trim().toUpperCase(), via: 'lookup' }).toString()
  }
  return (
    <form className="cx-lookup" onSubmit={search}>
      <label htmlFor="cx-batch">按包装批号查询</label>
      <div>
        <input
          id="cx-batch"
          placeholder={SHIPPED}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={50}
        />
        <button disabled={!input.trim()}>查批次</button>
      </div>
      {error && <small>未找到该批次。请核对包装批号，或试用演示批次 {SHIPPED}。</small>}
    </form>
  )
}

function Advisor({ b }: { b: PublicBatch }) {
  const [question, setQuestion] = useState('')
  const [reply, setReply] = useState<{ id: string; answer: LabelAnswer; question: string } | null>(null)
  const [human, setHuman] = useState(false)
  const logs = useConsumerLogs()
  const busy = useRef(false)
  const id = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [waiting, setWaiting] = useState(false)
  useEffect(() => () => clearTimeout(id.current), [])
  function ask(input: string) {
    const q = input.trim()
    if (!q || busy.current) return
    busy.current = true
    setWaiting(true)
    setQuestion('')
    const started = performance.now()
    id.current = setTimeout(() => {
      const ans = labelAnswer(b, q)
      const logId = recordConsumerEvent(b, {
        kind: 'answer',
        responseMs: Math.max(1, Math.round(performance.now() - started)),
        topic: ans.topic,
        answer: ans.text,
        allergen: ans.allergen,
        expectedAllergen: ans.allergen ? b.label?.allergen : undefined,
      })
      setReply({ id: logId, answer: ans, question: q })
      setWaiting(false)
      busy.current = false
    }, 210)
  }
  const rating = logs.find((log) => log.id === reply?.id)?.satisfied
  return (
    <section className="cx-card" id="cx-advisor">
      <h2>
        <MessageCircle />
        AI 健康顾问
      </h2>
      <p>按本批产品标签查询 · 本地演示</p>
      <div className="cx-questions">
        {['这款酸奶有什么过敏原？', '每 100 g 含多少蛋白质？', '乳糖不耐受和牛奶蛋白过敏有什么区别？'].map(
          (q) => (
            <button key={q} disabled={waiting} onClick={() => ask(q)}>
              {q}
              <ChevronRight size={15} />
            </button>
          ),
        )}
      </div>
      <form
        className="cx-query"
        onSubmit={(e) => {
          e.preventDefault()
          ask(question)
        }}
      >
        <input
          aria-label="输入产品问题"
          placeholder="输入配料、营养或过敏原问题"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button disabled={waiting || !question.trim()}>提问</button>
      </form>
      <div aria-live="polite">
        {waiting && <p>正在核对本批标签…</p>}
        {reply && (
          <article className="cx-answer">
            <small>{reply.question}</small>
            <p>{reply.answer.text}</p>
            <a
              href="#cx-label"
              onClick={(e) => {
                e.preventDefault()
                document.getElementById('cx-label')?.scrollIntoView({ block: 'center' })
              }}
            >
              {reply.answer.evidence}
            </a>
            {reply.answer.medical && (
              <a href={nutritionReference} target="_blank" rel="noreferrer">
                健康知识来源 · NIDDK
              </a>
            )}
            <div className="cx-rate">
              <span>这次答复有帮助吗？</span>
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  aria-pressed={rating === v}
                  onClick={() => rateConsumerLog(reply.id, v)}
                >
                  {v ? '满意' : '不满意'}
                  {rating === v && <Check size={12} />}
                </button>
              ))}
            </div>
          </article>
        )}
      </div>
      <button className="cx-human" onClick={() => setHuman((x) => !x)} aria-expanded={human}>
        查看人工咨询方式
      </button>
      {human && (
        <p>
          产品标签或交叉接触问题，请使用实际包装标明的企业客服渠道并提供批号 {b.id}
          。个体健康问题请咨询医生或营养专业人员。正式公众号客服入口待曦强配置。
        </p>
      )}
    </section>
  )
}
function BatchPage({ b, via }: { b: PublicBatch; via: string | null }) {
  const seen = useRef(false)
  useEffect(() => {
    if (via === 'qr' && !seen.current) {
      seen.current = true
      recordConsumerEvent(b, { kind: 'scan' })
    }
  }, [b, via])
  const label = b.label
  return (
    <>
      <section className="cx-product">
        <div className="cx-status">
          <Leaf size={15} /> 模拟产品档案
        </div>
        <Milk className="cx-product-icon" aria-hidden="true" />
        <h1>{b.name}</h1>
        <strong>{b.id}</strong>
        <p>生产日期　{b.date}</p>
      </section>
      <section className="cx-card">
        <h2>
          <ScanLine />
          本批追溯
        </h2>
        <ol className="cx-timeline">
          <li>
            <MapPin />
            <div>
              <b>奶源交接</b>
              <p>{b.milkSources.join('、')} · 已记录</p>
            </div>
          </li>
          <li>
            <Milk />
            <div>
              <b>生产加工</b>
              <p>
                {b.live ? '正在生产' : '已完成'} · {b.date}
              </p>
            </div>
          </li>
          <li>
            <ShieldCheck />
            <div>
              <b>成品检验</b>
              <p>{b.live ? '待终检取样，尚未放行' : '模拟检验记录显示本批已复核放行'}</p>
            </div>
          </li>
          <li>
            <ClipboardList />
            <div>
              <b>冷链发运</b>
              <p>{b.live ? '待发生' : '已发运'}</p>
            </div>
          </li>
        </ol>
      </section>
      <section className="cx-card" id="cx-label">
        <h2>
          <FileText />
          包装标签依据
        </h2>
        {label ? (
          <>
            <p>模拟标签 {label.id} · 请以手中实物包装为准</p>
            <dl className="cx-label">
              <dt>配料表</dt>
              <dd>{label.ingredients}</dd>
              <dt>过敏原声明</dt>
              <dd>{label.allergen}</dd>
            </dl>
            <details>
              <summary>营养成分表 · 每 100 g</summary>
              <dl className="cx-nutri">
                {Object.entries({
                  能量: label.energy,
                  蛋白质: label.protein,
                  脂肪: label.fat,
                  碳水化合物: label.carbs,
                  钠: label.sodium,
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </>
        ) : (
          <p>该批次的成品标签尚待归档。</p>
        )}
      </section>
      <Advisor b={b} />
      <ConsumerLookup />
    </>
  )
}

export function Consumer({ q }: { q: URLSearchParams }) {
  const id = (q.get('batch') ?? SHIPPED).trim().toUpperCase()
  const b = publicBatch(id)
  return (
    <main className="cx-shell">
      <div className="cx-phone">
        <header className="cx-brand">
          <span>
            <Milk size={20} />
          </span>
          <strong>曦强乳业</strong>
          <i />
          产品溯源
        </header>
        {b ? (
          <BatchPage key={b.id} b={b} via={q.get('via')} />
        ) : (
          <section className="cx-card">
            <h1>查找产品批次</h1>
            <ConsumerLookup initial={id} error />
          </section>
        )}
        <footer>曦强乳业 AI4S · 消费者演示专区</footer>
      </div>
    </main>
  )
}
