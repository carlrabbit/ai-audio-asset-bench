; Plant room: three independently playable layers. Everything periodic completes whole cycles in the
; 12 s loop (frequencies and LFO rates are multiples of 1/12 Hz). Self-authored. Macros: SEED.
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

instr Hum            ; mains transformer: 100 Hz buzz and weak upper harmonics
  klfo poscil 0.08, 0.25
  a1 poscil 0.10, 100
  a2 poscil 0.045, 200, -1, 0.3
  a3 poscil 0.025, 300, -1, 0.6
  a5 poscil 0.012, 500, -1, 0.1
  a9 poscil 0.006, 900
  asig = (a1 + a2 + a3 + a5 + a9) * (1 + klfo)
  outs asig, asig * 0.9
endin

instr Air            ; duct airflow, slowly breathing
  klfo poscil 0.25, 0.1666666667
  klfo2 poscil 0.15, 0.4166666667, -1, 0.25
  aL gauss 1
  aR gauss 1
  aL = butbp(butlp(aL, 2200), 500, 700)
  aR = butbp(butlp(aR, 2200), 540, 760)
  outs aL * (0.11 + 0.11 * (klfo + klfo2)), aR * (0.11 + 0.11 * (klfo - klfo2))
endin

instr Pump           ; p4 force: a heavy piston stroke in a steel housing
  anoise gauss 1
  aenv transeg 0, 0.004, 0, 1, p3 - 0.004, -6, 0
  athump = butlp(anoise, 180) * aenv * p4
  aring = mode(athump, 143, 18) + mode(athump, 396, 30) * 0.5 + mode(athump, 1010, 40) * 0.2
  asig = athump * 0.9 + aring * 0.12
  outs asig, asig * 0.8
endin

instr Relay          ; p4 level: contactor click
  anoise gauss 1
  aenv transeg 1, p3, -8, 0
  ax = anoise * aenv
  asig = (buthp(ax, 2500) * 0.25 + mode(ax, 3100, 25) * 0.02) * p4
  outs asig * 0.5, asig
endin
