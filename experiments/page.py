"""Static listening page. Written by build.py; open listening/m0001/index.html from disk."""
from html import escape

# (heading, what to judge, [(asset id, label)])
SECTIONS = [
    ("door", "1. Wooden door", "Do latch, friction and impact read as one wooden door? Is the creak a creak or a synthesizer?",
     [("door_open", "open"), ("door_close", "close (mostly low panel thump)")]),
    ("footsteps", "2. Footsteps", "Are the four surfaces recognisable without the labels? Do variants sound like one walker? "
     "Levels differ by several dB between some variants; judge whether that is acceptable.",
     [(f"footstep_{s}_{n}", f"{s} {n}") for s in ("wood", "gravel", "metal", "snow") for n in range(1, 5)]),
    ("glass", "3. Breaking glass jar (same brief, two tools)", "Which is more convincing, and is either usable? "
     "Loudness differs by 2.7 LU at equal peak.",
     [("glass_csound", "Csound"), ("glass_supercollider", "SuperCollider")]),
    ("fridge", "4. Refrigerator loop", "Does it sound like a fridge, and is the repeat audible? Use headphones: most energy is below 200 Hz.",
     [("fridge_loop", "8 s loop")]),
    ("weather", "5. Rain and wind (same brief, two tools)", "Which tool's version is better? Any audible repetition?",
     [("rain_csound_loop", "rain, Csound"), ("rain_supercollider_loop", "rain, SuperCollider"),
      ("wind_csound_loop", "wind, Csound"), ("wind_supercollider_loop", "wind, SuperCollider")]),
    ("drone", "6. Futuristic drone", "Interesting enough to sit under a scene, without fatiguing?",
     [("drone_loop", "16 s loop")]),
    ("calm", "7. Calm instrumental: Lantern Water", "Composition, balance, instrument realism, loop return.",
     [("calm_mix", "mix"), ("calm_flute", "stem: flute"), ("calm_piano", "stem: piano"),
      ("calm_strings", "stem: strings"), ("calm_cello", "stem: cello")]),
    ("tension", "8. Tension music: Under the Floor", "Does tension build as layers enter? Are the hard switches at bar lines "
     "acceptable? The dread layer swells to silence on purpose.",
     [("tension_adaptive_demo", "adaptive demo: a layer enters every 2 bars"), ("tension_mix", "full mix"),
      ("tension_strings", "stem: strings"), ("tension_ostinato", "stem: ostinato"), ("tension_horn", "stem: horn"),
      ("tension_pulse", "stem: pulse (Csound)"), ("tension_dread", "stem: dread (Csound)")]),
]

SEAMS = {"fridge_loop", "rain_csound_loop", "rain_supercollider_loop", "wind_csound_loop",
         "wind_supercollider_loop", "drone_loop", "calm_mix", "tension_mix"}


def write(folder, assets):
    loops = {a["id"] for a in assets if a["kind"] == "loop"}
    missing = {a["id"] for a in assets} - {i for *_, items in SECTIONS for i, _ in items}
    if missing:
        raise RuntimeError(f"assets without a player: {sorted(missing)}")
    body = []
    for _, heading, question, items in SECTIONS:
        body.append(f"<h2>{escape(heading)}</h2><p>{escape(question)}</p><table>")
        for asset, label in items:
            players = f'<audio controls preload="none" src="audio/{asset}.ogg"{" loop" if asset in loops else ""}></audio>'
            if asset in SEAMS:
                players += f'<br><small>loop point (last 4 s, then first 4 s)</small><br><audio controls preload="none" src="audio/{asset}_seam.ogg"></audio>'
            body.append(f"<tr><th>{escape(label)}</th><td>{players}</td></tr>")
        body.append("</table>")
    html = ("<!DOCTYPE html>\n<meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\">"
            "<title>M0001 listening review</title>\n<style>body{font:16px/1.4 system-ui;max-width:44em;margin:2em auto;padding:0 1em}"
            "th{text-align:left;padding:.3em 1em .3em 0;font-weight:normal}audio{width:22em;max-width:100%}</style>\n"
            "<h1>M0001 listening review</h1>\n<p>Record verdicts in <code>ACCEPTANCE.md</code>. These are Ogg Vorbis "
            "listening copies; the 24-bit masters are produced by <code>experiments/build.py</code>. Loop players repeat; "
            "browser looping can add a small gap of its own, so judge the seam with the loop-point clip. "
            "Music rendered with MuseScore General 0.2 (<a href=\"licenses/MuseScore_General_License.md\">license and "
            "acknowledgements</a>).</p>\n" + "\n".join(body) + "\n")
    (folder / "index.html").write_text(html, encoding="utf-8", newline="\n")
