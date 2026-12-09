"""Voorbeeld voor de deck componenten: golflengte, in drie stappen (drie klikken).

    npm run manim -- examples/course-repo/manim/componenten/golflengte.py
"""
from manim import Brace, Create, DashedLine, FadeIn, GrowFromCenter, Indicate, Line, VGroup, Write, linear

from ap_manim import DOWN, GRAY, LIGHT_GRAY, RED, RIGHT, TEAL, UP, ApScene, card, formula, text, wave

LAMBDA = 3.2  # golflengte in scène-eenheden
Y = 1.3  # hoogte van de as van de golf


class Golflengte(ApScene):
    def construct(self):
        # stap 1: een golf
        axis = Line([-6.4, Y, 0], [6.4, Y, 0], color=LIGHT_GRAY, stroke_width=4)
        golf = wave(-6.4, 6.4, y=Y, wavelength=LAMBDA, amplitude=1.0, color=RED)
        self.play(Create(axis), run_time=0.5)
        self.play(Create(golf), run_time=2.5, rate_func=linear)
        self.step()

        # stap 2: van top tot top is één golflengte
        a = -6.4 + LAMBDA / 4 + LAMBDA
        b = a + LAMBDA
        top = Y + 1.0
        guides = VGroup(*(DashedLine([x, Y - 1.2, 0], [x, top + 0.25, 0], color=GRAY, stroke_width=3) for x in (a, b)))
        brace = Brace(Line([a, top + 0.3, 0], [b, top + 0.3, 0]), direction=UP, color=TEAL)
        lam = formula(r"\lambda", color=TEAL).next_to(brace, UP, buff=0.12)
        rule = formula(r"\lambda", "=", r"{c \over f}").move_to([0, -1.0, 0])
        rule[0].set_color(TEAL)
        self.play(Create(guides), GrowFromCenter(brace), FadeIn(lam))
        self.play(Write(rule))
        self.step()

        # stap 3: een voorbeeld
        label = text("wifi op 2,4 GHz", size=34)
        sum_ = formula(r"\lambda = {3 \cdot 10^8\ \mathrm{m/s} \over 2{,}4 \cdot 10^9\ \mathrm{Hz}} =", size=44)
        result = formula(r"12{,}5\ \mathrm{cm}", size=44, color=RED)
        example = VGroup(label, sum_, result).arrange(RIGHT, buff=0.35)
        box = card(example, color=TEAL, outline=True).move_to([0, -2.85, 0])
        self.play(Create(box[0]), FadeIn(example, shift=DOWN * 0.2))
        self.play(Indicate(result, color=RED, scale_factor=1.15))
        self.step()
