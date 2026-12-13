const TRACKS = [
  { name: "KICK", color: "var(--kick)", key: "a", icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/>' },
  { name: "SNARE", color: "var(--snare)", key: "s", icon: '<path d="M4 17c2-7 4-10 8-10s6 3 8 10"/><path d="M5 18h14M8 14l-2-2m10 2 2-2"/>' },
  { name: "CLOSED HAT", color: "var(--closed)", key: "d", icon: '<path d="M4 9h16M5 12h14M7 15h10M8 6h8"/>' },
  { name: "OPEN HAT", color: "var(--open)", key: "f", icon: '<path d="m5 17 14-9M4 10l15 7M7 6l10 12"/>' },
];
const STORAGE_KEY = "pulse-drum-machine-v1";
const DEFAULT_PATTERNS = [
  [
    [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1],
  ],
  [
    [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0],
    [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
  ],
  [
    [1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0],
    [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  ],
  [
    [1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0],
    [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0],
    [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
  ],
];

const clonePatterns = () => DEFAULT_PATTERNS.map(pattern => pattern.map(row => [...row]));
const state = {
  patterns: clonePatterns(),
  activePattern: 0,
  tempo: 120,
  volume: 0.72,
  muted: TRACKS.map(() => false),
  solo: TRACKS.map(() => false),
};
const sequencer = document.querySelector("#sequencer");
const numberGrid = document.querySelector("#step-numbers");
const playButton = document.querySelector("#play-button");
const transportLabel = document.querySelector("#transport-label");
const tempoRange = document.querySelector("#tempo-range");
const tempoValue = document.querySelector("#tempo-value");
const volumeRange = document.querySelector("#volume-range");
const audio = { context: null, master: null, noise: null, timer: null, nextTime: 0, step: 0, playing: false };

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return;
    if (Array.isArray(saved.patterns) && saved.patterns.length === 4 &&
      saved.patterns.every(pattern => Array.isArray(pattern) && pattern.length === TRACKS.length &&
        pattern.every(row => Array.isArray(row) && row.length === 16 &&
          row.every(step => step === 0 || step === 1)))) {
      state.patterns = saved.patterns;
    }
    if (Number.isInteger(saved.tempo) && saved.tempo >= 60 && saved.tempo <= 180) state.tempo = saved.tempo;
    if (Number.isFinite(saved.volume) && saved.volume >= 0 && saved.volume <= 1) state.volume = saved.volume;
  } catch (error) {
    console.warn("Could not load the saved drum pattern.", error);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      patterns: state.patterns,
      tempo: state.tempo,
      volume: state.volume,
    }));
  } catch (error) {
    console.warn("Could not save the drum pattern.", error);
  }
}

function renderStepNumbers() {
  numberGrid.innerHTML = Array.from({ length: 16 }, (_, index) =>
    `<span class="step-number${index % 4 === 0 ? " is-beat" : ""}">${index % 4 === 0 ? index / 4 + 1 : "·"}</span>`
  ).join("");
}

function renderSequencer() {
  const pattern = state.patterns[state.activePattern];
  sequencer.innerHTML = TRACKS.map((track, trackIndex) => `
    <div class="step-row${state.muted[trackIndex] ? " is-muted" : ""}${state.solo[trackIndex] ? " is-solo" : ""}" data-track="${trackIndex}">
      <div class="track-label" style="--track-color:${track.color}">
        <span class="track-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${track.icon}</svg></span>
        <span class="track-name">${track.name}</span>
        <button class="track-control${state.muted[trackIndex] ? " is-active" : ""}" data-action="mute" data-track="${trackIndex}" aria-label="${state.muted[trackIndex] ? "Unmute" : "Mute"} ${track.name}" aria-pressed="${state.muted[trackIndex]}">M</button>
      </div>
      <div class="step-grid">${pattern[trackIndex].map((on, stepIndex) => `
          <button class="step${on ? " is-on" : ""}${state.muted[trackIndex] ? " is-muted" : ""}"
            style="--track-color:${track.color}" data-track="${trackIndex}" data-step="${stepIndex}"
            aria-label="${track.name}, step ${stepIndex + 1}, ${on ? "on" : "off"}" aria-pressed="${Boolean(on)}"></button>
        `).join("")}
      </div>
      <span></span>
    </div>
  `).join("");
  if (audio.playing) markPlayhead(audio.step);
}

function markPlayhead(step) {
  sequencer.querySelectorAll(".step.is-playhead").forEach(button => button.classList.remove("is-playhead"));
  sequencer.querySelectorAll(`.step[data-step="${step}"]`).forEach(button => button.classList.add("is-playhead"));
}

function toggleStep(trackIndex, stepIndex) {
  const cell = state.patterns[state.activePattern][trackIndex];
  cell[stepIndex] = cell[stepIndex] ? 0 : 1;
  const button = sequencer.querySelector(`.step[data-track="${trackIndex}"][data-step="${stepIndex}"]`);
  button.classList.toggle("is-on", Boolean(cell[stepIndex]));
  button.setAttribute("aria-pressed", String(Boolean(cell[stepIndex])));
  button.setAttribute("aria-label", `${TRACKS[trackIndex].name}, step ${stepIndex + 1}, ${cell[stepIndex] ? "on" : "off"}`);
  saveState();
}

function createAudio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) throw new Error("Web Audio is not supported by this browser.");
  audio.context = new AudioContext();
  audio.master = audio.context.createGain();
  audio.master.gain.value = state.volume;
  audio.master.connect(audio.context.destination);
}

function noiseBuffer() {
  if (audio.noise) return audio.noise;
  const length = audio.context.sampleRate;
  const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  audio.noise = buffer;
  return audio.noise;
}

