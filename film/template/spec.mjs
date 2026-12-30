// The lift index: lift-report.json and each lift's parts.json as lint and the schema read them.
export function buildIndex(report, parts) {
  const lifts = {};
  for (const [name, r] of Object.entries(report.lifts || {})) {
    const p = parts[name];
    if (!p) continue;
    lifts[name] = { mode: r.mode, w: p.size.w, h: p.size.h,
      regions: Object.fromEntries(Object.entries(p.parts || {}).map(([k, v]) => [k, { ...v.box, text: v.text ?? '', tag: v.tag, minTextPx: v.minTextPx ?? null }])) };
  }
  return { failures: report.failures || [], lifts };
}
