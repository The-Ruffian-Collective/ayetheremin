'use client';

import { PointerEvent, useCallback, useEffect, useRef, useState } from 'react';

type Waveform = 'sine' | 'triangle' | 'sawtooth';
type Position = { x: number; y: number };
type AudioEngine = {
  context: AudioContext;
  oscillator: OscillatorNode;
  master: GainNode;
  dry: GainNode;
  wet: GainNode;
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
};

const WAVEFORMS: { label: string; value: Waveform; glyph: string }[] = [
  { label: 'Sine', value: 'sine', glyph: '∿' },
  { label: 'Triangle', value: 'triangle', glyph: '⌁' },
  { label: 'Saw', value: 'sawtooth', glyph: '⋰' },
];

function frequencyAt(x: number) {
  return 110 * Math.pow(2, x * 4);
}

function noteAt(frequency: number) {
  const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function makeImpulse(context: AudioContext) {
  const length = context.sampleRate * 2.4;
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.8);
    }
  }
  return impulse;
}

export default function Home() {
  const [waveform, setWaveform] = useState<Waveform>('sine');
  const [reverb, setReverb] = useState(28);
  const [muted, setMuted] = useState(false);
  const [started, setStarted] = useState(false);
  const [active, setActive] = useState(false);
  const [cutOff, setCutOff] = useState(false);
  const [position, setPosition] = useState<Position>({ x: 0.44, y: 0.48 });
  const engine = useRef<AudioEngine | null>(null);
  const positionRef = useRef(position);
  const mutedRef = useRef(muted);
  const activeRef = useRef(active);
  const cutOffRef = useRef(cutOff);

  const frequency = frequencyAt(position.x);
  const volume = Math.pow(1 - position.y, 1.65);

  const shapeSound = useCallback((nextPosition: Position, isActive = activeRef.current) => {
    const audio = engine.current;
    if (!audio) return;
    const now = audio.context.currentTime;
    const nextFrequency = frequencyAt(nextPosition.x);
    const nextVolume = Math.pow(1 - nextPosition.y, 1.65) * 0.5;
    audio.oscillator.frequency.setTargetAtTime(nextFrequency, now, 0.025);
    audio.filter.frequency.setTargetAtTime(Math.min(10500, 1050 + nextFrequency * 4), now, 0.06);
    audio.master.gain.setTargetAtTime(
      isActive && !mutedRef.current ? Math.max(0.0001, nextVolume) : 0.0001,
      now,
      isActive ? 0.035 : 0.075,
    );
  }, []);

  const ensureAudio = useCallback(async () => {
    if (engine.current) {
      if (engine.current.context.state === 'suspended') await engine.current.context.resume();
      return engine.current;
    }

    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const dry = context.createGain();
    const wet = context.createGain();
    const convolver = context.createConvolver();
    const master = context.createGain();
    const compressor = context.createDynamicsCompressor();
    const lfo = context.createOscillator();
    const lfoDepth = context.createGain();

    oscillator.type = waveform;
    oscillator.frequency.value = frequencyAt(positionRef.current.x);
    filter.type = 'lowpass';
    filter.frequency.value = 4000;
    filter.Q.value = 0.8;
    convolver.buffer = makeImpulse(context);
    dry.gain.value = 0.82;
    wet.gain.value = 0.28;
    master.gain.value = 0.0001;
    compressor.threshold.value = -16;
    compressor.knee.value = 12;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.006;
    compressor.release.value = 0.2;
    lfo.frequency.value = 5.2;
    lfoDepth.gain.value = 3.2;

    oscillator.connect(filter);
    filter.connect(dry).connect(master);
    filter.connect(convolver).connect(wet).connect(master);
    master.connect(compressor).connect(context.destination);
    lfo.connect(lfoDepth).connect(oscillator.detune);
    oscillator.start();
    lfo.start();

    engine.current = { context, oscillator, master, dry, wet, filter, lfo };
    setStarted(true);
    return engine.current;
  }, [waveform]);

  const setPlaying = useCallback((nextActive: boolean) => {
    activeRef.current = nextActive;
    setActive(nextActive);
    shapeSound(positionRef.current, nextActive);
  }, [shapeSound]);

  const updatePosition = useCallback((nextPosition: Position) => {
    const constrained = {
      x: Math.max(0, Math.min(1, nextPosition.x)),
      y: Math.max(0, Math.min(1, nextPosition.y)),
    };
    positionRef.current = constrained;
    setPosition(constrained);
    shapeSound(constrained);
  }, [shapeSound]);

  const positionFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) / bounds.width,
      y: (event.clientY - bounds.top) / bounds.height,
    };
  };

  const begin = async (event: PointerEvent<HTMLDivElement>) => {
    cutOffRef.current = false;
    setCutOff(false);
    updatePosition(positionFromPointer(event));
    await ensureAudio();
    setPlaying(true);
    if (event.pointerType !== 'mouse') event.currentTarget.setPointerCapture(event.pointerId);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (cutOffRef.current) return;
    updatePosition(positionFromPointer(event));
    if (started && event.pointerType === 'mouse' && !activeRef.current) setPlaying(true);
  };

  const cutOffSound = () => {
    cutOffRef.current = true;
    setCutOff(true);
    setPlaying(false);
  };

  const chooseWaveform = (next: Waveform) => {
    setWaveform(next);
    if (engine.current) engine.current.oscillator.type = next;
  };

  const updateReverb = (next: number) => {
    setReverb(next);
    const audio = engine.current;
    if (!audio) return;
    const now = audio.context.currentTime;
    const amount = next / 100;
    audio.wet.gain.setTargetAtTime(amount * 0.9, now, 0.04);
    audio.dry.gain.setTargetAtTime(1 - amount * 0.45, now, 0.04);
  };

  const toggleMute = async () => {
    await ensureAudio();
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    shapeSound(positionRef.current, activeRef.current);
  };

  const handleKeyDown = async (event: React.KeyboardEvent<HTMLDivElement>) => {
    const delta = event.shiftKey ? 0.08 : 0.025;
    let next = positionRef.current;
    if (event.key === 'ArrowLeft') next = { ...next, x: next.x - delta };
    else if (event.key === 'ArrowRight') next = { ...next, x: next.x + delta };
    else if (event.key === 'ArrowUp') next = { ...next, y: next.y - delta };
    else if (event.key === 'ArrowDown') next = { ...next, y: next.y + delta };
    else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      await ensureAudio();
      cutOffRef.current = false;
      setCutOff(false);
      setPlaying(!activeRef.current);
      return;
    } else return;
    event.preventDefault();
    await ensureAudio();
    cutOffRef.current = false;
    setCutOff(false);
    if (!activeRef.current) setPlaying(true);
    updatePosition(next);
  };

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  useEffect(() => {
    return () => {
      const audio = engine.current;
      if (!audio) return;
      audio.oscillator.stop();
      audio.lfo.stop();
      void audio.context.close();
    };
  }, []);

  return (
    <main className="instrument-shell">
      <header className="topbar">
        <a className="brand" href="#play-area" aria-label="Theremin play field">
          <span className="brand-mark" aria-hidden="true">◒</span>
          <span>aye, THEREMIN</span>
        </a>
        <div className="topbar-copy">
          <span>Web Theremin</span>
          <span className={`status-dot ${active && !muted ? 'is-live' : ''}`}>
            {muted ? 'Muted' : active ? 'Playing' : 'Ready'}
          </span>
        </div>
      </header>

      <section className="intro" aria-labelledby="page-title">
        <div>
          <p className="eyebrow">An instrument made of air</p>
          <h1 id="page-title">Move slowly.<br />Listen closely.</h1>
        </div>
        <p className="intro-copy">
          Drift across the field to shape pitch and volume. No keys, no strings - just motion.
        </p>
      </section>

      <section className="stage-wrap">
        <div className="axis axis-y" aria-hidden="true"><span>LOUD</span><i /><span>SOFT</span></div>
        <div
          id="play-area"
          className={`play-area ${active ? 'is-active' : ''}`}
          role="application"
          tabIndex={0}
          aria-label="Theremin play field. Horizontal position controls pitch and vertical position controls volume. Click to play and double-click to stop."
          onPointerDown={begin}
          onPointerMove={move}
          onPointerEnter={() => { if (started && !cutOffRef.current) setPlaying(true); }}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') setPlaying(false); }}
          onPointerUp={(event) => { if (event.pointerType !== 'mouse') setPlaying(false); }}
          onPointerCancel={() => setPlaying(false)}
          onDoubleClick={(event) => { event.preventDefault(); cutOffSound(); }}
          onKeyDown={handleKeyDown}
        >
          <div className="grid-lines" aria-hidden="true" />
          <div className="field-glow" aria-hidden="true" style={{ left: `${position.x * 100}%`, top: `${position.y * 100}%` }} />
          <div className="pitch-badge" aria-live="polite" aria-atomic="true">
            <strong>{noteAt(frequency)}</strong>
            <span>{Math.round(frequency)} Hz</span>
          </div>
          <div
            className="cursor-orb"
            aria-hidden="true"
            style={{ left: `${position.x * 100}%`, top: `${position.y * 100}%`, '--energy': volume } as React.CSSProperties}
          >
            <span />
          </div>
          <div className={`start-prompt ${started ? 'is-hidden' : ''}`}>
            <span className="prompt-icon" aria-hidden="true">↗</span>
            <strong>Click to begin</strong>
            <span>Then move anywhere in the field</span>
          </div>
          <div className={`cutoff-prompt ${cutOff ? 'is-visible' : ''}`} aria-live="polite">
            <strong>Stopped</strong>
            <span>Click once to play</span>
          </div>
          <div className="corner-note top-left">Volume ↑</div>
          <div className="corner-note bottom-right">Pitch →</div>
          <div className="level-meter" aria-hidden="true"><span style={{ transform: `scaleX(${volume})` }} /></div>
        </div>
        <div className="axis axis-x" aria-hidden="true"><span>LOW</span><i /><span>HIGH</span></div>
      </section>

      <section className="control-strip" aria-label="Instrument controls">
        <div className="control-group">
          <span className="control-label">Waveform</span>
          <div className="segmented" aria-label="Waveform choices">
            {WAVEFORMS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={waveform === option.value ? 'active' : ''}
                aria-pressed={waveform === option.value}
                onClick={() => chooseWaveform(option.value)}
              >
                <span aria-hidden="true">{option.glyph}</span>{option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="control-group reverb-control">
          <label className="control-label" htmlFor="reverb">Reverb</label>
          <input
            id="reverb"
            aria-label="Reverb amount"
            type="range"
            min="0"
            max="100"
            value={reverb}
            onChange={(event) => updateReverb(Number(event.target.value))}
            style={{ '--range-progress': `${reverb}%` } as React.CSSProperties}
          />
          <output htmlFor="reverb">{reverb}%</output>
        </div>
        <button type="button" className={`mute-button ${muted ? 'active' : ''}`} aria-pressed={muted} onClick={toggleMute}>
          <span aria-hidden="true">{muted ? '×' : '◖'}</span> {muted ? 'Unmute' : 'Mute'}
        </button>
      </section>

      <footer>
        <span>01</span>
        <p>Headphones recommended · Double-click to stop · Arrow keys also work</p>
        <span>ETHER / 2026</span>
      </footer>
    </main>
  );
}