function playKick(time) {
  const oscillator = audio.context.createOscillator();
  const gain = audio.context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(145, time);
  oscillator.frequency.exponentialRampToValueAtTime(42, time + 0.12);
  gain.gain.setValueAtTime(0.9, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.38);
  oscillator.connect(gain).connect(audio.master);
  oscillator.start(time);
  oscillator.stop(time + 0.4);
}

function playNoise(time, duration, frequency, volume, type = "highpass") {
  const source = audio.context.createBufferSource();
  const filter = audio.context.createBiquadFilter();
  const gain = audio.context.createGain();
  source.buffer = noiseBuffer();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, time);
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
  source.connect(filter).connect(gain).connect(audio.master);
  source.start(time);
  source.stop(time + duration);
}

function playSnare(time) {
  const oscillator = audio.context.createOscillator();
  const toneGain = audio.context.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(185, time);
  toneGain.gain.setValueAtTime(0.38, time);
  toneGain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
  oscillator.connect(toneGain).connect(audio.master);
  oscillator.start(time);
  oscillator.stop(time + 0.13);
  playNoise(time, 0.2, 1500, 0.42);
}

function playTrack(trackIndex, time) {
  if (trackIndex === 0) playKick(time);
  if (trackIndex === 1) playSnare(time);
  if (trackIndex === 2) playNoise(time, 0.045, 7500, 0.24);
  if (trackIndex === 3) playNoise(time, 0.23, 6500, 0.22);
}

function scheduleStep(step, time) {
  const pattern = state.patterns[state.activePattern];
  const hasSolo = state.solo.some(Boolean);
  pattern.forEach((row, trackIndex) => {
    if (row[step] && !state.muted[trackIndex] && (!hasSolo || state.solo[trackIndex])) {
      playTrack(trackIndex, time);
    }
  });
  const delay = Math.max(0, (time - audio.context.currentTime) * 1000);
  window.setTimeout(() => {
    if (audio.playing) {
      audio.step = step;
      markPlayhead(step);
    }
  }, delay);
}

function scheduler() {
  while (audio.nextTime < audio.context.currentTime + 0.1) {
    scheduleStep(audio.step, audio.nextTime);
    audio.nextTime += 60 / state.tempo / 4;
    audio.step = (audio.step + 1) % 16;
  }
}

async function startPlayback() {
  if (!audio.context) createAudio();
  if (audio.context.state === "suspended") await audio.context.resume();
  audio.playing = true;
  audio.step = 0;
  audio.nextTime = audio.context.currentTime + 0.05;
  scheduler();
  audio.timer = window.setInterval(scheduler, 25);
  playButton.classList.add("is-playing");
  playButton.setAttribute("aria-label", "Stop");
  transportLabel.textContent = "STOP";
}

function stopPlayback() {
  audio.playing = false;
  window.clearInterval(audio.timer);
  audio.timer = null;
  playButton.classList.remove("is-playing");
  playButton.setAttribute("aria-label", "Play");
  transportLabel.textContent = "PLAY";
  sequencer.querySelectorAll(".step.is-playhead").forEach(button => button.classList.remove("is-playhead"));
}

playButton.addEventListener("click", async () => {
  try {
    if (audio.playing) stopPlayback();
    else await startPlayback();
  } catch (error) {
    console.error("Could not start audio playback.", error);
    transportLabel.textContent = "ERROR";
  }
});

sequencer.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const trackIndex = Number(button.dataset.track);
  if (button.dataset.action === "mute") {
    state.muted[trackIndex] = !state.muted[trackIndex];
    renderSequencer();
  } else {
    toggleStep(trackIndex, Number(button.dataset.step));
  }
});

document.querySelector(".pattern-tabs").addEventListener("click", event => {
  const tab = event.target.closest("[data-pattern]");
  if (!tab) return;
  state.activePattern = Number(tab.dataset.pattern);
  document.querySelectorAll(".pattern-tab").forEach(button => {
    const selected = button === tab;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  renderSequencer();
});

document.querySelector("#clear-button").addEventListener("click", () => {
  state.patterns[state.activePattern] = TRACKS.map(() => Array(16).fill(0));
  renderSequencer();
  saveState();
});

document.querySelector("#random-button").addEventListener("click", () => {
  state.patterns[state.activePattern] = [
    Array.from({ length: 16 }, (_, step) => step % 4 === 0 ? Number(Math.random() < 0.86) : Number(Math.random() < 0.13)),
    Array.from({ length: 16 }, (_, step) => Number(step % 8 === 2 || step % 8 === 6 ? Math.random() < 0.82 : Math.random() < 0.07)),
    Array.from({ length: 16 }, () => Number(Math.random() < 0.57)),
    Array.from({ length: 16 }, () => Number(Math.random() < 0.13)),
  ];
  renderSequencer();
  saveState();
});

tempoRange.addEventListener("input", () => {
  state.tempo = Number(tempoRange.value);
  tempoValue.textContent = state.tempo;
  saveState();
});

volumeRange.addEventListener("input", () => {
  state.volume = Number(volumeRange.value) / 100;
  if (audio.master) audio.master.gain.setTargetAtTime(state.volume, audio.context.currentTime, 0.015);
  saveState();
});

document.addEventListener("keydown", event => {
  if (event.code !== "Space" || event.repeat || event.target.matches("input, button, a")) return;
  event.preventDefault();
  playButton.click();
});

loadState();
tempoRange.value = state.tempo;
tempoValue.textContent = state.tempo;
volumeRange.value = Math.round(state.volume * 100);
renderStepNumbers();
renderSequencer();
