# Huisstijl van het thema

Het thema (`theme/`, pakket `slidev-theme-ap`) ziet eruit zoals de
reveal.js-decks van de Hugo-site (`site/assets/ap-theme.scss`), met de kleuren
van het PowerPoint-sjabloon `24_TEM_AP_Presentatie_algemeen.pptx`.

## Formaat

- 16:9, canvas 1556×875. Achtergrond en driehoek vullen het brede scherm; de
  inhoud staat in een kolom van 1200 px in het midden, zoals reveal.js een
  deck van 1200×875 op een 16:9-scherm toonde. PDF's zijn ook 16:9.
- PowerPoint-formaat ter vergelijking: 9144000 × 5143500 EMU.

## Kleuren

In `theme/styles/index.css` (`--ap-…`); `manim/ap_manim.py` leest ze daar,
zodat de animaties dezelfde kleuren hebben.

| Naam | Hex | Variabele | In componenten |
|---|---|---|---|
| AP-rood (accent 1) | `#AD0F0A` | `--ap-red` | `red` |
| donkergrijs | `#404040` | `--ap-gray` | `gray` |
| lichtgrijs | `#E7E6E6` | `--ap-light-gray` | |
| oranje | `#F69B00` | `--ap-orange` | `orange` |
| magenta | `#AE1073` | `--ap-magenta` | `magenta` |
| teal | `#009EAE` | `--ap-teal` | `teal` |
| groen | `#1D9759` | `--ap-green` | `green` |

Oranje, magenta, teal en groen zoals gemeten voor `ap-theme.scss` van de
Hugo-site (juli 2026); oudere versies van deze engine zaten er één stap naast.

Voor de leesbaarheid (WCAG):

- Tekst `#222222` (`--ap-text`), bijschriften `#666666` (`--ap-muted`, 5,7:1
  op wit), pijlen en lijnen `#8C8C8C` (`--ap-line`, 3,4:1).
- Links `#0B6FB8` (5,3:1); het blauw van reveal.js (`#42AFFA`) haalde 2,4:1.
- Op een oranje vlak staat donkere tekst (7,3:1); wit haalde 2,2:1.
- Wit op teal (3,2:1) en groen (3,7:1) is genoeg voor de titels en waarden
  van kaartjes, krap voor de kleine tekst eronder: hou die kort.

## Letters

- Tekst: TeX Gyre Adventor, een vrije Century Gothic (GUST Font License).
- Koppen: Source Sans Pro Semibold, in hoofdletters (SIL OFL, uit TeX Live
  `sourcesanspro`, versie 3.006).
- Code: `monospace` van het systeem, zonder ligaturen (`-->` blijft `-->`).
- Beide lettertypes zitten in `theme/fonts/`, met hun licentie. Zo ziet een
  deck er overal hetzelfde uit, ook de PDF van GitHub Actions (daar is geen
  Century Gothic), en gebruiken de animaties dezelfde letters. Geen webfonts
  (`fonts.provider: none`): de decks laden niets van Google of een andere
  server.
- Het PowerPoint-sjabloon zelf gebruikt Arial; mermaid-diagrammen ook (zie
  `theme/setup/mermaid.ts`: Arial is overal al geladen, zodat de vakjes de
  juiste breedte krijgen).

## Maten

- Basistekst 38 px (`--ap-font-size`), regelafstand 1,3.
- Gewone slide: `#` 1,6 em (de `##` van de Hugo-decks), `##` 1,3 em.
  Titel- en tussentitelslide: `#` 2,5 em, `##` 1,6 em.
- `class: text-sm`: alles × 0,85. `class: compact-table`: tabel op 0,6 em.
- Code: 0,55 em, Monokai-achtergrond, 90 % breed met schaduw (zoals reveal.js).
  Een kort blok (hoogstens 10 regels) tot 0,7 em, zoals de terminal, zolang de
  langste regel past. Korte code in een tabelcel (hoogstens 30 tekens) breekt
  niet af. Allebei enkel als de slide daardoor niet te vol wordt.
- Code in de lopende tekst: een lichtgrijze chip (9 % van de tekstkleur), niet
  in titels.
- Opsommingstekens in AP-rood; op een rode of gekleurde achtergrond in de
  tekstkleur.
- Titels in even lange regels (`text-wrap: balance`), tekst zonder los woord
  op de laatste regel (`text-wrap: pretty`).
- Melding (`> [!IMPORTANT]` …): gewone tekstgrootte, gekleurde rand links,
  kleine titel in de kleur van de rand.
- Loopt een slide toch over, dan verkleint `internal/ApFitContent.vue` ze, zo
  weinig als nodig (tot hoogstens 50 %), en meldt dat in de console. Is er
  plaats over, dan wordt de inhoud 105, 110 of 115 % groot; de titel blijft
  even groot.
- Tussentitel: de agenda eronder, op 0,75 em, de andere onderdelen 70 % wit.
- Voortgang: een lijn van 5 px onderaan, AP-rood (wit op een rode slide),
  enkel op het scherm.

## Beelden

Uit de Hugo-site (`site/static/`), in `theme/assets/`:

- `ap-background.jpg`: achtergrond van titel- en tussentitelslides (sRGB,
  1920 px, 340 kB; in oktober 2026 herwerkt uit het CMYK-origineel van 6,9 MB).
- `ap-red-below-right.png`: de rode AP-driehoek linksonder, op 26 % van de
  hoogte van de slide.
- `ap-logo-color.png`: favicon.
- `ai-label/*.png`: de EU-iconen voor met AI gemaakte of bewerkte inhoud
  (Europese Commissie, art. 50 AI Act).
