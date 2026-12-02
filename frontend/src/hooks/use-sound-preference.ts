"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "shop-manage-sound-enabled";

export function useSoundPreference() {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mounted, setMounted] = useState(false);

  // Load the saved preference when the component mounts.
  useEffect(() => {
    const savedPreference = localStorage.getItem(STORAGE_KEY);

    if (savedPreference !== null) {
      setSoundEnabled(savedPreference === "true");
    }

    setMounted(true);
  }, []);

  // Update and save the preference.
  const updateSoundPreference = (enabled: boolean) => {
    setSoundEnabled(enabled);
    localStorage.setItem(STORAGE_KEY, String(enabled));
  };

  return {
    soundEnabled,
    setSoundEnabled: updateSoundPreference,
    soundPreferenceLoaded: mounted,
  };
}
