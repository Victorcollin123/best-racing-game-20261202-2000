// Synthesised sound only: no audio files, no network. Engine hum follows
// speed, skid is filtered noise, and the countdown / lap / finish cues are
// short oscillator blips.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped white noise through a bandpass.
      const len = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buffer;
      skidSrc.loop = true;
      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidFilter.Q.value = 1.2;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function blip(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    setMuted(m) { muted = m; if (engineGain) engineGain.gain.value = 0; },
    isMuted() { return muted; },
    /** Called every frame while racing: engine pitch + skid level. */
    update(speedNorm, throttle, drifting, racing) {
      if (!ctx || muted || !racing) {
        if (engineGain) engineGain.gain.value = 0;
        if (skidGain) skidGain.gain.value = 0;
        return;
      }
      const rpm = 55 + speedNorm * 165 + throttle * 12;
      engineOsc.frequency.value = rpm;
      engineOsc2.frequency.value = rpm * 1.494;
      engineGain.gain.value = 0.045 + speedNorm * 0.05 + throttle * 0.02;
      skidGain.gain.value = drifting ? 0.09 : 0;
    },
    countBeep(final) {
      if (!ensure()) return;
      blip(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12);
    },
    lapChime() {
      if (!ensure()) return;
      blip(660, 0.12, 'sine', 0.14);
      blip(990, 0.22, 'sine', 0.14, 0.11);
    },
    scrape() {
      if (!ensure()) return;
      blip(190, 0.08, 'sawtooth', 0.05);
    },
    finish() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.3, 'triangle', 0.14, i * 0.13));
    },
    click() {
      if (!ensure()) return;
      blip(700, 0.06, 'sine', 0.08);
    },
  };
}
