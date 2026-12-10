#!/usr/bin/env python3
"""Render een manim-scène en zet ze klaar voor een deck van een vakrepo.

    npm run manim -- ../iot-datalab/manim/les02-mqtt/golflengte.py
    npm run manim -- ../iot-datalab/manim/les02-mqtt/golflengte.py --quality draft
    manim/.venv/bin/python manim/render.py <vak>/manim/<deck>/<naam>.py [--deck ander-deck]

Een scène staat in <vak>/manim/<deck>/<naam>.py, met precies één class …(ApScene)
of …(ApThreeDScene). <deck> is de naam van de deckmap (slides/<deck>/index.md) of
van het deckbestand (slides/<deck>.md). Naast het deck komen in media/:
<naam>.mp4 (de video), <naam>.json (waar elke stap eindigt), <naam>.png (het
laatste beeld) en <naam>.step-1.png, -2, … (het einde van elke stap ervoor: de
PDF krijgt een pagina per stap). Commit ze allemaal: de build van het vak rendert niets.

    npm run manim -- <vak>/manim/<deck>/<naam>.py --frames-only

maakt enkel de stapbeelden opnieuw, uit de video en .json die er al staan.
Op het einde toont het script de regel voor de slide: <Manim name="…" />.
Eén render tegelijk (slot op manim/.media/render.lock; niet op Windows).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

try:
    import fcntl  # Linux/macOS: één render tegelijk
except ImportError:  # Windows: geen slot
    fcntl = None

MANIM = Path(__file__).resolve().parent
MEDIA = MANIM / ".media"
QUALITY = {
    "draft": ("854,480", 15),
    "normal": ("1920,1080", 30),
    "high": ("2560,1440", 60),
}
DECK_ENTRY_NAMES = ("index", "_index", "readme", "slides")  # zoals FOLDER_ENTRY_NAMES in scripts/course.mjs
FORMAT = 1  # versie van <naam>.json; de engine leest "steps" en "stops"
STEP_WIDTH = 1280  # stapbeelden voor de PDF: scherp genoeg, de helft van de bytes van 1920


def step_frames(mp4: Path, stops: list[float], name: str) -> int:
    """Het einde van elke stap behalve de laatste (die is <naam>.png) als <naam>.step-<k>.png.

    step() wacht even vóór de stop, dus 0,1 s ervoor staat het beeld stil."""
    for old in mp4.parent.glob(f"{name}.step-*.png"):
        old.unlink()
    for k in range(1, len(stops) - 1):
        out = mp4.parent / f"{name}.step-{k}.png"
        t = max(stops[k - 1], stops[k] - 0.1)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{t:.3f}", "-i", str(mp4), "-frames:v", "1",
                        "-vf", f"scale='min({STEP_WIDTH},iw)':-2", str(out)], check=True)
        if not out.exists():
            sys.exit(f"geen stapbeeld {k} gemaakt voor {mp4}")
    return max(0, len(stops) - 2)


def scene_name(file: Path) -> str:
    names = re.findall(r"^class\s+(\w+)\s*\(\s*(?:ApScene|ApThreeDScene)\s*\)", file.read_text(encoding="utf-8"), re.M)
    if len(names) != 1:
        sys.exit(f"{file}: verwacht precies één class …(ApScene) of …(ApThreeDScene), gevonden: {names or 'geen'}")
    return names[0]


def deck_folder(course: Path, deck: str) -> Path:
    """De map naast het deck: slides/**/<deck>/index.md of slides/**/<deck>.md."""
    slides = course / "slides"
    found = []
    for md in slides.rglob("*.md"):
        if md.stem.lower() in DECK_ENTRY_NAMES and md.parent.name == deck:
            found.append(md.parent)
        elif md.stem == deck:
            found.append(md.parent)
    found = list(dict.fromkeys(found))
    if len(found) != 1:
        sys.exit(f"geen deck '{deck}' in {slides}" if not found else f"'{deck}' past op meer dan één deck: {found}")
    return found[0]


def user_path(arg: str) -> Path:
    """Een pad zoals de gebruiker het typte: npm run zet de werkmap op de engine, INIT_CWD is waar je stond."""
    p = Path(arg)
    if not p.is_absolute() and not p.exists() and os.environ.get("INIT_CWD"):
        p = Path(os.environ["INIT_CWD"]) / p
    return p.resolve()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file", help="<vak>/manim/<deck>/<naam>.py")
    ap.add_argument("--quality", choices=QUALITY, default="normal", help="draft 480p15 · normal 1080p30 · high 1440p60")
    ap.add_argument("--deck", action="append", default=[], help="ook naar dit deck van hetzelfde vak (mag meermaals)")
    ap.add_argument("--open", action="store_true", help="open de video na het renderen")
    ap.add_argument("--frames-only", action="store_true",
                    help="niet renderen: enkel de stapbeelden voor de PDF opnieuw maken uit de video die er al staat")
    # scripts/manim.mjs geeft de vingerafdruk van de scène mee (manimHash in scripts/lib.mjs)
    ap.add_argument("--hash", help=argparse.SUPPRESS)
    ap.add_argument("--engine-hash", help=argparse.SUPPRESS)
    a = ap.parse_args()

    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg niet gevonden: installeer het en zet het in het PATH (zie de README, Animaties)")
    file = user_path(a.file)
    if not file.exists():
        sys.exit(f"niet gevonden: {file}")
    if file.parent.parent.name != "manim":
        sys.exit(f"{file}: zet de scène in <vak>/manim/<deck>/{file.name}")
    course = file.parent.parent.parent
    if not (course / "slides").is_dir():
        sys.exit(f"{course} is geen vakrepo (geen map slides/)")
    name = file.stem
    scene = scene_name(file)
    decks = list(dict.fromkeys([file.parent.name, *a.deck]))
    targets = [deck_folder(course, d) / "media" for d in decks]

    if a.frames_only:
        for target in targets:
            mp4, meta = target / f"{name}.mp4", target / f"{name}.json"
            if not mp4.exists() or not meta.exists():
                sys.exit(f"{mp4.relative_to(course.parent)} of {meta.name} ontbreekt: render eerst zonder --frames-only")
            info = json.loads(meta.read_text(encoding="utf-8"))
            frames = step_frames(mp4, info.get("stops", [0.0]), name)
            meta.write_text(json.dumps({"format": FORMAT, **{k: v for k, v in info.items() if k != "format"}}, indent=2),
                            encoding="utf-8")
            print(f"✓ {mp4.relative_to(course.parent)}: {frames} stapbeelden")
        return

    MEDIA.mkdir(exist_ok=True)
    resolution, fps = QUALITY[a.quality]
    stops_file = MEDIA / f"{name}.stops.json"
    stops_file.unlink(missing_ok=True)
    env = dict(os.environ, AP_MANIM_STOPS=str(stops_file),
               # ap_manim uit de engine; hulpmodules van het vak (<vak>/manim/) en van het deck (<vak>/manim/<deck>/)
               PYTHONPATH=os.pathsep.join(filter(None, [str(MANIM), str(file.parent.parent), str(file.parent),
                                                        os.environ.get("PYTHONPATH")])))

    with open(MEDIA / "render.lock", "w") as lock:
        if fcntl:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                print("er loopt al een render, ik wacht…", flush=True)
                fcntl.flock(lock, fcntl.LOCK_EX)
        video_dir = MEDIA / "videos" / name
        shutil.rmtree(video_dir, ignore_errors=True)  # anders kan een oude render van een andere kwaliteit blijven liggen
        cmd = [sys.executable, "-m", "manim", "render", str(file), scene, "--media_dir", str(MEDIA), "-r", resolution,
               "--fps", str(fps), "-o", name, "--format", "mp4", "--progress_bar", "leave"]
        print("▶ manim", " ".join(cmd[3:]), flush=True)
        subprocess.run(cmd, check=True, env=env, cwd=file.parent)

    height = resolution.split(",")[1]
    videos = sorted(video_dir.glob(f"{height}p{fps}/{name}.mp4"))
    if not videos:
        sys.exit(f"geen video gevonden in {video_dir}")
    video = videos[0]
    info = json.loads(stops_file.read_text(encoding="utf-8")) if stops_file.exists() else {"stops": [0.0], "steps": 1}
    if info["steps"] < 1:
        info = {**info, "steps": 1, "stops": [0.0, info.get("duration", 0.0)]}

    for target in targets:
        target.mkdir(parents=True, exist_ok=True)
        mp4 = target / f"{name}.mp4"
        # faststart: de browser kan meteen beginnen en vlot naar een stap springen
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(video), "-c", "copy", "-movflags", "+faststart",
                        "-map_metadata", "-1", str(mp4)], check=True)
        # laatste beeld: de laatste seconde decoderen en telkens overschrijven
        png = target / f"{name}.png"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-sseof", "-1", "-i", str(video), "-update", "1",
                        str(png)], check=True)
        if not png.exists():
            sys.exit(f"geen eindbeeld gemaakt voor {mp4}")
        step_frames(mp4, info["stops"], name)
        meta = {"format": FORMAT, **info, "scene": scene, "source": file.relative_to(course).as_posix()}
        if a.hash:
            meta.update(hash=a.hash, engineHash=a.engine_hash)
        (target / f"{name}.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
        print(f"✓ {mp4.relative_to(course.parent)}  ({info['steps']} stappen, {info.get('duration', 0):.1f} s, "
              f"{mp4.stat().st_size / 1e6:.1f} MB)")

    print(f'\nIn de slide ({info["steps"]} stappen):\n\n<Manim name="{name}" />\n')
    if a.open:
        if sys.platform == "win32":
            os.startfile(video)
        elif opener := shutil.which("xdg-open") or shutil.which("open"):
            subprocess.Popen([opener, str(video)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


if __name__ == "__main__":
    main()
