<CsoundSynthesizer>
; Wooden door. ACTION macro: 1 = open, 2 = close.
; Layers: latch (small metal modes), hinge creak (stick-slip pulse train into wood modes),
; panel impact (noise burst into low wood modes), air movement, a small room.
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed $SEED

gaRoomL init 0
gaRoomR init 0

opcode Out2, 0, aii
  asig, ipan, isend xin
  aL, aR pan2 asig, ipan
  outs aL, aR
  gaRoomL = gaRoomL + aL * isend
  gaRoomR = gaRoomR + aR * isend
endop

instr Latch          ; p4 amp, p5 base frequency
  ipitch = p5 * random(0.97, 1.03)
  aburst transeg 1, 0.0015, -6, 0
  anoise gauss 1
  aex = anoise * aburst
  a1 mode aex, ipitch, 120
  a2 mode aex, ipitch * 1.83, 160
  a3 mode aex, ipitch * 2.91, 90
  asig = (a1 + a2 * 0.6 + a3 * 0.4) * p4 * 0.02 + buthp(aex, 2500) * p4 * 0.12
  Out2 asig, 0.62, 0.25
endin

instr Creak          ; p4 amp, p5 start rate (Hz), p6 end rate (Hz)
  krate transeg p5, p3 * 0.55, 2, p6, p3 * 0.45, -2, p5 * 1.4
  kjit randh 0.07, 37, random(0, 1)
  krough jspline 0.08, 3, 9
  aslip mpulse 1, 0
  kphase init 0
  kfire = 0
  kphase += (krate * (1 + kjit + krough)) / kr
  if kphase >= 1 then
    kphase -= 1
    kfire = 1
  endif
  apulse upsamp kfire / ksmps
  anoise gauss 1
  agrain follow2 apulse * ksmps, 0.0002, 0.004
  aex = apulse * ksmps + anoise * agrain * 0.35
  a1 mode aex, 310, 28
  a2 mode aex, 640, 42
  a3 mode aex, 1180, 55
  a4 mode aex, 2350, 70
  ; slow swell with two catches, so the hinge sounds hand driven rather than motorised
  kenv linseg 0, p3 * 0.12, 1, p3 * 0.25, 0.45, p3 * 0.2, 0.9, p3 * 0.25, 0.5, p3 * 0.18, 0
  asig = (a1 * 0.5 + a2 + a3 * 0.7 + a4 * 0.35) * kenv * p4 * 0.02
  asig = buthp(asig, 150)
  ; the squeal: a buzz whose pitch follows the same speed curve as the stick-slip rate
  ksq = krate * 5.5 * (1 + kjit * 0.5 + krough * 0.6)
  asq buzz 1, ksq, 14, -1
  asq = butbp(asq, 700, 500) + butbp(asq, 1500, 700) * 0.6
  kcatch rspline 0.15, 1, 3, 8
  asig = asig * 0.3 + asq * kenv * kcatch * p4 * 0.22
  Out2 asig, 0.38, 0.2
endin

instr Panel          ; p4 amp : the door leaf hitting the frame
  aburst transeg 1, 0.012, -6, 0
  anoise gauss 1
  aex = butlp(anoise * aburst, 2800)
  a1 mode aex, 92 * random(0.97, 1.03), 14
  a2 mode aex, 176 * random(0.97, 1.03), 18
  a3 mode aex, 283, 22
  a4 mode aex, 517, 26
  a5 mode aex, 941, 30
  kthump expon 95, 0.12, 48
  abody poscil 1, kthump
  abenv transeg 1, 0.16, -6, 0
  asig = (a1 + a2 * 0.8 + a3 * 0.5 + a4 * 0.35 + a5 * 0.2) * 0.035 + abody * abenv * 0.45 + aex * 0.25
  Out2 asig * p4, 0.5, 0.35
endin

instr Air            ; p4 amp
  anoise gauss 1
  kcf linseg 250, p3 * 0.5, 650, p3 * 0.5, 220
  asig butbp anoise, kcf, kcf * 1.2
  kenv linseg 0, p3 * 0.45, 1, p3 * 0.55, 0
  Out2 asig * kenv * p4, 0.45, 0.1
endin

instr Room
  aL, aR reverbsc butlp(gaRoomL, 6000), butlp(gaRoomR, 6000), 0.62, 5500, sr, 0.3
  outs buthp(aL, 90) * 0.55, buthp(aR, 90) * 0.55
  clear gaRoomL, gaRoomR
endin
</CsInstruments>
<CsScore>
#ifdef OPEN
i "Latch" 0.03  0.18  0.8  1850
i "Latch" 0.16  0.22  1.0  1420
i "Creak" 0.30  1.55  0.9  38  92
i "Air"   0.35  1.40  0.10
i "Room"  0     3.0
e 3.0
#else
i "Air"   0.02  0.85  0.14
i "Creak" 0.05  0.70  0.55  80  46
i "Panel" 0.80  0.70  1.0
i "Latch" 0.815 0.20  0.9  1600
i "Latch" 0.90  0.25  0.6  2100
i "Room"  0     2.2
e 2.2
#endif
</CsScore>
</CsoundSynthesizer>
