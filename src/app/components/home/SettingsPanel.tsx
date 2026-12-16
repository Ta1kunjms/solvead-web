"use client";

// Home-map settings menu (brightness, language, dark mode, LRN, help/about, sign out).
// Moved out of src/app/page.tsx; markup unchanged. State stays in page.tsx and is passed in.
import type { Dispatch, SetStateAction } from "react";
import Image from "next/image";
import type { getCopy } from "@/lib/i18n";
import type { UserPreferences } from "@/lib/preferences";
import type { PlayerProfile } from "./types";

type Copy = ReturnType<typeof getCopy>;

type SettingsPanelProps = {
  copy: Copy;
  handleSaveLrn: () => void | Promise<void>;
  handleSignOut: () => void | Promise<void>;
  isGoogleUser: boolean;
  isSavingLrn: boolean;
  lrnInput: string;
  playClickSound: () => void;
  preferences: UserPreferences;
  profile: PlayerProfile | null;
  savePreferences: (next: UserPreferences) => void | Promise<void>;
  savePreferencesDebounced: (next: UserPreferences) => void;
  setLrnInput: Dispatch<SetStateAction<string>>;
  setShowAboutGame: Dispatch<SetStateAction<boolean>>;
  setShowHelp: Dispatch<SetStateAction<boolean>>;
  setShowResearchersModal: Dispatch<SetStateAction<boolean>>;
  setShowSettings: Dispatch<SetStateAction<boolean>>;
};

