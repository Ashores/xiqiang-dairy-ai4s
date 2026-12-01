// Optional loopback-only intent planner. Business data and write permissions remain in the app.
const model = (process.env.AI4S_OLLAMA_MODEL || '').trim()
const intents = {
  trace: ['trace.batch', 'trace.impact'],
  alerts: ['alerts.explain', 'alerts.dispatch'],
  assets: ['assets.inspect', 'assets.work'],
  data: ['data.quality', 'data.interface'],
  demand: ['demand.analyze', 'demand.trial'],
  research: ['research.validate', 'research.evidence', 'research.records', 'research.tasks'],
}
function json(res, code, data) {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json;charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}
function middleware(req, res, next) {
  const path = (req.url || '').split('?')[0]
  if (!path.startsWith('/api/agent/')) return next()
  if (req.method === 'GET' && path === '/api/agent/status')
    return json(res, 200, { configured: Boolean(model), model })
  if (req.method !== 'POST' || path !== '/api/agent/plan')
    return json(res, 404, { error: 'unknown endpoint' })
  if (!model) return json(res, 503, { error: 'local model not configured' })
  if (
    req.headers.origin &&
    (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host)
  )
    return json(res, 403, { error: 'local origin required' })
  void (async () => {
    let raw = ''
    for await (const part of req) {
      raw += part
      if (raw.length > 5000) return json(res, 413, { error: 'request too long' })
    }
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      return json(res, 400, { error: 'invalid JSON' })
    }
    const choices = Object.hasOwn(intents, body?.module) ? intents[body.module] : null
    if (!choices || typeof body.question !== 'string' || body.question.length > 500)
      return json(res, 400, { error: 'invalid request' })
    const result = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(18000),
      body: JSON.stringify({
        model,
        stream: false,
        format: {
          type: 'object',
          properties: { intent: { type: 'string', enum: [...choices, 'unsupported'] } },
          required: ['intent'],
        },
        options: { temperature: 0 },
        messages: [
          {
            role: 'system',
            content:
              '你是乳业工作台的意图分类器。只能从给定的工具意图中选择。batch=核对成品，impact=原料正查，explain=解释，dispatch=申请派单，inspect=设备状态，work=工单，quality=编码质量，interface=系统接口，analyze=反馈分析，trial=生成打样，validate=比较预测误差或准备保存本次验证，evidence=核对小试与机理假设，records=查询已存实验快照，tasks=查询打样任务。无关问题选择unsupported。返回含intent的JSON。候选 ' +
              choices.join('、'),
          },
          {
            role: 'user',
            content: JSON.stringify({
              question: body.question,
              previous: choices.includes(body.previous) ? body.previous : null,
            }),
          },
        ],
      }),
    })
    if (!result.ok) return json(res, 502, { error: 'local model unavailable' })
    const completion = await result.json(),
      picked = JSON.parse(completion.message.content).intent
    return json(res, 200, { intent: choices.includes(picked) ? picked : null, model })
  })().catch(() => json(res, 502, { error: 'local model unavailable' }))
}
export function localAgentPlugin() {
  return {
    name: 'ai4s-local-planner',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
