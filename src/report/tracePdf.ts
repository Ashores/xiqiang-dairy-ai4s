import { PDFDocument, PageSizes, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import sansUrl from './fonts/XQReportSans.ttf?inline'
import scienceUrl from './fonts/XQScienceSans.ttf?inline'
import serifUrl from './fonts/XQReportSerif.ttf?inline'
import { CLOCK, type Batch } from '../data'

type Entry = { id: string; name: string; rows: [string, string][]; pending?: boolean }
export type TraceReport =
  | { kind: 'batch'; batch: Batch; stages: Entry[][] }
  | { kind: 'results'; raw: boolean; query: string; batches: Batch[] }

const [width, height] = PageSizes.A4
const margin = 44
const inner = width - 2 * margin
const bottom = height - 61
const ink = rgb(0.09, 0.16, 0.14)
const muted = rgb(0.29, 0.36, 0.32)
const green = rgb(0.1, 0.33, 0.24)
const rule = rgb(0.77, 0.82, 0.79)
const tint = rgb(0.94, 0.96, 0.94)
const count = (n: number) => n.toLocaleString('en-US')
const field = (e: Entry, key: string) => e.rows.find(([k]) => k === key)?.[1] ?? '—'
const dispatched = (b: Batch) => b.shipments.reduce((n, d) => n + d.cases, 0)

let fontBuffers: Promise<ArrayBuffer[]> | undefined
function loadFonts() {
  if (!fontBuffers) {
    fontBuffers = Promise.all(
      [sansUrl, serifUrl].map(async (url) => {
        const response = await fetch(url)
        if (!response.ok) throw new Error('报告字体读取失败')
        return response.arrayBuffer()
      }),
    ).catch((error) => {
      fontBuffers = undefined
      throw error
    })
  }
  return fontBuffers
}

function wrap(text: string, font: PDFFont, size: number, max: number) {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let current = ''
    const append = (unit: string) => {
      if (current && font.widthOfTextAtSize(current + unit, size) > max) {
        lines.push(current.trimEnd())
        current = ''
      }
      current += current.length ? unit : unit.trimStart()
    }
    for (const token of paragraph.match(/[A-Za-z0-9_./:+%-]+|./gu) ?? []) {
      if (font.widthOfTextAtSize(token, size) > max) for (const ch of token) append(ch)
      else append(token)
    }
    lines.push(current.trimEnd())
  }
  return lines
}

/** All coordinates below are measured in points from the top edge of an A4 sheet. */
class ReportLayout {
  private page!: PDFPage
  private y = 0
  constructor(
    private doc: PDFDocument,
    private body: PDFFont,
    private titleFace: PDFFont,
    private ref: string,
    private created: string,
  ) {
    this.newPage()
  }

