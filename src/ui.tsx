import React, { createContext, useContext, useEffect, useId, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import {
  Bot,
  X,
  SearchX,
  MapPin,
  Factory,
  Boxes,
  Workflow,
  Activity,
  Database,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  ChartNoAxesCombined,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api, type Page } from './data'
export const navItems: { id: Page; name: string; icon: LucideIcon; short: string }[] = [
  { id: 'home', name: '工作总览', icon: LayoutDashboard, short: '总览' },
  { id: 'trace', name: '品质溯源', icon: Workflow, short: '追溯' },
  { id: 'alerts', name: '工艺预警', icon: Activity, short: '预警' },
  { id: 'assets', name: '设备运维', icon: Factory, short: '设备' },
  { id: 'data', name: '数据治理', icon: Database, short: '数据' },
  { id: 'demand', name: '需求分析', icon: ChartNoAxesCombined, short: '需求' },
  { id: 'research', name: '科研工作台', icon: FlaskConical, short: '科研' },
  { id: 'mechanisms', name: '机理图谱与模型', icon: Workflow, short: '机理' },
  { id: 'acceptance', name: '项目验收与交付', icon: ClipboardList, short: '验收' },
  { id: 'consumer', name: '消费者溯源', icon: MapPin, short: '消费者' },
]
export const chain = [
  { name: '牧场奶源', icon: MapPin },
  { name: '收奶入罐', icon: Database },
  { name: '生产加工', icon: Factory },
  { name: '品质检验', icon: ClipboardList },
  { name: '仓储发运', icon: Boxes },
]
export const useBusiness = () => useSyncExternalStore(api.subscribe, api.getSnapshot)
const routeListeners = new Set<() => void>()
const watch = (fn: () => void) => {
  routeListeners.add(fn)
  window.addEventListener('hashchange', fn)
  return () => {
    routeListeners.delete(fn)
    window.removeEventListener('hashchange', fn)
  }
}
export const useRoute = () => {
  const raw = useSyncExternalStore(watch, () => location.hash)
  const [key, search = ''] = raw.replace(/^#\/?/, '').split('?')
  return { page: navItems.find((n) => n.id === key)?.id ?? 'home', q: new URLSearchParams(search) }
}
export function go(page: Page, params: Record<string, string> = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== ''))
  location.hash = '/' + page + (qs.size ? '?' + qs.toString() : '')
  // Controlled inputs need the new route during the same event as their change.
  routeListeners.forEach((fn) => fn())
}
export function changeQuery(
  q: URLSearchParams,
  key: string,
  v: string,
  page: Page,
  extras: Record<string, string> = {},
) {
  go(page, { ...Object.fromEntries(q), [key]: v, ...extras })
}
export const ToastContext = createContext<(m: string) => void>(() => {})
export const useToast = () => useContext(ToastContext)
export function Badge({
  children,
  tone = 'mint',
  dot = false,
}: {
  children: React.ReactNode
  tone?: string
  dot?: boolean
}) {
  return (
    <span className={'badge ' + tone}>
      {dot && <i />}
      {children}
    </span>
  )
}
export function Btn({
  children,
  kind = 'secondary',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: string }) {
  return (
    <button {...props} className={'btn ' + kind + ' ' + className}>
      {children}
    </button>
  )
}
export function Panel({
  title,
  sub,
  action,
  children,
  className = '',
}: {
  title: string
  sub?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={'panel ' + className}>
      <div className="panelhead">
        <div>
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
export const AgentLaunchContext = createContext<{ title: string; open: () => void } | null>(null)
export function Head({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  const agent = useContext(AgentLaunchContext)
  return (
    <header className="pagehead">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="headacts">
        {agent && (
          <button className="agenttrigger" onClick={agent.open}>
            <Bot size={17} />
            {agent.title}
          </button>
        )}
        {children}
      </div>
    </header>
  )
}
export function Tabs({
  items,
  value,
  on,
}: {
  items: [string, string][]
  value: string
  on: (s: string) => void
}) {
  return (
    <div className="tabs" role="tablist">
      {items.map(([id, label]) => (
        <button
          key={id}
          role="tab"
          aria-selected={value === id}
          className={value === id ? 'sel' : ''}
          onClick={() => on(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty">
      <SearchX size={24} />
      <p>{children}</p>
    </div>
  )
}
export function Details({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="details">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Modal({
  title,
  sub,
  children,
  close,
}: {
  title: string
  sub?: string
  children: React.ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDivElement>(null),
    id = useId(),
    onClose = useRef(close)
  onClose.current = close
  useEffect(() => {
    const el = document.activeElement as HTMLElement | null
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const f =
      ref.current?.querySelector<HTMLElement>('[data-autofocus]') ??
      ref.current?.querySelector<HTMLElement>('input:not([type="checkbox"]),textarea,button')
    f?.focus()
    const cb = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose.current()
      }
      if (e.key === 'Tab') {
        const nodes = Array.from(
          ref.current?.querySelectorAll<HTMLElement>(
            'button:not([disabled]),input:not([disabled]),textarea,select,a[href]',
          ) || [],
        )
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
    document.addEventListener('keydown', cb)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', cb)
      el?.focus()
    }
  }, [])
  return createPortal(
    <div
      className="scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={id} ref={ref}>
        <header>
          <div>
            <h2 id={id}>{title}</h2>
            {sub && <p>{sub}</p>}
          </div>
          <button className="iconbtn" onClick={close} aria-label="关闭弹窗">
            <X size={20} />
          </button>
        </header>
        <div className="modalbody">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
export function Brand() {
  return (
    <div className="branding">
      <div className="brandmark" aria-hidden="true">
        <i />
        <b />
        <em />
      </div>
      <div>
        <strong>曦强乳业</strong>
        <small>AI4S 科研管理平台</small>
      </div>
    </div>
  )
}
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Stat({ label, value, unit }: { label: string; value: React.ReactNode; unit?: string }) {
  return (
    <div className="stat">
      <small>{label}</small>
      <strong>
        {value}
        {unit && <em>{unit}</em>}
      </strong>
    </div>
  )
}
