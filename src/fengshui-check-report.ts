import { evidenceText, type Evidence } from './fengshui-assessment.ts'
import { reviewLibrary } from './fengshui-library.ts'
import { evaluateChecklist } from './fengshui-checklist.ts'
import { compareReviews, reviewRules, type Baseline, type ReviewInput } from './fengshui-review.ts'
import { mapFindings, type FindingSource } from './fengshui-overview.ts'

export const statuses = { check: '建议复核', keep: '可以保留', unknown: '待确认' } as const
export const statusOrder = ['check','keep','unknown'] as const

export function reviewRows(findings: FindingSource['findings'], review?: ReviewInput, north?: number) {
  const rules = review && reviewRules(review.ids).map(rule => ({...rule, observation:'待补充核实材料 · '+rule.evidence}))
  return evaluateChecklist({ findings, north },rules)
}

export function checkReport(source: Evidence & FindingSource & {review?:ReviewInput, baseline?:Baseline}) {
  const { findings, north } = source
  if (source.scanState !== 'checked' || !findings.some(f => f.checkId)) return undefined
  const mapped = mapFindings(findings)
  const rows = reviewRows(findings, source.review, north)
    .map((item, i) => ({
      ...item, room:reviewLibrary.find(c=>c.id===item.id)!.room, number: String(i + 1).padStart(2, '0'),
      badges: mapped.filter(m => m.badge && item.findingIds.includes(m.finding.id)).map(m => m.badge),
    }))
  const counts = statusOrder.map(status => ({ status, label: statuses[status], count: rows.filter(row => row.status === status).length }))
  const missing = rows.filter(row => !row.findingIds.length).length
  const note = '风水大师已在对话中完成 AI 识图。' + (mapped.filter(m=>m.badge).length>24 ? '归档图片仅保留前 24 个标记，其余点位请查看当前报告。' : '') + (missing ? '模型未返回的 ' + missing + ' 项已列为待确认。' : '')
    + '传统讲究仅作文化参考。'
  const changes = source.baseline ? compareReviews(source.baseline,rows) : []
  const title = source.baseline ? '整改复检报告' : source.review?.kinds[0] === '现场照片' ? '现场风水检查报告' : '全屋风水检查报告'
  const body = [
    evidenceText(source),
    source.review?.kinds.map((k,i)=>'图'+(i+1)+' '+k).join(' · '), source.review?.question,
    source.baseline && '复检基准 · '+source.baseline.name+' · '+source.baseline.id,
    note, counts.map(c => c.label + ' ' + c.count + ' 项').join(' · '),
    ...rows.map(r => [
      r.number + '　' + r.title + ' ｜ ' + statuses[r.status] + (changes.length ? ' · '+changes.find(c=>c.id===r.id)?.change : '') + (r.badges.length ? ' · 图中 ' + r.badges.join('、') : ''),
      r.observation, '建议　' + r.advice,
    ].join('\n')),
  ].filter(Boolean).join('\n\n')
  return { source: source.name, heading:title, changes, title: (title+' · ' + source.name).slice(0,155), rows, counts, note, body }
}