  private text(value: string, x: number, top: number, size = 10, font = this.body, color = ink) {
    this.page.drawText(value, { x, y: height - top - size, size, font, color })
  }
  private line(top: number, color = rule, thickness = 0.6) {
    this.page.drawLine({
      start: { x: margin, y: height - top },
      end: { x: width - margin, y: height - top },
      color,
      thickness,
    })
  }
  private newPage() {
    this.page = this.doc.addPage([width, height])
    this.text('曦强乳业', margin, 27, 13, this.body, green)
    const platform = 'AI4S 科研与智能管理平台'
    this.text(platform, width - margin - this.body.widthOfTextAtSize(platform, 9), 31, 9, this.body, muted)
    this.line(52, green, 1.1)
    this.y = 66
    if (this.doc.getPageCount() > 1) {
      this.text('业务报告续页  /  ' + this.ref, margin, this.y, 9, this.body, muted)
      this.y += 27
    }
  }
  private ensure(space: number) {
    if (this.y + space > bottom) this.newPage()
  }
  heading(title: string) {
    this.text(title, margin, this.y, 25, this.titleFace)
    this.y += 39
    this.text('报告编号  ' + this.ref, margin, this.y, 9.3, this.body, muted)
    const stamp = '导出时间  ' + this.created + '（北京时间）'
    this.text(stamp, width - margin - this.body.widthOfTextAtSize(stamp, 8.7), this.y, 8.7, this.body, muted)
    this.y += 22
  }
  band(items: [string, string][], weights: number[]) {
    const h = 47
    this.ensure(h)
    this.page.drawRectangle({ x: margin, y: height - this.y - h, width: inner, height: h, color: tint })
    let x = margin
    items.forEach(([k, v], i) => {
      this.text(k, x + 9, this.y + 6, 8.6, this.body, muted)
      this.text(v, x + 9, this.y + 21, 10.8, this.body, green)
      x += (inner * weights[i]) / weights.reduce((n, w) => n + w, 0)
    })
    this.y += h + 10
  }
  note(value: string) {
    const lines = wrap(value, this.body, 9.5, inner - 6)
    for (const line of lines) {
      this.ensure(14)
      this.text(line, margin + 2, this.y, 9.5, this.body, muted)
      this.y += 14
    }
    this.y += 8
  }
  table(title: string, headers: string[], proportions: number[], rows: string[][]) {
    const widths = proportions.map((w) => (w * inner) / proportions.reduce((n, v) => n + v, 0))
    const size = 9.4,
      leading = 13.6
    const all = rows.flatMap((row) => {
      const cells = row.map((value, i) => wrap(value, this.body, size, widths[i] - 12))
      const chunks = Math.max(1, Math.ceil(Math.max(...cells.map((c) => c.length)) / 35))
      return Array.from({ length: chunks }, (_, i) => cells.map((c) => c.slice(i * 35, (i + 1) * 35)))
    })
    const rowH = (cells: string[][]) => Math.max(1, ...cells.map((c) => c.length)) * leading + 8
    const numeric = headers.map((name) =>
      ['收奶量', '发运量', '交接温度', '已发运', '发运合计'].includes(name),
    )
    const textX = (value: string, col: number, left: number, fontSize: number) =>
      numeric[col] ? left + widths[col] - 6 - this.body.widthOfTextAtSize(value, fontSize) : left + 6
    const header = (continued = false) => {
      this.y += 5
      this.text(title + (continued ? '（续）' : ''), margin, this.y, 14.1, this.titleFace, ink)
      this.y += 24
      this.page.drawRectangle({ x: margin, y: height - this.y - 21, width: inner, height: 21, color: tint })
      this.line(this.y, green, 0.75)
      let x = margin
      headers.forEach((name, i) => {
        this.text(name, textX(name, i, x, 9.1), this.y + 4, 9.1, this.body, green)
        x += widths[i]
      })
      this.y += 21
    }
    this.ensure(50 + all.slice(0, 2).reduce((sum, cells) => sum + rowH(cells), 0))
    header()
    for (const cells of all) {
      const rh = rowH(cells)
      if (this.y + rh > bottom) {
        this.newPage()
        header(true)
      }
      let x = margin
      cells.forEach((lines, i) => {
        lines.forEach((s, j) => this.text(s, textX(s, i, x, size), this.y + 3 + j * leading, size))
        x += widths[i]
      })
      this.y += rh
      this.line(this.y)
    }
    this.y += 6
  }
  finish() {
    const pages = this.doc.getPages()
    pages.forEach((page, i) => {
      this.page = page
      this.line(height - 46)
      this.text(
        '模拟数据   /   数据截点 ' + CLOCK + '（北京时间）',
        margin,
        height - 36,
        8.6,
        this.body,
        muted,
      )
      const number = '第 ' + (i + 1) + ' 页 / 共 ' + pages.length + ' 页'
      this.text(
        number,
        width - margin - this.body.widthOfTextAtSize(number, 8.6),
        height - 36,
        8.6,
        this.body,
        muted,
      )
    })
  }
}

function batchSections(out: ReportLayout, b: Batch, stages: Entry[][]) {
  const [sources, [storage], production, packing, warehouse, shipping] = stages
  out.band(
    [
      ['产品名称', b.product],
      ['生产批号', b.id],
      ['生产日期', b.date],
      ['批次状态', b.live ? '在产' : '已放行、已发运'],
    ],
    [18, 34, 25, 23],
  )
  out.table(
    '一、原奶来源与投料',
    ['原奶批号 / 来料检验单', '交接时间', '奶站 / 运输罐', '收奶量'],
    [32, 27, 24, 17],
    sources.map((n) => [
      n.id + '\n' + field(n, '来料检验'),
      field(n, '交接时间'),
      field(n, '牧场 / 奶站') + ' / ' + field(n, '运输罐号'),
      field(n, '收奶量'),
    ]),
  )
  out.note(
    '本批投料 ' +
      field(storage, '记录数量') +
      '，储奶罐 ' +
      storage.id +
      '，投料单 ' +
      field(storage, '单据编号') +
      '。收奶量按原奶交接单计列。',
  )
  const process = [...production, ...packing, ...warehouse]
  out.table(
    '二、生产过程与检验',
    ['环节', '业务单据', '记录时间', '记录摘要'],
    [22, 25, 16, 37],
    process.map((n) => {
      if (n.pending) return [n.name, '待生成', '—', field(n, '状态')]
      const time = field(n, '记录时间').split(' ').at(-1)!
      const summaries = n.rows
        .filter(([k]) =>
          ['生产设备', '配方版本', '工序终点', '检验项目', '灌装机', '仓库', '记录摘要'].includes(k),
        )
        .map(([k, v]) => (k === '记录摘要' ? v : k + ' ' + v))
      if (n.id.startsWith('PK-') || n.id.startsWith('WH-')) summaries.push(field(n, '记录数量'))
      return [n.name, field(n, '单据编号'), time, summaries.join('，')]
    }),
  )
  if (b.live) {
    out.table(
      '三、发运与数量核对',
      ['记录类型', '当前状态', '核对说明'],
      [23, 20, 57],
      [['仓储发运', '待发生', '当前无发运单，待成品放行后核对数量。']],
    )
    out.note('工序终点为模型预测值。成品检验、放行及发运以随后形成的业务记录为准。')
  } else {
    out.table(
      '三、发运与数量核对',
      ['发运单号', '配送客户', '发运时间', '发运量', '交接温度'],
      [25, 31, 15, 14, 15],
      shipping.map((n) => [
        n.id,
        field(n, '流向'),
        field(n, '记录时间').split(' ').at(-1)!,
        field(n, '记录数量'),
        field(n, '冷链交接').match(/[\d.]+\s*°C/)?.[0] ?? '—',
      ]),
    )
    const sum = dispatched(b)
    out.note(
      '数量核对：本批产出 ' +
        count(b.cases) +
        ' 箱，累计发运 ' +
        count(sum) +
        ' 箱，差额 ' +
        count(b.cases - sum) +
        ' 箱。',
    )
  }
}

