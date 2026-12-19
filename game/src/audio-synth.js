// Synthesised audio, no files: twin-engine drone tracking throttle, wind
// rush tracking airspeed, scoop splash, drop whoosh, fire-hit hiss, stall and
// heat alarms. M toggles mute; everything starts on first user gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null, engineGain = null, windSource = null, windGain = null, windFilter = null;
  let muted = false;
  let lastAlarmAt = 0;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer; windSource.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(ctx.destination);
    windSource.start();
  }

  function noiseBurst(durationSec, filterFreq, peakGain, type = 'bandpass') {
    if (!ctx || muted) return;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * durationSec, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
    const source = ctx.createBufferSource(); source.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  function tone(freq, durationSec, peakGain, type = 'sine', slideTo = null) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + durationSec);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + durationSec);
  }

  return {
    start: ensureStarted,
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    update(state, heatRate) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + state.throttle * 74, now, 0.08);
      engineGain.gain.setTargetAtTime(0.028 + state.throttle * 0.05, now, 0.1);
      windFilter.frequency.setTargetAtTime(380 + state.speedKnots * 6.5, now, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.11, state.speedKnots / 1500), now, 0.12);
      const alarming = state.warning.startsWith('STALL') || heatRate > 2.5;
      if (alarming && now - lastAlarmAt > 0.55) {
        lastAlarmAt = now;
        tone(state.warning.startsWith('STALL') ? 880 : 660, 0.16, 0.05, 'square');
      }
    },
    scoopSplash() { noiseBurst(0.5, 1400, 0.16); },
    dropWhoosh() { noiseBurst(0.9, 520, 0.2, 'lowpass'); },
    fireHit() { noiseBurst(1.1, 2600, 0.18, 'highpass'); tone(523, 0.22, 0.06); tone(784, 0.3, 0.06); },
    fireOut() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.34, 0.07), i * 110)); },
    miss() { noiseBurst(0.4, 300, 0.1, 'lowpass'); },
    crash() { noiseBurst(1.4, 160, 0.34, 'lowpass'); tone(90, 1.1, 0.2, 'sawtooth', 38); },
    upgradeChime() { tone(659, 0.2, 0.07); setTimeout(() => tone(988, 0.32, 0.07), 120); },
  };
}
