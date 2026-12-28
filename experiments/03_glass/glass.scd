// Glass jar break, see brief.md. Writes a binary NRT score; scsynth renders it.
(
var seed = "BENCH_SEED".getenv.asInteger;
var events = List.new;
var thud, ping, fracture, seeder, addPing, note;

seeder = SynthDef(\seeder, { RandSeed.ir(1, \seed.ir(1)); FreeSelf.kr(Impulse.kr(0)) });

thud = SynthDef(\thud, {
    var body = SinOsc.ar(XLine.kr(210, 140, 0.09)) * EnvGen.ar(Env.perc(0.0005, 0.09));
    var crack = HPF.ar(WhiteNoise.ar, 700) * EnvGen.ar(Env.perc(0.0002, 0.012));
    Out.ar(0, ((body * 0.13) + (crack * 0.16)) ! 2);
    DetectSilence.ar(Line.ar(1, 0, 0.2), doneAction: 2);
});

ping = SynthDef(\ping, { |amp = 0.1, freq = 3000, decay = 0.05, pan = 0|
    var env = EnvGen.ar(Env.perc(0.0007, decay, 1, -7), doneAction: 2);
    var partials = SinOsc.ar(freq, Rand(0, 2pi))
        + SinOsc.ar(freq * Rand(1.47, 1.62), Rand(0, 2pi), 0.45)
        + SinOsc.ar((freq * Rand(2.1, 2.4)).min(16000), Rand(0, 2pi), 0.2);
    var click = HPF.ar(WhiteNoise.ar, 4000) * EnvGen.ar(Env.perc(0.0001, 0.0012)) * 0.25;
    Out.ar(0, Pan2.ar((partials * env + click) * amp, pan));
});

fracture = SynthDef(\fracture, {
    var env = EnvGen.ar(Env([1, 0.01], [0.07], \exp), doneAction: 2);
    var noise = HPF.ar(HPF.ar(WhiteNoise.ar([1, 1]), 3200), 3200);
    var grains = HPF.ar(Dust2.ar(900), 2500);
    Out.ar(0, (noise * 0.2 + (grains * 0.3)) * env);
});

thisThread.randSeed = seed;
[seeder, thud, ping, fracture].do { |def| events.add([0.0, ['/d_recv', def.asBytes]]) };
events.add([0.001, ['/s_new', 'seeder', 999, 0, 0, 'seed', seed]]);
note = { |time, name, args| events.add([time, ['/s_new', name, -1, 1, 0] ++ args]) };
addPing = { |time, amp, freq, decay, pan|
    note.(time, 'ping', ['amp', amp, 'freq', freq, 'decay', decay, 'pan', pan]);
};

note.(0.02, 'thud', []);
note.(0.02, 'fracture', []);
[[1100, 0.17, 0.12, 0.0], [2400, 0.13, 0.10, -0.1], [4000, 0.10, 0.07, 0.1], [5900, 0.07, 0.04, 0.0]].do { |p|
    addPing.(0.02, p[1], p[0] * rrand(0.96, 1.04), p[2], p[3]);
};
14.do {
    var time = 0.05 + (0.45 * (1.0.rand ** 1.6));
    addPing.(time, rrand(0.09, 0.28) * (1 - time), exprand(1800, 5000), rrand(0.03, 0.15), rrand(-0.7, 0.7));
};
60.do {
    var time = 0.1 + (1.3 * (1.0.rand ** 2.2));
    addPing.(time, rrand(0.035, 0.18) * exp(time.neg * 1.4), exprand(4000, 11000), rrand(0.008, 0.05), rrand(-0.9, 0.9));
};
6.do { addPing.(rrand(0.6, 1.8), rrand(0.025, 0.06), rrand(2200, 7000), rrand(0.02, 0.05), rrand(-0.6, 0.6)) };
events.add([2.5, ['/c_set', 0, 0]]);

Score(events.sort({ |a, b| a[0] <= b[0] })).writeOSCFile("BENCH_OSC".getenv);
0.exit;
)
