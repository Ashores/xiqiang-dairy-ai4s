import { useEffect, useMemo, useRef } from 'react'
import * as ec from 'echarts/core'
import { LineChart, BarChart } from 'echarts/charts'
import {
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  MarkAreaComponent,
  GraphicComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { batchSeries, LIVE, timeOf } from './data'
ec.use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  MarkAreaComponent,
  GraphicComponent,
  CanvasRenderer,
])
export function Chart({ option, height = 230, label }: { option: any; height?: number; label: string }) {
  const el = useRef<HTMLDivElement>(null),
    chart = useRef<ReturnType<typeof ec.init> | null>(null)
  useEffect(() => {
    if (!el.current) return
    const c = ec.init(el.current, undefined, { renderer: 'canvas' })
    chart.current = c
    const obs = new ResizeObserver(() => c.resize())
    obs.observe(el.current)
    return () => {
      obs.disconnect()
      c.dispose()
      chart.current = null
    }
  }, [])
  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true })
  }, [option])
  return <div className="chart" role="img" aria-label={label} style={{ height }} ref={el} />
}
const ink = '#798886',
  pale = '#e6edeb',
  mint = '#118b73'
export function Legend({ metric = 'pH' }: { metric?: string }) {
  return (
    <div className="legend">
      <span>
        <i className="linekey" />
        实测{metric === 'pH' ? ' pH' : '温度'}
      </span>
      <span>
        <i className="dashkey" />
        模型预测
      </span>
      <span>
        <i className="bandkey" />
        历史参考带
      </span>
    </div>
  )
}
export function Trend({
  metric = 'pH',
  height = 190,
  replay = 100,
  batch = LIVE,
}: {
  metric?: 'pH' | '温度'
  height?: number
  replay?: number
  batch?: string
}) {
  const opt = useMemo(() => {
    const arr = batchSeries(batch, metric),
      cut = (arr.length * replay) / 100,
      ph = metric === 'pH'
    const axis = arr.map((s) => s.t)
    const y = (val: number | null) => (val === null ? '—' : val.toFixed(ph ? 2 : 1) + (ph ? '' : ' °C'))
    return {
      animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      animationDuration: 750,
      grid: { left: 40, right: 16, top: 24, bottom: 28 },
      textStyle: { fontFamily: 'Arial, Microsoft YaHei, sans-serif' },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: '#102f2b',
        borderWidth: 0,
        textStyle: { color: '#e9f7f2' },
        formatter: (params: any[]) => {
          const i = params[0].dataIndex,
            s = arr[i]
          return (
            timeOf(s.t) +
            '<br/>实测　' +
            y(s.actual) +
            '<br/>预测　' +
            y(s.forecast) +
            '<br/>参考　' +
            y(s.low) +
            ' – ' +
            y(s.high)
          )
        },
      },
      xAxis: {
        type: 'category',
        data: axis,
        boundaryGap: false,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: pale } },
        axisLabel: {
          color: ink,
          fontSize: 11,
          interval: (i: number, v: string) => Number(v) % 60 === 0 || (!ph && i === 0),
          formatter: (v: string) => timeOf(+v),
        },
      },
      yAxis: {
        type: 'value',
        min: ph ? 4 : 41.7,
        max: ph ? 7 : 42.5,
        interval: ph ? 1 : 0.2,
        axisLabel: { color: ink, fontSize: 11, formatter: (v: number) => (ph ? v.toFixed(1) : v.toFixed(1)) },
        splitLine: { lineStyle: { color: pale, type: 'dashed' } },
      },
      series: [
        {
          name: '参考下界',
          type: 'line',
          stack: 'band',
          data: arr.map((s) => s.low),
          lineStyle: { opacity: 0 },
          symbol: 'none',
          silent: true,
          areaStyle: { opacity: 0 },
        },
        {
          name: '参考范围',
          type: 'line',
          stack: 'band',
          data: arr.map((s) => s.high - s.low),
          lineStyle: { opacity: 0 },
          symbol: 'none',
          silent: true,
          areaStyle: { color: '#aac7bb', opacity: 0.42 },
        },
        {
          name: '实测',
          type: 'line',
          data: arr.map((s, i) => (i <= cut ? s.actual : null)),
          symbol: 'none',
          smooth: 0.22,
          lineStyle: { width: 3, color: mint },
          itemStyle: { color: mint },
          areaStyle: {
            color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(32,163,125,.13)' },
              { offset: 1, color: 'rgba(32,163,125,.005)' },
            ]),
          },
        },
        {
          name: '预测',
          type: 'line',
          data: arr.map((s, i) => (i <= cut ? s.forecast : null)),
          symbol: 'none',
          lineStyle: { color: '#d38a39', width: 2.5, type: 'dashed' },
          markLine:
            batch === LIVE
              ? {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { type: 'dashed', color: '#b49462' },
                  label: {
                    formatter: '11:20 预警',
                    color: '#9a691f',
                    fontSize: 10,
                    position: 'insideStartTop',
                    rotate: 0,
                    backgroundColor: '#fff7e8',
                    padding: [3, 5],
                    borderRadius: 3,
                  },
                  data: [{ xAxis: axis.indexOf(200) }],
                }
              : undefined,
        },
      ],
    }
  }, [metric, batch, replay])
  return <Chart option={opt} height={height} label={metric + '实测趋势、历史参考带及模型预测'} />
}
export function MiniTrend({
  values,
  color = '#178876',
  bars = false,
}: {
  values: number[]
  color?: string
  bars?: boolean
}) {
  const r = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = r.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const w = 72,
      h = 32,
      d = 2
    c.width = w * d
    c.height = h * d
    ctx.scale(d, d)
    const lo = Math.min(...values),
      hi = Math.max(...values),
      xy = values.map((v, i) => [
        2 + (i * (w - 4)) / (values.length - 1),
        h - 4 - ((v - lo) / (hi - lo || 1)) * (h - 9),
      ])
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    ctx.strokeStyle = color
    if (bars) {
      xy.forEach(([x, y], i) => {
        ctx.fillStyle = color + (i === xy.length - 1 ? '' : '70')
        ctx.fillRect(x - 1.5, y, 3, h - y)
      })
    } else {
      ctx.beginPath()
      xy.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.stroke()
      ctx.lineTo(w - 2, h)
      ctx.lineTo(2, h)
      ctx.closePath()
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, color + '33')
      g.addColorStop(1, color + '00')
      ctx.fillStyle = g
      ctx.fill()
    }
  }, [values, color, bars])
  return <canvas className="spark" width="144" height="64" ref={r} aria-hidden="true" />
}
export function SimpleChart({
  labels,
  values,
  reference,
  unit = '',
  height = 215,
  bars = false,
}: {
  labels: string[]
  values: number[]
  reference?: number[]
  unit?: string
  height?: number
  bars?: boolean
}) {
  const opt = useMemo(
    () => ({
      animation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      grid: { left: 48, right: 18, top: 18, bottom: 32 },
      tooltip: { trigger: 'axis', confine: true },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: ink, fontSize: 11 },
        axisLine: { lineStyle: { color: pale } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        scale: !bars,
        axisLabel: { color: ink, formatter: '{value}' + unit },
        splitLine: { lineStyle: { color: pale, type: 'dashed' } },
      },
      series: [
        {
          name: '实测',
          data: values,
          type: bars ? 'bar' : 'line',
          barMaxWidth: 34,
          smooth: true,
          itemStyle: { color: mint, borderRadius: [4, 4, 0, 0] },
          symbolSize: 5,
        },
        ...(reference
          ? [
              {
                name: '参考基线',
                data: reference,
                type: 'line',
                symbol: 'none',
                lineStyle: { color: '#ba9155', type: 'dashed' },
              },
            ]
          : []),
      ],
    }),
    [labels, values, reference, unit, bars],
  )
  return <Chart label="指标与参考值对比" option={opt} height={height} />
}
