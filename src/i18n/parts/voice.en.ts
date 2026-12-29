import type { voiceDe } from './voice.de';

// Oberflächentexte Stimme und Spracheingabe (Phase 3), Englisch.

export const voiceEn: Record<keyof typeof voiceDe, string> = {
  voiceTitle: 'Voice',
  voicePreview: 'Preview',
  voiceRate: 'Speed',
  voiceAfter: 'Read words aloud automatically after every answer',
  voiceAutoplay: 'Read replies aloud in role-play',
  voiceClaude: 'Claude voice first',
  voiceClaudeDenied: 'Turned off in the page menu.',
  voiceNone: 'No English voice found',
  voiceNeuralReady: 'New voice ready',
  voiceNeuralCache: 'loaded from storage in {s} s',
  voiceNeuralDown: 'downloaded in {s} s',
  voiceNeuralLoading: 'Loading the new voice…',
  voiceNeuralFailed: "The new voice doesn't run on this device. The device voice speaks instead.",
  voiceNeuralWorker: 'runs in the background',
  voiceNeuralMain: 'runs in the app',
  voiceNeuralDevice: 'computes on: {d}',
  voiceNeuralGpu: 'graphics chip',
  voiceNeuralCpu: 'processor',
  voiceClips: 'Stored: {n} sentences, {mb} MB',
  voiceClipsHits: 'played instantly today: {pct}% of {total}',
  voiceClipsOff: 'No audio store in this browser (private window or no space) – sentences are generated each time.',
  voiceNeuralHeart: 'Heart · female, US',
  voiceNeuralMichael: 'Michael · male, US',
  micStart: 'Speak',
  micListening: 'Listening…',
  micNoSpeech: "Didn't catch that – try again?",
};
