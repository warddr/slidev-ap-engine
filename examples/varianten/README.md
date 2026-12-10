# Voorbeeld: één vak, twee richtingen

Besturingssystemen wordt gegeven aan Graduaat IoT en Graduaat SNB. Dit
voorbeeldvak toont hoe je één keer slides schrijft, met hier en daar iets
anders per richting:

- `course.yml`: de varianten (`variants:`), elk met een label.
- `slides/services/index.md`: een les voor beide richtingen, met een ander
  voorbeeld per richting (`<Only iot>` … `</Only>`) en een slide die enkel
  bij één richting hoort (`only: snb` in de front matter van die slide).
- `slides/webserver-logs/index.md`: een deck enkel voor SNB (`only: snb`
  bovenaan).
- `manim/services/opstarten.py`: de animatie in de les.

De build maakt per richting een eigen site (`dist/besturingssystemen/iot/`,
`…/snb/`) met eigen PDF's, en een pagina om de richting te kiezen. Wat bij
de andere richting hoort, staat er echt niet in.

Gekopieerd naast de engine (zoals `examples/course-repo`):

```sh
npm run dev               # preview, eerste variant (iot)
npm run dev:snb           # preview van de SNB-versie
npm run build && npm run serve
```

Of meteen hier, vanuit de map van de engine:

```sh
node scripts/preview-course.mjs --course examples/varianten
node scripts/preview-course.mjs --course examples/varianten --variant snb
```

Zie ook *Varianten* in de README van de engine.
