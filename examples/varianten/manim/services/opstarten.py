"""Van de stroomknop tot je service: de firmware start de bootloader, die de
kernel, en de kernel het eerste proces, systemd. systemd start dan elke
service die enabled is, en herstart ze als ze crasht.

    npm run manim -- manim/services/opstarten.py
"""
from manim import Arrow, Cross, FadeIn, FadeOut, Flash, GrowArrow, VGroup

from ap_manim import BACKGROUND, DOWN, GRAY, ORANGE, RED, RIGHT, TEAL, TEXT_COLOR, ApScene, card, mono, text


def box(label, color, sub=None, width=2.6):
    """Een gekleurd kaartje met een naam en eventueel een kleine uitleg eronder."""
    content = VGroup(text(label, 28, BACKGROUND, bold=True))
    if sub:
        content.add(text(sub, 20, BACKGROUND))
    shape = card(content.arrange(DOWN, buff=0.06), color=color, pad=0.2, corner=0.1)
    shape[0].stretch_to_fit_width(width)
    return shape


def arrow(start, end, color=TEXT_COLOR):
    return Arrow(start, end, buff=0.08, color=color, stroke_width=4, max_tip_length_to_length_ratio=0.15)


class Opstarten(ApScene):
    def construct(self):
        # Links, van boven naar onder: wat er na de stroomknop start.
        boot = VGroup(
            box("firmware", GRAY, "UEFI"),
            box("bootloader", GRAY, "GRUB"),
            box("kernel", TEXT_COLOR, "Linux"),
            box("systemd", RED, "PID 1"),
        ).arrange(DOWN, buff=0.6).move_to([-3.4, 0.45, 0])
        systemd = boot[3]

        # Rechts: de services die systemd start.
        names = ["sshd", "cron", "journald", "networkd"]
        services = VGroup(*[box(name, TEAL, width=3) for name in names]).arrange(DOWN, buff=0.3).move_to([2.6, 0.85, 0])
        own = box("jouw service", ORANGE, width=3).next_to(services, DOWN, buff=0.3)
        fan = lambda target: arrow(systemd.get_right(), target.get_left(), TEAL)

        # stap 1: van de stroomknop tot systemd
        self.say("De firmware start de bootloader, die de kernel laadt.", "De kernel start het eerste proces: systemd (PID 1).")
        self.play(FadeIn(boot[0]))
        for above, below in zip(boot, boot[1:]):
            self.play(GrowArrow(arrow(above.get_bottom(), below.get_top())), FadeIn(below), run_time=0.6)
        self.step()

        # stap 2: systemd start de services, allemaal tegelijk
        self.say("systemd start elke service die enabled is,", "allemaal tegelijk: zo is je systeem snel klaar.")
        self.play(*[GrowArrow(fan(s)) for s in services], *[FadeIn(s, shift=RIGHT * 0.2) for s in services])
        self.step()

        # stap 3: jouw eigen service
        self.say(mono("$ systemctl enable --now jouw.service", 26), "Met enable start ook jouw programma mee bij het opstarten.")
        self.play(GrowArrow(fan(own)), FadeIn(own, shift=RIGHT * 0.2))
        self.step()

        # stap 4: crash en herstart
        cross = Cross(own, stroke_color=RED, stroke_width=8)
        self.say("Crasht het, dan start systemd het opnieuw (Restart=always).")
        self.play(FadeIn(cross), own.animate.set_opacity(0.35))
        self.wait(0.3)
        self.play(FadeOut(cross), own.animate.set_opacity(1))
        self.play(Flash(own, color=ORANGE, line_length=0.3, flash_radius=1.5))
        self.step()
