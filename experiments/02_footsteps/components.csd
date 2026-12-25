<CsoundSynthesizer>
; Self-authored one-shot component samples. SURFACE: 1 wood, 2 gravel, 3 metal, 4 snow.
; Excitation envelopes use transeg down to exactly 0: a held non-zero floor would drive the
; resonators for the whole note.
; KIND: 1 heel (body of the contact), 2 grain (small surface detail). Mono; composed by compose.csd.
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 1
0dbfs = 1
seed $SEED

instr Hit
  isurf = $SURFACE
  ikind = $KIND
  anoise gauss 1
  if ikind == 1 then
    if isurf == 1 then                       ; wood: short hollow knock
      aenv transeg 1, 0.008, -6, 0
      aex = butlp(anoise * aenv, 3500)
      asig = mode(aex, random(105, 125), 12) + mode(aex, random(230, 270), 18) * 0.7 + mode(aex, random(480, 560), 24) * 0.4 + mode(aex, random(900, 1100), 30) * 0.2
      asig = asig * 0.04 + aex * 0.2
    elseif isurf == 2 then                   ; gravel: dull crunch body
      aenv transeg 0, 0.004, 0, 1, 0.07, -6, 0
      asig = butbp(anoise, random(900, 1400), 2200) * aenv * 0.6 + butlp(anoise, 160) * aenv * 1.6
    elseif isurf == 3 then                   ; metal plate: struck ringing modes
      aenv transeg 1, 0.003, -6, 0
      aex = anoise * aenv
      asig = mode(aex, random(205, 225), 90) + mode(aex, random(590, 620), 160) * 0.7 + mode(aex, random(1320, 1390), 220) * 0.5 + mode(aex, random(2450, 2600), 260) * 0.3 + mode(aex, random(4100, 4300), 200) * 0.2
      asig = asig * 0.012 + aex * 0.15
    else                                     ; snow: soft compression
      aenv transeg 0, 0.025, 0, 1, 0.12, -6, 0
      asig = butlp(butbp(anoise, random(1300, 1900), 2600), 4500) * aenv * 0.55 + butlp(anoise, 130) * aenv * 1.1
    endif
  else
    if isurf == 1 then                       ; wood: faint board tick
      aenv transeg 1, 0.004, -6, 0
      aex = anoise * aenv
      asig = mode(aex, random(700, 1600), 35) * 0.03 + buthp(aex, 3000) * 0.1
    elseif isurf == 2 then                   ; gravel: one pebble
      aenv transeg 1, random(0.002, 0.006), -6, 0
      aex = anoise * aenv
      asig = mode(aex, random(1800, 6500), 14) * 0.05 + buthp(aex, 2000) * 0.25
    elseif isurf == 3 then                   ; metal: rattle tick
      aenv transeg 1, 0.001, -6, 0
      aex = anoise * aenv
      asig = mode(aex, random(2800, 7500), 180) * 0.012
    else                                     ; snow: ice crystal squeak grain
      aenv transeg 0, 0.002, 0, 1, 0.006, -6, 0
      asig = butbp(anoise, random(2500, 5500), 900) * aenv * 0.5
    endif
  endif
  afade linseg 1, p3 - 0.01, 1, 0.01, 0
  out buthp(asig, 45) * afade
endin
</CsInstruments>
<CsScore>
i "Hit" 0 $LENGTH
e
</CsScore>
</CsoundSynthesizer>
