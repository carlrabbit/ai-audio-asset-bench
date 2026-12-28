<CsoundSynthesizer>
; Rain and wind, see brief.md. LAYER: 1 rain, 2 wind. Renders 17 s for a 16 s loop.
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

opcode Wash, a, 0
  anoise gauss 1
  asig = butlp(buthp(anoise, 600), 7500)
  xout asig * 0.09 + butbp(anoise, 2600, 2400) * 0.05
endop

instr RainBed
  klfoL jspline 0.12, 0.2, 0.7
  klfoR jspline 0.12, 0.2, 0.7
  aL Wash
  aR Wash
  anL gauss 1
  anR gauss 1
  outs aL * (1 + klfoL) + butlp(butlp(anL, 220), 220) * 0.12, aR * (1 + klfoR) + butlp(butlp(anR, 220), 220) * 0.12
endin

instr Drop           ; p4 amp, p5 Hz, p6 pan, p7 q
  anoise gauss 1
  aenv expseg 1, 0.0012, 0.001, p3 - 0.0012, 0.001
  asig mode anoise * aenv, p5, p7
  aL, aR pan2 asig * p4 * 0.05, p6
  outs aL, aR
endin

instr Drops
  knext init 0
  klow init 0.05
  ktime timeinsts
  while ktime >= knext do
    event "i", "Drop", 0, 0.05, random:k(0.12, 1) ^ 2 * 0.9, exp(random:k(log(1500), log(7000))), random:k(0.02, 0.98), random:k(8, 25)
    knext += -log(random:k(0.001, 1)) / 40
  od
  while ktime >= klow do
    event "i", "Drop", 0, 0.12, random:k(0.3, 0.9), random:k(450, 1100), random:k(0.15, 0.85), random:k(18, 35)
    klow += -log(random:k(0.001, 1)) / 4
  od
endin

opcode Gust, aa, k
  kgust xin
  anL gauss 1
  anR gauss 1
  kcut = 250 + kgust * kgust * 1100
  aL = butlp(butlp(anL, kcut), kcut * 1.6)
  aR = butlp(butlp(anR, kcut), kcut * 1.6)
  kamp = 0.12 + kgust * kgust * 0.55
  xout aL * kamp, aR * kamp
endop

instr Wind
  ; slow gust curve in 0..1, fixed shape plus seeded irregularity
  kshape linseg 0.3, 3, 0.85, 2.5, 0.45, 2, 0.7, 3.5, 0.2, 3, 0.95, 2, 0.3, 1, 0.3
  kirr jspline 0.12, 0.3, 1.1
  kgust limit kshape + kirr, 0.05, 1
  aL, aR Gust kgust
  anw gauss 1
  kf1 = 380 + kgust * 330 + jspline:k(35, 0.4, 1.5)
  kf2 = 620 + kgust * 260 + jspline:k(50, 0.3, 1.2)
  aw1 butbp anw, kf1, kf1 * 0.04
  aw2 butbp anw, kf2, kf2 * 0.03
  kw = kgust ^ 3 * 0.55
  outs aL + (aw1 * 0.8 + aw2 * 0.3) * kw, aR + (aw1 * 0.35 + aw2 * 0.75) * kw
endin
</CsInstruments>
<CsScore>
#ifdef RAIN
i "RainBed" 0 17
i "Drops"   0 17
#else
i "Wind"    0 17
#end
e 17
</CsScore>
</CsoundSynthesizer>
