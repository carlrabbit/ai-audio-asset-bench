<CsoundSynthesizer>
; Futuristic reactor drone, 16 s loop. All pitches are multiples of 1/16 Hz and all modulators complete
; whole cycles, so the dry layers repeat exactly; export uses a linear crossfade to carry reverb over.
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

gaL init 0
gaR init 0

instr Core           ; detuned saw pair through a slowly breathing filter
  kcut = 1150 + 750 * poscil:k(1, 0.125)
  a1 vco2 0.12, 55
  a2 vco2 0.10, 55.1875
  a3 vco2 0.07, 82.4375
  afL moogladder a1 + a3, kcut, 0.45
  afR moogladder a2 + a3, kcut * 1.07, 0.45
  asub poscil 0.035, 27.5
  afL = buthp(afL, 90)
  afR = buthp(afR, 90)
  outs afL + asub, afR + asub
  gaL = gaL + afL * 0.2
  gaR = gaR + afR * 0.2
endin

instr Shimmer        ; FM partials that drift in and out; p4 carrier, p5 ratio, p6 LFO Hz, p7 phase, p8 pan
  klfo = 0.5 + 0.5 * poscil:k(1, p6, -1, p7)
  asig foscili 0.085 * klfo ^ 2, p4, 1, p5, 0.6 + klfo * 1.4
  aL, aR pan2 asig, p8
  outs aL * 0.6, aR * 0.6
  gaL = gaL + aL
  gaR = gaR + aR
endin

instr Pulse          ; energy pulse every 2 s
  kf expon 440, p3, 110
  aenv transeg 0, 0.02, 0, 0.11, p3 - 0.02, -4, 0
  asig poscil aenv, kf
  aL, aR pan2 asig, p4
  outs aL, aR
  gaL = gaL + aL
  gaR = gaR + aR
endin

instr Space
  aL, aR reverbsc gaL, gaR, 0.84, 7000, sr, 0.5
  outs aL * 0.5, aR * 0.5
  clear gaL, gaR
endin
</CsInstruments>
<CsScore>
i "Core" 0 18
i "Shimmer" 0 18  440     1.5      0.1875 0.00 0.15
i "Shimmer" 0 18  659.25  2.0      0.25   0.33 0.85
i "Shimmer" 0 18  987.75  1.5      0.3125 0.66 0.35
i "Shimmer" 0 18  1318.5  1.25     0.125  0.50 0.70
{ 9 N
i "Pulse" [$N * 2 + 0.5] 1.2 [0.3 + 0.05 * $N]
}
i "Space" 0 18
e 18
</CsScore>
</CsoundSynthesizer>
