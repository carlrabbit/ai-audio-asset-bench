<CsoundSynthesizer>
; Refrigerator running, 8 s loop. Every periodic component completes a whole number of cycles in 8 s,
; so tones need no crossfade at all. The noise layers are not periodic and are crossfaded on export
; over 0.5 s; CROSSFADE rendering therefore runs 0.5 s past the loop end.
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

instr Tones          ; mains hum, compressor harmonics, motor wobble
  kwob poscil 1, 0.375
  kbeat poscil 1, 1.625
  a1 poscil 0.07, 50
  a2 poscil 0.09 * (1 + 0.10 * kwob), 100, -1, 0.3
  a3 poscil 0.045, 150, -1, 0.7
  a4 poscil 0.05 * (1 + 0.25 * kbeat), 200, -1, 0.1
  a5 poscil 0.018, 300, -1, 0.5
  a6 poscil 0.010 * (1 + 0.4 * kbeat), 400, -1, 0.9
  ; compressor piston: buzzy pulse at 24.5 Hz (196 cycles per loop) exciting the cabinet
  abuzz vco2 0.3, 24.5, 2, 0.08
  acab = butbp(abuzz, 420, 180) * 0.55 + butbp(abuzz, 1150, 300) * 0.3
  asig = a1 + a2 + a3 + a4 + a5 + a6 + acab
  outs asig * 0.55, asig * 0.52 + a2 * 0.02
endin

instr Noise          ; coolant hiss and air around the cabinet, decorrelated channels
  aL gauss 1
  aR gauss 1
  aL = butlp(butlp(aL, 700), 1800) * 0.10 + butbp(aL, 3200, 1400) * 0.006
  aR = butlp(butlp(aR, 700), 1800) * 0.10 + butbp(aR, 3400, 1400) * 0.006
  aFanL gauss 1
  aFanR gauss 1
  kflutter poscil 1, 3.25
  aL = aL + butbp(aFanL, 520, 620) * 0.085 * (1 + 0.08 * kflutter)
  aR = aR + butbp(aFanR, 560, 620) * 0.085 * (1 + 0.08 * kflutter)
  outs aL, aR
endin

instr Rattle         ; sparse sheet-metal ticks locked to the loop grid
  anoise gauss 1
  aenv transeg 1, 0.004, -6, 0
  aex = anoise * aenv
  asig = (mode(aex, p5, 60) + mode(aex, p5 * 1.7, 80) * 0.5) * p4 * 0.02
  aL, aR pan2 asig, p6
  outs aL, aR
endin
</CsInstruments>
<CsScore>
i "Tones"  0 8.5
i "Noise"  0 8.5
i "Rattle" 1.13 0.2 0.08 1900 0.35
i "Rattle" 1.21 0.2 0.05 1750 0.37
i "Rattle" 4.62 0.2 0.06 2150 0.66
i "Rattle" 6.37 0.2 0.04 1840 0.45
e 8.5
</CsScore>
</CsoundSynthesizer>
