import type { Page } from '../data'
export const profiles = {
  trace: {
    name: '品质溯源智能体',
    desc: '核对原料、关联批次及发运流向',
    prompts: ['核对这批产品的发运数量', '这批原奶流向了哪些客户？'],
    intents: ['trace.batch', 'trace.impact'],
  },
  alerts: {
    name: '工艺诊断智能体',
    desc: '解释过程偏差并协调设备核查',
    prompts: ['为什么预计延后 18 分钟？', '为这条预警准备核查工单'],
    intents: ['alerts.explain', 'alerts.dispatch'],
  },
  assets: {
    name: '设备运维智能体',
    desc: '核对设备趋势、维修记录与待办工单',
    prompts: ['检查当前设备的运行状态', '我下一步该处理哪张工单？'],
    intents: ['assets.inspect', 'assets.work'],
  },
  data: {
    name: '数据治理智能体',
    desc: '定位编码异常并核对接口字段',
    prompts: ['哪条记录影响了编码完整率？', '工艺采集接口需要哪些字段？'],
    intents: ['data.quality', 'data.interface'],
  },
  demand: {
    name: '需求洞察智能体',
    desc: '从客户反馈寻找可验证的配方改进方向',
    prompts: ['分析偏酸反馈来自哪些渠道', '用这些偏酸样本准备一项打样任务'],
    intents: ['demand.analyze', 'demand.trial'],
  },
  research: {
    name: '科研智能体',
    desc: '比较批次预测误差，核对小试证据与实验记录',
    prompts: ['比较当前勾选批次的模型误差', '查看 ST-01 的小试证据', '查询已保存的实验记录'],
    intents: ['research.validate', 'research.evidence', 'research.records', 'research.tasks'],
  },
} as const
export type AgentId = keyof typeof profiles
export type Intent = (typeof profiles)[AgentId]['intents'][number]
export const isAgent = (p: Page): p is AgentId => p in profiles
export type Context = { module: AgentId; query: Record<string, string> }
export type Link = { label: string; page: Page; params?: Record<string, string> }
export type Fact = { source: string; value: string; link?: Link }
export type Step = { tool: string; result: string }
export type Action = {
  kind: 'dispatch' | 'accept' | 'map' | 'trial' | 'experiment'
  label: string
  detail: string
  ids?: string[]
}
export type Answer = {
  title: string
  summary: string
  facts: Fact[]
  steps: Step[]
  links: Link[]
  actions: Action[]
  hint?: string
}
export type Turn = {
  id: string
  question: string
  answer: Answer
  method: string
  intent: Intent | null
  receipt?: string
}
