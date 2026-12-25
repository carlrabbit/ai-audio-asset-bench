// Writes a binary NRT score; scsynth renders it in a separate, network-free step.
(
var def = SynthDef(\preflight, { |out = 0|
    var env = EnvGen.kr(Env([0, 1, 1, 0], [0.01, 0.94, 0.05]), doneAction: 2);
    var sig;
    RandSeed.ir(1, 1234);
    sig = (SinOsc.ar(440, 0, 0.2) + WhiteNoise.ar(0.1)) * env;
    Out.ar(out, sig ! 2);
});
Score([
    [0.0, ['/d_recv', def.asBytes]],
    [0.0, ['/s_new', 'preflight', 1000, 0, 0]],
    [1.0, ['/c_set', 0, 0]]
]).writeOSCFile("PREFLIGHT_OSC".getenv);
0.exit;
)
