import type { Film } from './model.ts'

// Read the edited captions on each pass so changing the story also changes the illustration.
export function illustration({ source, plan }: Film) {
  if (plan.style === 'scratch') return
  const action = plan.scenes[2].caption
  const result = plan.scenes[3].caption
  if (/\bbar chart\b/i.test(action) && /\bline chart\b/i.test(result)) return 'chart'
  if (/\bline (limit|width|length)\b/i.test(action) && /\bsave\b.*\bwrap\b/i.test(result)) return 'format'
  if (/\bissue\b/i.test(action) && /\bpull request\b/i.test(result) &&
    /\bGitHub\b/i.test(source.description + ' ' + source.readme) && /\bterminal\b/i.test(result)) return 'issues'
  if (/\bPython type hints\b/i.test(action) && /\bdocumentation\b/i.test(result)) return 'api'
  if (/\bmodule\b.*\bdev server\b/i.test(action) && /\bstatic assets\b/i.test(result)) return 'build'
  if (/\bmap\b/i.test(action) && /\bvector tiles\b/i.test(result)) return 'map'
}
