/// <reference types="vite/client" />
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import type { PlantView } from './plantRenderer'
import poster from './plant-fallback.webp'
import './PlantScene.css'

type PlantSceneProps = { onInspect?: () => void; expanded?: boolean }

/** The metalwork poster also serves as the first frame while the optional 3D layer loads. */
export default function PlantScene({ onInspect, expanded = false }: PlantSceneProps) {
  const figure = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const view = useRef<PlantView | null>(null)
  const selectTank = useRef(onInspect)
  const [hasWebgl, setHasWebgl] = useState(false)
  const [staticOnly, setStaticOnly] = useState(false)
  const [zoom, setZoom] = useState(100)
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [anchor, setAnchor] = useState([48.72, 22.13])
  useEffect(() => {
    selectTank.current = onInspect
  }, [onInspect])

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(preference.matches)
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const host = surface.current
    setHasWebgl(false)
    setStaticOnly(false)
    setZoom(100)
    if (!host || (reduced && !expanded)) return
    let disposed = false
    const load = async () => {
      try {
        const { createPlantRenderer } = await import('./plantRenderer')
        if (disposed) return
        view.current = createPlantRenderer(host, {
          reducedMotion: reduced,
          expanded,
          onAnchor: (x, y) => setAnchor([x, y]),
          onZoom: setZoom,
          onInspect: () => selectTank.current?.(),
          onContextLoss: () => {
            if (!disposed) {
              setHasWebgl(false)
              setStaticOnly(true)
            }
          },
        })
        setHasWebgl(true)
      } catch {
        // The rendered poster and its factory inspection hotspot stay available on presentation hardware.
        if (!disposed) {
          host.replaceChildren()
          setHasWebgl(false)
          setStaticOnly(true)
        }
      }
    }
    let cancel: () => void
    if ('requestIdleCallback' in window) {
      const token = window.requestIdleCallback(
        () => {
          void load()
        },
        { timeout: 850 },
      )
      cancel = () => window.cancelIdleCallback(token)
    } else {
      const token = globalThis.setTimeout(() => {
        void load()
      }, 120)
      cancel = () => globalThis.clearTimeout(token)
    }
    return () => {
      disposed = true
      cancel()
      view.current?.dispose()
      view.current = null
    }
  }, [reduced, expanded])

  useEffect(() => {
    const host = surface.current
    if (!host || hasWebgl) return
    // Project the tank hotspot through object-fit: contain on browsers using the offline poster.
    const align = () => {
      const { width, height } = host.getBoundingClientRect()
      if (!width || !height) return
      const scale = Math.min(width / 1200, height / 460)
      setAnchor([50 + ((48.72 - 50) * 1200 * scale) / width, 50 + ((22.13 - 50) * 460 * scale) / height])
    }
    const resize = new ResizeObserver(align)
    resize.observe(host)
    align()
    return () => resize.disconnect()
  }, [hasWebgl])

  useEffect(() => {
    const visual = figure.current
    const banner = visual?.parentElement
    if (!banner || !visual || expanded || reduced || !window.matchMedia('(pointer: fine)').matches) return
    const move = (e: PointerEvent) => {
      const area = banner.getBoundingClientRect()
      visual.style.setProperty('--plant-shift-x', `${((e.clientX - area.left) / area.width - 0.5) * 5}px`)
      visual.style.setProperty('--plant-shift-y', `${((e.clientY - area.top) / area.height - 0.5) * 3}px`)
    }
    const reset = () => {
      visual.style.removeProperty('--plant-shift-x')
      visual.style.removeProperty('--plant-shift-y')
    }
    banner.addEventListener('pointermove', move, { passive: true })
    banner.addEventListener('pointerleave', reset)
    return () => {
      banner.removeEventListener('pointermove', move)
      banner.removeEventListener('pointerleave', reset)
      reset()
    }
  }, [reduced, expanded])

  const position = {
    '--plant-anchor-x': `${anchor[0]}%`,
    '--plant-anchor-y': `${anchor[1]}%`,
  } as CSSProperties
  return (
    <div
      ref={figure}
      className={`plant-scene${expanded ? ' plant-scene--expanded' : ''}${expanded && hasWebgl ? ' plant-scene--orbit' : ''}`}
      role="group"
      aria-label="发酵产线设备等距视图"
    >
      <span className="plant-scene__aura" aria-hidden="true" />
      <span className="plant-scene__grid" aria-hidden="true" />
      <div className="plant-scene__stage" style={position}>
        <img
          className={`plant-scene__poster${hasWebgl ? ' is-covered' : ''}`}
          src={poster}
          draggable={false}
          alt="三台不锈钢发酵罐、换热器、循环管线与控制柜"
        />
        <div
          ref={surface}
          aria-hidden="true"
          className={`plant-scene__webgl${hasWebgl ? ' is-ready' : ''}`}
        />
        {onInspect && (
          <button
            type="button"
            className="plant-scene__inspect"
            onClick={onInspect}
            aria-label="查看 F-02 发酵罐"
            title="查看 F-02 发酵罐"
          >
            <span className="plant-scene__chip">
              <i aria-hidden="true" />
              F-02
            </span>
            <span className="plant-scene__reticle" aria-hidden="true" />
          </button>
        )}
      </div>
      {expanded && hasWebgl && (
        <div className="plant-scene__toolbar">
          <span className="plant-scene__hint">
            <span className="plant-scene__mouse-hint">拖动旋转 · 滚轮缩放</span>
            <span className="plant-scene__touch-hint">拖动旋转 · 双指缩放</span>
          </span>
          <div className="plant-scene__tools" role="group" aria-label="三维视角控制">
            <button
              type="button"
              aria-label="缩小模型"
              title="缩小模型"
              disabled={zoom <= 65}
              onClick={() => view.current?.zoomBy(1 / 1.22)}
            >
              <Minus size={14} aria-hidden="true" />
            </button>
            <output aria-label="当前缩放比例">{zoom}%</output>
            <button
              type="button"
              aria-label="放大模型"
              title="放大模型"
              disabled={zoom >= 220}
              onClick={() => view.current?.zoomBy(1.22)}
            >
              <Plus size={14} aria-hidden="true" />
            </button>
            <span className="plant-scene__tool-rule" aria-hidden="true" />
            <button type="button" className="plant-scene__reset" onClick={() => view.current?.resetView()}>
              <RotateCcw size={13} aria-hidden="true" />
              重置视角
            </button>
          </div>
        </div>
      )}
      {expanded && staticOnly && (
        <div className="plant-scene__toolbar">
          <span className="plant-scene__hint">静态产线视图</span>
        </div>
      )}
    </div>
  )
}
