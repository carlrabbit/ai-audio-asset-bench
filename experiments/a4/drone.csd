<CsoundSynthesizer>
; Small flying drone (quadcopter), 16 s hover loop (A4). Four rotors, each with blade-pass harmonics,
; motor whine and blade-chopped air noise, at slightly different speeds that the "flight controller"
; keeps correcting. Mean speeds are multiples of 1/16 Hz and every LFO completes whole cycles.
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

instr Rotor          ; p4 blade-pass Hz, p5 correction LFO Hz, p6 phase, p7 pan
  kcorr poscil $WOBBLE, p5, -1, p6
  kcorr2 poscil $WOBBLE * 0.5, p5 * 3, -1, p6
  kjit randi 0.004, 23
  kf = p4 * (1 + kcorr + kcorr2 + kjit)
  ablade vco2 0.12, kf, 0                       ; sawtooth: the dense harmonic "buzz"
  ablade = butlp(ablade, $BRIGHT) + reson(ablade, 1150, 500, 1) * 0.2
  awhine poscil 0.006 * $WHINE, kf * 14
  awhine2 poscil 0.004 * $WHINE, kf * 21
  anoise gauss 1
  achop poscil 1, kf
  awash = butbp(anoise, 3200, 3500) * (0.35 + 0.65 * (0.5 + 0.5 * achop) ^ 3) * 0.05 * $WASH
  asig = (ablade * $BLADE + awhine + awhine2 + awash) * 0.5
  aL, aR pan2 asig, p7
  outs buthp(aL, 100), buthp(aR, 100)
endin
</CsInstruments>
<CsScore>
i "Rotor" 0 17 187.5    0.3125 0.00 0.30
i "Rotor" 0 17 193.0625 0.4375 0.27 0.70
i "Rotor" 0 17 201.25   0.375  0.55 0.40
i "Rotor" 0 17 207.875  0.25   0.81 0.60
e 17
</CsScore>
</CsoundSynthesizer>
