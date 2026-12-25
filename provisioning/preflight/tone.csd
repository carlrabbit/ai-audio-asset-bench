<CsoundSynthesizer>
<CsInstruments>
sr = 48000
ksmps = 16
nchnls = 2
0dbfs = 1
seed 1234

instr 1
  aenv linseg 0, 0.01, 1, p3 - 0.06, 1, 0.05, 0
  anoise random -0.1, 0.1
  asine poscil 0.2, 440
  asig = (asine + anoise) * aenv
  outs asig, asig
endin
</CsInstruments>
<CsScore>
i 1 0 1
e
</CsScore>
</CsoundSynthesizer>
