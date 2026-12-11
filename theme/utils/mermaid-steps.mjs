// <MermaidSteps>: een mermaid-flowchart die per klik opbouwt. Een blokje of
// subgraph met klasse k1 verschijnt bij de eerste klik, k2 bij de tweede, …
// Een pijl verschijnt met het laatste van zijn twee blokjes; een pijl met een
// naam die met kN begint (`a k3@--> b`, `a k3b@--> b`) bij klik N. Hier staat
// wat de component in de code en in het getekende SVG leest.

// kN in de code: `b:::k2`, `class a,b k2` en een pijl met een naam `k2@-->`.
const STEP_IN_CODE = /:::k(\d+)(?![\w-])|^[ \t]*class[ \t]+\S.*?[ \t]k(\d+)[ \t]*;?[ \t]*$|(?<![\w-])k(\d+)[\w-]*@/gm

// Het aantal klikken: de hoogste kN in de code (0 zonder kN).
export function stepsInCode(code) {
  let max = 0
  for (const m of String(code ?? '').matchAll(STEP_IN_CODE))
    max = Math.max(max, Number(m[1] ?? m[2] ?? m[3]))
  return max
}

// De klik van een blokje of subgraph: zijn klasse kN (de hoogste als het er
// meer heeft), anders 0.
export function stepOfClasses(classes) {
  let step = 0
  for (const name of classes ?? []) {
    const m = /^k(\d+)$/.exec(name)
    if (m)
      step = Math.max(step, Number(m[1]))
  }
  return step
}

// De naam van een blokje of subgraph uit de id die mermaid het in het SVG
// geeft: <svg-id>-flowchart-<naam>-<n> voor een blokje, <svg-id>-<naam> voor
// een subgraph.
export function mermaidName(elementId, svgId) {
  const id = String(elementId ?? '')
  const node = `${svgId}-flowchart-`
  if (id.startsWith(node))
    return id.slice(node.length).replace(/-\d+$/, '')
  if (id.startsWith(`${svgId}-`))
    return id.slice(svgId.length + 1)
  return id
}

// De klik van een pijl (en zijn label) uit zijn data-id. Met een eigen naam
// kN… bij klik N; anders L_<van>_<naar>_<n>, met het laatste van zijn twee
// blokjes. steps: naam → klik van elk blokje en elke subgraph.
export function edgeStep(dataId, steps) {
  const id = String(dataId ?? '')
  const own = /^k(\d+)/.exec(id)
  if (own)
    return Number(own[1])
  const ends = /^L_(.+)_\d+$/.exec(id)?.[1]
  if (!ends)
    return 0
  // Een naam kan zelf een _ bevatten: zoek een splitsing waarvan beide
  // helften een blokje zijn.
  for (const [from, step] of steps) {
    const to = ends.startsWith(`${from}_`) ? ends.slice(from.length + 1) : undefined
    if (to !== undefined && steps.has(to))
      return Math.max(step, steps.get(to))
  }
  return 0
}
