// Optional generative ambient Soundstage synth using Web Audio API.
// Always muted/off by default; only starts when the user explicitly toggles sound on.
const SCENE_FREQS = {
  opening: [110, 164.81, 220],
  time: [130.81, 196.0, 261.63],
  artists: [146.83, 220.0, 293.66],
  tracks: [164.81, 246.94, 329.63],
  genre: [98.0, 146.83, 196.0],
  identity: [123.47, 185.0, 246.94],
  final: [110.0, 164.81, 246.94],
};

export function createAmbientAudio() {
  let ctx = null;
  let master = null;
  let oscs = [];
  let enabled = false;

  function ensureContext() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    master.connect(filter);
    filter.connect(ctx.destination);
    oscs = [0, 1, 2].map((i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      gain.gain.value = i === 0 ? 0.35 : 0.16;
      osc.frequency.value = SCENE_FREQS.opening[i];
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      return osc;
    });
    return true;
  }

  return {
    isEnabled: () => enabled,
    async toggle() {
      if (!enabled) {
        if (!ensureContext()) return false;
        if (ctx.state === 'suspended') await ctx.resume();
        enabled = true;
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 0.6);
      } else {
        enabled = false;
        if (ctx && master) {
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.35);
        }
      }
      return enabled;
    },
    setScene(id) {
      if (!ctx || !oscs.length) return;
      const freqs = SCENE_FREQS[id] || SCENE_FREQS.opening;
      oscs.forEach((osc, i) => {
        osc.frequency.cancelScheduledValues(ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(freqs[i], ctx.currentTime + 1.2);
      });
    },
    mute() {
      enabled = false;
      if (ctx && master) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
      }
    },
    destroy() {
      enabled = false;
      try {
        oscs.forEach((o) => o.stop());
        ctx?.close();
      } catch { /* ignore */ }
      ctx = null;
      master = null;
      oscs = [];
    },
  };
}
