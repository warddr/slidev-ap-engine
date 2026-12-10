// Een codeblok ```console toont het thema als terminal: zwart, de prompt in
// kleur, de tekst bijna zo groot als gewone tekst (zie setup/shiki.ts en
// .ap-terminal in styles/index.css). Hier wordt één regel opgedeeld in stukken
// met een soort: user (user@host), sep (:), path, sym ($, # of >), cmd (wat je
// typt) en out (wat het commando toont).

// s123456@tuxhub:~$ ls   ·   root@server:/etc# ls   ·   jan@pc$ ls
const UNIX = /^([\w.-]+@[\w.-]+)(?::([^\s$#]*))?([$#])(\s.*)?$/
// $ ls   ·   # ls
const BARE = /^([$#])(\s.*)?$/
// C:\Users\jan> ssh …   ·   PS C:\> dir
const WINDOWS = /^((?:PS )?[A-Za-z]:\\[^>]*)(>)(.*)$/

export function splitTerminalLine(line) {
  const text = String(line ?? '')
  let m = UNIX.exec(text)
  if (m) {
    return parts([
      ['user', m[1]],
      m[2] !== undefined && ['sep', ':'],
      m[2] !== undefined && ['path', m[2]],
      ['sym', m[3]],
      ['cmd', m[4]],
    ])
  }
  m = BARE.exec(text)
  if (m) return parts([['sym', m[1]], ['cmd', m[2]]])
  m = WINDOWS.exec(text)
  if (m) return parts([['path', m[1]], ['sym', m[2]], ['cmd', m[3]]])
  return parts([['out', text]])
}

// Lege stukken weg, behalve een lege regel: die blijft één (leeg) stuk.
function parts(list) {
  const kept = list.filter(part => part && part[1])
  return kept.length ? kept : [['out', '']]
}

export const TERMINAL_LANGUAGES = new Set(['console', 'shellsession'])

// Wat de kopieerknop van een terminal kopieert (setup/main.ts): enkel de
// commando's, zonder prompt en output, klaar om te plakken. Staat er geen
// enkele prompt in, dan alles.
export function terminalCommands(text) {
  const commands = String(text ?? '').split('\n')
    .map(line => splitTerminalLine(line).find(([kind]) => kind === 'cmd')?.[1].trim())
    .filter(Boolean)
  return commands.length ? commands.join('\n') : String(text ?? '')
}
