import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

/** Material-flow edges use the actual card positions, including split and merge operations. */
export function TraceConnections({
  root,
  stage,
  running,
  batch,
}: {
  root: RefObject<HTMLDivElement | null>
  stage: number
  running: boolean
  batch: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const host = root.current,
      el = canvas.current
    if (!host || !el) return
    const ctx = el.getContext('2d')
    if (!ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    type Point = { x: number; y: number }
    type Edge = { a: Point; b: Point; stage: number; pending: boolean; vertical: boolean }
    let edges: Edge[] = []
    const curve = (e: Edge) => {
      const { a, b } = e
      const x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2
      return e.vertical
        ? [
            { x: a.x, y },
            { x: b.x, y },
          ]
        : [
            { x, y: a.y },
            { x, y: b.y },
          ]
    }
    const draw = (time: number) => {
      ctx.clearRect(0, 0, host.clientWidth, host.clientHeight)
      for (const e of edges) {
        const [c, d] = curve(e),
          on = e.stage === stage,
          done = stage >= 0 && e.stage < stage
        ctx.strokeStyle = e.pending ? '#ced8d1' : on ? '#248a56' : done ? '#78ae88' : '#a6c6ae'
        ctx.lineWidth = on ? 2.2 : 1.5
        ctx.setLineDash(e.pending ? [3, 3] : [])
        ctx.beginPath()
        ctx.moveTo(e.a.x, e.a.y)
        ctx.bezierCurveTo(c.x, c.y, d.x, d.y, e.b.x, e.b.y)
        ctx.stroke()
        if (on && running && !reduced && !e.pending) {
          const t = (time % 1000) / 1000,
            u = 1 - t
          const coordinate = (k: 'x' | 'y') =>
            u ** 3 * e.a[k] + 3 * u * u * t * c[k] + 3 * u * t * t * d[k] + t ** 3 * e.b[k]
          ctx.beginPath()
          ctx.arc(coordinate('x'), coordinate('y'), 2.4, 0, Math.PI * 2)
          ctx.fillStyle = '#42ad69'
          ctx.fill()
        }
      }
      if (running && !reduced) frame = requestAnimationFrame(draw)
    }
    const measure = () => {
      cancelAnimationFrame(frame)
      const dpr = Math.min(devicePixelRatio || 1, 2),
        board = host.getBoundingClientRect()
      el.width = Math.round(host.clientWidth * dpr)
      el.height = Math.round(host.clientHeight * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const lanes = Array.from(host.querySelectorAll('.lane')).map((lane) =>
        Array.from(lane.querySelectorAll('.tracenode')),
      )
      edges = []
      const connect = (from: Element | undefined, to: Element | undefined, s: number, vertical = false) => {
        if (!from || !to) return
        const a = from.getBoundingClientRect(),
          b = to.getBoundingClientRect()
        edges.push({
          a: {
            x: (vertical ? a.left + a.width / 2 : a.right) - board.left,
            y: (vertical ? a.bottom : a.top + a.height / 2) - board.top,
          },
          b: {
            x: (vertical ? b.left + b.width / 2 : b.left) - board.left,
            y: (vertical ? b.top : b.top + b.height / 2) - board.top,
          },
          stage: s,
          pending: from.classList.contains('waiting') || to.classList.contains('waiting'),
          vertical,
        })
      }
      if (lanes.length === 6) {
        lanes[0].forEach((n) => connect(n, lanes[1][0], 0))
        connect(lanes[1][0], lanes[2][0], 1)
        connect(lanes[2][0], lanes[2][1], 2, true)
        connect(lanes[2][0], lanes[3][0], 2)
        connect(lanes[2][1], lanes[3][1], 2)
        connect(lanes[3][0], lanes[3][1], 3, true)
        connect(lanes[3][1], lanes[4][0], 3)
        lanes[5].forEach((n) => connect(lanes[4][0], n, 4))
      }
      draw(performance.now())
    }
    const ro = new ResizeObserver(measure)
    ro.observe(host)
    measure()
    return () => {
      ro.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [root, stage, running, batch])
  return <canvas aria-hidden="true" className="traceconnections" ref={canvas} />
}
