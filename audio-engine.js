/* =====================================================
   MELODYX — Offline Musical PCM-to-WAV Audio Synthesizer
   Generates real, pleasant, full-length WAV Blob URLs
   that feed directly into a native HTML5 <audio> element.
   Zero external URL dependencies & instant offline play.
   ===================================================== */

(function () {
  const SAMPLE_RATE = 22050;
  const cache = new Map();

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // Deterministic pseudo-random for silky hi-hats/vinyl texture
  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (1664525 * s + 1013904223) >>> 0;
      return (s / 4294967296) * 2 - 1;
    };
  }

  // Soft warm saturation to avoid harsh digital clipping
  function softClip(x) {
    return Math.tanh(x * 0.92);
  }

  function encodeWav(samples, sampleRate) {
    const numSamples = samples.length;
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      let s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  // Add a warm echo/delay send for atmospheric depth
  function applyDelay(buf, delaySec, feedback, wet) {
    const delaySamples = Math.floor(delaySec * SAMPLE_RATE);
    if (delaySamples <= 0 || delaySamples >= buf.length) return;
    const delayBuf = new Float32Array(delaySamples);
    let idx = 0;
    for (let i = 0; i < buf.length; i++) {
      const delayed = delayBuf[idx];
      delayBuf[idx] = buf[i] + delayed * feedback;
      buf[i] = buf[i] + delayed * wet;
      idx = (idx + 1) % delaySamples;
    }
  }

  // Simple one-pole lowpass for mellow lo-fi / ambient warmth
  function applyLowPass(buf, cutoffHz) {
    const rc = 1 / (2 * Math.PI * cutoffHz);
    const dt = 1 / SAMPLE_RATE;
    const alpha = dt / (rc + dt);
    let prev = 0;
    for (let i = 0; i < buf.length; i++) {
      prev = prev + alpha * (buf[i] - prev);
      buf[i] = prev;
    }
  }

  function addKick(out, startIdx, durSec, startHz, endHz, gain) {
    const len = Math.min(out.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 11.5);
      const freq = endHz + (startHz - endHz) * Math.exp(-t * 28);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;
      out[startIdx + i] += Math.sin(phase) * env * gain;
    }
  }

  function addSnare(out, startIdx, durSec, gain, rng) {
    const len = Math.min(out.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const noise = rng() * Math.exp(-t * 18);
      phase += (2 * Math.PI * 195) / SAMPLE_RATE;
      const body = Math.sin(phase) * Math.exp(-t * 24) * 0.45;
      out[startIdx + i] += (noise * 0.72 + body) * gain;
    }
  }

  function addHat(out, startIdx, durSec, gain, rng) {
    const len = Math.min(out.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
    let last = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const n = rng();
      const hp = n - last;
      last = n;
      out[startIdx + i] += hp * Math.exp(-t * 42) * gain;
    }
  }

  function addPadChord(out, startIdx, durSec, midiNotes, gain, warm = true) {
    const len = Math.min(out.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
    const freqs = midiNotes.map(midiToFreq);
    const attack = Math.min(durSec * 0.25, 0.45);
    const release = Math.min(durSec * 0.28, 0.55);
    const norm = gain / Math.max(1, freqs.length);

    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      let env = 1;
      if (t < attack) env = t / attack;
      else if (t > durSec - release) env = Math.max(0, (durSec - t) / release);

      let sum = 0;
      for (let f = 0; f < freqs.length; f++) {
        const w = 2 * Math.PI * freqs[f] * t;
        sum += Math.sin(w) * 0.65 + Math.sin(w * 2) * (warm ? 0.14 : 0.22);
        // subtle detune chorus
        sum += Math.sin(w * 1.003) * 0.28;
      }
      out[startIdx + i] += sum * env * norm;
    }
  }

  function addPluck(out, startIdx, durSec, midi, gain, style = 'keys') {
    if (startIdx < 0 || startIdx >= out.length) return;
    const len = Math.min(out.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
    const freq = midiToFreq(midi);
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.008);
      const decay = style === 'piano' ? 2.6 : style === 'synth' ? 4.8 : style === 'epiano' ? 3.1 : 6.2;
      const env = attack * Math.exp(-t * decay);
      const w = 2 * Math.PI * freq * t;
      let sig = 0;
      if (style === 'piano') {
        sig = Math.sin(w) * 0.72 + Math.sin(w * 2) * 0.22 * Math.exp(-t * 4) + Math.sin(w * 3) * 0.08 * Math.exp(-t * 7);
      } else if (style === 'epiano') {
        const mod = Math.sin(w * 2) * 1.15 * Math.exp(-t * 5);
        sig = Math.sin(w + mod) * 0.8 + Math.sin(w * 0.5) * 0.12;
      } else if (style === 'synth') {
        sig = (Math.sin(w) * 0.52 + Math.sin(w * 1.006) * 0.3 + Math.sin(w * 2) * 0.22) * (0.85 + 0.15 * Math.sin(2 * Math.PI * 5 * t));
      } else {
        sig = Math.sin(w) * 0.75 + Math.sin(w * 2.0) * 0.2 * Math.exp(-t * 9);
      }
      out[startIdx + i] += sig * env * gain;
    }
  }

  function addBass(out, startIdx, durSec, midi, gain, punchy = false) {
    const len = Math.min(out.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
    const freq = midiToFreq(midi);
    for (let i = 0; i < len; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.012);
      const env = attack * Math.exp(-t * (punchy ? 3.6 : 1.7));
      const w = 2 * Math.PI * freq * t;
      const sig = Math.sin(w) * 0.82 + Math.sin(w * 2) * (punchy ? 0.28 : 0.14);
      out[startIdx + i] += sig * env * gain;
    }
  }

  const PRESETS = {
    'neon-horizon': {
      bpm: 112,
      bars: 24,
      lowpass: 6500,
      delay: [0.268, 0.38, 0.22],
      chords: [
        [57, 60, 64, 67], // Am7
        [53, 57, 60, 64], // Fmaj7
        [55, 59, 62, 67], // G6
        [52, 55, 59, 62], // Em7
      ],
      bass: [33, 29, 31, 28],
      arp: [0, 1, 2, 3, 2, 1, 3, 2],
      lead: [
        [0, 76], [1.5, 74], [2, 72], [3, 69],
        [4, 72], [5.5, 74], [6, 76],
        [8, 79], [9.5, 76], [10, 74], [11, 71],
        [12, 74], [13.5, 72], [14, 71],
      ],
      style: 'synth',
      groove: 'synthwave',
    },
    'midnight-coffee': {
      bpm: 82,
      bars: 16,
      lowpass: 3100,
      delay: [0.365, 0.32, 0.18],
      chords: [
        [58, 62, 65, 69], // Bbmaj7
        [55, 58, 62, 65], // Gm7
        [53, 57, 60, 64], // Fmaj7
        [51, 55, 58, 62], // Ebmaj7
      ],
      bass: [34, 31, 29, 27],
      arp: [0, 2, 1, 3],
      lead: [
        [0.5, 74], [2.5, 72], [3.5, 69],
        [4.5, 70], [6.5, 67],
        [8.5, 72], [10.0, 69], [11.5, 65],
        [12.5, 67], [14.0, 65],
      ],
      style: 'epiano',
      groove: 'lofi',
    },
    'solar-drift': {
      bpm: 96,
      bars: 20,
      lowpass: 5400,
      delay: [0.312, 0.42, 0.25],
      chords: [
        [60, 64, 67, 71], // Cmaj7
        [57, 60, 64, 69], // Am9
        [53, 57, 60, 64], // Fmaj7
        [55, 59, 62, 67], // G
      ],
      bass: [36, 33, 29, 31],
      arp: [0, 1, 3, 2, 1, 3, 2, 0],
      lead: [
        [0, 79], [2, 76], [3, 74],
        [4, 76], [6, 72],
        [8, 74], [9.5, 76], [10.5, 79],
        [12, 74], [14, 71],
      ],
      style: 'keys',
      groove: 'indie',
    },
    'velvet-rain': {
      bpm: 72,
      bars: 16,
      lowpass: 4200,
      delay: [0.416, 0.46, 0.28],
      chords: [
        [54, 57, 61, 64], // F#m7
        [50, 54, 57, 61], // Dmaj7
        [52, 56, 59, 64], // E
        [49, 52, 56, 59], // C#m7
      ],
      bass: [30, 26, 28, 25],
      arp: [0, 1, 2, 3],
      lead: [
        [0, 73], [1.5, 76], [3, 73],
        [4, 71], [6, 69],
        [8, 71], [9.5, 73], [11, 68],
        [12, 69], [14, 64],
      ],
      style: 'piano',
      groove: 'ambient',
    },
    'obsidian-pulse': {
      bpm: 122,
      bars: 24,
      lowpass: 6800,
      delay: [0.246, 0.36, 0.21],
      chords: [
        [52, 55, 59, 62], // Em7
        [48, 52, 55, 59], // Cmaj7
        [50, 54, 57, 62], // D6
        [47, 50, 54, 57], // Bm7
      ],
      bass: [28, 24, 26, 23],
      arp: [0, 2, 1, 3, 2, 3, 1, 0],
      lead: [
        [1, 71], [2.5, 74], [3.5, 71],
        [5, 67], [6.5, 71],
        [9, 74], [10.5, 76], [11.5, 74],
        [13, 71], [14.5, 66],
      ],
      style: 'synth',
      groove: 'house',
    },
    'amber-boulevard': {
      bpm: 88,
      bars: 16,
      lowpass: 3800,
      delay: [0.34, 0.28, 0.16],
      chords: [
        [50, 53, 57, 60, 64], // Dm9
        [55, 59, 62, 65, 69], // G13
        [48, 52, 55, 59, 62], // Cmaj9
        [57, 60, 64, 67],     // Am7
      ],
      bass: [26, 31, 24, 33],
      arp: [0, 2, 3, 1],
      lead: [
        [0, 69], [1.66, 72], [2.5, 74], [3.5, 72],
        [4, 71], [5.66, 69], [7, 67],
        [8, 67], [9.66, 71], [11, 72],
        [12, 69], [14, 64],
      ],
      style: 'epiano',
      groove: 'jazz',
    },
  };

  function synthesizeTrack(trackId) {
    if (cache.has(trackId)) {
      return cache.get(trackId);
    }

    const p = PRESETS[trackId] || PRESETS['neon-horizon'];
    const beatSec = 60 / p.bpm;
    const barSec = beatSec * 4;
    const totalSec = p.bars * barSec;
    const numSamples = Math.floor(totalSec * SAMPLE_RATE);
    const out = new Float32Array(numSamples);
    const rng = createRng(
      trackId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 1337)
    );

    // Build musical arrangement
    for (let bar = 0; bar < p.bars; bar++) {
      const chordIdx = bar % p.chords.length;
      const chord = p.chords[chordIdx];
      const barStartSec = bar * barSec;
      const barStart = Math.floor(barStartSec * SAMPLE_RATE);

      const isIntro = bar < 2;
      const isOutro = bar >= p.bars - 2;
      const energy = isIntro ? 0.65 : isOutro ? 0.55 : bar >= 8 && bar < 16 ? 1.05 : 0.9;

      // Lush Pad Layer
      addPadChord(out, barStart, barSec * 1.02, chord, (p.groove === 'ambient' ? 0.34 : 0.22) * energy, true);

      // Bassline
      const bassNote = p.bass[chordIdx];
      if (p.groove === 'house' || p.groove === 'synthwave') {
        for (let step = 0; step < 8; step++) {
          const sIdx = barStart + Math.floor(step * 0.5 * beatSec * SAMPLE_RATE);
          const octaveBoost = step % 2 === 1 && p.groove === 'synthwave' ? 12 : 0;
          addBass(out, sIdx, beatSec * 0.46, bassNote + octaveBoost, 0.3 * energy, true);
        }
      } else if (p.groove === 'jazz') {
        // Walking bass feel
        const walk = [0, 3, 5, 7];
        for (let b = 0; b < 4; b++) {
          const sIdx = barStart + Math.floor(b * beatSec * SAMPLE_RATE);
          addBass(out, sIdx, beatSec * 0.9, bassNote + (b === 3 ? 2 : walk[b]), 0.28 * energy, false);
        }
      } else {
        addBass(out, barStart, barSec * 0.95, bassNote, 0.28 * energy, false);
      }

      // Arpeggio / Harmony Plucks
      const arpSteps = p.arp.length;
      const stepDur = barSec / arpSteps;
      for (let i = 0; i < arpSteps; i++) {
        const note = chord[p.arp[i] % chord.length] + (p.groove === 'synthwave' ? 12 : 0);
        const sIdx = barStart + Math.floor(i * stepDur * SAMPLE_RATE);
        addPluck(out, sIdx, stepDur * 1.35, note, (p.groove === 'ambient' ? 0.19 : 0.13) * energy, p.style);
      }

      // Percussion Grooves
      if (!isIntro && !isOutro && p.groove !== 'ambient') {
        if (p.groove === 'house') {
          for (let b = 0; b < 4; b++) {
            const bi = barStart + Math.floor(b * beatSec * SAMPLE_RATE);
            addKick(out, bi, 0.28, 128, 42, 0.52);
            addHat(out, barStart + Math.floor((b + 0.5) * beatSec * SAMPLE_RATE), 0.12, 0.12, rng);
            if (b === 1 || b === 3) addSnare(out, bi, 0.14, 0.16, rng);
          }
        } else if (p.groove === 'synthwave') {
          for (let b = 0; b < 4; b++) {
            const bi = barStart + Math.floor(b * beatSec * SAMPLE_RATE);
            if (b === 0 || b === 2) addKick(out, bi, 0.3, 122, 40, 0.48);
            if (b === 1 || b === 3) addSnare(out, bi, 0.2, 0.22, rng);
            addHat(out, bi, 0.08, 0.08, rng);
            addHat(out, barStart + Math.floor((b + 0.5) * beatSec * SAMPLE_RATE), 0.08, 0.1, rng);
          }
        } else if (p.groove === 'lofi') {
          const swing = 0.04 * beatSec;
          addKick(out, barStart, 0.32, 108, 40, 0.42);
          addKick(out, barStart + Math.floor((2.5 * beatSec + swing) * SAMPLE_RATE), 0.26, 100, 42, 0.34);
          addSnare(out, barStart + Math.floor(beatSec * SAMPLE_RATE), 0.16, 0.18, rng);
          addSnare(out, barStart + Math.floor(3 * beatSec * SAMPLE_RATE), 0.16, 0.18, rng);
          for (let h = 0; h < 8; h++) {
            const sw = h % 2 === 1 ? swing : 0;
            addHat(out, barStart + Math.floor((h * 0.5 * beatSec + sw) * SAMPLE_RATE), 0.07, h % 2 === 0 ? 0.065 : 0.04, rng);
          }
        } else if (p.groove === 'indie') {
          for (let b = 0; b < 4; b++) {
            const bi = barStart + Math.floor(b * beatSec * SAMPLE_RATE);
            if (b === 0 || b === 2) addKick(out, bi, 0.26, 114, 42, 0.4);
            if (b === 1 || b === 3) addSnare(out, bi, 0.15, 0.15, rng);
            addHat(out, barStart + Math.floor((b + 0.5) * beatSec * SAMPLE_RATE), 0.09, 0.07, rng);
          }
        } else if (p.groove === 'jazz') {
          // Brushed ride swing pattern
          for (let b = 0; b < 4; b++) {
            const bi = barStart + Math.floor(b * beatSec * SAMPLE_RATE);
            addHat(out, bi, 0.11, 0.07, rng);
            if (b === 1 || b === 3) {
              addHat(out, barStart + Math.floor((b + 0.66) * beatSec * SAMPLE_RATE), 0.08, 0.055, rng);
            }
          }
          addKick(out, barStart, 0.22, 96, 44, 0.24);
        }
      }

      // Expressive Top Melody (enters after bar 2, repeats every 4 bars)
      if (bar >= 2 && bar < p.bars - 2) {
        const phraseBar = (bar - 2) % 4;
        p.lead.forEach(([beatOffset, note]) => {
          const targetBar = Math.floor(beatOffset / 4);
          if (targetBar === phraseBar) {
            const localBeat = beatOffset % 4;
            const sIdx = barStart + Math.floor(localBeat * beatSec * SAMPLE_RATE);
            const octaveShift = bar >= 10 && bar < 14 ? 0 : 0;
            addPluck(out, sIdx, beatSec * 1.65, note + octaveShift, 0.22, p.style);
          }
        });
      }
    }

    // Gentle vinyl crackle for lo-fi track
    if (trackId === 'midnight-coffee') {
      for (let i = 0; i < out.length; i++) {
        if (Math.random() < 0.00055) {
          out[i] += rng() * 0.07;
        }
      }
    }

    // Warm Delay & Low-pass Filtering
    applyDelay(out, p.delay[0], p.delay[1], p.delay[2]);
    applyLowPass(out, p.lowpass);

    // Master Fade In / Fade Out & Soft Limiter
    const fadeIn = Math.floor(0.25 * SAMPLE_RATE);
    const fadeOut = Math.floor(2.2 * SAMPLE_RATE);
    for (let i = 0; i < out.length; i++) {
      let g = 1;
      if (i < fadeIn) g = i / fadeIn;
      else if (i > out.length - fadeOut) g = (out.length - i) / fadeOut;
      out[i] = softClip(out[i] * g * 0.92);
    }

    const blob = encodeWav(out, SAMPLE_RATE);
    const result = {
      url: URL.createObjectURL(blob),
      duration: totalSec,
    };
    cache.set(trackId, result);
    return result;
  }

  function getEstimatedDuration(trackId) {
    const p = PRESETS[trackId];
    if (!p) return 48;
    return (p.bars * 4 * 60) / p.bpm;
  }

  window.MelodyxSynth = {
    synthesizeTrack,
    getEstimatedDuration,
  };
})();
