<CsoundSynthesizer>
; One footstep, shoe on a wooden floor. Self-authored; no samples.
; Gait after Farnell ("Marching onwards", 2007): heel strike, roll, push-off. Impacts excite a
; modal floor; friction follows the roll; an occasional stick-slip creak loads the same boards.
; The floor (mode frequencies) is the same for every step; SEED varies how the foot lands on it.
; All $macros are supplied by experiments/a4/render.py.
<CsInstruments>
sr = 48000
ksmps = 1
nchnls = 2
0dbfs = 1
seed $SEED

gaFloor init 0      ; force on the boards
gaDry   init 0      ; sound made at the shoe itself
gaOut   init 0      ; mono step, sent to the room

; floor resonances in Hz: dense and irregular, so that no single pitch stands out
giFreq ftgen 1, 0, -26, -2, 92, 118, 149, 181, 214, 262, 301, 357, 409, 471, 548, 622, 707, 815, \
       931, 1064, 1228, 1391, 1610, 1842, 2130, 2475, 2890, 3420, 4100, 4950

instr Strike        ; p4 force, p5 attack s, p6 decay s, p7 contact low-pass Hz
  anoise gauss 1
  aenv transeg 0, p5, 0, 1, p6, -5, 0
  aforce = butlp(anoise, p7) * aenv * p4
  gaFloor = gaFloor + aforce
  ; the sole meeting the surface: broadband, very short
  atick transeg 0, p5 * 0.5, 0, 1, p6 * 0.6, -6, 0
  gaDry = gaDry + butlp(buthp(anoise, 700), p7 * 1.6) * atick * p4 * $TICK
endin

instr Body          ; weight arriving: low, noisy thump of a floor over a cavity; p4 force
  anoise gauss 1
  aenv transeg 0, 0.006, 0, 1, p3 - 0.006, -6, 0
  gaDry = gaDry + butbp(butlp(anoise, 320), 135, 190) * aenv * p4 * $BODY
endin

instr Roll          ; sole friction while weight moves from heel to ball; p4 amount
  anoise gauss 1
  agrit randi 1, random(140, 260)
  aenv transeg 0, p3 * 0.45, 1.5, 1, p3 * 0.55, -2, 0
  asig = butbp(anoise, random(1700, 2600), 2400) * aenv * (0.35 + abs(agrit)) * p4 * $SCUFF
  gaDry = gaDry + asig
  gaFloor = gaFloor + asig * 0.25
endin

instr Creak         ; stick-slip between boards: uneven slips, each a tiny noisy knock on the joint
  ; v1 (regular pulses, two sharp resonances) and v2 (slips near 100/s) read as synthetic or as a
  ; croak; slips are now sparse and very uneven, so they are heard as separate ticks of one joint.
  krate linseg random(14, 24), p3 * 0.55, random(38, 60), p3 * 0.45, random(10, 18)
  kjit randh 0.8, 37
  kslip metro krate * (1 + kjit)
  kamp trandom kslip, 0.25, 1
  kgate init 0
  kgate = (kslip == 1 ? 1 : kgate * 0.93)
  anoise gauss 1
  aenv transeg 0, p3 * 0.4, 1, 1, p3 * 0.6, -2, 0
  ax = butlp(anoise, 3800) * a(kgate * kamp) * aenv * 0.2
  asig = mode(ax, random(430, 520), 11) + mode(ax, random(760, 900), 13) * 0.8 + \
         mode(ax, random(1250, 1500), 14) * 0.6 + mode(ax, random(2100, 2500), 12) * 0.35
  gaDry = gaDry + asig * 3.0 * $CREAK     ; subtle: about 29 dB under the delivered step at CREAK 1, seed dependent
endin

instr Mode          ; one floor resonance; p4 Hz, p5 Q, p6 gain
  aring mode gaFloor, p4, p5
  gaOut = gaOut + aring * p6
endin

instr Room          ; a few early reflections of a small room, different per ear
  adry = gaOut + gaDry
  abuf delayr 0.05
  aL1 deltap 0.0071
  aL2 deltap 0.0173
  aL3 deltap 0.0293
  aR1 deltap 0.0094
  aR2 deltap 0.0149
  aR3 deltap 0.0331
  delayw butlp(adry, 3500)
  aL = adry + (aL1 * 0.8 - aL2 * 0.6 + aL3 * 0.4) * $ROOM
  aR = adry + (aR1 * 0.8 - aR2 * 0.6 + aR3 * 0.4) * $ROOM
  outs buthp(aL, 55), buthp(aR, 55)
  clear gaFloor, gaDry, gaOut
endin

instr Step
  ; floor: T60 falls with frequency (wood damps highs first); Q = T60 * f / 2.2
  indx = 0
  while indx < 26 do
    ifreq = tab_i(indx, giFreq) * random(0.985, 1.015)
    it60 = $T60 * pow(ifreq / 200, -$SLOPE)
    iq = limit(it60 * ifreq / 2.2, 3, 60)
    ; contact position: each mode is driven differently on every step
    igain = random(0.25, 1.0) * pow(ifreq / 300, -$TILT) / sqrt(iq) * $FLOOR
    if ifreq < 130 then
      igain = igain * 0.55
    endif
    event_i "i", "Mode", 0, p3, ifreq, iq, igain
    indx += 1
  od
  ; heel, roll, ball of the foot
  itoe = random(0.085, 0.125)
  iheel = random(0.85, 1.0)
  ihard = $HARD * random(0.82, 1.2)
  event_i "i", "Strike", 0.005, 0.03, iheel, 0.0006, random(0.009, 0.014), ihard
  event_i "i", "Body", 0.005, random(0.07, 0.1), iheel
  event_i "i", "Roll", 0.018, itoe + random(0.01, 0.04), random(0.6, 1.0)
  event_i "i", "Strike", 0.005 + itoe, 0.04, iheel * random(0.2, 0.36), 0.003, random(0.009, 0.015), ihard * 0.6
  event_i "i", "Body", 0.005 + itoe, random(0.05, 0.08), iheel * 0.22
  if $CREAK > 0 then
    event_i "i", "Creak", itoe + random(0.01, 0.05), random(0.13, 0.22)
  endif
endin
</CsInstruments>
<CsScore>
i "Room" 0 0.7
i "Step" 0 0.7
e
</CsScore>
</CsoundSynthesizer>
