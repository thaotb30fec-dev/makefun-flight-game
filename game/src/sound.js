// Synthesised sound for Ridgeline Run: no audio files, everything is built with
// the Web Audio API — an engine hum that follows the throttle, wind that follows
// the speed, a chime for each ring, a thud for a crash, a click for menus.
export function createSound() {
  let audio = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let windSource = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (audio) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audio = new AC();
    } catch {
      return false;
    }
    // Engine: a sawtooth through a low-pass, its pitch and loudness tracking
    // the throttle; wind: looped noise through a band-pass, by the speed.
    engineOsc = audio.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;
    engineFilter = audio.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = audio.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(audio.destination);
    engineOsc.start();

    const length = audio.sampleRate;
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    windSource = audio.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    const windFilter = audio.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    windGain = audio.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(audio.destination);
    windSource.start();
    return true;
  }

  function blip(frequency, duration, type, volume, when = 0) {
    if (!audio || muted) return;
    const t = audio.currentTime + when;
    const osc = audio.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  return {
    /** Call from a user gesture: creates the context and starts the engine. */
    unlock() {
      if (!ensure()) return;
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    },

    /** Continuous engine and wind, called every frame with the live state. */
    engine(throttle, speed) {
      if (!audio || muted) return;
      const t = audio.currentTime;
      engineOsc.frequency.setTargetAtTime(62 + throttle * 88, t, 0.08);
      engineGain.gain.setTargetAtTime(0.05 + throttle * 0.05, t, 0.1);
      engineFilter.frequency.setTargetAtTime(320 + throttle * 900, t, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.12, speed * 0.0009), t, 0.15);
    },

    /** Two bright notes, the second a fifth above the first. */
    ring(combo) {
      const base = 660 + Math.min(combo, 8) * 30;
      blip(base, 0.16, 'sine', 0.16);
      blip(base * 1.5, 0.24, 'sine', 0.14, 0.09);
    },

    /** A low thud plus a short noise burst. */
    crash() {
      if (!audio || muted) return;
      blip(70, 0.4, 'triangle', 0.3);
      const t = audio.currentTime;
      const noise = audio.createBufferSource();
      noise.buffer = windSource.buffer;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      noise.connect(gain);
      gain.connect(audio.destination);
      noise.start(t);
      noise.stop(t + 0.35);
    },

    win() {
      [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.3, 'sine', 0.14, i * 0.12));
    },

    click() {
      blip(880, 0.07, 'square', 0.05);
    },

    toggleMute() {
      muted = !muted;
      if (audio) {
        if (muted) {
          engineGain.gain.value = 0;
          windGain.gain.value = 0;
        }
      }
      return muted;
    },
  };
}
