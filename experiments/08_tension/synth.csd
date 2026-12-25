<CsoundSynthesizer>
; Csound layers of 'Under the Floor'. The score file is generated from the music21 source.
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

instr Kick           ; p4 velocity 0..1
  kf expon 110, 0.14, 46
  aenv transeg 0, 0.002, 0, 1, p3 - 0.002, -5, 0
  abody poscil aenv, kf
  anoise gauss 1
  aclick transeg 1, 0.012, -6, 0
  asig = (abody * 0.8 + butlp(anoise, 1800) * aclick * 0.12) * p4
  outs asig, asig
endin

instr Rim
  anoise gauss 1
  aex transeg 1, 0.002, -6, 0
  aex = anoise * aex
  asig = (mode(aex, 1720, 22) + mode(aex, 2630, 30) * 0.6) * 0.03 * p4 + buthp(aex, 3000) * p4 * 0.08
  outs asig * 0.7, asig
endin

instr Tick
  anoise gauss 1
  aenv transeg 1, 0.025, -6, 0
  asig = buthp(anoise * aenv, 7000) * p4 * 0.09
  outs asig, asig * 0.6
endin

instr Dread          ; p4 velocity, p5 Hz: detuned saws through a filter that opens across the note
  kenv linseg 0, p3 * 0.35, 1, p3 * 0.6, 0.85, p3 * 0.05, 0
  kcut expseg 180, p3 * 0.85, 1400, p3 * 0.15, 300
  atrem poscil 0.25, 6.4
  aL vco2 0.05, p5 * 0.997
  aR vco2 0.05, p5 * 1.004
  aL moogladder aL, kcut, 0.55
  aR moogladder aR, kcut, 0.55
  outs aL * kenv * p4 * (1 + atrem), aR * kenv * p4 * (1 - atrem)
endin
</CsInstruments>
</CsoundSynthesizer>
