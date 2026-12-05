// Generative ambient Soundstage music engine using Web Audio API.
const SCENE_CHORDS = {
  opening: [110.0, 164.81, 220.0, 277.18, 329.63],
  time: [130.81, 196.0, 261.63, 329.63, 392.0],
  artists: [146.83, 220.0, 293.66, 369.99, 440.0],
  tracks: [164.81, 246.94, 329.63, 415.3, 493.88],
  genre: [98.0, 146.83, 196.0, 246.94, 293.66],
  identity: [123.47, 185.0, 246.94, 311.13, 369.99],
  aura: [138.59, 207.65, 277.18, 349.23, 415.3],
  milestones: [146.83, 220.0, 261.63, 329.63, 440.0],
  final: [110.0, 164.81, 246.94, 329.63, 440.0],
};

export function createAmbientAudio() {
  let ctx = null;
  let master = null;
  let filter = null;
  let padOscs = [];
  let arpTimer = null;
  let arpStep = 0;
  let currentScene = 'opening';
  let enabled = false;
  let userMuted = false;

  function ensureContext() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0;

    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 920;
    filter.Q.value = 0.8;

    master.connect(filter);
    filter.connect(ctx.destination);

    const baseFreqs = SCENE_CHORDS[currentScene] || SCENE_CHORDS.opening;
    padOscs = [0, 1, 2].map((i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      gain.gain.value = i === 0 ? 0.28 : 0.12;
      osc.frequency.value = baseFreqs[i];
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      return osc;
    });
    return true;
  }

  function playArpNote() {
    if (!enabled || !ctx || !master) return;
    const chord = SCENE_CHORDS[currentScene] || SCENE_CHORDS.opening;
    const note = chord[arpStep % chord.length];
    arpStep += 1;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note * 2, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.14, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

    osc.connect(env);
    env.connect(master);
    osc.start(now);
    osc.stop(now + 1.45);
  }

  function startArp() {
    if (arpTimer) return;
    playArpNote();
    arpTimer = window.setInterval(playArpNote, 680);
  }

  function stopArp() {
    if (arpTimer) {
      window.clearInterval(arpTimer);
      arpTimer = null;
    }
  }

  async function fadeIn() {
    if (!ensureContext()) return false;
    if (ctx.state === 'suspended') await ctx.resume();
    enabled = true;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 0.6);
    startArp();
    return true;
  }

  return {
    isEnabled: () => enabled,
    async start() {
      if (userMuted || enabled) return enabled;
      return fadeIn();
    },
    async toggle() {
      if (!enabled) {
        userMuted = false;
        await fadeIn();
      } else {
        userMuted = true;
        enabled = false;
        stopArp();
        if (ctx && master) {
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.35);
        }
      }
      return enabled;
    },
    setScene(id) {
      currentScene = id || 'opening';
      if (!ctx || !padOscs.length) return;
      const freqs = SCENE_CHORDS[currentScene] || SCENE_CHORDS.opening;
      padOscs.forEach((osc, i) => {
        osc.frequency.cancelScheduledValues(ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(freqs[i], ctx.currentTime + 1.2);
      });
    },
    mute() {
      enabled = false;
      stopArp();
      if (ctx && master) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
      }
    },
    destroy() {
      enabled = false;
      stopArp();
      try {
        padOscs.forEach((o) => o.stop());
        ctx?.close();
      } catch {}
      ctx = null;
      padOscs = [];
    },
  };
}
