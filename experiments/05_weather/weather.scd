// Rain and wind, see brief.md. BENCH_LAYER: rain | wind. Renders 17 s for a 16 s loop.
(
var seed = "BENCH_SEED".getenv.asInteger;
var layer = "BENCH_LAYER".getenv;
var events = List.new;
var seeder, bed, drop, wind, note, time;

seeder = SynthDef(\seeder, { RandSeed.ir(1, \seed.ir(1)); FreeSelf.kr(Impulse.kr(0)) });

bed = SynthDef(\bed, {
    var noise = WhiteNoise.ar([1, 1]);
    var wash = (LPF.ar(HPF.ar(noise, 600), 7500) * 0.09) + (BPF.ar(noise, 2600, 0.9) * 0.05);
    var move = 1 + (LFNoise2.kr([0.4, 0.45]) * 0.12);
    var rumble = LPF.ar(LPF.ar(WhiteNoise.ar([1, 1]), 220), 220) * 0.12;
    Out.ar(0, wash * move + rumble);
});

drop = SynthDef(\drop, { |amp = 0.2, freq = 3000, rq = 0.06, pan = 0|
    var exciter = WhiteNoise.ar * EnvGen.ar(Env.perc(0.0001, 0.0012));
    var ring = Ringz.ar(exciter, freq, rq) * 0.05 * amp;
    DetectSilence.ar(ring + exciter, 0.0001, 0.02, doneAction: 2);
    Out.ar(0, Pan2.ar(ring, pan));
});

wind = SynthDef(\wind, {
    var shape = EnvGen.kr(Env([0.3, 0.85, 0.45, 0.7, 0.2, 0.95, 0.3, 0.3], [3, 2.5, 2, 3.5, 3, 2, 1]));
    var gust = (shape + (LFNoise2.kr(0.7) * 0.12)).clip(0.05, 1);
    var cut = 250 + (gust.squared * 1100);
    var body = LPF.ar(LPF.ar(WhiteNoise.ar([1, 1]), cut), cut * 1.6) * (0.12 + (gust.squared * 0.55));
    var excite = WhiteNoise.ar;
    var f1 = 380 + (gust * 330) + (LFNoise2.kr(0.9) * 35);
    var f2 = 620 + (gust * 260) + (LFNoise2.kr(0.7) * 50);
    var w1 = BPF.ar(excite, f1, 0.04);
    var w2 = BPF.ar(excite, f2, 0.03);
    var whistle = [(w1 * 0.8) + (w2 * 0.3), (w1 * 0.35) + (w2 * 0.75)] * (gust.cubed * 0.55);
    Out.ar(0, body + whistle);
});

thisThread.randSeed = seed;
[seeder, bed, drop, wind].do { |def| events.add([0.0, ['/d_recv', def.asBytes]]) };
events.add([0.001, ['/s_new', 'seeder', 999, 0, 0, 'seed', seed]]);
note = { |when, name, args| events.add([when, ['/s_new', name, -1, 1, 0] ++ args]) };

if (layer == "rain") {
    note.(0.002, 'bed', []);
    time = 0.01;
    while { time < 16.95 } {
        note.(time, 'drop', ['amp', rrand(0.12, 1.0).squared * 0.9, 'freq', exprand(1500, 7000),
            'rq', 0.01, 'pan', rrand(-0.95, 0.95)]);
        time = time + (rrand(0.001, 1.0).log.neg / 40);
    };
    time = 0.05;
    while { time < 16.9 } {
        note.(time, 'drop', ['amp', rrand(0.3, 0.9), 'freq', rrand(450, 1100),
            'rq', 0.05, 'pan', rrand(-0.7, 0.7)]);
        time = time + (rrand(0.001, 1.0).log.neg / 4);
    };
} {
    note.(0.002, 'wind', []);
};
events.add([17.0, ['/c_set', 0, 0]]);

Score(events.sort({ |a, b| a[0] <= b[0] })).writeOSCFile("BENCH_OSC".getenv);
0.exit;
)
