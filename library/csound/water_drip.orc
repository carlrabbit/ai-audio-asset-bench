; A drop falling into water in a hard-walled space. Self-authored; no samples.
; The audible part of a drip is mostly the air bubble it traps: a resonance whose pitch rises as the
; bubble nears the surface (Minnaert resonance; van den Doel, "Physically based models for liquid
; sounds", 2005). Before it, the impact itself is a very short broadband tick. Reflections place it.
; Macros: SWEEP (end/start pitch ratio), SPLASH, CAVE, DECAY (bubble decay time, s), SEED.
sr = 48000
ksmps = 1
nchnls = 2
0dbfs = 1
seed $SEED

gaSend init 0

instr Bubble         ; p4 start Hz, p5 level
  kf expseg p4, $DECAY, p4 * $SWEEP, p3 - $DECAY, p4 * $SWEEP * 1.05
  aenv transeg 0, 0.003, 0, 1, $DECAY, -3.5, 0, p3 - $DECAY - 0.003, 0, 0
  asig poscil aenv * p5, kf
  gaSend = gaSend + asig
endin

instr Impact         ; p4 level: the surface breaking, and a few fine droplets
  anoise gauss 1
  aenv transeg 0, 0.0004, 0, 1, p3 - 0.0004, -7, 0
  asig = buthp(butlp(anoise, 9000), 1800) * aenv * p4 * $SPLASH
  gaSend = gaSend + asig
endin

instr Cave           ; direct sound, a few early reflections per ear and a short dark tail
  adry = gaSend
  abuf delayr 0.12
  aL1 deltap 0.0191
  aL2 deltap 0.0437
  aR1 deltap 0.0263
  aR2 deltap 0.0571
  delayw butlp(adry, 3500)
  aTL, aTR reverbsc adry, adry, 0.72, 3800
  aL = adry + (aL1 * 0.16 + aL2 * 0.12 + aTL * 0.3) * $CAVE
  aR = adry + (aR1 * 0.16 + aR2 * 0.12 + aTR * 0.3) * $CAVE
  outs buthp(aL, 150), buthp(aR, 150)
  clear gaSend
endin

instr Drop
  iscale = random(0.85, 1.18)
  iwait = random(0.008, 0.016)
  event_i "i", "Impact", 0.004, 0.012, random(0.10, 0.16)
  event_i "i", "Bubble", 0.004 + iwait, $DECAY + 0.05, 1050 * iscale, random(0.42, 0.55)
  ; a much fainter second, smaller bubble
  event_i "i", "Bubble", 0.004 + iwait + random(0.05, 0.09), $DECAY + 0.05, 1750 * iscale, random(0.04, 0.09)
endin
