; Ventilation fan for amb.vent-fan: a motor and its airflow following one speed curve.
; p4..p6: absolute times of spin-up start, spin-down start and spin-down length. At full speed the
; motor (96 Hz) and blade rate (8 Hz) complete whole cycles in the 6 s loop. Self-authored. Macros: SEED.
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

opcode Speed, k, iii
  iup, idown, ilen xin
  ktime timeinsts
  kup limit (ktime - iup) / 2.5, 0, 1
  kdown limit (ktime - idown) / ilen, 0, 1
  xout (1 - (1 - kup) * (1 - kup)) * (1 - kdown) * (1 - kdown)
endop

instr Motor
  kspeed Speed p4, p5, p6
  afreq interp 96 * kspeed
  a1 poscil 0.11, afreq
  a2 poscil 0.05, afreq * 2, -1, 0.3
  a3 poscil 0.02, afreq * 3, -1, 0.6
  a7 poscil 0.008, afreq * 7
  asig = (a1 + a2 + a3 + a7) * sqrt(kspeed)
  outs asig, asig * 0.92
endin

instr Airflow
  kspeed Speed p4, p5, p6
  ablade poscil 0.22, 8 * kspeed
  aL gauss 1
  aR gauss 1
  kcut = 300 + 1700 * kspeed
  aL = butlp(aL, kcut)
  aR = butlp(aR, kcut * 1.07)
  kamp = 0.16 * kspeed * kspeed
  outs aL * kamp * (1 + ablade), aR * kamp * (1 + ablade)
endin
