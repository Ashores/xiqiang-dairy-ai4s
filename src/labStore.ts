import { useSyncExternalStore } from 'react'
import { api, MODEL, CLOCK, holdouts, type Batch } from './data'

export const previousModel = 'FERM-PH 2.0'
export function prediction(batch: Batch, version: string) {
  return version === previousModel ? Math.round((batch.estimated + batch.planned) / 2) : batch.estimated
}
export function compareVersions(ids: string[]) {
  const rows = holdouts.filter((row) => ids.includes(row.id))
  return [previousModel, MODEL].map((version) => ({
    version,
    mae: rows.length
      ? rows.reduce((sum, b) => sum + Math.abs(prediction(b, version) - b.actual!), 0) / rows.length
      : null,
  }))
}
export type Scenario = {
  hypothesis?: string
  id: string
  batch: string
  model: string
  temp: number
  ph: number
  base: number
  end: number
  at: string
}
export type WetRecord = {
  hypothesis?: string
  id: string
  date: string
  batch: string
  control: string
  comparison: string
  a: string
  b: string
  note: string
}
export type Reference = {
  id: string
  title: string
  source: string
  url: string
  conclusion: string
  hypothesis: string
}
export type HxOrder = { id: string; load: number; deltaT: number; efficiency: number; finding: string }
type ValidationArchive = {
  id: string
  comparison: ReturnType<typeof compareVersions>
  rows: { batch: string; plan: number; current: number; previous: number; actual: number }[]
}
type Lab = {
  hypotheses: { id: string; title: string; batch: string }[]
  dry: Scenario[]
  wet: WetRecord[]
  references: Reference[]
  hx: HxOrder | null
  validations: ValidationArchive[]
}
const key = 'xiqiang.ai4s.lab.v1'
const empty = (): Lab => ({ hypotheses: [], dry: [], wet: [], references: [], hx: null, validations: [] })
function fromDisk(): Lab {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null')
    if (v && Array.isArray(v.dry) && Array.isArray(v.wet) && Array.isArray(v.references))
      return { ...empty(), ...v }
  } catch {}
  return empty()
}
let state = fromDisk()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
export const readLab = () => state
export function updateLab(f: (current: Lab) => Lab) {
  state = f(state)
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch {}
  emit()
}
window.addEventListener('storage', (e) => {
  if (e.key === key || e.key === null) {
    state = fromDisk()
    emit()
  }
})
window.addEventListener('xiqiang:reset', () => updateLab(empty))
export function useLab() {
  return useSyncExternalStore((fn) => {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  }, readLab)
}
export const newId = (prefix: string) =>
  prefix +
  '-' +
  (
    globalThis.crypto?.randomUUID?.().slice(0, 8) ??
    Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  ).toUpperCase()
export function simulate(
  batch: Batch,
  version: string,
  temp: number,
  ph: number,
  hypothesis = 'H-01',
): Scenario {
  const base = prediction(batch, version)
  return {
    id: [
      'DRY',
      batch.id,
      version.split(' ').at(-1),
      temp,
      ph,
      ...(hypothesis === 'H-01' ? [] : [hypothesis]),
    ].join('_'),
    hypothesis,
    batch: batch.id,
    model: version,
    temp,
    ph,
    base,
    end: Math.round(base - 6 * temp + 40 * ph),
    at: CLOCK,
  }
}
export function saveScenario(run: Scenario) {
  updateLab((s) => (s.dry.some((r) => r.id === run.id) ? s : { ...s, dry: [run, ...s.dry] }))
}
let knownExperiments = new Set(api.getSnapshot().experiments.map((e) => e.id))
api.subscribe(() => {
  const experiments = api.getSnapshot().experiments
  const added = experiments.filter((e) => !knownExperiments.has(e.id) && e.model === MODEL)
  knownExperiments = new Set(experiments.map((e) => e.id))
  if (!added.length) return
  const archives = added.map((e) => ({
    id: e.id,
    comparison: compareVersions(e.ids),
    rows: holdouts
      .filter((b) => e.ids.includes(b.id))
      .map((b) => ({
        batch: b.id,
        plan: b.planned,
        current: b.estimated,
        previous: prediction(b, previousModel),
        actual: b.actual!,
      })),
  }))
  updateLab((s) => ({
    ...s,
    validations: [...archives.filter((a) => !s.validations.some((old) => old.id === a.id)), ...s.validations],
  }))
})
