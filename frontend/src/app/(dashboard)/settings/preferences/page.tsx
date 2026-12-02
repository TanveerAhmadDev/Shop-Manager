"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Check, Monitor, Moon, Sun, Volume2, VolumeX, X } from "lucide-react";

import SettingsSidebar from "@/components/settings/settings-sidebar";
import { useSoundPreference } from "@/hooks/use-sound-preference";

type ThemeOption = "system" | "light" | "dark";

const appearanceOptions = [
  {
    value: "system",
    label: "System preference",
    description: "Follow your device settings.",
    icon: Monitor,
  },
  {
    value: "light",
    label: "Light",
    description: "Use the light theme.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Use the dark theme.",
    icon: Moon,
  },
] as const;

function ThemePreview({ mode }: { mode: ThemeOption }) {
  const dark = mode === "dark";

  return (
    <div
      className={`h-28 overflow-hidden rounded-lg border ${
        dark ? "border-zinc-700 bg-zinc-950" : "border-zinc-200 bg-white"
      }`}
    >
      <div className="flex h-full">
        <div
          className={`w-[25%] space-y-2 border-r p-2 ${
            dark ? "border-zinc-800 bg-zinc-900" : "border-zinc-200 bg-zinc-100"
          }`}
        >
          <div className="h-2 w-8 rounded bg-primary" />
          <div className="h-1.5 w-full rounded bg-muted-foreground/30" />
          <div className="h-1.5 w-4/5 rounded bg-muted-foreground/30" />
          <div className="h-1.5 w-full rounded bg-muted-foreground/30" />
        </div>

        <div className="flex-1 p-2">
          <div className="mb-3 flex items-center justify-between">
            <div
              className={`h-2 w-12 rounded ${
                dark ? "bg-zinc-600" : "bg-zinc-300"
              }`}
            />
            <div className="h-3 w-8 rounded bg-primary" />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div
              className={`h-12 rounded ${dark ? "bg-zinc-800" : "bg-zinc-100"}`}
            />
            <div
              className={`h-12 rounded ${dark ? "bg-zinc-800" : "bg-zinc-100"}`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AppearanceSettingsPage() {
  const { theme, setTheme } = useTheme();

  const { soundEnabled, setSoundEnabled, soundPreferenceLoaded } =
    useSoundPreference();

  const [mounted, setMounted] = useState(false);
  const [draftTheme, setDraftTheme] = useState<ThemeOption>("system");
  const [draftSound, setDraftSound] = useState(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Load the currently saved preferences into the form.
  useEffect(() => {
    if (!mounted || !soundPreferenceLoaded) return;

    setDraftTheme(theme === "light" || theme === "dark" ? theme : "system");

    setDraftSound(soundEnabled);
  }, [mounted, soundPreferenceLoaded, theme, soundEnabled]);

  const handleCancel = () => {
    setDraftTheme(theme === "light" || theme === "dark" ? theme : "system");

    setDraftSound(soundEnabled);
  };

  const handleSave = () => {
    setTheme(draftTheme);
    setSoundEnabled(draftSound);
  };

  const ready = mounted && soundPreferenceLoaded;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Appearance settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Change how Shop-Manage looks and behaves on your device.
        </p>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        <SettingsSidebar />

        <main className="min-w-0 flex-1 space-y-6">
          {/* Appearance section */}
          <section className="rounded-xl border bg-card">
            <div className="border-b p-5">
              <h2 className="font-semibold">Appearance</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Customize your interface theme.
              </p>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid gap-5 md:grid-cols-[180px_1fr]">
                <div>
                  <h3 className="text-sm font-medium">Interface theme</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Select your preferred theme.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  {appearanceOptions.map((option) => {
                    const selected = draftTheme === option.value;
                    const Icon = option.icon;

                    return (
                      <button
                        key={option.value}
                        type="button"
                        disabled={!ready}
                        onClick={() => setDraftTheme(option.value)}
                        aria-pressed={selected}
                        className="group min-w-0 text-left"
                      >
                        <div
                          className={`relative rounded-xl border-2 p-1 transition ${
                            selected
                              ? "border-primary"
                              : "border-border hover:border-primary/50"
                          }`}
                        >
                          <ThemePreview mode={option.value} />

                          {selected && (
                            <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                              <Check size={14} />
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex items-center gap-2">
                          <Icon size={15} />
                          <span className="text-sm font-medium">
                            {option.label}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-muted-foreground">
                          {option.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t" />

              {/* Sound setting */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-muted p-2">
                    {draftSound ? <Volume2 size={19} /> : <VolumeX size={19} />}
                  </div>

                  <div>
                    <h3 className="text-sm font-medium">Sound effects</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Enable or disable barcode scanner sounds.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={draftSound}
                  disabled={!ready}
                  onClick={() => setDraftSound((value) => !value)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    draftSound ? "bg-primary" : "bg-muted-foreground/30"
                  } disabled:opacity-50`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      draftSound ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="border-t" />

              {/* Action buttons */}
              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={!ready}
                  className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition hover:bg-muted disabled:opacity-50"
                >
                  <X size={16} />
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!ready}
                  className="rounded-lg bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
                >
                  Save changes
                </button>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
