/**
 * Procedural Web Audio synthesizer for "God Seed".
 * Generates crisp retro-organic SFX with zero external audio files.
 */
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicRunning = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopMusic();
    } else if (this.musicWanted) {
      this.startMusic();
    }
    return this.muted;
  }

  startMusic() {
    this.musicWanted = true;
    if (this.muted || this.musicRunning) return;
    this.musicRunning = true;
    // Soft C-major / A-minor fantasy pentatonic arpeggio loop
    const melody = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0];
    const bass = [130.81, 130.81, 110.0, 110.0, 87.31, 87.31, 98.0, 98.0];
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.musicRunning) return;
      const idx = this.musicStep % melody.length;
      this.tone({ freq: melody[idx], type: 'sine', duration: 0.42, gain: 0.025 });
      if (idx % 2 === 0) {
        this.tone({ freq: bass[idx], type: 'triangle', duration: 0.72, gain: 0.02 });
      }
      this.musicStep += 1;
    }, 520);
  }

  stopMusic() {
    this.musicRunning = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  tone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    duration = 0.12,
    gain = 0.12,
    delay = 0,
  }) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCollect() {
    this.tone({ freq: 380, endFreq: 680, type: 'sine', duration: 0.12, gain: 0.12 });
    this.tone({ freq: 560, endFreq: 860, type: 'triangle', duration: 0.1, gain: 0.08, delay: 0.06 });
  }

  playPour() {
    this.tone({ freq: 620, endFreq: 310, type: 'sine', duration: 0.14, gain: 0.11 });
    this.tone({ freq: 480, endFreq: 240, type: 'triangle', duration: 0.14, gain: 0.09, delay: 0.07 });
  }

  playAttack(weaponId) {
    if (weaponId === 'gun') {
      this.tone({ freq: 760, endFreq: 160, type: 'square', duration: 0.14, gain: 0.1 });
    } else if (weaponId === 'katana') {
      this.tone({ freq: 520, endFreq: 220, type: 'sawtooth', duration: 0.11, gain: 0.08 });
    } else if (weaponId === 'spear') {
      this.tone({ freq: 680, endFreq: 310, type: 'triangle', duration: 0.12, gain: 0.11 });
    } else if (weaponId === 'staff') {
      this.tone({ freq: 300, endFreq: 110, type: 'sawtooth', duration: 0.2, gain: 0.11 });
      this.tone({ freq: 620, endFreq: 240, type: 'sine', duration: 0.18, gain: 0.08, delay: 0.03 });
    } else {
      this.tone({ freq: 210, endFreq: 95, type: 'triangle', duration: 0.09, gain: 0.12 });
    }
  }

  playHit() {
    this.tone({ freq: 180, endFreq: 80, type: 'square', duration: 0.07, gain: 0.07 });
  }

  playPlayerHurt() {
    this.tone({ freq: 150, endFreq: 65, type: 'sawtooth', duration: 0.16, gain: 0.13 });
  }

  playCoin() {
    this.tone({ freq: 880, type: 'sine', duration: 0.08, gain: 0.09 });
    this.tone({ freq: 1175, type: 'sine', duration: 0.13, gain: 0.09, delay: 0.06 });
  }

  playAura() {
    this.tone({ freq: 440, type: 'triangle', duration: 0.14, gain: 0.11 });
    this.tone({ freq: 660, type: 'triangle', duration: 0.16, gain: 0.11, delay: 0.08 });
    this.tone({ freq: 880, type: 'sine', duration: 0.22, gain: 0.11, delay: 0.16 });
  }

  playHeal() {
    this.tone({ freq: 523, type: 'sine', duration: 0.1, gain: 0.09 });
    this.tone({ freq: 659, type: 'sine', duration: 0.14, gain: 0.09, delay: 0.07 });
  }

  playShopBuy() {
    this.tone({ freq: 587, type: 'triangle', duration: 0.09, gain: 0.1 });
    this.tone({ freq: 880, type: 'triangle', duration: 0.14, gain: 0.1, delay: 0.06 });
  }

  playBossSpawn() {
    this.tone({ freq: 110, endFreq: 75, type: 'sawtooth', duration: 0.45, gain: 0.14 });
    this.tone({ freq: 165, endFreq: 110, type: 'triangle', duration: 0.45, gain: 0.1, delay: 0.08 });
  }

  playEvolve() {
    const notes = [392, 494, 587, 784];
    notes.forEach((f, idx) => {
      this.tone({ freq: f, type: 'triangle', duration: 0.2, gain: 0.1, delay: idx * 0.08 });
    });
  }

  playVictory() {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((f, idx) => {
      this.tone({ freq: f, type: 'sine', duration: 0.28, gain: 0.11, delay: idx * 0.09 });
    });
  }

  playGameOver() {
    const notes = [330, 294, 247, 196];
    notes.forEach((f, idx) => {
      this.tone({ freq: f, type: 'sawtooth', duration: 0.24, gain: 0.09, delay: idx * 0.12 });
    });
  }

  playStart() {
    this.tone({ freq: 392, type: 'triangle', duration: 0.12, gain: 0.1 });
    this.tone({ freq: 523, type: 'sine', duration: 0.18, gain: 0.1, delay: 0.07 });
  }

  playDefeat() {
    this.tone({ freq: 240, endFreq: 110, type: 'sine', duration: 0.11, gain: 0.08 });
  }

  playTreeHurt() {
    this.tone({ freq: 130, endFreq: 72, type: 'triangle', duration: 0.11, gain: 0.09 });
  }

  playShopToggle() {
    this.tone({ freq: 440, endFreq: 560, type: 'sine', duration: 0.08, gain: 0.07 });
  }

  playPause() {
    this.tone({ freq: 360, endFreq: 280, type: 'triangle', duration: 0.09, gain: 0.07 });
  }

  playSuperPower() {
    this.tone({ freq: 260, endFreq: 780, type: 'triangle', duration: 0.28, gain: 0.14 });
    this.tone({ freq: 520, endFreq: 1040, type: 'sine', duration: 0.34, gain: 0.1, delay: 0.06 });
  }

  playBuffHeart() {
    this.tone({ freq: 440, type: 'sine', duration: 0.11, gain: 0.1 });
    this.tone({ freq: 554, type: 'sine', duration: 0.12, gain: 0.1, delay: 0.06 });
    this.tone({ freq: 659, type: 'triangle', duration: 0.18, gain: 0.11, delay: 0.12 });
  }

  playBuffRage() {
    this.tone({ freq: 180, endFreq: 420, type: 'sawtooth', duration: 0.18, gain: 0.1 });
    this.tone({ freq: 330, endFreq: 660, type: 'triangle', duration: 0.22, gain: 0.11, delay: 0.07 });
  }

  playBuffSwift() {
    this.tone({ freq: 520, endFreq: 1040, type: 'sine', duration: 0.16, gain: 0.09 });
    this.tone({ freq: 784, endFreq: 1245, type: 'triangle', duration: 0.18, gain: 0.09, delay: 0.06 });
  }

  playBuffExpire() {
    this.tone({ freq: 440, endFreq: 260, type: 'sine', duration: 0.15, gain: 0.07 });
  }

  playUiHover() {
    this.tone({ freq: 620, type: 'sine', duration: 0.035, gain: 0.035 });
  }

  playFireExplosion() {
    this.tone({ freq: 220, endFreq: 55, type: 'sawtooth', duration: 0.24, gain: 0.12 });
    this.tone({ freq: 440, endFreq: 140, type: 'triangle', duration: 0.18, gain: 0.09, delay: 0.03 });
  }

  playBurnTick() {
    this.tone({ freq: 580, endFreq: 320, type: 'sine', duration: 0.06, gain: 0.04 });
  }

  playBuild() {
    this.tone({ freq: 180, endFreq: 260, type: 'triangle', duration: 0.09, gain: 0.11 });
    this.tone({ freq: 340, type: 'sine', duration: 0.08, gain: 0.08, delay: 0.04 });
  }

  playTrapBreak() {
    this.tone({ freq: 160, endFreq: 70, type: 'sawtooth', duration: 0.18, gain: 0.1 });
  }

  playPulse() {
    this.tone({ freq: 240, endFreq: 680, type: 'sine', duration: 0.35, gain: 0.13 });
    this.tone({ freq: 480, endFreq: 960, type: 'triangle', duration: 0.42, gain: 0.09, delay: 0.05 });
  }
}
