import { defineMermaidSetup } from '@slidev/types'

// AP-huisstijlkleuren i.p.v. mermaid's standaardthema, overgenomen uit de
// Hugo-site. Diagrammen met een eigen `style`/`classDef` houden die kleuren.
// Mermaid 12 tekent flowcharts met de ELK-layout; de 'classic'-look houdt de
// vlakke AP-vlakken (geen "neo"-schaduwranden). fontFamily: Arial, dat
// overal al geladen is; met het lettertype van het thema (dat nog aan het
// laden kan zijn) meet mermaid de labels soms verkeerd en worden de vakjes
// te smal. fontSize: mermaid tekent standaard op 16 px, op een slide met
// tekst van 38 px is een diagram dan klein; het groeit mee met de letters (en
// blijft binnen de slide: .mermaid svg in styles/index.css).
export default defineMermaidSetup(() => ({
  look: 'classic',
  fontFamily: 'Arial, Helvetica, sans-serif',
  // Een sequentiediagram heeft eigen lettergroottes.
  sequence: { actorFontSize: 26, messageFontSize: 26, noteFontSize: 24 },
  theme: 'base',
  themeVariables: {
    fontFamily: 'Arial, Helvetica, sans-serif',
    fontSize: '26px',
    primaryColor: '#e3f4f6',
    primaryTextColor: '#222222',
    primaryBorderColor: '#009eae',
    lineColor: '#404040',
    secondaryColor: '#fdf1de',
    secondaryBorderColor: '#f69b00',
    tertiaryColor: '#e3f3ea',
    tertiaryBorderColor: '#1d9759',
    edgeLabelBackground: '#ffffff',
    clusterBkg: '#f2f2f2',
    clusterBorder: '#404040',
    actorBkg: '#e3f4f6',
    actorBorder: '#009eae',
    actorTextColor: '#222222',
    actorLineColor: '#404040',
    signalColor: '#404040',
    signalTextColor: '#222222',
    labelBoxBkgColor: '#e3f4f6',
    labelBoxBorderColor: '#009eae',
    labelTextColor: '#222222',
    loopTextColor: '#222222',
    noteBkgColor: '#fdf1de',
    noteBorderColor: '#f69b00',
    noteTextColor: '#222222',
    activationBkgColor: '#f2f2f2',
    activationBorderColor: '#404040',
    sequenceNumberColor: '#ffffff',
  },
}))
