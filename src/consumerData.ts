import { useSyncExternalStore } from 'react'
import { batches, CLOCK, SHIPPED } from './data'

export const CONSUMER_KEY = 'xiqiang.ai4s.consumer.v1'
export const nutritionReference =
  'https://www.niddk.nih.gov/health-information/digestive-diseases/lactose-intolerance/definition-facts'

const labelBook = {
  'RY-03': {
    id: 'LAB-RY03-01',
    ingredients: '生牛乳、白砂糖、乳酸菌发酵剂',
    allergen: '含乳及乳制品。',
    protein: '3.2 g',
    fat: '3.4 g',
    carbs: '8.6 g',
    energy: '319 kJ',
    sodium: '49 mg',
  },
  'RY-02': {
    id: 'LAB-RY02-01',
    ingredients: '生牛乳、白砂糖、乳酸菌发酵剂',
    allergen: '含乳及乳制品。',
    protein: '3.1 g',
    fat: '3.3 g',
    carbs: '7.8 g',
    energy: '301 kJ',
    sodium: '47 mg',
  },
}
export function publicBatch(id: string) {
  const batch = batches.find((row) => row.id === id)
  if (!batch) return
  const recipe = batch.recipe as keyof typeof labelBook
  return {
    id: batch.id,
    date: batch.date,
    name: batch.product,
    live: batch.live,
    milkSources: batch.raw.map((_, i) => (i ? '南区奶站' : '北区奶站')),
    label: batch.live ? undefined : labelBook[recipe],
  }
}

export type PublicBatch = NonNullable<ReturnType<typeof publicBatch>>
export type ConsumerLog = {
  id: string
  batch: string
  date: string
  kind: 'scan' | 'answer'
  labelId: string
  responseMs?: number
  satisfied?: boolean
  allergen?: boolean
  correct?: boolean
  topic?: string
  answer?: string
  expectedAllergen?: string
}
const seed: ConsumerLog[] = [
  { id: 'CS-001', batch: SHIPPED, date: '2026-11-27', kind: 'scan', labelId: 'LAB-RY03-01' },
  {
    id: 'CS-002',
    batch: SHIPPED,
    date: '2026-11-27',
    kind: 'answer',
    labelId: 'LAB-RY03-01',
    responseMs: 880,
    satisfied: true,
    allergen: true,
    correct: true,
    topic: '过敏原',
    expectedAllergen: '含乳及乳制品。',
    answer: '模拟标签声明含乳及乳制品。',
  },
  {
    id: 'CS-003',
    batch: 'YG-20261126-01',
    date: '2026-11-28',
    kind: 'answer',
    labelId: 'LAB-RY02-01',
    responseMs: 3250,
    satisfied: false,
    allergen: false,
    topic: '营养成分',
    answer: '每 100 g 的模拟标签蛋白质 3.1 g。',
  },
  {
    id: 'CS-004',
    batch: SHIPPED,
    date: '2026-11-29',
    kind: 'answer',
    labelId: 'LAB-RY03-01',
    responseMs: 1100,
    allergen: true,
    topic: '过敏原',
    expectedAllergen: '含乳及乳制品。',
    answer: '模拟标签声明含乳及乳制品。',
  },
]
let fallback = seed
let cachedRaw: string | null | undefined
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())
window.addEventListener('storage', (e) => {
  if (!e.key || e.key === CONSUMER_KEY) notify()
})
export function readConsumerLogs(): ConsumerLog[] {
  try {
    const raw = localStorage.getItem(CONSUMER_KEY)
    if (raw !== cachedRaw) {
      const rows = raw ? JSON.parse(raw) : seed
      if (Array.isArray(rows))
        fallback = rows.filter(
          (r) => r && typeof r.id === 'string' && (r.kind === 'scan' || r.kind === 'answer'),
        )
      cachedRaw = raw
    }
  } catch {
    /* Keep the current in-memory data when storage is unavailable. */
  }
  return fallback
}
function write(rows: ConsumerLog[]) {
  fallback = rows
  try {
    const raw = JSON.stringify(rows)
    localStorage.setItem(CONSUMER_KEY, raw)
    cachedRaw = raw
  } catch {
    /* Current session remains usable. */
  }
  notify()
}
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export function useConsumerLogs() {
  return useSyncExternalStore(subscribe, readConsumerLogs)
}
export function resetConsumerLogs() {
  write(seed)
}
export function recordConsumerEvent(
  batch: PublicBatch,
  detail: Pick<ConsumerLog, 'kind'> &
    Partial<Pick<ConsumerLog, 'responseMs' | 'allergen' | 'topic' | 'answer' | 'expectedAllergen'>>,
) {
  const row: ConsumerLog = {
    id:
      'CS-' +
      (
        globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)
      ).toUpperCase(),
    date: CLOCK.slice(0, 10),
    batch: batch.id,
    labelId: batch.label?.id ?? '待生成',
    ...detail,
  }
  write([...readConsumerLogs(), row])
  return row.id
}
export function rateConsumerLog(id: string, satisfied: boolean) {
  write(
    readConsumerLogs().map((row) => (row.id === id && row.kind === 'answer' ? { ...row, satisfied } : row)),
  )
}
export function reviewConsumerLog(id: string, correct: boolean) {
  write(
    readConsumerLogs().map((row) =>
      row.id === id && row.kind === 'answer' && row.allergen ? { ...row, correct } : row,
    ),
  )
}

