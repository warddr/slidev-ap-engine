# slidev-ap-engine

Centrale build-engine en AP-huisstijl voor Slidev-cursuspresentaties.

```text
slidev-ap-engine/       # build, thema, scripts, workflows
iot-datalab/            # enkel inhoud (een vakrepo)
cursus-wireless/        # enkel inhoud
```

Een vakrepo bevat enkel Markdown en afbeeldingen. Deze engine maakt er per deck
een Slidev-presentatie en een PDF van, plus een vakpagina met alle decks, en
publiceert alles via GitHub Pages van de vakrepo.

De decks zien eruit zoals de reveal.js-decks van de Hugo-site (AP-kleuren uit
de PowerPoint-template `24_TEM_AP_Presentatie_algemeen.pptx`, rode
titelslides, AP-driehoek linksonder), met dezelfde bouwstenen (cards,
tijdlijnen, balken, callouts, …): alles wat daar een shortcode was, is hier
een Vue-component met dezelfde naam en dezelfde opties. `examples/course-repo/slides/componenten` toont ze allemaal.

## Installatie

Node.js 22.12 of nieuwer (Slidev 53).

```bash
cd slidev-ap-engine
npm ci
npx playwright install chromium   # enkel nodig voor de PDF-export
```

Gebruik `npm ci`, niet `npm install`: dat installeert exact de versies uit
`package-lock.json`. Zie *Afhankelijkheden bijwerken* hieronder.

## Een deck bekijken tijdens het schrijven

```bash
npm run preview:course -- --course ../iot-datalab --deck les02-mqtt
```

Opent Slidev op http://localhost:3030. Bewaar je het deck (of een afbeelding
ernaast), dan volgt de browser vanzelf. In de vakrepo kan het korter, zie de
README daar (`npm run dev -- les02-mqtt`).

## Een vak bouwen

```bash
npm run build:course -- --course ../iot-datalab --out dist/iot-datalab --base /iot-datalab/
```

- `--base`: het pad waarop de site komt. Voor GitHub Pages is dat `/<reponaam>/`.
- `--skip-export`: geen PDF's, veel sneller tijdens het debuggen.
- `--decks les02-mqtt,les03-…`: enkel deze decks.
- `--notes-mode presenter|external|inline`: notes-modus voor deze build.

Lokaal bekijken: `npm run serve -- dist` en surf naar
http://localhost:4173/iot-datalab/ (het pad moet overeenkomen met `--base`).
Niet met `python3 -m http.server`: die kan geen Range-verzoeken aan, en dan kan
de browser in een animatie niet naar een stap springen (GitHub Pages kan dat wel).

Te volle slides worden passend verkleind; de build meldt welke
(`[ap-theme] slide 24 is te vol: verkleind tot 95 %`).

## Structuur van een vakrepo

```text
iot-datalab/
  course.yml                  # optioneel: vaknaam, auteur, notes-modus
  slides/
    les01-waarom-energiemanagement/
      index.md                # het deck
      images/                 # afbeeldingen van dit deck
    les02-mqtt/
      index.md
      images/
      media/                  # gerenderde animaties (npm run manim)
  manim/                      # optioneel: manim-scènes, per deck een map
    les02-mqtt/golflengte.py
  public/                     # optioneel: bestanden voor alle decks
  .github/workflows/deploy.yml
```

Elk `slides/**/*.md`-bestand is een deck. Heet het bestand `index.md`, dan is
de mapnaam de slug (de URL); anders de bestandsnaam.

### course.yml

```yaml
title: IoT DataLab
description: Energiemanagement & DevOps — graduaat IoT
author: Ward De Ridder
date: 2026–2027
notesMode: presenter      # zie Notes
headmatter:               # extra Slidev-opties voor elk deck van het vak
  aiLabel: modified
```

### Front matter van een deck

```md
---
title: Les 2 — MQTT
order: 2
aiLabel: modified
---

# Eerste inhoudsslide
```