export function SettingsPanel({ copy, handleSaveLrn, handleSignOut, isGoogleUser, isSavingLrn, lrnInput, playClickSound, preferences, profile, savePreferences, savePreferencesDebounced, setLrnInput, setShowAboutGame, setShowHelp, setShowResearchersModal, setShowSettings }: SettingsPanelProps) {
  return (
    <div className="panel-card absolute top-20 right-[max(1rem,env(safe-area-inset-right))] z-40 max-h-[calc((100dvh-5.5rem)/0.75)] w-[min(94vw,480px)] origin-top-right scale-[0.75] overflow-x-hidden overflow-y-auto overscroll-contain phone:top-[3.75rem] phone:right-[max(0.5rem,env(safe-area-inset-right))] phone:max-h-[calc((100dvh-4.25rem)/0.75)] border-2 border-[#9e7640]/60 bg-[#e6b17a] p-0 shadow-[0_20px_36px_rgba(77,44,18,0.3)]">
      <div className="bg-gradient-to-b from-[#f2c68a] via-[#e6b17a] to-[#dca86c] px-5 py-4">
        <div className="flex items-center justify-between">
          <h3 className="ribbon-title text-2xl text-[#5a3818]">{copy.settings}</h3>
        </div>
        <div className="mt-3 h-px bg-[#c79459]/60" />

        <div className="mt-4 space-y-3">
          <button
            type="button"
            className="group relative flex w-full items-center justify-between rounded-2xl border-2 border-[#8f5f2a]/70 bg-gradient-to-r from-[#f9e3b8] via-[#f3c97d] to-[#e2a85b] px-4 py-3 text-left shadow-[0_10px_18px_rgba(77,44,18,0.28)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_24px_rgba(77,44,18,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f7d99c]"
            onClick={() => {
              playClickSound();
              setShowSettings(false);
              setShowResearchersModal(true);
            }}
          >
            <div className="min-w-0 flex-1">
              <p className="text-2xl font-black text-[#5a3818]">{copy.researchersProfile}</p>
            </div>
            <span className="ml-3 inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#7c4f20]/60 bg-[#fbe8c3] text-base font-black text-[#6a4019] shadow-[0_4px_8px_rgba(77,44,18,0.2)]">&gt;</span>
          </button>

          {isGoogleUser && !profile?.lrn ? (
            <div className="rounded-2xl border border-[#a77842]/40 bg-[#f8e3bb]/70 px-4 py-3 shadow-[0_5px_12px_rgba(77,44,18,0.16)]">
              <p className="text-base font-black text-[#5a3818]">{copy.lrn}</p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="text"
                  value={lrnInput}
                  onChange={(event) => setLrnInput(event.target.value)}
                  placeholder={copy.enterLrn}
                  disabled={isSavingLrn}
                  className="flex-1 rounded-xl border border-[#cda06c]/50 bg-[#fff3d8] px-3 py-2 text-sm font-bold text-[#4c3112] placeholder:text-[#8a6a3f]/60 focus:outline-none focus:ring-2 focus:ring-[#c48c4b]/40"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveLrn()}
                  disabled={isSavingLrn || !lrnInput.trim()}
                  className="rounded-xl border-2 border-[#8f5f2a]/70 bg-gradient-to-r from-[#f9e3b8] via-[#f3c97d] to-[#e2a85b] px-3 py-2 text-sm font-black text-[#5a3818] shadow-[0_4px_8px_rgba(77,44,18,0.2)] transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSavingLrn ? "..." : copy.saveLrn}
                </button>
              </div>
            </div>
          ) : null}

          <div className="rounded-2xl border border-[#a77842]/40 bg-[#f8e3bb]/70 px-3 py-3 shadow-[0_5px_12px_rgba(77,44,18,0.16)]">
            <label className="flex w-full items-center gap-3 text-left">
              <Image
                src="/assets/misc-buttons/Brightness Button.png"
                alt="Brightness"
                width={44}
                height={44}
                className="h-11 w-11 object-contain drop-shadow-[0_2px_4px_rgba(92,56,23,0.35)]"
              />
              <span className="w-28 text-base font-black text-[#5a3818]">{copy.brightness}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={preferences.brightness_level}
                onChange={(event) => {
                  const next = { ...preferences, brightness_level: Number(event.target.value) };
                  savePreferencesDebounced(next);
                }}
                className="h-2.5 flex-1 cursor-pointer accent-[#a86f34]"
              />
            </label>
          </div>

          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-2xl border border-[#a77842]/40 bg-[#f5dbab]/70 px-3 py-3 text-left shadow-[0_5px_12px_rgba(77,44,18,0.14)] transition hover:opacity-95"
            onClick={() => {
              playClickSound();
              setShowHelp(true);
              setShowSettings(false);
            }}
          >
            <Image
              src="/assets/misc-buttons/Trophy Button.png"
              alt="Help"
              width={44}
              height={44}
              className="h-11 w-11 object-contain drop-shadow-[0_2px_4px_rgba(92,56,23,0.35)]"
            />
            <span className="w-28 text-base font-black text-[#5a3818]">{copy.helpInfo}</span>
          </button>

          <button
            type="button"
            className="flex w-full items-start gap-3 rounded-2xl border border-[#a77842]/40 bg-[#f5dbab]/70 px-3 py-3 text-left shadow-[0_5px_12px_rgba(77,44,18,0.14)] transition hover:opacity-95"
            onClick={() => {
              playClickSound();
              setShowAboutGame(true);
              setShowSettings(false);
            }}
          >
            <Image
              src="/assets/misc-buttons/Trophy Button.png"
              alt="About the Game"
              width={44}
              height={44}
              className="mt-0.5 h-11 w-11 object-contain drop-shadow-[0_2px_4px_rgba(92,56,23,0.35)]"
            />
            <div className="min-w-0 flex-1">
              <p className="text-base font-black text-[#5a3818]">{copy.aboutTheGame}</p>
              <p className="mt-1 text-sm font-semibold leading-5 text-[#6c4828]">{copy.aboutText}</p>
            </div>
          </button>

        </div>

        <div className="mt-5 rounded-2xl border border-[#a77842]/40 bg-[#f8e8c6]/70 px-4 py-4 shadow-[0_5px_12px_rgba(77,44,18,0.12)]">
          <label className="block text-sm font-black text-[#5e401f]">
            {copy.language}
            <select
              className="mt-2 w-full rounded-xl border border-[#cda06c]/50 bg-[#fff3d8] px-3 py-2.5 text-sm font-bold text-[#4c3112] focus:outline-none focus:ring-2 focus:ring-[#c48c4b]/40"
              value={preferences.language}
              onChange={(event) => void savePreferences({ ...preferences, language: event.target.value as UserPreferences["language"] })}
            >
              <option>English</option>
              <option>Filipino</option>
            </select>
          </label>

          <label className="mt-4 flex items-center justify-between rounded-xl border border-[#cda06c]/50 bg-[#fff3d8] px-3 py-2.5 text-sm font-black text-[#5f4220]">
            {copy.darkMode}
            <input
              type="checkbox"
              checked={preferences.dark_mode}
              onChange={(event) => void savePreferences({ ...preferences, dark_mode: event.target.checked })}
              className="h-4 w-4 accent-[#a86f34]"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => {
            playClickSound();
            setShowSettings(false);
            void handleSignOut();
          }}
          className="mt-4 w-full rounded-2xl border-2 border-[#8f5f2a]/70 bg-[#fbe8c3] px-4 py-3 text-base font-black text-[#7a2a12] shadow-[0_5px_12px_rgba(77,44,18,0.16)] transition hover:bg-[#f7dba6]"
        >
          {copy.signOut}
        </button>
      </div>
    </div>
  );
}
