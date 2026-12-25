# Equivalent brief: rain and wind ambience

Two separate loopable layers so a game can balance them. Each tool implements them independently.
Output: stereo, 48 kHz, 16 s loop, 1 s power-law crossfade on export, same integrated loudness target (-23 LUFS).

**Rain (steady moderate rain on hard ground):** a decorrelated broadband wash concentrated between about
500 Hz and 9 kHz; roughly 40 audible nearer drops per second as short resonant pings between 1.5 and 7 kHz
spread across the stereo field; a few heavier low drips per second; a soft low rumble below 300 Hz.

**Wind (gusting outdoor wind):** low-passed body whose level and brightness follow slow gusts (periods of
several seconds, about 10 dB range); one or two narrow whistling resonances between 350 and 900 Hz that
rise with the gusts; decorrelated channels; no hard pulses.
