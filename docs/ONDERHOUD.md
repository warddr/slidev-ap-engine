# Onderhoud van de engine

Voor wie aan de engine zelf werkt. Gebruik staat in de README.

## Opbouw

```text
scripts/
  build-course.mjs      # npm run build:course: een vak bouwen
  preview-course.mjs    # npm run preview:course: live preview van één deck
  course.mjs            # vak en decks inlezen, Markdown voor Slidev maken
  lib.mjs               # opties, fouten, Slidev starten, notes.html, vakpagina
  migrate-hugo-to-slidev.mjs
  manim.mjs             # npm run manim: start manim/render.py in de venv
theme/                  # het Slidev-thema (pakket slidev-theme-ap, file:./theme)
  layouts/  components/  internal/  styles/  setup/  fonts/  assets/
manim/                  # ap_manim.py (ApScene, kleuren, letters), render.py
examples/course-repo/   # voorbeeldvak; ook de test van de build
tests/                  # npm test (node --test)
.github/workflows/
  build-slidev-course.yml   # herbruikbare workflow die de vakrepo's oproepen
  test.yml                  # unit tests + build van het voorbeeldvak met PDF's
```

Hoe een build verloopt: `loadCourse` leest `course.yml` en de front matter
van elk deck; per deck kopieert `prepareDeckWorkdir` de deckmap (en
`public/`, `components/`, … van het vak) naar `.slidev-work/<vak>-<hash>/<deck>/`
(met varianten: `.slidev-work/<vak>-<hash>/<variant>/<deck>/`; de hash komt uit het pad van het vak, zodat twee vakken met dezelfde naam niet botsen);
`renderDeck` voegt het titelblad en de headmatter toe en verwerkt de notities;
dan `slidev build`. `.slidev-work/` mag altijd weg.

De PDF komt uit `slidev build` zelf (`download: true`, `exportFilename:
slides`): Slidev serveert de gebouwde site op poort 12445 en exporteert met
Playwright. Geen dev-server dus (die gaf soms een witte PDF: de pagina was
nog niet klaar als het netwerk even stil viel). Daarna controleert
`pdfProblem` in `build-course.mjs` met pdf-lib het aantal pagina's en of op
elke pagina iets staat; zo niet, nog eens (3 pogingen).

Heeft de PDF andere slides dan de website (een animatie van meer stappen
wordt een pagina per stap: `expandManimForPdf` in `lib.mjs`, `printStep` in
`Manim.vue`), dan geeft `renderDeck` ook `pdfMarkdown`: build-course bouwt
die apart (`pdf-export.md` in de werkmap) en houdt enkel de PDF. Een deck
zonder zulke animatie wordt één keer gebouwd.

Elk deck heeft een eigen Vite-cache in `.slidev-work/.vite/` (een
`vite.config.mjs` in de werkmap): één gedeelde cache was ongeldig zodra een
ander deck startte, en elke preview begon dan koud.

Componenten in `theme/components/` zijn in elk deck beschikbaar; wat enkel
de lay-outs gebruiken, staat in `theme/internal/`. Een lay-out moet
`<script setup lang="ts">` hebben (Slidev voegt er zelf een `<script setup>`
aan toe; een gewone `<script>` geeft een fout bij de build).

## Testen

```bash
npm test                                            # unit tests, een paar seconden
npm run build:course -- --course examples/course-repo --out /tmp/vb --base /vb/
```

Na een wijziging aan het thema: de PDF's van het voorbeeld (en liefst een
echt vak) bekijken. Wat enkel in de presentatie zelf gebeurt (klikken,
animaties, sneltoetsen), kijk je na in `npm run serve`, niet in de PDF.

`test.yml` draait bij elke push naar `main` en bij een pull request: de unit
tests en een volledige build van het voorbeeld met PDF's.

## Versies

