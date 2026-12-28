"""Parameter sets tried during the inquiry, kept as the record of what was compared.

Each entry overrides render.BASE and states the hypothesis it tests.
"""
WOOD = {
    # first redesign: dense damped floor instead of a few sustained partials
    "base": dict(),
    # hypothesis: a longer, hollower floor reads more as boards and less as a generic thud
    "hollow": dict(T60=0.18, BODY=1.3),
    # hypothesis: a hard-soled shoe (brighter contact) makes the footfall identifiable
    "hardsole": dict(HARD=5500, TICK=0.3),
    # hypothesis: a very dry floor avoids any drum-like quality
    "dry": dict(T60=0.06, ROOM=0.08),
    # hypothesis (literature): creaking carries the wood identity
    "creak": dict(CREAK=1.0),
    # round 2, all around the dry floor (CLAP and DSP favoured it); toe strike softened in the source
    "d1": dict(T60=0.06, ROOM=0.08),
    "d_bright": dict(T60=0.06, ROOM=0.08, TICK=0.7, HARD=5000),
    "d_scuff": dict(T60=0.06, ROOM=0.08, SCUFF=0.3),
    "d_room": dict(T60=0.06, ROOM=0.4),
    "d_light": dict(T60=0.06, ROOM=0.08, BODY=0.3),
    "d_tight": dict(T60=0.035, ROOM=0.08),
    # round 3: combine the two helpful changes, then try to win back wood (not concrete) identity
    "ts": dict(T60=0.038, ROOM=0.08, SCUFF=0.25),
    "ts_creak": dict(T60=0.038, ROOM=0.08, SCUFF=0.25, CREAK=0.7),
    "ts_ring": dict(T60=0.05, SLOPE=0.2, ROOM=0.08, SCUFF=0.25),
    "ts_mid": dict(T60=0.045, TILT=-0.15, FLOOR=0.8, ROOM=0.08, SCUFF=0.25),
    "ts_heavy": dict(T60=0.045, BODY=1.8, ROOM=0.08, SCUFF=0.25),
    "ts_soft": dict(T60=0.045, HARD=1800, ROOM=0.08, SCUFF=0.25),
    # the creak layer on its own (all other layers muted)
    "creak_only_v1": dict(FLOOR=0, BODY=0, TICK=0, SCUFF=0, CREAK=1.0, ROOM=0.08),
    "creak_only_v2": dict(FLOOR=0, BODY=0, TICK=0, SCUFF=0, CREAK=1.0, ROOM=0.08),
    "creak_only_v3": dict(FLOOR=0, BODY=0, TICK=0, SCUFF=0, CREAK=1.0, ROOM=0.08),
    # round 4, knock direction (literature and DSP): more mid modes and contact click than CLAP favours
    "k1": dict(T60=0.06, TILT=-0.15, FLOOR=0.8, TICK=1.5, HARD=4500, SCUFF=0.2, ROOM=0.08),
    "k2": dict(T60=0.045, TILT=-0.15, FLOOR=0.8, TICK=1.5, HARD=4500, SCUFF=0.2, ROOM=0.08),
    "k3": dict(T60=0.06, TILT=-0.35, FLOOR=0.9, TICK=1.0, HARD=4000, SCUFF=0.2, ROOM=0.08),
    "k4": dict(T60=0.06, TILT=-0.15, FLOOR=0.8, TICK=4.0, HARD=6000, SCUFF=0.2, ROOM=0.08),
    # round 5: keep the knock's brightness but make it read as a foot, not a woodblock
    "k_scuff": dict(T60=0.045, TILT=-0.15, FLOOR=0.8, TICK=1.5, HARD=4500, SCUFF=0.6, ROOM=0.08),
    "k_damped": dict(T60=0.045, SLOPE=0.75, TILT=-0.15, FLOOR=0.8, TICK=1.5, HARD=4500, SCUFF=0.3, ROOM=0.08),
    "k_gentle": dict(T60=0.045, TILT=0.05, FLOOR=0.65, TICK=1.0, HARD=3800, SCUFF=0.45, ROOM=0.08),
}

# Loop probes: all $macros of the .csd files, per candidate.
FRIDGE = {
    "f1": dict(HUM=1.0, BUZZ=1.0, AIR=1.0, GURGLE=1.0, LOW=1.2),
    "f_air": dict(HUM=0.5, BUZZ=0.6, AIR=1.8, GURGLE=1.0, LOW=1.2),
    "f_hum": dict(HUM=1.8, BUZZ=2.0, AIR=0.5, GURGLE=1.0, LOW=1.2),
    "f_gurgle": dict(HUM=1.0, BUZZ=1.0, AIR=1.0, GURGLE=3.0, LOW=1.2),
}
DRONE = {
    "q1": dict(WOBBLE=0.035, BRIGHT=3500, WHINE=1.0, WASH=1.0, BLADE=1.0),
    "q_wash": dict(WOBBLE=0.035, BRIGHT=3500, WHINE=1.0, WASH=3.0, BLADE=0.7),
    "q_blade": dict(WOBBLE=0.035, BRIGHT=6000, WHINE=0.5, WASH=0.8, BLADE=1.5),
    "q_wobble": dict(WOBBLE=0.09, BRIGHT=3500, WHINE=1.0, WASH=1.5, BLADE=1.0),
}

# round 2: combine what helped; less 100 Hz so it survives small speakers
FRIDGE.update({
    "f_mix": dict(HUM=1.5, BUZZ=2.0, AIR=1.2, GURGLE=2.0, LOW=0.35),
    "f_mix_dark": dict(HUM=1.5, BUZZ=1.2, AIR=1.2, GURGLE=2.0, LOW=0.7),
})
DRONE.update({
    "q_mix": dict(WOBBLE=0.035, BRIGHT=4500, WHINE=1.0, WASH=3.0, BLADE=1.0),
    "q_mix_wobble": dict(WOBBLE=0.07, BRIGHT=4500, WHINE=1.0, WASH=3.0, BLADE=1.0),
    "q_mix_whine": dict(WOBBLE=0.035, BRIGHT=4500, WHINE=3.5, WASH=3.0, BLADE=1.0),
})
