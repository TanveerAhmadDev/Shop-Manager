"use client";

import { useCallback, useRef } from "react";
import { useSoundPreference } from "@/hooks/use-sound-preference";

export function useBarcodeSound() {
  const audioContextRef = useRef<AudioContext | null>(null);

  const { soundEnabled, soundPreferenceLoaded } = useSoundPreference();

  // Initialize audio when the scanner opens.
  const unlockAudio = useCallback(async () => {
    if (!soundPreferenceLoaded || !soundEnabled) return;

    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext();
      }

      if (audioContextRef.current.state === "suspended") {
        await audioContextRef.current.resume();
      }
    } catch (error) {
      console.error("Unable to initialize scanner sound:", error);
    }
  }, [soundEnabled, soundPreferenceLoaded]);

  // Generate scanner tone.
  const playTone = useCallback(
    (
      frequency: number,
      startTime: number,
      duration: number,
      volume = 0.3,
      endFrequency?: number,
    ) => {
      const context = audioContextRef.current;

      if (!context || context.state !== "running") return;

      const oscillator = context.createOscillator();
      const secondOscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(frequency, startTime);

      if (endFrequency) {
        oscillator.frequency.exponentialRampToValueAtTime(
          endFrequency,
          startTime + duration,
        );
      }

      secondOscillator.type = "sine";
      secondOscillator.frequency.setValueAtTime(frequency * 1.5, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      oscillator.connect(gain);
      secondOscillator.connect(gain);
      gain.connect(context.destination);

      oscillator.start(startTime);
      secondOscillator.start(startTime);

      oscillator.stop(startTime + duration);
      secondOscillator.stop(startTime + duration);
    },
    [],
  );

  // Success beep.
  const playSuccess = useCallback(() => {
    if (!soundPreferenceLoaded || !soundEnabled) return;

    const context = audioContextRef.current;

    if (!context || context.state !== "running") return;

    playTone(2700, context.currentTime, 0.12, 0.22);
  }, [playTone, soundEnabled, soundPreferenceLoaded]);

  // Error sound.
  const playError = useCallback(() => {
    if (!soundPreferenceLoaded || !soundEnabled) return;

    const context = audioContextRef.current;

    if (!context || context.state !== "running") return;

    const now = context.currentTime;

    playTone(250, now, 0.18, 0.35, 150);
    playTone(250, now + 0.25, 0.18, 0.35, 150);
  }, [playTone, soundEnabled, soundPreferenceLoaded]);

  return {
    unlockAudio,
    playSuccess,
    playError,
  };
}
