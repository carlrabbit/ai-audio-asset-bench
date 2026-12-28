<CsoundSynthesizer>
; Glass jar break, see brief.md.
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

instr Thud
  aenv expseg 1, 0.09, 0.001, p3 - 0.09, 0.001
  kf expon 210, 0.09, 140
  abody poscil 1, kf
  anoise gauss 1
  acrack expseg 1, 0.012, 0.001, p3 - 0.012, 0.001
  asig = abody * aenv * 0.13 + buthp(anoise, 700) * acrack * 0.16
  outs asig, asig
endin

instr Ping           ; p4 amp, p5 Hz, p6 decay s (to -60 dB), p7 pan
  aenv transeg 0, 0.0007, 0, 1, p6, -7, 0, p3, 0, 0
  a1 poscil 1, p5, -1, random(0, 1)
  a2 poscil 0.45, p5 * random(1.47, 1.62), -1, random(0, 1)
  a3 poscil 0.2, min(p5 * random(2.1, 2.4), 16000), -1, random(0, 1)
  anoise gauss 1
  aclick expseg 1, 0.0012, 0.001, p3 - 0.0012, 0.001
  asig = (a1 + a2 + a3) * aenv * p4 + buthp(anoise, 4000) * aclick * p4 * 0.25
  aL, aR pan2 asig, p7
  outs aL, aR
endin

instr Fracture
  anoise gauss 1
  agrain dust2 1, 900
  aenv expseg 1, p3, 0.01
  asig = buthp(buthp(anoise, 3200), 3200) * aenv * 0.2 + buthp(agrain, 2500) * aenv * 0.3
  adec gauss 0.2
  outs asig, asig * 0.8 + buthp(adec, 3200) * aenv * 0.2
endin

instr Break
  event_i "i", "Thud", 0.02, 0.2
  event_i "i", "Fracture", 0.02, 0.07
  ; jar body ring
  event_i "i", "Ping", 0.02, 0.2, 0.17, 1100 * random(0.96, 1.04), 0.12, 0.5
  event_i "i", "Ping", 0.021, 0.2, 0.13, 2400 * random(0.96, 1.04), 0.10, 0.45
  event_i "i", "Ping", 0.022, 0.2, 0.10, 4000 * random(0.96, 1.04), 0.07, 0.55
  event_i "i", "Ping", 0.022, 0.2, 0.07, 5900 * random(0.96, 1.04), 0.04, 0.5
  indx = 0
  while indx < 14 do
    iwhen = 0.05 + 0.45 * random(0, 1) ^ 1.6
    idec = random(0.03, 0.15)
    event_i "i", "Ping", iwhen, idec + 0.01, random(0.09, 0.28) * (1 - iwhen), random(1800, 5000), idec, random(0.15, 0.85)
    indx += 1
  od
  indx = 0
  while indx < 60 do
    iwhen = 0.1 + 1.3 * random(0, 1) ^ 2.2
    idec = random(0.008, 0.05)
    event_i "i", "Ping", iwhen, idec + 0.01, random(0.035, 0.18) * exp(-iwhen * 1.4), random(4000, 11000), idec, random(0.05, 0.95)
    indx += 1
  od
  indx = 0
  while indx < 6 do
    iwhen = random(0.6, 1.8)
    event_i "i", "Ping", iwhen, 0.06, random(0.025, 0.06), random(2200, 7000), random(0.02, 0.05), random(0.2, 0.8)
    indx += 1
  od
endin
</CsInstruments>
<CsScore>
i "Break" 0 0.1
f 0 2.5
e
</CsScore>
</CsoundSynthesizer>
