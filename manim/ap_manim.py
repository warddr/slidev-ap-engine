"""AP-huisstijl voor manim-animaties in de Slidev-decks.

Kleuren komen uit theme/styles/index.css (elke --ap-…: #rrggbb), letters uit
theme/fonts/ (TeX Gyre Adventor voor tekst, Source Sans Pro Semibold voor
titels): animaties en slides ogen zo gelijk. De achtergrond is wit, zoals een
gewone slide, zodat de video naadloos in de slide valt.

Een scène is een ApScene (of ApThreeDScene). Elke `self.step()` sluit een stap
af: in de slide speelt elke klik de volgende stap. Render met manim/render.py,
niet met manim zelf (dat schrijft de stappen niet weg).

    from ap_manim import RED, ApScene, formula, text

    class Voorbeeld(ApScene):
        def construct(self):
            self.play(Write(formula(r"\\lambda = {c \\over f}")))
            self.step()
"""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

import manimpango
import numpy as np
from manim import (
    DOWN, LEFT, RIGHT, UP, MathTex, RoundedRectangle, Scene, Tex, Text, ThreeDScene, VGroup,
    VMobject, config,
)

ENGINE = Path(__file__).resolve().parent.parent
THEME = ENGINE / "theme"

# ------------------------------------------------------------------ kleuren


def _read_colors() -> dict[str, str]:
    css = (THEME / "styles" / "index.css").read_text(encoding="utf-8")
    return {name: value for name, value in re.findall(r"--ap-([a-z-]+):\s*(#[0-9a-fA-F]{6})\b", css)}


COLORS = _read_colors()
RED = COLORS["red"]
GRAY = COLORS["gray"]
LIGHT_GRAY = COLORS["light-gray"]
ORANGE = COLORS["orange"]
MAGENTA = COLORS["magenta"]
TEAL = COLORS["teal"]
GREEN = COLORS["green"]
TEXT_COLOR = COLORS["text"]
BACKGROUND = "#ffffff"

# ------------------------------------------------------------------ letters

for _font in ("texgyreadventor-regular.otf", "texgyreadventor-bold.otf", "texgyreadventor-italic.otf",
              "texgyreadventor-bolditalic.otf", "SourceSansPro-Semibold.otf"):
    manimpango.register_font(str(THEME / "fonts" / _font))

FONT = "TeX Gyre Adventor"
HEADING_FONT = "Source Sans Pro"

config.background_color = BACKGROUND


def text(s: str, size: float = 36, color: str = TEXT_COLOR, bold: bool = False, **kw) -> Text:
    """Gewone tekst, in de letter van de slides."""
    return Text(s, font=FONT, font_size=size, color=color, weight="BOLD" if bold else "NORMAL", **kw)


def title(s: str, size: float = 52, color: str = RED, **kw) -> Text:
    """Een titel zoals op de slides: hoofdletters, AP-rood, Source Sans Pro Semibold."""
    return Text(s.upper(), font=HEADING_FONT, font_size=size, color=color, weight="SEMIBOLD", **kw)


def formula(*tex: str, size: float = 56, color: str = TEXT_COLOR, **kw) -> MathTex:
    """Een formule in LaTeX (Computer Modern, dezelfde letter als KaTeX op de slides)."""
    return MathTex(*tex, font_size=size, color=color, **kw)


def card(content, color: str = TEAL, outline: bool = False, pad: float = 0.35, corner: float = 0.15) -> VGroup:
    """Een vlak achter een mobject, zoals <Card> (gevuld) of <Card outline> (enkel een rand).

    Bij een gevulde kaart hoort witte tekst: text("…", color=BACKGROUND)."""
    box = RoundedRectangle(
        corner_radius=corner, width=content.width + 2 * pad, height=content.height + 2 * pad,
        fill_color=color, fill_opacity=0 if outline else 1, stroke_color=color, stroke_width=6 if outline else 0,
    ).move_to(content)
    return VGroup(box, content)


def wave(x0: float, x1: float, y: float = 0.0, wavelength: float = 2.0, amplitude: float = 0.8,
         color: str = RED, width: float = 6, phase: float = 0.0) -> VMobject:
    """Een sinus van x0 tot x1 (in scène-eenheden)."""
    xs = np.linspace(x0, x1, max(60, int((x1 - x0) * 40)))
    points = [np.array([x, y + amplitude * np.sin(2 * np.pi * (x - x0) / wavelength + phase), 0]) for x in xs]
    return VMobject(stroke_color=color, stroke_width=width).set_points_smoothly(points)


# ------------------------------------------------------------------ scènes


class _Steps:
    """Houdt bij waar elke stap eindigt; render.py schrijft dat naar <naam>.json voor de slide."""

    def step(self, pause: float = 0.4):
        """Sluit een stap af. Een korte pauze geeft een rustig stilstaand beeld."""
        if pause:
            self.wait(pause)
        self._stops.append(float(self.renderer.time))

    def setup(self):
        super().setup()
        self._stops = [0.0]

    def tear_down(self):
        super().tear_down()
        target = os.environ.get("AP_MANIM_STOPS")
        if not target:
            return
        stops = list(self._stops)
        end = float(self.renderer.time)
        if end - stops[-1] > 0.05:  # na de laatste step() kwam nog animatie: dat is de laatste stap
            stops.append(end)
        Path(target).write_text(json.dumps({"stops": stops, "steps": len(stops) - 1, "duration": end}), encoding="utf-8")


class ApScene(_Steps, Scene):
    pass


class ApThreeDScene(_Steps, ThreeDScene):
    pass


__all__ = [
    "RED", "GRAY", "LIGHT_GRAY", "ORANGE", "MAGENTA", "TEAL", "GREEN", "TEXT_COLOR", "BACKGROUND", "COLORS",
    "FONT", "HEADING_FONT", "text", "title", "formula", "card", "wave", "ApScene", "ApThreeDScene",
    "DOWN", "LEFT", "RIGHT", "UP", "Tex",
]