export type LabelAnswer = {
  topic: string
  text: string
  evidence: string
  allergen: boolean
  medical?: boolean
}
export function labelAnswer(b: PublicBatch, question: string): LabelAnswer {
  const label = b.label
  const allergy = /过敏|致敏|过敏原|牛奶蛋白/.test(question)
  if (!label)
    return {
      topic: '标签待补',
      text: '该批次的成品标签尚未归档。当前无法核对配料、营养或过敏原，请向产品客服索取实际包装标签。',
      evidence: '本批标签待生成',
      allergen: allergy,
    }
  const proof = '模拟产品标签 ' + label.id
  if (
    /我|孩子|宝宝|婴儿|怀孕|诊断|用药|治疗|症状|呼吸|发疹/.test(question) &&
    /能喝|可以喝|适合|怎么办|药|治疗|诊断|症状|呼吸|发疹/.test(question)
  )
    return {
      topic: '个体咨询',
      text:
        '本品过敏原声明为“' +
        label.allergen +
        '” 个人饮用选择需要结合病史，请将实际包装标签带给医生或营养专业人员核对。',
      allergen: allergy,
      evidence: proof + ' · 过敏原声明',
      medical: true,
    }
  if (/乳糖|不耐受/.test(question))
    return {
      topic: '乳糖与乳蛋白',
      text:
        '乳糖不耐受涉及乳糖消化，牛奶蛋白过敏涉及免疫反应。此标签声明“' +
        label.allergen +
        '”且未标注乳糖含量或无乳糖声明，无法据此判断个人耐受程度。',
      evidence: proof + ' · 过敏原与标签声明',
      allergen: allergy,
      medical: true,
    }
  if (allergy)
    return {
      topic: '过敏原',
      text:
        '本品模拟标签声明“' +
        label.allergen +
        '” 对其他特定过敏原或交叉接触风险，请按实际包装核实，并咨询产品客服。',
      evidence: proof + ' · 过敏原声明',
      allergen: true,
    }
  if (/配料|成分表|加了什么|白砂糖|添加糖/.test(question))
    return {
      topic: '配料',
      text: '标签配料为' + label.ingredients + '。标签未给出各配料占比或添加糖的克数。',
      evidence: proof + ' · 配料表',
      allergen: false,
    }
  if (/营养|蛋白质|脂肪|碳水|能量|热量|钠|含糖/.test(question))
    return {
      topic: '营养成分',
      text:
        '每 100 g 含能量 ' +
        label.energy +
        '、蛋白质 ' +
        label.protein +
        '、脂肪 ' +
        label.fat +
        '、碳水化合物 ' +
        label.carbs +
        '、钠 ' +
        label.sodium +
        '。标签没有单列糖含量。',
      evidence: proof + ' · 营养成分表',
      allergen: false,
    }
  return {
    topic: '转人工',
    text: '本演示可查询本品的配料、营养成分和过敏原声明。其他产品问题请联系实际包装所列客服，个体医疗问题请咨询医生。',
    evidence: proof,
    allergen: false,
  }
}
