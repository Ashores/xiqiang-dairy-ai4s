import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity,
  ArrowUp,
  Bot,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleDot,
  FileSearch,
  FlaskConical,
  GitBranch,
  MessageSquare,
  Microscope,
  Network,
  Plus,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react'
import { api, findExperimentFor, LIVE, MODEL, selectedHoldoutIds, SHIPPED } from '../data'
import { Btn, go, useToast } from '../ui'
import { answer, execute, infer } from './engine'
import { profiles, type Action, type Context, type Intent, type Turn } from './catalog'
const icons = {
  trace: GitBranch,
  alerts: Activity,
  assets: Wrench,
  data: Network,
  demand: FlaskConical,
  research: Microscope,
}
const KEY = 'xiqiang.ai4s.agent-history.v1'
function saved(key: string): Turn[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || '{}')[key] || []
  } catch {
    return []
  }
}
function persist(key: string, turns: Turn[]) {
  try {
    let all: Record<string, Turn[]> = {}
    try {
      all = JSON.parse(sessionStorage.getItem(KEY) || '{}')
    } catch {}
    all[key] = turns.slice(-10)
    sessionStorage.setItem(KEY, JSON.stringify(all))
  } catch {}
}
export function clearAgentHistory() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {}
}
function contextLabel(ctx: Context) {
  const q = ctx.query
  if (ctx.module === 'research' && q.scenario)
    return (q.version || MODEL) + ' · ' + (q.batch || LIVE) + ' · 干实验快照'
  if (ctx.module === 'research')
    return MODEL + ' · 已选 ' + selectedHoldoutIds(q.samples).length + ' 个留出批次'
  if (ctx.module === 'assets' && q.handoff && q.handoff === api.getSnapshot().orderId)
    return (q.id || 'F-02') + ' · 工艺转交 ' + q.handoff
  return ctx.module === 'trace'
    ? q.tab === 'list'
      ? q.find || q.batch || SHIPPED
      : q.batch || SHIPPED
    : ctx.module === 'alerts'
      ? LIVE
      : ctx.module === 'assets'
        ? q.id || 'F-02'
        : ctx.module === 'data'
          ? '一号车间 · 七类数据源'
          : (q.product || '全部产品') + ' · ' + (q.channel || '全部渠道') + (q.tag ? ' · ' + q.tag : '')
}
export function AgentDrawer({ ctx, close }: { ctx: Context; close: () => void }) {
  const profile = profiles[ctx.module],
    Icon = icons[ctx.module],
    historyKey =
      ctx.module +
      ':' +
      JSON.stringify(
        Object.entries(ctx.query)
          .filter(([k]) => k !== 'agent')
          .sort(),
      )
  const [turns, setTurns] = useState<Turn[]>(() => saved(historyKey)),
    [text, setText] = useState(''),
    [busy, setBusy] = useState(''),
    [pending, setPending] = useState<{ id: string; action: Action } | null>(null),
    [model, setModel] = useState(''),
    [useModel, setUseModel] = useState(false)
  const panel = useRef<HTMLElement>(null),
    tail = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    alive = useRef(true),
    lock = useRef(false),
    abort = useRef<AbortController | null>(null),
    toast = useToast(),
    closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    alive.current = true
    const active = document.activeElement as HTMLElement | null
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    input.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
      }
      if (e.key === 'Tab') {
        const nodes = Array.from(
          panel.current?.querySelectorAll<HTMLElement>('button:enabled,textarea,select,summary') || [],
        ).filter((n) => n.offsetParent !== null)
        const first = nodes[0],
          last = nodes.at(-1)
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last?.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first?.focus()
        }
      }
    }
    document.addEventListener('keydown', key)
    const c = new AbortController()
    if (location.protocol !== 'file:')
      fetch('/api/agent/status', { signal: c.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.configured && alive.current) setModel(data.model)
        })
        .catch(() => {})
    return () => {
      alive.current = false
      abort.current?.abort()
      c.abort()
      document.body.style.overflow = old
      document.removeEventListener('keydown', key)
      active?.focus()
    }
  }, [])
  useEffect(() => {
    persist(historyKey, turns)
    tail.current?.scrollIntoView({ block: 'end', behavior: 'instant' })
  }, [turns, historyKey, busy, pending])
  async function ask(question: string) {
    const prompt = question.trim().slice(0, 500)
    if (!prompt || lock.current) return
    lock.current = true
    setPending(null)
    setText('')
    setBusy(prompt)
    const last = turns.at(-1),
      controller = new AbortController()
    abort.current = controller
    let intent: Intent | null = infer(ctx, prompt, last),
      method = '本地规则与业务工具'
    if (useModel && model) {
      try {
        const r = await fetch('/api/agent/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ module: ctx.module, question: prompt, previous: last?.intent }),
          signal: controller.signal,
        })
        if (!r.ok) throw new Error()
        const v = await r.json()
        intent = (profile.intents as readonly string[]).includes(v.intent) ? v.intent : null
        method = '本机模型 ' + model + ' · 业务工具'
      } catch {
        method = '本机模型未连接，已使用本地规则与业务工具'
      }
    }
    const result = answer(ctx, prompt, last, intent)
    await new Promise<void>((resolve) => window.setTimeout(resolve, 220))
    if (alive.current) {
      setTurns((t) =>
        [...t, { id: Date.now().toString(36), question: prompt, answer: result, method, intent }].slice(-10),
      )
      setBusy('')
    }
    lock.current = false
  }
  useEffect(() => {
    const handoff = ctx.query.handoff
    if (
      ctx.module === 'assets' &&
      handoff &&
      handoff === api.getSnapshot().orderId &&
      !saved(historyKey).length
    ) {
      void ask('核对工艺诊断智能体转来的工单 ' + handoff)
    }
  }, [historyKey])
  function perform() {
    if (!pending) return
    const msg = execute(pending.action)
    setTurns((ts) => ts.map((t) => (t.id === pending.id ? { ...t, receipt: msg } : t)))
    setPending(null)
    toast('操作已核对，执行结果已记入对话')
  }
  const move = (p: Parameters<typeof go>[0], params?: Record<string, string>) => {
    close()
    go(p, params)
  }
  return createPortal(
    <div
      className="agentbackdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <aside
        className="agentdrawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-title"
        ref={panel}
      >
        <header className="agenthead">
          <span className="agentlogo">
            <Icon size={23} />
          </span>
          <div>
            <small>AI4S 岗位智能体</small>
            <h2 id="agent-title">{profile.name}</h2>
          </div>
          <button className="iconbtn" title="关闭智能体" aria-label="关闭智能体" onClick={close}>
            <X size={20} />
          </button>
        </header>
        <div className="agentcontext">
          <CircleDot size={14} />
          <span>当前上下文</span>
          <b>{contextLabel(ctx)}</b>
        </div>
        <div className="agentstream">
          <div className="agentintro">
            <span className="agentintroicon">
              <Bot size={20} />
            </span>
            <div>
              <b>{profile.desc}</b>
              <p>结论附业务记录。修改数据前可预览操作。</p>
            </div>
          </div>
          <div className="agentprompts">
            {(ctx.module === 'research' && ctx.query.scenario
              ? ['解读当前干实验场景', ...profile.prompts]
              : profile.prompts
            ).map((p) => (
              <button key={p} disabled={!!busy} onClick={() => ask(p)}>
                <MessageSquare size={14} />
                {p}
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
          {turns.map((t) => (
            <div className="agentturn" key={t.id}>
              <div className="userbubble">{t.question}</div>
              <div className="answertop">
                <span>
                  <Bot size={15} />
                </span>
                <small>{profile.name}</small>
              </div>
              <article className="answerbody">
                <h3>{t.answer.title}</h3>
                <p>{t.answer.summary}</p>
                {t.answer.steps.length > 0 && (
                  <details className="agenttools">
                    <summary>
                      <CheckCheck size={14} />
                      已调用 {t.answer.steps.length} 项业务工具
                      <ChevronDown size={12} />
                    </summary>
                    {t.answer.steps.map((st) => (
                      <div key={st.tool}>
                        <Check size={12} />
                        {st.tool}
                        <small>{st.result}</small>
                      </div>
                    ))}
                  </details>
                )}
                {t.answer.facts.length > 0 && (
                  <div className="facts">
                    <strong>
                      <FileSearch size={14} />
                      业务依据
                    </strong>
                    {t.answer.facts.map((f, i) => (
                      <div className="fact" key={i}>
                        <b>{f.source}</b>
                        <p>{f.value}</p>
                        {f.link && (
                          <button className="textbtn" onClick={() => move(f.link!.page, f.link!.params)}>
                            {f.link.label}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {t.answer.hint && <p className="agenthint">{t.answer.hint}</p>}
                <div className="agentlinks">
                  {t.answer.links.map((l) => (
                    <button key={l.label} onClick={() => move(l.page, l.params)}>
                      {l.label}
                      <ChevronRight size={12} />
                    </button>
                  ))}
                </div>
                {t.receipt ? (
                  <div className="receipt">
                    <ShieldCheck size={16} />
                    <div>
                      <span>{t.receipt}</span>
                      <button
                        className="textbtn"
                        onClick={() => {
                          const k = t.answer.actions[0]?.kind
                          if (k === 'experiment') {
                            const snapshot = findExperimentFor(t.answer.actions[0].ids ?? [])
                            move('research', {
                              tab: 'records',
                              experiment: snapshot?.id || '',
                              samples: ctx.query.samples || '',
                            })
                          } else if (k === 'trial') move('research', { tab: 'tasks' })
                          else if (k === 'map') move('assets', { tab: 'detail', id: 'F-02' })
                          else move('assets', { tab: 'orders', id: 'F-02' })
                        }}
                      >
                        查看执行记录
                      </button>
                      {t.answer.actions[0]?.kind === 'dispatch' && api.getSnapshot().orderId && (
                        <button
                          className="textbtn"
                          onClick={() =>
                            move('assets', {
                              tab: 'orders',
                              id: 'F-02',
                              handoff: api.getSnapshot().orderId!,
                              agent: '1',
                            })
                          }
                        >
                          交给设备运维智能体
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  t.answer.actions.map((a) => (
                    <Btn key={a.kind} onClick={() => setPending({ id: t.id, action: a })}>
                      <Plus />
                      {a.label}
                    </Btn>
                  ))
                )}
                <small className="method">{t.method} · 模拟数据</small>
              </article>
            </div>
          ))}
          {busy && (
            <div className="busyagent" role="status">
              <span />
              <span />
              <span />
              正在核对业务记录
            </div>
          )}
          {pending && (
            <div className="confirmagent">
              <strong>待确认操作</strong>
              <p>{pending.action.detail}</p>
              <div className="actions">
                <Btn kind="primary" onClick={perform}>
                  确认执行
                </Btn>
                <Btn onClick={() => setPending(null)}>取消操作</Btn>
              </div>
            </div>
          )}
          <div ref={tail} />
        </div>
        <footer className="agentfoot">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              ask(text)
            }}
          >
            <textarea
              aria-label="向智能体提问"
              placeholder="输入业务问题，Enter 发送…"
              ref={input}
              rows={2}
              maxLength={500}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  ask(text)
                }
              }}
            />
            <button aria-label="发送问题" type="submit" disabled={!text.trim() || !!busy}>
              <ArrowUp size={18} />
            </button>
          </form>
          <div className="agentfootline">
            {model ? (
              <label>
                <input type="checkbox" checked={useModel} onChange={(e) => setUseModel(e.target.checked)} />{' '}
                使用本机模型 {model}
              </label>
            ) : (
              <span>
                <span className="tinyled" />
                离线工具推理
              </span>
            )}
            {turns.length > 0 && (
              <button
                disabled={!!busy}
                onClick={() => {
                  setTurns([])
                  setPending(null)
                  input.current?.focus()
                }}
              >
                新对话
              </button>
            )}
          </div>
        </footer>
      </aside>
    </div>,
    document.body,
  )
}
