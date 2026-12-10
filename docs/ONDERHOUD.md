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
`public/`, `components/`, … van het vak) naar `.slidev-work/<vak>/<deck>/`
(met varianten: `.slidev-work/<vak>/<variant>/<deck>/`);
`renderDeck` voegt het titelblad en de headmatter toe en verwerkt de notities;
dan `slidev build` en `slidev export` (PDF). `.slidev-work/` mag altijd weg.

Elk deck heeft een eigen Vite-cache in `.slidev-work/.vite/` (een
`vite.config.mjs` in de werkmap). Eén gedeelde cache was ongeldig zodra een
ander deck startte, en een export met een koude cache gaf soms een witte PDF.
Is de cache van een deck leeg, dan vult `warmViteCache` die eerst met de
dev-server van Slidev; de export start dan warm.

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

Er zijn geen releases: de vakrepo's gebruiken `@main`. Een wijziging op
`main` geldt bij de volgende build van elk vak; test dus vóór je pusht. Een
vak kan zich vastzetten op een commit met `@<sha>` in `uses:` én
`engine-ref: <sha>` onder `with:`.

## Afhankelijkheden bijwerken

Slidev en zijn afhankelijkheden liggen vast in `package-lock.json`; CI
gebruikt `npm ci`, dus een build van vandaag geeft volgend jaar hetzelfde
resultaat. Bijwerken gebeurt bewust:

```bash
npm install @slidev/cli@latest @slidev/parser@latest @slidev/types@latest
npm test
npm run build:course -- --course examples/course-repo --out /tmp/vb --base /vb/
```

…en de PDF's en een paar decks nakijken vóór je commit. `shiki` en `vite`
staan rechtstreeks in `package.json` (de engine gebruikt ze zelf); houd ze op
de versie die Slidev meebrengt (`npm ls shiki vite`).

`package.json` pint `magic-string` op 1.4.2 (`overrides`): versie 1.4.3 (5
oktober 2026) laat via UnoCSS elke Slidev-build falen met `[lightningcss
minify] Invalid token in pseudo element` (slidevjs/slidev#2768,
unocss/unocss#5373). Die regel mag weg zodra dat opgelost is.

## Manim

`manim/requirements.txt` pint manim (0.19.0). `render.py` rendert in
`manim/.media/` (cache, mag weg) en kopieert het resultaat naar
`<vak>/slides/<deck>/media/`. `ap_manim.py` leest de kleuren uit
`theme/styles/index.css` en de letters uit `theme/fonts/`: wijzig die daar,
niet in Python.
