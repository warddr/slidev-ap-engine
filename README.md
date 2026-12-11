# slidev-ap-engine

Slides voor je lessen in Markdown, in de huisstijl van AP Hogeschool. Je
schrijft per les één Markdown-bestand; deze engine maakt er een presentatie
(in de browser) en een PDF van, plus een pagina met alle lessen van het vak,
en zet alles online via GitHub Pages.

Bedoeld voor collega's van AP Hogeschool. Vragen, fouten of wensen:
[maak een issue](https://github.com/warddr/slidev-ap-engine/issues).

- Gebouwd op [Slidev](https://sli.dev): alles wat Slidev kan (code met
  kleuren, formules, diagrammen, klikken die tekst stap voor stap tonen, een
  sprekersweergave met notities en timer) werkt ook hier.
- Bouwstenen in AP-stijl: kaartjes, tijdlijnen, balken, kaders, afbeeldingen,
  video, animaties. Het deck `examples/course-repo/slides/componenten` toont
  ze allemaal, telkens met de code ernaast.
- Eén vak voor twee richtingen (of een basis- en een verdiepingsvak): een
  ander voorbeeld, een extra slide of een eigen deck per richting. Zie
  *Varianten* en `examples/varianten`.
- Een vak staat in een eigen repo (de *vakrepo*) met enkel Markdown en
  afbeeldingen; de engine staat er los van. Bijwerken van de engine = alle
  vakken krijgen de verbetering.

```text
werkmap/
  slidev-ap-engine/      ← deze repo: thema, scripts, workflow
  mijn-vak/              ← jouw vakrepo: slides/, course.yml
```

**Inhoud**: [Snel aan de slag](#snel-aan-de-slag) ·
[Installatie](#installatie) · [Een deck schrijven](#een-deck-schrijven) ·
[Bekijken en bouwen](#bekijken-en-bouwen) ·
[Publiceren op GitHub Pages](#publiceren-op-github-pages) ·
[Presenteren](#presenteren) · [Animaties met manim](#animaties-met-manim) ·
[De engine bijwerken](#de-engine-bijwerken) ·
[Problemen en hulp](#problemen-en-hulp) · [Licenties](#licenties-en-bronnen)

## Snel aan de slag

Met Git en Node.js geïnstalleerd (zie [Installatie](#installatie)):

```bash
git clone https://github.com/warddr/slidev-ap-engine.git
cd slidev-ap-engine
npm ci
cd ..
```

Een nieuw vak begint als kopie van het voorbeeld, naast de engine:

```bash
cp -r slidev-ap-engine/examples/course-repo mijn-vak          # macOS, Linux, Git Bash
Copy-Item -Recurse slidev-ap-engine\examples\course-repo mijn-vak   # PowerShell
```

```bash
cd mijn-vak
npm run dev -- h01-intro
```

De browser opent http://localhost:3030 met het deck `slides/h01-intro/index.md`.
Bewaar je dat bestand, dan volgt de browser meteen. In het voorbeeld staan ook
`package.json` (de korte commando's), een `README.md` en de workflow om te
publiceren; vervang daarin `mijn-vak` door de naam van je repo.

## Installatie

Nodig: [Git](https://git-scm.com) en [Node.js](https://nodejs.org) 24, zoals
op GitHub (de LTS-versie van nodejs.org; 22.12 of nieuwer werkt ook).

| | |
|---|---|
| Windows | `winget install Git.Git OpenJS.NodeJS.LTS` (of de installers van de websites) |
| macOS | `brew install git node` |
| Linux | Node.js van je distributie (als die 22.12+ heeft) of via [nvm](https://github.com/nvm-sh/nvm) |

Dan, in de engine:

```bash
npm ci
npx playwright install chromium     # enkel om lokaal PDF's te maken
```

Gebruik `npm ci`, niet `npm install`: dat installeert exact de versies uit
`package-lock.json`, dezelfde als op GitHub.

Paden met spaties (OneDrive) en Windows zonder WSL werken. In Git Bash op
Windows: zie *Problemen* voor `--base`.

## Een deck schrijven

### Structuur van een vakrepo

```text
mijn-vak/
  course.yml                  # optioneel: vaknaam, auteur, …
  slides/
    les01-intro/
      index.md                # het deck: de slides van één les
      images/                 # afbeeldingen van dit deck
    les02-mqtt/
      index.md
      opdracht.md             # gewoon een bestand bij het deck, geen deck
      images/  audio/  media/
  manim/                      # optioneel: animaties, per deck een map
  public/                     # optioneel: bestanden voor alle decks
  .github/workflows/deploy.yml
```

Elke map in `slides/` met een `index.md` is een deck; de mapnaam is het adres
(`…/les02-mqtt/`). Een los bestand `slides/les03.md` mag ook (adres
`…/les03/`); zijn afbeeldingen staan dan in `slides/images/`, gedeeld met de
andere losse decks. Andere `.md`-bestanden in een deckmap horen bij dat deck;
`slides/README.md` wordt overgeslagen.

### Een deck over meer bestanden

Een les met meer onderwerpen kan je opsplitsen: elk onderwerp een eigen
bestand in de deckmap, en `index.md` haalt ze op met `src:`, zoals in Slidev:

```md
---
title: "Les 1: Talstelsels en datarepresentatie"
order: 1
---

---
src: talstelsels.md
---

---
src: tekstrepresentatie.md
---
```

De slides van `talstelsels.md` komen op die plaats in het deck, alsof ze in
`index.md` stonden: notities, componenten en de onderdelen op de vakpagina
werken gewoon. Het pad is vanuit `index.md`; afbeeldingen in het ingevoegde
bestand staan in dezelfde `images/`. De front matter van de eerste slide van
het ingevoegde bestand mag je bij `src:` aanvullen of overschrijven (bv.
`layout: section`). Een deel van een bestand (`src: x.md#2-4`) kan niet.

### Front matter van een deck

Bovenaan `index.md`:

```md
---
title: "Les 2: MQTT"
order: 2
date: maandag 16 februari 2027
image: images/broker.jpg
---

# Eerste slide
```

| Veld | |
|---|---|
| `title` | titel van de les, op het titelblad en de vakpagina (met een `:` erin: tussen aanhalingstekens) |
| `order` | volgorde op de vakpagina |
| `date` | datum van de les, op de vakpagina |
| `image` | foto op de vakpagina, naast het deck (`images/broker.jpg`) |
| `label` | kort label op de vakpagina ("Les 2"); standaard uit de titel, zie [De vakpagina](#de-vakpagina) |
| `slug` | adres van het deck (standaard de mapnaam) |
| `course`, `author` | standaard die uit `course.yml` |
| `aiLabel` | EU-icoon voor AI-inhoud rechtsboven op het titelblad: `modified`, `generated` of `ai` |
| `notesMode` | wat er met de notities gebeurt, zie [Notities](#notities) |
| `titlePage` | `false` = geen automatisch titelblad |
| `draft: true` | niet publiceren (de preview toont het wel) |

Andere velden gaan naar Slidev (bv. `transition: slide-left` in plaats van
de standaard `ap-fade`, die de nieuwe slide laat invloeien). De engine maakt zelf
het titelblad (rood, met vak, les en auteur), met knoppen naar de PDF en de
notities.

### course.yml

Alles is optioneel:

```yaml
engine: 1                               # gemaakt voor versie 1 van de engine
title: IoT DataLab                      # vaknaam, op elk titelblad
description: Energiemanagement & DevOps # op de vakpagina
author: Voornaam Achternaam
date: 2026–2027
notesMode: presenter                    # voor alle decks
titlePage: true
headmatter:                             # Slidev-opties voor elk deck
  aiLabel: modified
```

Een lijst `decks:` met `file:` (en eventueel `title`, `slug`, `order`,
`draft`) legt vast welke decks er zijn, in plaats van alles in `slides/`.

Met `numbering: Les` nummert de engine de lessen zelf ("Les 1: …", "Les 2:
…") in de volgorde van `order`: geen nummer in de titels, en een les
tussenvoegen (`order: 2.5`) nummert de rest mee. Een deck met een `label`
(Extra, Voorbeeld) of in draft krijgt geen nummer. Ook `numbering: Week` of
`numbering: Hoofdstuk` kan.

Tekst op de slides is te selecteren en te kopiëren (een commando, een URL).
Liever niet, bv. omdat je met de muis tekent: `selectable: false` onder
`headmatter:`.

`engine: 1` zegt voor welke hoofdversie van de engine het vak geschreven is.
Een engine met een andere hoofdversie stopt dan met uitleg, in plaats van de
decks stil anders te bouwen (zie [CHANGELOG.md](CHANGELOG.md)).

### Slides en lay-outs

```md
# Gewone slide

- Een nieuwe slide begint na elke lijn met ---

---
layout: section
---

# Tussentitel
## Nieuw hoofdstuk

---
layout: two-cols
---

# Titel over de volle breedte

links

::right::

rechts
```

- `#` is de titel van de slide (hoofdletters, AP-rood, gecentreerd).
- De front matter van een slide staat **meteen** na de `---`; een gewone slide
  begint met een lege regel.
- Lay-outs in AP-stijl: `default`, `section` (rode tussentitel, met
  daaronder vanzelf de agenda: alle tussentitels van het deck, deze in het
  wit), `subsection` (een deeltitel: ziet eruit als `section`, maar staat niet op
  de vakpagina), `two-cols`
  (met `::right::`; zonder loopt de tekst over twee kolommen),
  `two-cols-header`, `center`, `end`, `blank`. Andere lay-outs van Slidev
  werken, maar zonder AP-opmaak.
- Een gewone slide begint bovenaan, zodat de titel altijd op dezelfde hoogte
  staat; `layout: center` centreert de inhoud verticaal.
- Een volle slide: `class: text-sm` (alles iets kleiner) of
  `class: compact-table` (grote tabel). Loopt een slide toch over, dan
  verkleint het thema ze tot ze past (zie *Problemen*). Een korte slide wordt
  omgekeerd iets groter (tot 115 %): beter leesbaar achteraan in het lokaal.
  `fit: shrink` in de front matter: enkel verkleinen; `fit: false`: geen van
  beide (ook voor het hele vak, onder `headmatter:`). Een nieuwe versie van
  de engine kan net iets anders schalen.
- Codeblokken krijgen kleuren; een taal die Slidev niet kent (` ```flux `)
  wordt gewone tekst, de build meldt welke. Een kort blok (hoogstens 10
  regels) is groter, zo groot als past; een lang blok blijft klein, zodat de
  slide niet overloopt. Korte code in een tabel (`systemctl start ssh`) breekt
  niet af. Wordt een slide daardoor te vol, dan valt dat vanzelf weg.
- Een terminal: een codeblok ` ```console `. Het wordt een zwart venster,
  groter dan gewone code, met de prompt in kleur (`user@host` groen, het pad
  blauw). Een regel die begint met een prompt (`jan@server:~$ `, `$ `, `# `,
  `C:\Users\jan> `) is wat je typt, de andere regels zijn output. De
  kopieerknop (rechtsboven, op het scherm) kopieert enkel wat je typt, zonder
  prompt en output: een student kan het meteen plakken.

  ````md
  ```console
  s123456@tuxhub:~$ cat /proc/1/cmdline
  /sbin/init
  ```
  ````

- Een melding die opvalt: een blockquote met `[!IMPORTANT]` (of `[!NOTE]`,
  `[!TIP]`, `[!WARNING]`, `[!CAUTION]`). Ze krijgt een gekleurde rand en een
  titel (*Belangrijk*, *Opmerking*, *Tip*, *Opgelet*, *Gevaar*; een eigen titel
  mag achter de `[!…]`). Gewone tekstgrootte: `<Callout>` is een kleine
  randnotitie.

  ```md
  > [!IMPORTANT]
  > Lees altijd wat de package manager voorstelt, voor je bevestigt!
  ```

### Componenten

| Component | Opties |
|---|---|
| `<Cards>` / `<Card>` | `stack` (onder elkaar) / `color`, `icon`, `value`, `title`, `outline`, `bare`, `stat`, `width` |
| `<CardArrow />` · `<SnakeArrow />` | `text` · `text`, `columns`, `under`, `arrows` |
| `<Timeline>` / `<Step>` | / `color`, `label`, `icon` |
| `<HTimeline>` / `<Point>` | / `year`, `color` |
| `<Bar>` / `<Segment>` | `width` (standaard 85 %, of `auto`), `label`, `sublabel` / `color`, `width`, `title` |
| `<Columns>` / `<Column>` | / `width` |
| `<Images>` | `height`, `zoom`: zie [Afbeeldingen](#afbeeldingen-geluid-en-video) |
| `<ApImage />` | `src`, `alt`, `width` + `maxwidth`, `height`, `zoom`, `caption` |
| `<Split>` | `src`, `alt`, `side`, `width`, `height`, `position` |
| `<Callout>` · `<Caption>` | `color` (standaard oranje) · |
| `<ApAudio />` · `<ApYoutube />` | `src`, `caption` · `id` (of de hele link), `title`, `width`, `start` |
| `<Manim />` | `name`, `auto`, `height`, `loop`, `frame`, `at`, `alt`: zie [Animaties](#animaties-met-manim) |
| `<MermaidSteps>` | `at`: een flowchart die per klik opbouwt, zie hieronder |
| `<ApSwatches />` | de zes themakleuren |

Sneltoetsen: `++Ctrl+Z++` wordt <kbd>Ctrl</kbd>+<kbd>Z</kbd>, `++Esc++` wordt
<kbd>Esc</kbd>. Een toets is één teken of een naam zonder haakjes, tot 20
tekens (`++Page Up++`).

Kleuren: `red`, `gray`, `orange`, `magenta`, `teal`, `green`. Klikken:
`v-click` op elke component, of een `<v-click>`-blok. Formules: `$$ … $$` en
`$ … $` (KaTeX). Diagrammen: een codeblok ` ```mermaid `.

Een flowchart die per klik opbouwt: het codeblok in `<MermaidSteps>`, en
achter elk blokje de klik waarop het verschijnt: `:::k1`, `:::k2`, … (of
`class kernel k2`). Een blokje zonder klasse staat er meteen. Een pijl en zijn
label komen mee met het laatste van hun twee blokjes; een pijl apart krijgt een
naam die met zijn klik begint (`G k4@-->|ja| A`). Een subgraph met een klasse
is enkel het kader: geef de blokjes erin ook een klasse. Het diagram verschuift
niet, en de PDF toont het helemaal. Enkel voor flowcharts.

````md
<MermaidSteps>

```mermaid
flowchart LR
  firmware --> bootloader:::k1 --> kernel:::k2 --> systemd:::k3
```

</MermaidSteps>
````

In een component schrijf je gewone Markdown: meteen onder de openingstag of
op één regel.

```md
<Cards>
<Card color="teal" icon="🔌" title="Clients verbinden">
elke client maakt **zelf** een verbinding met de broker
</Card>
<Card color="orange" icon="📨" title="Meteen doorsturen">geen **wachtrij**</Card>
</Cards>
```

Lege regels rond de tekst mogen ook. Spring de tekst niet in met vier spaties
of een tab: Markdown ziet dat als code.

### Afbeeldingen, geluid en video

Bestanden staan naast het deck, in een map `images/`, `img/`, `media/`,
`audio/`, `video/`, `downloads/` of `files/`. Hetzelfde pad werkt in Markdown
(`![Router](images/router.jpg)`) en in een component
(`<ApImage src="images/router.jpg" zoom />`), lokaal en online. Bestanden voor
alle decks: `public/` van de vakrepo.

Een afbeelding alleen op een regel, met een lege regel erboven en eronder,
vult de rest van de slide. De tekst tussen aanhalingstekens is het
onderschrift (mag weg). Afbeeldingen naast elkaar, even hoog en samen zo groot
als past: zet ze in `<Images>`.

```md
![Een VT100-terminal](images/vt100.jpg "een terminal vroeger: de VT100")

<Images>

![Een towerbehuizing](images/tower.jpg "tower")
![Een laptop](images/laptop.jpg "portable")

</Images>
```

- `<Images height="200px">`: hoogstens zo hoog; `<Images zoom>`: klikken
  vergroot een afbeelding.
- Op een `two-cols`-slide of in een component blijft een afbeelding zo groot
  als ze is (hoogstens de breedte van de kolom). `<Images>` in een kolom: de
  afbeeldingen zijn even breed en vullen samen de kolom.
- Meer opties voor één afbeelding (`zoom`, een vaste breedte): `<ApImage>`.
  Een bronvermelding met een link: `<Caption>` eronder.

### Notities

```md
# Slide

:::notes
- uitleg die niet op de slide hoort
:::
```

Wat ermee gebeurt, kies je met `notesMode` (per deck of in `course.yml`):

- `external` (standaard): een aparte pagina `notes.html` per deck, gelinkt
  vanop het titelblad en de vakpagina. Voor notities die cursustekst zijn.
- `presenter`: enkel in de sprekersweergave (toets **S**), zoals speaker notes.
- `inline`: als kader op de slide én in `notes.html`.

Let op: de notities staan in de repo en in de gebouwde site, ook in
`presenter`-modus. Geen wachtwoorden of oplossingen die studenten niet mogen
zien.

### Varianten

Hetzelfde vak voor twee richtingen (Graduaat IoT en Graduaat SNB), of een
basisvak en een vak dat dieper gaat: schrijf de slides één keer, met hier en
daar iets enkel voor één variant. Een volledig voorbeeld, met een animatie:
`examples/varianten`.

In `course.yml`:

```yaml
variants:
  iot:
    label: Graduaat IoT
  snb:
    label: Graduaat SNB
```

- Een stuk van een slide (een ander voorbeeld, een codeblok, een animatie):

  ```md
  <Only iot>

  Voorbeeld: `mosquitto`, de MQTT-broker op je gateway

  </Only>
  <Only snb>

  Voorbeeld: `nginx`, de webserver op je server

  </Only>
  ```

  Binnen een zin mag ook: `<Only iot>sensor</Only><Only snb>server</Only>`.
- Een hele slide: `only: snb` in de front matter van die slide.
- Een heel deck: `only: snb` in de front matter van zijn `index.md`.
- Voor meer varianten tegelijk: `only: iot snb`, `<Only iot snb>`.

Zonder `only` of `<Only>` hoort alles bij elke variant. De build maakt per
variant een eigen site, met eigen PDF's (`dist/<vak>/iot/`, `…/snb/`), en
op `dist/<vak>/` een pagina om de variant te kiezen. Wat bij de andere
variant hoort, staat er niet in, ook niet in de PDF. Een tikfout in een naam
stopt de build.

Krijgt een vak dat al online staat later varianten, dan verandert het adres
van elke les (`/vak/les01/` wordt `/vak/iot/les01/`). Een oude link (uit
Digitap) blijft werken: `404.html` van de site stuurt ze door naar de eerste
variant met die les.

Onder een variant mag ook `title:` (anders "<vak> (<label>)"),
`description:` of `headmatter:`, bv. voor twee vakken met elk een eigen naam:

```yaml
variants:
  lpw:
    title: Low Power Wireless
  wt:
    title: Wireless Technologies
```

Met `numbering: Les` (zie *course.yml*) nummert elke variant haar eigen
lessen: krijgt IoT geen talstelsels maar wel een les over ARM, dan lopen de
nummers bij elk gewoon van 1 af.

De preview toont de eerste variant; een andere: `npm run dev -- --variant snb`.

## Bekijken en bouwen

Vanuit de vakrepo (met het `package.json` uit het voorbeeld):

```bash
npm run dev -- les02-mqtt     # live preview op http://localhost:3030
npm run build:fast            # het hele vak, zonder PDF's, in dist/
npm run build                 # met PDF's
npm run serve                 # dist/ bekijken: http://localhost:4173/mijn-vak/
```

`npm run serve` stuurt door zoals GitHub Pages: `http://localhost:4173/` gaat
naar de vakpagina, een adres zonder slash op het einde naar het adres met.

Of vanuit de engine, met alle opties (`--help` toont ze):

```bash
npm run preview:course -- --course ../mijn-vak les02-mqtt [--port 3031] [--notes-mode inline]
npm run build:course -- --course ../mijn-vak [--out map] [--base /mijn-vak/] [--decks les01,les02] [--skip-export] [--notes-mode presenter]
```

- `--out`: standaard `dist/` in de vakrepo. De map wordt eerst leeggemaakt; de
  engine weigert een map die geen eerdere build is.
- `--base`: het pad van de site, voor GitHub Pages `/<repo>/`. Lokaal bekijken
  werkt enkel op dat pad (`npm run serve`, niet `python3 -m http.server`: die
  kan in een animatie niet naar een stap springen).
- `--strict`: stop bij een waarschuwing (zie hieronder).
- `--cache <map>`: bewaar elk gebouwd deck; een deck dat niet veranderde
  (Markdown, bestanden, mappen van het vak, engine), komt de volgende keer
  uit de cache. De workflow op GitHub doet dat standaard.

Elke build en preview kijkt eerst het vak na op tikfouten: een sleutel in
`course.yml` of in de front matter die niemand kent, een onbekende lay-out,
klasse of component. Zonder die controle doet zo'n tikfout stil niets.

```text
[engine] slides/les02/index.md:14: onbekende sleutel layuot; bedoelde je layout?
[engine] slides/les06/index.md:484: onbekende klasse tall-code
[engine] slides/les03/index.md:52: onbekend component <Calout>; bedoelde je Callout?
[engine] slides/les05/index.md:80: animatie streams is verouderd: manim/les05/streams.py veranderde na het renderen. …
```

Het resultaat:

```text
dist/mijn-vak/
  index.html             # vakpagina, zie hieronder
  les02-mqtt/
    index.html           # de presentatie
    1/ 2/ 3/ …           # rechtstreekse links naar een slide (…/les02-mqtt/5/)
    presenter/1/ …       # sprekersweergave
    slides.pdf
    notes.html           # bij notesMode external of inline
  ap-theme/  .nojekyll
```

### De vakpagina

`index.html` toont per deck een kaart, in de volgorde van `order`:

- een foto (`image:` in de front matter), of een rode AP-band met het label;
- het label en de titel: uit `Les 2 — MQTT` of `Les 2: MQTT` wordt label
  *Les 2* en titel *MQTT* (of zet zelf `label:`);
- de datum (`date:` van het deck, niet die van het vak);
- de onderdelen: de tussentitels (`layout: section`), elk een link naar zijn
  slide. Herhaalt de `#` van een tussentitel de naam van het vak, dan telt de
  `##`; pauzes en "Vragen?" staan er niet bij, en ook geen deeltitel
  (`layout: subsection`);
- het aantal slides en knoppen naar de slides, de PDF en het cursusmateriaal.

## Publiceren op GitHub Pages

`.github/workflows/deploy.yml` in de vakrepo (staat al in het voorbeeld):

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
    uses: warddr/slidev-ap-engine/.github/workflows/build-slidev-course.yml@v1
```

`@v1` is de laatste 1.x-versie van de engine: nieuwe functies komen vanzelf
mee, wijzigingen die een deck breken niet (die wachten op v2, zie
[CHANGELOG.md](CHANGELOG.md)).

Eén keer in de vakrepo op GitHub: **Settings → Pages → Build and deployment →
Source: GitHub Actions**. Na elke push naar `main` bouwt GitHub alle decks en
PDF's (een paar minuten) en staat het vak op `https://<gebruiker>.github.io/<repo>/`.

- Opties onder `with:`: `skip-export: true` (geen PDF's), `base-path`
  (standaard het pad dat GitHub Pages geeft, ook voor een eigen domein),
  `strict: true` (stop bij een tikfout, zie Bekijken en bouwen),
  `deploy: false` (enkel bouwen, niet publiceren), `deck-cache: false`
  (elk deck opnieuw bouwen; standaard komt een deck dat niet veranderde uit de
  vorige run, zodat een push naar één les enkel die les opnieuw bouwt).
- Een pull request nakijken zonder te publiceren, als tweede job:

  ```yaml
  on:
    push:
      branches: [main]
    pull_request:
  jobs:
    publish:
      if: github.event_name != 'pull_request'
      uses: warddr/slidev-ap-engine/.github/workflows/build-slidev-course.yml@v1
    check:
      if: github.event_name == 'pull_request'
      uses: warddr/slidev-ap-engine/.github/workflows/build-slidev-course.yml@v1
      with:
        skip-export: true
        deploy: false
        strict: true
        base-path: /preview/
  ```
- Een nieuwere push stopt een build die nog loopt; publiceren gebeurt nooit
  twee keer tegelijk.
- **Privérepo**: GitHub Pages vraagt dan een betaald plan, en ook dan is de
  site zelf publiek (behalve met GitHub Enterprise). De Markdown blijft
  privé, de slides en notities niet.
- **Repo in een organisatie**: als die enkel eigen workflows toelaat, moet een
  beheerder `warddr/slidev-ap-engine` toelaten (Settings → Actions → General),
  of zet een kopie van de engine in de organisatie en pas `uses:` aan.

## Presenteren

| Toets | |
|---|---|
| → / spatie, ← | volgende / vorige klik |
| **S** | sprekersweergave in een nieuw venster: notities, volgende slide, timer |
| **B** | scherm op zwart (nog eens B of Esc om terug te keren); ook vanuit de sprekersweergave |
| **F** | volledig scherm |
| **O** · **G** | overzicht van alle slides · ga naar slide |

In de PDF staat alles meteen zichtbaar (alle klikken). Een animatie krijgt
een pagina per stap, zodat elk onderschrift erin staat. Een slide is rechtstreeks te openen als `<deck>/5/`, handig
voor links in Digitap.

## Animaties met manim

Animaties met [manim](https://www.manim.community/), in de kleuren en letters
van de slides. In de presentatie speelt elke klik één stap; in de PDF krijgt
elke stap een eigen pagina (dezelfde slide, met het beeld aan het einde van
die stap). Voorbeeld: de slide *Animatie: manim* in het
componenten-deck.

Eén keer: [uv](https://docs.astral.sh/uv/) (installeert zelf Python), LaTeX
en ffmpeg, en dan in de engine:

```bash
cd manim
uv venv -p 3.12 .venv
uv pip install -p .venv -r requirements.lock
```

| | LaTeX | ffmpeg |
|---|---|---|
| Windows | [MiKTeX](https://miktex.org) | `winget install Gyan.FFmpeg` |
| macOS | `brew install --cask basictex` | `brew install ffmpeg` |
| Linux | `texlive-latex-extra` (Debian/Ubuntu) | `ffmpeg` |

Een scène staat in de vakrepo, in `manim/<deck>/<naam>.py`, één per bestand:

```python
from manim import Create, Write
from ap_manim import RED, ApScene, formula, wave

class Golflengte(ApScene):
    def construct(self):
        self.play(Create(wave(-6, 6, color=RED)))
        self.step()                       # einde van stap 1: de slide wacht op een klik
        self.play(Write(formula(r"\lambda = {c \over f}")))
        self.step()
```

Renderen (vanuit de vakrepo, of met `npm run manim --` in de engine):

```bash
npm run manim -- manim/les02-mqtt/golflengte.py                    # 1080p30
npm run manim -- manim/les02-mqtt/golflengte.py --quality draft    # snel nakijken
npm run manim -- manim/les02-mqtt/golflengte.py --deck les03-…     # voor een ander deck
```

Dat zet `golflengte.mp4`, `.json` (waar elke stap eindigt), `.png` (het
eindbeeld) en `golflengte.step-1.png`, `-2`, … (het einde van de andere
stappen, voor de PDF) in `slides/les02-mqtt/media/` en toont de regel voor de
slide:

```md
<Manim name="golflengte" />
```

Het aantal klikken (een per `self.step()`) leest de engine uit de `.json`.

- **Commit al die bestanden**: de build (ook op GitHub) rendert niets.
- In de `.json` staat een vingerafdruk van de scène (en van de hulpmodules
  in `manim/` en `manim/<deck>/`). Pas je een scène aan zonder opnieuw te
  renderen, dan meldt de build dat; ontbreekt een animatie, ook.
  `npm run manim -- --stale` rendert alles wat verouderd of nog niet
  gerenderd is (`--stale --list`: enkel tonen).
- Een animatie van vóór de stapbeelden toont in de PDF enkel het eindbeeld (de
  build meldt welke). `--frames-only` haalt de stapbeelden uit de video die er
  al staat, zonder opnieuw te renderen:
  `npm run manim -- manim/les02-mqtt/golflengte.py --frames-only`.
- Komt de slide in beeld, dan speelt stap 1; met `:auto="false"` wacht ook
  die op een klik. Terugklikken toont het eindbeeld van de vorige stap,
  klikken op de video herhaalt de stap. Verder: `height="480px"`,
  `:frame="false"`, `loop`, `at` (zoals bij `v-click`), `alt`.
- `ap_manim` heeft de kleuren (`RED`, `TEAL`, …) en hulpjes: `text()`,
  `mono()` (code en commando's), `title()`, `formula()`, `card()`,
  `command_card()`, `wave()`; voor 3D `ApThreeDScene`.
- Vertellen doet een `ApScene` zelf, zodat dat in elke animatie op dezelfde
  plaats staat: `self.say("regel 1", "regel 2")` zet een onderschrift onderaan
  (`top=True`: bovenaan), `self.heading("Type 2")` een titel bovenaan,
  `self.command("ls -l")` een commando in een terminalkaartje bovenaan. Elk
  vervangt het vorige; zonder tekst wist het.
  Eigen hulpmodules mogen in `manim/` of `manim/<deck>/` van de vakrepo.

## De engine bijwerken

```bash
cd slidev-ap-engine
git pull
npm ci
```

Op GitHub gebruikt elke build de laatste 1.x-versie van de engine (`@v1`).
Wat er veranderde, staat in [CHANGELOG.md](CHANGELOG.md). Lokaal kan
`git checkout v1` hetzelfde; `main` is de nieuwste, nog niet uitgebrachte
stand.

## Problemen en hulp

- **Een slide is te vol**: het thema verkleint ze tot ze past. De build met
  PDF's meldt welke (`[ap-theme] slide 24 is te vol: verkleind tot 91 %`); in
  de preview staat het in de console van de browser (F12). Splits de slide, of
  gebruik `class: text-sm`.
- **`Ongeldige YAML`**: meestal een `:` in een titel. Zet de waarde tussen
  aanhalingstekens: `title: "Les 2: MQTT"`.
- **`Chromium voor de PDF-export ontbreekt`**: `npx playwright install chromium`
  in de engine, of bouw met `--skip-export`.
- **Poort 3030 bezet** (een andere preview loopt nog): `--port 3031`.
- **Git Bash op Windows maakt van `--base /vak/` een pad als
  `C:/Program Files/Git/vak/`**: schrijf `--base vak`.
- **Een animatie toont "nog niet gerenderd"**: de `.mp4`, `.json` en `.png`
  staan niet in `slides/<deck>/media/` (of zijn niet gecommit).
- **`De PDF-export … lukte niet`** of **`address already in use`**: de export
  gebruikt poort 12445. Bouw geen twee vakken tegelijk.

Iets anders, of een wens: [maak een issue](https://github.com/warddr/slidev-ap-engine/issues)
met wat je deed, wat je zag (de foutmelding) en liefst het stuk Markdown.

## Licenties en bronnen

De engine heeft (nog) geen open-sourcelicentie: ze is bedoeld voor collega's
van AP Hogeschool. Wat erin zit van anderen:

- [Slidev](https://sli.dev) en [manim](https://www.manim.community/): MIT.
- Lettertypes in `theme/fonts/`: TeX Gyre Adventor (GUST Font License) en
  Source Sans Pro (SIL Open Font License), licenties naast de bestanden.
- Logo, achtergrond en kleuren: huisstijl van AP Hogeschool.
- EU-iconen voor AI-inhoud: Europese Commissie.

## Meer

- [docs/HUISSTIJL.md](docs/HUISSTIJL.md): kleuren, letters en maten van het thema.
- [docs/MIGRATIE-HUGO.md](docs/MIGRATIE-HUGO.md): decks van de Hugo-site (reveal-hugo) omzetten.
- [docs/ONDERHOUD.md](docs/ONDERHOUD.md): voor wie aan de engine zelf werkt.
