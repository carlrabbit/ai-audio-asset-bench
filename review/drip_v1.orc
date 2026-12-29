; First attempt at a water drip, kept as the "before" of an acoustic correction: a decaying sine,
; which is how a drip is often first imagined. Macros: SEED.
sr = 48000
ksmps = 1
nchnls = 2
0dbfs = 1
seed $SEED

instr Drip
  aenv transeg 0, 0.002, 0, 1, p3 - 0.002, -6, 0
  asig poscil aenv * 0.5, 900 * random(0.95, 1.05)
  outs asig, asig
endin
