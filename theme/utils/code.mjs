// Een kort codeblok (hoogstens SHORT_CODE_LINES regels) is op de slide groter
// dan gewone code: tot de grootte van de terminal, zolang de langste regel in
// het blok past (zie setup/shiki.ts en .ap-code-short in styles/index.css).
// Lange blokken blijven 0,55 em: anders loopt een slide met veel code over.
export const SHORT_CODE_LINES = 10

// Aantal regels en de lengte van de langste regel (in tekens, een tab telt
// voor twee, zoals tab-size in de CSS). Witregels op het einde tellen niet.
export function codeShape(source) {
  const lines = String(source ?? '').replace(/\s+$/, '').split('\n')
  const width = Math.max(1, ...lines.map(line => [...line.replace(/\t/g, '  ')].length))
  return { lines: lines.length, width }
}

export function isShortCode(source) {
  return codeShape(source).lines <= SHORT_CODE_LINES
}

// Inline code in een tabelcel (meestal een commando) breekt niet af als ze kort
// is, hoogstens SHORT_TABLE_CODE tekens: `systemctl start unit` blijft op één
// regel. Langere code mag wel afbreken, anders duwt ze de uitleg in de andere
// kolom in een smalle strook. ApFitContent doet dit voor het meten van de slide,
// en laat het weer los als de slide daardoor te vol wordt.
export const SHORT_TABLE_CODE = 30

export function keepShortTableCodeTogether(root, on = true) {
  for (const code of root.querySelectorAll('td code, th code')) {
    code.classList.toggle('ap-nowrap', on && [...(code.textContent ?? '')].length <= SHORT_TABLE_CODE)
  }
}
