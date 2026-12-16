"use client";

// Sign-in, teacher-access, onboarding and rotate screens for the home page.
// Moved out of src/app/page.tsx; markup unchanged. State stays in page.tsx and is passed in.
import { DeveloperCredit } from "./DeveloperCredit";
import type { CSSProperties, Dispatch, FormEvent, SetStateAction } from "react";
import Image from "next/image";
import type { getCopy } from "@/lib/i18n";
import {
  GENDER_BUTTONS,
  type AccountRole,
  type AuthMode,
  type HomeForm,
  type ProfileGender,
  type ProfileIcon,
  type Stage,
} from "./types";

type Copy = ReturnType<typeof getCopy>;

type AuthScreenProps = {
  authBackgroundStyle: CSSProperties;
  authMode: AuthMode;
  authRole: AccountRole;
  form: HomeForm;
  handleGoogleLogin: () => void | Promise<void>;
  handleLogin: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  handleRegister: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  isLoading: boolean;
  setAuthMode: Dispatch<SetStateAction<AuthMode>>;
  setAuthRole: Dispatch<SetStateAction<AccountRole>>;
  setForm: Dispatch<SetStateAction<HomeForm>>;
  status: string;
};

export function AuthScreen({ authBackgroundStyle, authMode, authRole, form, handleGoogleLogin, handleLogin, handleRegister, isLoading, setAuthMode, setAuthRole, setForm, status }: AuthScreenProps) {
  return (
  <div className="relative min-h-screen bg-cover bg-center p-4 sm:p-8" style={authBackgroundStyle}>
    <div className="solvead-overlay absolute inset-0" />
    <div className="relative mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-center gap-6">
      <div className="panel-card w-full max-w-md p-6 sm:p-7">
        <h2 className="ribbon-title text-center text-2xl text-[#553819]">{authMode === "register" ? "Create Account" : "Login"}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-full bg-[#f3e2b9]/70 p-1">
          <button
            type="button"
            onClick={() => setAuthRole("student")}
            className={`rounded-full px-3 py-2 text-xs font-black uppercase ${
              authRole === "student" ? "bg-[#d68c25] text-white" : "bg-[#fff5dd] text-[#5f4220]"
            }`}
          >
            Student
          </button>
          <button
            type="button"
            onClick={() => setAuthRole("teacher")}
            className={`rounded-full px-3 py-2 text-xs font-black uppercase ${
              authRole === "teacher" ? "bg-[#d68c25] text-white" : "bg-[#fff5dd] text-[#5f4220]"
            }`}
          >
            Teacher
          </button>
        </div>
        <p className="mt-2 text-center text-sm font-semibold text-[#5f4324]">
          {authRole === "teacher"
            ? "Use Gmail with password, or continue with Gmail OAuth."
            : "Use LRN or Gmail with password, or continue with Gmail OAuth."}
        </p>

        <form className="mt-5 space-y-3" onSubmit={authMode === "register" ? handleRegister : handleLogin}>
          {authMode === "register" && (
            <>
              <input
                type="text"
                placeholder="First name"
                value={form.firstName}
                onChange={(event) => setForm((previous) => ({ ...previous, firstName: event.target.value }))}
                className="w-full rounded-xl border border-[#9a6f38]/45 bg-[#fff8e7] px-3 py-2 text-sm font-semibold text-[#5f4220] outline-none"
              />
              <input
                type="text"
                placeholder="Last name"
                value={form.lastName}
                onChange={(event) => setForm((previous) => ({ ...previous, lastName: event.target.value }))}
                className="w-full rounded-xl border border-[#9a6f38]/45 bg-[#fff8e7] px-3 py-2 text-sm font-semibold text-[#5f4220] outline-none"
              />
            </>
          )}

          <input
            type="text"
            placeholder={authRole === "teacher" ? "Gmail address" : "LRN or Gmail"}
            value={form.lrn}
            onChange={(event) => setForm((previous) => ({ ...previous, lrn: event.target.value }))}
            className="w-full rounded-xl border border-[#9a6f38]/45 bg-[#fff8e7] px-3 py-2 text-sm font-semibold text-[#5f4220] outline-none"
          />
          <input
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={(event) => setForm((previous) => ({ ...previous, password: event.target.value }))}
            className="w-full rounded-xl border border-[#9a6f38]/45 bg-[#fff8e7] px-3 py-2 text-sm font-semibold text-[#5f4220] outline-none"
          />
          {authMode === "register" && authRole === "teacher" && (
            <input
              type="password"
              autoComplete="off"
              placeholder="Teacher sign-up code"
              value={form.teacherCode}
              onChange={(event) => setForm((previous) => ({ ...previous, teacherCode: event.target.value }))}
              className="w-full rounded-xl border border-[#9a6f38]/45 bg-[#fff8e7] px-3 py-2 text-sm font-semibold text-[#5f4220] outline-none"
            />
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="control-button w-full rounded-xl px-4 py-2 text-sm font-black tracking-wide text-[#573914]"
          >
            {isLoading ? "Please wait..." : authMode === "register" ? "Register" : "Login"}
          </button>
        </form>

        <button
          type="button"
          disabled={isLoading}
          onClick={handleGoogleLogin}
          className="mt-3 w-full rounded-xl bg-[#de8b2a] px-4 py-2 text-sm font-extrabold text-white shadow hover:bg-[#cb7b1d] disabled:opacity-70"
        >
          Continue with Gmail
        </button>

        <button
          type="button"
          onClick={() => setAuthMode((previous) => (previous === "login" ? "register" : "login"))}
          className="mt-3 w-full text-xs font-black uppercase tracking-wide text-[#7d5325] underline-offset-2 hover:underline"
        >
          {authMode === "register" ? "Already have an account? Login" : "Need an account? Register"}
        </button>
      </div>

      <p className="mx-auto max-w-2xl rounded-lg bg-[#fdf2d8]/95 px-4 py-2 text-center text-sm font-bold text-[#5d401f] shadow">
        {status}
      </p>
      <DeveloperCredit className="rounded-full bg-[#fdf2d8]/95 px-4 py-1 text-[#5d401f] shadow" />
    </div>
  </div>
  );
}

type TeacherAccessScreenProps = {
  authBackgroundStyle: CSSProperties;
  form: HomeForm;
  handleRoleConfirm: () => void | Promise<void>;
  handleSignOut: () => void | Promise<void>;
  isLoading: boolean;
  pendingRole: AccountRole;
  setForm: Dispatch<SetStateAction<HomeForm>>;
  setPendingRole: Dispatch<SetStateAction<AccountRole>>;
  status: string;
};

export function TeacherAccessScreen({ authBackgroundStyle, form, handleRoleConfirm, handleSignOut, isLoading, pendingRole, setForm, setPendingRole, status }: TeacherAccessScreenProps) {
  return (
  <div className="relative min-h-screen bg-cover bg-center p-4 sm:p-8" style={authBackgroundStyle}>
    <div className="solvead-overlay absolute inset-0" />
    <div className="relative mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-center gap-6">
      <div className="panel-card w-full max-w-md p-6 sm:p-7">
        <h2 className="ribbon-title text-center text-2xl text-[#553819]">Teacher Access</h2>
        <p className="mt-2 text-center text-sm font-semibold text-[#5f4324]">
          This account is not a teacher yet. Enter the teacher sign-up code from your administrator, or continue as a student.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setPendingRole("student")}
            className={`rounded-xl border-2 px-3 py-4 text-sm font-black uppercase transition ${
              pendingRole === "student"
                ? "border-[#d88e2a] bg-[#fff1d2] text-[#5a3818]"
                : "border-[#a27a42]/45 bg-[#fff8e2]/85 text-[#5b3c1a]"
            }`}
          >
            Student
          </button>
          <button
            type="button"
            onClick={() => setPendingRole("teacher")}
            className={`rounded-xl border-2 px-3 py-4 text-sm font-black uppercase transition ${
              pendingRole === "teacher"
                ? "border-[#d88e2a] bg-[#fff1d2] text-[#5a3818]"
                : "border-[#a27a42]/45 bg-[#fff8e2]/85 text-[#5b3c1a]"
            }`}
          >
            Teacher
          </button>
        </div>

        {pendingRole === "teacher" && (
          <input
            type="password"
            autoComplete="off"
            placeholder="Teacher sign-up code"
            value={form.teacherCode}
            onChange={(event) => setForm((previous) => ({ ...previous, teacherCode: event.target.value }))}
            className="mt-4 w-full rounded-xl border border-[#9a6f38]/45 bg-[#fff8e7] px-3 py-2 text-sm font-semibold text-[#5f4220] outline-none"
          />
        )}

        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={handleSignOut}
            className="control-button rounded-full px-6 py-2 text-sm font-extrabold text-[#5e3d19]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRoleConfirm}
            disabled={isLoading}
            className="rounded-full bg-[#d88e2a] px-6 py-2 text-sm font-extrabold text-white shadow hover:bg-[#c57b18] disabled:opacity-70"
          >
            {isLoading ? "Saving..." : "Continue"}
          </button>
        </div>
      </div>

      <p className="rounded-lg bg-[#fdf2d8]/95 px-4 py-2 text-sm font-bold text-[#5d401f] shadow">
        {status}
      </p>
    </div>
  </div>
  );
}

type GenderScreenProps = {
  authBackgroundStyle: CSSProperties;
  handleGenderSelect: (gender: ProfileGender) => void;
  handleSignOut: () => void | Promise<void>;
  status: string;
};

export function GenderScreen({ authBackgroundStyle, handleGenderSelect, handleSignOut, status }: GenderScreenProps) {
  return (
  <div className="relative min-h-screen bg-cover bg-center p-4 sm:p-8" style={authBackgroundStyle}>
    <div className="solvead-overlay absolute inset-0" />
    <div className="relative mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-center gap-6">
      <div className="panel-card w-full max-w-xl p-5 sm:p-7">
        <h2 className="ribbon-title text-center text-2xl text-[#4e3514]">Choose Avatar Style</h2>
        <p className="mt-2 text-center text-sm font-semibold text-[#5c3e1f]">
          First login detected. Select male or female to continue.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-4">
          {(["male", "female"] as const).map((gender) => (
            <button
              key={gender}
              type="button"
              onClick={() => handleGenderSelect(gender)}
              className="group rounded-2xl border-2 border-[#a27a42]/45 bg-[#fff8e2]/85 p-4 transition hover:border-[#d89a49]"
            >
              <Image
                src={GENDER_BUTTONS[gender]}
                alt={`${gender} button`}
                width={180}
                height={180}
                className="h-auto w-full"
              />
              <span className="mt-3 block text-sm font-black uppercase tracking-wide text-[#5b3c1a]">
                {gender}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={handleSignOut}
            className="control-button rounded-full px-5 py-2 text-sm font-extrabold text-[#5e3d19]"
          >
            Cancel
          </button>
        </div>
      </div>

      <p className="rounded-lg bg-[#fdf1d5]/95 px-4 py-2 text-sm font-bold text-[#5f4220] shadow">{status}</p>
    </div>
  </div>
  );
}

type ProfileScreenProps = {
  authBackgroundStyle: CSSProperties;
  filteredProfileIcons: readonly ProfileIcon[];
  handleSignOut: () => void | Promise<void>;
  playClickSound: () => void;
  selectedProfileIcon: string | null;
  setSelectedProfileIcon: Dispatch<SetStateAction<string | null>>;
  setStage: Dispatch<SetStateAction<Stage>>;
  setStatus: Dispatch<SetStateAction<string>>;
  status: string;
};

export function ProfileScreen({ authBackgroundStyle, filteredProfileIcons, handleSignOut, playClickSound, selectedProfileIcon, setSelectedProfileIcon, setStage, setStatus, status }: ProfileScreenProps) {
  return (
  <div className="relative min-h-screen bg-cover bg-center p-4 sm:p-8" style={authBackgroundStyle}>
    <div className="solvead-overlay absolute inset-0" />
    <div className="relative mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-center gap-6">
      <div className="panel-card w-full max-w-xl p-5 sm:p-7">
        <h2 className="ribbon-title text-center text-2xl text-[#4e3514]">Select Profile Icon</h2>
        <p className="mt-2 text-center text-sm font-semibold text-[#5c3e1f]">
          First login detected. Choose your profile to personalize SolveAd.
        </p>

        <div className="mt-4 grid grid-cols-5 gap-3">
          {filteredProfileIcons.map((icon) => {
            const isSelected = selectedProfileIcon === icon.src;
            return (
              <button
                key={icon.id}
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelectedProfileIcon(icon.src);
                }}
                className={`rounded-xl border-2 p-1 transition ${
                  isSelected
                    ? "border-[#f09f2d] bg-[#fff2d5] shadow-[0_0_0_2px_rgba(255,179,67,0.5)]"
                    : "border-[#a27a42]/45 bg-[#fff8e2]/85 hover:border-[#d89a49]"
                }`}
              >
                <Image src={icon.src} alt={`Profile ${icon.id}`} width={60} height={60} className="h-auto w-full" />
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={handleSignOut}
            className="control-button rounded-full px-5 py-2 text-sm font-extrabold text-[#5e3d19]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!selectedProfileIcon) {
                setStatus("Pick one profile icon before pressing OK.");
                return;
              }
              setStage("confirm");
            }}
            className="rounded-full bg-[#d88e2a] px-6 py-2 text-sm font-extrabold text-white shadow hover:bg-[#c57b18]"
          >
            OK
          </button>
        </div>
      </div>

      <p className="rounded-lg bg-[#fdf1d5]/95 px-4 py-2 text-sm font-bold text-[#5f4220] shadow">{status}</p>
    </div>
  </div>
  );
}

type ConfirmScreenProps = {
  authBackgroundStyle: CSSProperties;
  handleProfileConfirm: () => void | Promise<void>;
  isLoading: boolean;
  selectedProfileIcon: string | null;
  setStage: Dispatch<SetStateAction<Stage>>;
  status: string;
};

export function ConfirmScreen({ authBackgroundStyle, handleProfileConfirm, isLoading, selectedProfileIcon, setStage, status }: ConfirmScreenProps) {
  return (
  <div className="relative min-h-screen bg-cover bg-center p-4 sm:p-8" style={authBackgroundStyle}>
    <div className="solvead-overlay absolute inset-0" />
    <div className="relative mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-center gap-6">
      <div className="panel-card w-full max-w-md p-7 text-center">
        <h2 className="ribbon-title text-2xl text-[#553819]">Do you want to proceed?</h2>
        <p className="mt-2 text-sm font-semibold text-[#5f4324]">This will save your selected profile and open the homepage.</p>

        {selectedProfileIcon && (
          <div className="mx-auto mt-4 w-fit rounded-xl border border-[#9e7640]/55 bg-[#fff8e4] p-2">
            <Image src={selectedProfileIcon} alt="Selected profile icon" width={84} height={84} className="h-auto w-[84px]" />
          </div>
        )}

        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            className="control-button rounded-full px-7 py-2 text-sm font-black text-[#634420]"
            onClick={() => setStage("profile")}
          >
            NO
          </button>
          <button
            type="button"
            className="rounded-full bg-[#d98a24] px-7 py-2 text-sm font-black text-white shadow hover:bg-[#c47512]"
            disabled={isLoading}
            onClick={handleProfileConfirm}
          >
            {isLoading ? "Saving..." : "YES"}
          </button>
        </div>
      </div>

      <p className="rounded-lg bg-[#fdf1d5]/95 px-4 py-2 text-sm font-bold text-[#5f4220] shadow">{status}</p>
    </div>
  </div>
  );
}

type RotateNoticeProps = {
  brightnessMultiplier: number;
  copy: Copy;
  homeBackgroundStyle: CSSProperties;
  setAllowPortrait: Dispatch<SetStateAction<boolean>>;
};

export function RotateNotice({ brightnessMultiplier, copy, homeBackgroundStyle, setAllowPortrait }: RotateNoticeProps) {
  return (
  <div className="relative min-h-screen overflow-hidden bg-[#d9a55d]">
    <div className="absolute inset-0 bg-cover bg-center" style={{ ...homeBackgroundStyle, filter: `brightness(${brightnessMultiplier})` }} />
    <div className="solvead-overlay absolute inset-0" />
    <div className="relative flex min-h-screen items-center justify-center p-6 text-center">
      <div className="panel-card w-full max-w-sm px-6 py-7">
        <h2 className="ribbon-title text-2xl text-[#553819]">{copy.rotateTitle}</h2>
        <p className="mt-2 text-sm font-semibold text-[#5f4324]">{copy.rotateBody}</p>
        <button
          type="button"
          onClick={() => setAllowPortrait(true)}
          className="control-button mt-5 rounded-full px-5 py-2.5 text-sm font-black text-[#5f3f1f]"
        >
          {copy.playAnyway}
        </button>
      </div>
    </div>
  </div>
  );
}
