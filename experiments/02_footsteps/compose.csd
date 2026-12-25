<CsoundSynthesizer>
; Sample composition of one footstep from the component samples (in SSDIR).
; Each seed changes heel/toe timing, pitch, gain, sample choice and grain scatter.
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

; p3 must cover the sample's whole ring, otherwise the note itself truncates the decay
instr Play           ; p4 sample index, p5 gain, p6 pitch, p7 pan, p8 low-pass Hz, p9 kind (1 heel, 2 grain)
  if p9 == 1 then
    Sfile sprintf "heel_%d_%d.wav", $SURFACE, p4
  else
    Sfile sprintf "grain_%d_%d.wav", $SURFACE, p4
  endif
  asig diskin2 Sfile, p6
  asig = butlp(asig, p8) * p5
  aL, aR pan2 asig, p7
  outs aL, aR
endin

instr Step
  isurf = $SURFACE
  itoe = random(0.085, 0.135)
  event_i "i", "Play", 0.005, $LENGTH - 0.02, int(random(1, 3.999)), random(0.85, 1.0), random(0.93, 1.07), random(0.46, 0.54), 14000, 1
  event_i "i", "Play", 0.005 + itoe, $LENGTH - 0.16, int(random(1, 3.999)), random(0.38, 0.55), random(1.12, 1.3), random(0.46, 0.54), 9000, 1
  ; grain count, spread and level are properties of the surface
  icount = (isurf == 1 ? 3 : (isurf == 2 ? 34 : (isurf == 3 ? 4 : 45)))
  ispread = (isurf == 2 ? 0.24 : (isurf == 4 ? 0.2 : 0.14))
  ilevel = (isurf == 1 ? 0.18 : (isurf == 2 ? 0.55 : (isurf == 3 ? 0.2 : 0.3)))
  indx = 0
  while indx < icount do
    iwhen = 0.008 + abs(gauss:i(1)) * ispread * 0.45 + (random(0, 1) > 0.55 ? itoe : 0)
    event_i "i", "Play", iwhen, 0.12, int(random(1, 6.999)), random(0.25, 1) * ilevel * exp(-iwhen * 4), random(0.75, 1.35), random(0.4, 0.6), 16000, 2
    indx += 1
  od
endin
</CsInstruments>
<CsScore>
i "Step" 0 0.1
f 0 $LENGTH
e
</CsScore>
</CsoundSynthesizer>