| Veld | Doel |
|---|---|
| `title` | titel van de les, op het automatische AP-titelblad en de vakpagina |
| `course` | vaknaam (standaard die uit `course.yml`) |
| `order` | volgorde op de vakpagina |
| `slug` | URL van het deck (standaard map- of bestandsnaam) |
| `aiLabel` | EU-icoon voor AI-inhoud rechtsboven op de titelslide: `modified`, `generated` of `ai` |
| `notesMode` | `presenter`, `external` of `inline` (zie Notes) |
| `titlePage` | `false` = geen automatisch titelblad |
| `draft` / `publish: false` | deck niet bouwen |

Andere velden gaan gewoon naar Slidev (bv. `aspectRatio`, `fonts`).

## Slides schrijven

```md
# Gewone slide

- Een nieuwe slide begint na elke lijn ---

---
layout: section
---

# Tussentitel
## Nieuw hoofdstuk

---
class: compact-table
---

# Slide met een grote tabel
```

- `#` is de slidetitel (hoofdletters, AP-rood, gecentreerd).
- Front matter van een slide staat **meteen** na de `---`; een gewone slide
  begint met een lege regel na `---`.
- `layout: section` = rode tussentitel: `#` groot, `##` zo groot als een
  slidetitel (zoals `## ☕ Pauze` in de Hugo-decks). Er zijn ook `two-cols`
  en `blank`.

### Componenten

Zelfde namen en opties als de shortcodes van de Hugo-site:

| Hugo-shortcode | Component |
|---|---|
| `cards` / `card` | `<Cards>` / `<Card color icon value title outline bare stat width>` |
| `arrow` · `snakearrow` | `<CardArrow />` · `<SnakeArrow />` |
| `timeline` / `step` | `<Timeline>` / `<Step color label icon>` |
| `htimeline` / `point` | `<HTimeline>` / `<Point year color>` |
| `bar` / `segment` | `<Bar width label sublabel>` / `<Segment color width title>` |
| `columns` / `column` | `<Columns>` / `<Column width>` |
| `image` | `<ApImage src alt width maxwidth zoom />` |
| `split` | `<Split src side width height position>` |
| `callout` · `caption` | `<Callout color>` · `<Caption>` |
| `audio` · `youtube` | `<ApAudio src caption />` · `<ApYoutube id title width />` |
| `fragment="1"` | `v-click="2"` (op elke component) of een `<v-click>`-blok |
| `math` | `$$ … $$` en `$ … $` (KaTeX) |
| `note` | `:::notes` … `:::` |
| — | `<Manim name steps height auto loop frame at />`, zie *Animaties (manim)* |

Kleuren: `red`, `gray`, `orange`, `magenta`, `teal`, `green`.

Eén regel om te onthouden: **Markdown in een component krijgt een lege regel
ervoor en erna**, anders verwerkt Slidev het niet als Markdown. Korte platte
tekst mag op één regel.

```md
<Cards>
<Card color="teal" icon="🔌" title="Clients verbinden">

elke client maakt **zelf** een verbinding met de broker

</Card>
<Card color="orange" icon="📨" title="Meteen doorsturen">geen wachtrij</Card>
</Cards>
```

Afbeeldingen staan naast het deck (`images/foto.jpg`). In Markdown
(`![](images/foto.jpg)`) of in een component (`<ApImage src="images/foto.jpg" />`)
werkt hetzelfde pad, ook op GitHub Pages.

## Animaties (manim)