function listSections(out: ReportLayout, report: Extract<TraceReport, { kind: 'results' }>) {
  const { raw, query, batches: rows } = report
  const shipments = rows.flatMap((b) => b.shipments.map((s) => ({ ...s, batch: b.id })))
  const customers = new Map<string, number>()
  shipments.forEach((s) => customers.set(s.client, (customers.get(s.client) ?? 0) + s.cases))
  out.band(
    [
      ['关联生产批次', rows.length + ' 批'],
      ['发运单据', shipments.length + ' 张'],
      ['配送客户', customers.size + ' 个'],
      ['累计发运', count(shipments.reduce((n, s) => n + s.cases, 0)) + ' 箱'],
    ],
    [25, 25, 25, 25],
  )
  out.note('查询范围：' + (raw ? '原奶正查' : '生产批次查询') + '。筛选条件：' + (query || '全部记录') + '。')
  out.table(
    '一、关联生产批次',
    ['生产批号', '产品名称', '关联原奶批号', '状态', '已发运'],
    [23, 16, 31, 13, 17],
    rows.map((b) => [
      b.id,
      b.product,
      b.raw.join('\n'),
      b.live ? '在产' : '已发运',
      count(dispatched(b)) + ' 箱',
    ]),
  )
  if (customers.size)
    out.table(
      '二、客户发运汇总',
      ['配送客户', '发运合计'],
      [70, 30],
      [...customers].map(([client, n]) => [client, count(n) + ' 箱']),
    )
  out.table(
    customers.size ? '三、发运明细' : '二、发运明细',
    ['生产批号', '发运单号', '配送客户', '发运量'],
    [26, 25, 33, 16],
    shipments.length
      ? shipments.map((s) => [s.batch, s.id, s.client, count(s.cases) + ' 箱'])
      : [['—', '—', '当前范围暂无发运记录', '—']],
  )
}

export async function downloadTracePdf(report: TraceReport) {
  if (report.kind === 'results' && !report.batches.length) throw new Error('当前查询没有可导出的批次')
  const title =
    report.kind === 'batch'
      ? '乳品批次质量追溯报告'
      : report.raw
        ? '原奶流向追溯报告'
        : '生产批次追溯汇总报告'
  const scope =
    report.kind === 'batch'
      ? report.batch.id
      : report.query.replace(/[^A-Za-z0-9-]/g, '').slice(0, 44) || 'ALL'
  const ref = 'XQ-' + (report.kind === 'results' && !report.raw ? 'LS' : 'TR') + '-' + scope
  await makePdf(
    title,
    scope,
    ref,
    (out) => {
      if (report.kind === 'batch') batchSections(out, report.batch, report.stages)
      else listSections(out, report)
    },
    true,
  )
}

export type ScientificReport = {
  title: string
  ref: string
  notes: string[]
  tables: { title: string; headers: string[]; widths: number[]; rows: string[][] }[]
}
export function downloadScientificPdf(report: ScientificReport) {
  return makePdf(
    report.title,
    report.ref,
    report.ref,
    (out) => {
      report.notes.forEach((note) => out.note(note))
      report.tables.forEach((t) => out.table(t.title, t.headers, t.widths, t.rows))
    },
    false,
  )
}

async function makePdf(
  title: string,
  scope: string,
  ref: string,
  draw: (layout: ReportLayout) => void,
  trace: boolean,
) {
  const now = new Date()
  const generated = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now)
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle(title + ' · ' + scope, { showInWindowTitleBar: true })
  doc.setAuthor('曦强乳业 AI4S 科研与智能管理平台')
  doc.setSubject('模拟业务记录：' + ref)
  doc.setLanguage('zh-CN')
  doc.setCreator('曦强乳业 AI4S 科研与智能管理平台')
  const buffers = trace ? await loadFonts() : [await (await fetch(scienceUrl)).arrayBuffer()]
  const [body, titleFace = body] = await Promise.all(buffers.map((f) => doc.embedFont(f)))
  const out = new ReportLayout(doc, body, trace ? titleFace : body, ref, generated)
  out.heading(title)
  draw(out)
  out.finish()
  const bytes = await doc.save()
  const objectUrl = URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = title + '_' + scope + '.pdf'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000)
}