De vakrepo's gebruiken `@v1`: ze roepen de workflow op met `@v1`, en die haalt
de engine standaard ook op `v1` (`engine-ref`). De tag `v1` schuift mee met
elke 1.x-versie (zie [Een nieuwe versie uitbrengen](#een-nieuwe-versie-uitbrengen)):
een push naar `main` komt pas in de vakken als `v1` verschuift. `test.yml`
test `main` wel bij elke push. Een vak kan zich vastzetten op een versie met
`@v1.1.0` in `uses:` én `engine-ref: v1.1.0` onder `with:` (of op een commit,
met zijn sha).

## Afhankelijkheden bijwerken

Slidev en zijn afhankelijkheden liggen vast in `package-lock.json`; CI
gebruikt `npm ci`, dus een build van vandaag geeft volgend jaar hetzelfde
resultaat. Bijwerken gebeurt bewust:

```bash
npm install @slidev/cli@latest @slidev/parser@latest @slidev/types@latest
npm test
npm run build:course -- --course examples/course-repo --out /tmp/vb --base /vb/
```

…en de PDF's en een paar decks nakijken vóór je commit. `shiki`, `vite` en
`lz-string` staan rechtstreeks in `package.json` (de engine gebruikt ze zelf);
houd ze op de versie die Slidev meebrengt (`npm ls shiki vite lz-string`).

`package.json` pint `magic-string` op 1.4.2 (`overrides`): versie 1.4.3 (5
oktober 2026) laat via UnoCSS elke Slidev-build falen met `[lightningcss
minify] Invalid token in pseudo element` (slidevjs/slidev#2768,
unocss/unocss#5373). Die regel mag weg zodra dat opgelost is.

## Manim

`manim/requirements.txt` zegt wat er nodig is (manim 0.19.0, Pillow < 11.3);
`manim/requirements.lock` legt alle versies vast (`uv pip freeze`), en
`manim/.python-version` Python 3.12: zo rendert elke machine hetzelfde.
`render.py` rendert in
`manim/.media/` (cache, mag weg) en kopieert het resultaat naar
`<vak>/slides/<deck>/media/`. `ap_manim.py` leest de kleuren uit
`theme/styles/index.css` en de letters uit `theme/fonts/`: wijzig die daar,
niet in Python.

`<naam>.json` heeft `"format": 1`; de engine leest er `steps` en `stops` uit.
Verandert dat formaat, verhoog dan `FORMAT` in `render.py` en laat de engine
beide versies lezen: oude animaties blijven in de vakrepo's staan. De
stapbeelden (`<naam>.step-<k>.png`, 1280 px breed) haalt `step_frames` met
ffmpeg uit de video, 0,1 s vóór elke stop (`step()` wacht daar even).

## Een nieuwe versie uitbrengen

Vakrepo's gebruiken `@v1` (de workflow en, via `engine-ref`, de engine).

1. Op `main`: `npm test` groen, ook de golden tests (`tests/golden/`). Een
   bedoelde wijziging aan de Markdown die de engine maakt:
   `UPDATE_GOLDEN=1 npm test`, en bekijk `git diff tests/golden`.
2. Vergelijk op een echt vak wat de engine ervan maakt, oud tegen nieuw:
   `npm run render:course -- --course ../besturingssystemen --out /tmp/oud`
   op `v1`, hetzelfde op `main` naar `/tmp/nieuw`, en `diff -r`. Bouw het vak
   daarna met PDF's (`--strict`) en kijk de veranderde slides na.
3. Zet de wijzigingen in `CHANGELOG.md` onder een versienummer, en dat
   nummer in `package.json` en `theme/package.json`.
4. Tag en verschuif v1:
   `git tag v1.2.0 && git tag -f v1 && git push origin v1.2.0 && git push -f origin v1`.

Iets wat een bestaand deck anders of niet meer bouwt (een sleutel weg, een
andere betekenis), gaat niet in een 1.x: eerst een semester een waarschuwing,
dan v2 met een eigen tag en `engine: 2` in de vakken die mee willen.

## Slidev bijwerken

De engine leunt op een paar dingen van Slidev die niet in de documentatie
staan. Kijk ze na bij een nieuwe versie:

- `slidev build` exporteert met `download: true` de PDF zelf, op poort 12445
  (`build-*.mjs` in `@slidev/cli/dist`).
- `parseSync` geeft per slide `start`, `contentStart`, `end` en `index`
  (gebruikt in `course.mjs`, `lib.mjs` en `lint.mjs`).
- Slidev leest `vite.config.*` uit elke root (thema, werkmap).
- `useSlideContext()` geeft `$frontmatter`, `$slidev.configs`, `$page`,
  `$renderContext`, `$clicksContext`.
- De sleutels die `lint.mjs` kent (`SLIDEV_HEADMATTER`, `SLIDEV_SLIDE`):
  vergelijk met `Headmatter` en `Frontmatter` in `@slidev/types`.
- De UnoCSS-instellingen van Slidev (`@slidev/client/uno.config.ts`), voor
  de controle van klassen.
- `<MermaidSteps>` (`theme/components/MermaidSteps.vue`): Slidev maakt van een
  ` ```mermaid `-blok `<Mermaid code-lz="…" />` (lz-string, base64) en tekent
  het in een open shadow root die pas na het mounten bestaat. Mermaid noemt
  in het SVG een blokje `<svg-id>-flowchart-<naam>-<n>` en een subgraph
  `<svg-id>-<naam>`, met de klasse uit `:::k2` erop; een pijl en zijn label
  krijgen `data-id` `L_<van>_<naar>_<n>`, of de eigen naam (`k3@-->`). Test na
  een nieuwe Slidev of mermaid de slide *Mermaid: per klik* in het
  componenten-deck: klik erdoor, en kijk de PDF na.
