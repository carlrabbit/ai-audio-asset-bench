# sfx.water.drip: authoring notes

Intended reading: one drop into standing water in a hard-walled cave.

1. First attempt, a decaying 900 Hz sine (`review/drip_v1.orc`). DSP: one steady partial, no noise, no
   space. CLAP heard a marimba or xylophone note (0.44) and a synthesizer tone (0.33) more than a drop of
   water (0.32); a plain beep control scored 0.41 as an electronic beep.
2. Correction: bubble resonance with rising pitch, a tiny impact tick, cave reflections. Water 0.60,
   marimba 0.17. Ablation: removing the reflections mattered most (cave reading 0.51 to 0.23), the pitch
   rise modestly, the tick hardly at all (it sits 20 dB under the peak).
3. DSP contradicted the sources: the pitch rise measurable in the dry sound (923 to 1333 Hz) was absent
   from the full one, because early reflections replayed the loud onset over the decaying direct sound.
   Early reflections reduced and bubble decay slowed; the rise is now in the delivered audio (923 to
   1200 Hz) and the water reading holds (0.62).

Open: "a bubble popping" (0.54) and "a cartoon bloop" (0.52) remain close competitors. That is partly
inherent in a bubble resonance. Not tuned further against scores; owner listening decides, optionally.
Evidence: `evidence/m0002/inquiries.jsonl`, audio in `evidence/m0002/drip/`.