Animaties met [manim](https://www.manim.community/), in de kleuren en letters
van de slides. In de presentatie speelt elke klik één stap; in de PDF en het
overzicht staat het laatste beeld. Voorbeeld: de slide *Animatie: manim* in
`examples/course-repo/slides/componenten`.

Eén keer, in de engine (Python 3.12, LaTeX en ffmpeg moeten er zijn):

```bash
cd manim && uv venv -p 3.12 .venv && uv pip install -p .venv -r requirements.txt
```

Een scène staat in de vakrepo, in `manim/<deck>/<naam>.py`, één scène per
bestand. `<deck>` is de naam van de deckmap (`slides/<deck>/index.md`):

```python
from manim import Create, Write
from ap_manim import RED, ApScene, formula, text, wave

class Golflengte(ApScene):
    def construct(self):
        self.play(Create(wave(-6, 6, color=RED)))
        self.step()                       # einde van stap 1: de slide wacht op een klik
        self.play(Write(formula(r"\lambda = {c \over f}")))
        self.step()
```

Renderen, vanuit de engine:

```bash
npm run manim -- ../iot-datalab/manim/les02-mqtt/golflengte.py                  # 1080p30
npm run manim -- ../iot-datalab/manim/les02-mqtt/golflengte.py --quality draft  # snel nakijken (480p15)
npm run manim -- ../iot-datalab/manim/les02-mqtt/golflengte.py --quality high   # 1440p60
npm run manim -- ../iot-datalab/manim/les02-mqtt/golflengte.py --deck les03-…   # ook naar een ander deck
```

Het script zet `golflengte.mp4`, `.json` (waar elke stap eindigt) en `.png`
(het laatste beeld) in `slides/les02-mqtt/media/` en toont de regel voor de
slide:

```md
<Manim name="golflengte" :steps="2" />
```

- **Commit die drie bestanden.** De build (ook op GitHub) rendert niets: geen
  LaTeX of manim op de runner. Een video is meestal 0,1–2 MB; elke nieuwe
  render komt er in de git-geschiedenis bij.
- Komt de slide in beeld, dan speelt stap 1 (`:auto="false"`: wachten op een
  klik). Terugklikken toont het eindbeeld van de vorige stap, klikken op de
  video herhaalt de stap. Opties: `height="480px"` (standaard 560px),
  `:frame="false"` (geen rand), `loop` (één stap zonder einde), `at` (zoals bij
  `v-click`).
- `manim/ap_manim.py` leest de kleuren uit `theme/styles/index.css` (`RED`,
  `TEAL`, …, `TEXT_COLOR`) en de letters uit `theme/fonts/`. Hulpjes: `text()`,
  `title()`, `formula()`, `card()` (zoals `<Card>`), `wave()`. Voor 3D:
  `ApThreeDScene`.
- Hulpmodules van een vak mogen in `manim/` van de vakrepo (voor alle decks)
  of in `manim/<deck>/`: die staan op het importpad.
- Lokaal bekijken met `npm run serve` (zie *Een vak bouwen*), niet met
  `python3 -m http.server`.

## Notes

```md
:::notes
- kort geheugensteuntje voor de lector
:::
```

(`{{% note %}}` uit de Hugo-decks werkt ook.) Notes vóór de eerste slide horen
bij het automatische titelblad. Wat ermee gebeurt, kies je met `notesMode`:

- `presenter`: enkel in de sprekersweergave (toets **S**), zoals de speaker
  notes in reveal.js. Niet op de slide, niet in de PDF.
- `external` (standaard): een aparte pagina `notes.html` per deck, gelinkt
  vanop het titelblad en de vakpagina — voor notes die cursustekst zijn.
- `inline`: als kader op de slide én in `notes.html`.

Let op: wat in de notes staat, staat in een publieke repo en in de gebouwde
site (ook in `presenter`-modus). Geen wachtwoorden of oplossingen die
studenten niet mogen zien.

## Presenteren

| Toets | |
|---|---|
| → / spatie, ← | volgende / vorige klik |
| **S** | sprekersweergave in een nieuw venster (notes, volgende slide, timer) |
| **B** | scherm op zwart (Esc of B om terug te keren) |
| **F** | volledig scherm |
| **O** · **G** | overzicht van alle slides · ga naar slide |

De PDF staat op `<deck>/slides.pdf`, gelinkt vanop het titelblad; daarin
staan alle klikken meteen zichtbaar. Een slide is ook rechtstreeks te
openen als `<deck>/5/` (handig voor links in Digitap).

## Migratie vanaf de Hugo-site (reveal-hugo)

```bash
# één deck
npm run migrate:hugo -- --input ../cursus/site/content/wirelesstech/propagatie/_index.md \
  --output ../cursus-wireless/slides/propagatie/index.md
# een heel vak: elke submap met een reveal-deck wordt slides/<submap>/index.md
npm run migrate:hugo -- --input ../cursus/site/content/iot-datalab-new --output ../iot-datalab/slides
```

Het script zet de TOML-front matter om (`title`, `weight` → `order`,
`ai_label` → `aiLabel`), maakt van de eerste titelslide het automatische
titelblad (`# Vak` / `## Les`), van `{{< slide class="title" >}}` een
`layout: section` (met dezelfde koppen), verhoogt op gewone slides de koppen
(`##` → `#`) en zet elke shortcode om
naar de component hierboven, ook in codevoorbeelden. Afbeeldingen, audio, …
naast het deck gaan mee. Wat niet automatisch kan (`{{< section >}}`,
onbekende shortcodes, extra slide-attributen) verschijnt als waarschuwing met
het slidenummer.

Nakijken na een migratie: bouwen, en de slides overlopen die de build als te
vol meldt.

## GitHub Pages per vak

`.github/workflows/deploy.yml` in de vakrepo:

```yaml
name: Publish slides

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  publish:
    uses: warddr/slidev-ap-engine/.github/workflows/build-slidev-course.yml@main
```

Daarna in de vakrepo: **Settings → Pages → Build and deployment → Source:
GitHub Actions**. De site komt op `https://<gebruiker>.github.io/<repo>/`.
GitHub Pages is gratis voor publieke repo's; voor een privérepo is een betaald
plan nodig.

De engine-repo moet daarvoor publiek zijn (of de vakrepo moet toegang hebben
tot een privé-workflow).

## Output

```text
dist/
  index.html            # vakpagina
  les02-mqtt/
    index.html          # de presentatie
    1/ 2/ 3/ …          # rechtstreekse links naar een slide
    slides.pdf
    notes.html          # enkel bij notesMode external/inline
```

## Afhankelijkheden bijwerken

Slidev en zijn tientallen afhankelijkheden liggen vast in `package-lock.json`;
CI gebruikt `npm ci`, dus een build van vandaag geeft volgend jaar hetzelfde
resultaat. Bijwerken gebeurt bewust:

```bash
npm install @slidev/cli@latest @slidev/parser@latest @slidev/types@latest
npm run build:course -- --course examples/course-repo --out dist/test --base /
```

…en de PDF's en een paar decks nakijken vóór je commit.

`package.json` pint `magic-string` op 1.4.2 (`overrides`): versie 1.4.3 (5
oktober 2026) laat via UnoCSS elke Slidev-build falen met `[lightningcss
minify] Invalid token in pseudo element` (slidevjs/slidev#2768,
unocss/unocss#5373). Die regel mag weg zodra dat opgelost is.

## Thema-instellingen

Het thema ziet eruit zoals de reveal.js-decks van de Hugo-site
(`site/assets/ap-theme.scss`): rode titel- en tussentitelslides, titels in
hoofdletters en AP-rood, inhoud verticaal gecentreerd, de rode AP-driehoek
linksonder (`ap-red-below-right.png`), Monokai voor code.

- Canvas 16:9, 1556×875: achtergrond en driehoek vullen het brede scherm, de
  inhoud staat in een kolom van 1200 px in het midden, zoals reveal.js een
  deck van 1200×875 op een 16:9-scherm toont. PDF's zijn ook 16:9.
- Basistekst 38 px (`--ap-font-size`), koppen in de grootte van toen: op een
  gewone slide is `#` 1,6 em (de `##` van de Hugo-decks), op een titel- of
  tussentitelslide is `#` 2,5 em en `##` 1,6 em.
- Lettertypes zoals in Hugo, maar meegeleverd in `theme/fonts/`: TeX Gyre
  Adventor (tekst, een vrije Century Gothic, GUST Font License) en Source Sans
  Pro Semibold (koppen, SIL OFL). Zo ziet een deck er overal hetzelfde uit, ook
  de PDF van GitHub Actions (`ubuntu-latest` heeft geen Century Gothic), en
  gebruiken de animaties dezelfde letters. Geen webfonts: de decks laden niets
  van Google of een andere externe server.
- Afbeeldingen van het thema staan in `theme/assets/` en worden mee gebundeld;
  `ap-theme/` in de root van de site (favicon, achtergrond van de vakpagina en
  `notes.html`) staat er één keer per vak.
- Mermaid in AP-kleuren (`theme/setup/mermaid.ts`), klassieke look.
- Een codeblok in een taal die Shiki niet kent (` ```flux `, ` ```math `) wordt
  gewone tekst, zoals in Hugo; de build meldt welke. Zonder dat faalde de hele build.
- Compacter voor één slide: `class: text-sm` of `class: compact-table`.
