<CsoundSynthesizer>
; Refrigerator running, 8 s loop (A4). Unlike the M0001 version (clean sine partials) the compressor
; is a rough pulse shaken through cabinet resonances. Periodic parts complete whole cycles in 8 s;
; noise and gurgles are crossfaded on export (render runs 0.5 s past the loop end).
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

instr Compressor     ; motor and piston: 50 Hz pulse train, slightly rough, through the cabinet
  krough randi 0.25, 180
  kwob poscil 1, 0.625
  apulse vco2 0.3, 50, 2, 0.12
  apulse = apulse * (1 + krough + 0.08 * kwob)
  acab = butbp(apulse, 100, 30) * $LOW + butbp(apulse, 200, 60) * 0.7 + butbp(apulse, 310, 80) * 0.5 + \
         butbp(apulse, 590, 160) * 0.35 + butbp(apulse, 1180, 350) * 0.18
  ; sheet metal buzzing against itself, twice per mains cycle
  abuzz gauss 1
  achop poscil 1, 100
  abz = butbp(abuzz, 1900, 900) * (0.5 + 0.5 * achop) ^ 6 * $BUZZ
  asig = (acab + abz * 0.06) * $HUM
  outs asig, asig * 0.96
endin

instr Air            ; fan and refrigerant hiss
  aL gauss 1
  aR gauss 1
  aL = butlp(butlp(aL, 900), 2500) * 0.09 + butbp(aL, 2600, 1600) * 0.008
  aR = butlp(butlp(aR, 900), 2500) * 0.09 + butbp(aR, 2800, 1600) * 0.008
  outs aL * $AIR, aR * $AIR
endin

instr Gurgle         ; refrigerant moving: a short run of small bubbles; p4 pan
  krate randh 9, 7
  ktrig metro 14 + krate
  if ktrig == 1 then
    event "i", "Bubble", 0, random:k(0.025, 0.07), random:k(330, 900), p4
  endif
endin

instr Bubble
  kf expon p4, p3, p4 * 1.6
  aenv transeg 0, p3 * 0.25, 0, 1, p3 * 0.75, -3, 0
  asig poscil aenv * 0.022 * $GURGLE, kf
  aL, aR pan2 asig, p5
  outs aL, aR
endin
</CsInstruments>
<CsScore>
i "Compressor" 0 8.5
i "Air" 0 8.5
i "Gurgle" 1.6 0.7 0.4
i "Gurgle" 5.1 0.45 0.62
e 8.5
</CsScore>
</CsoundSynthesizer>
