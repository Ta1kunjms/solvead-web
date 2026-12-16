"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { getCopy } from "@/lib/i18n";
import { computeStreak, findNextLevel, mapMarkerState } from "@/lib/progression-rules";
import { formatCopy } from "@/lib/i18n";
import { MapLevelMarker } from "./components/map/MapLevelMarker";
import { MapHud } from "./components/map/MapHud";
import { useResponsiveScale } from "@/lib/useResponsiveScale";
import ProfileButton from "./components/ProfileButton";
import { LEVEL_POSITIONS, levelIconSize } from "./components/map/level-layout";
import { SettingsPanel } from "./components/home/SettingsPanel";
import { AuthScreen, ConfirmScreen, GenderScreen, ProfileScreen, RotateNotice, TeacherAccessScreen } from "./components/home/OnboardingScreens";
import { PROFILE_ICONS, type AccountRole, type AuthMode, type HomeForm, type PlayerProfile, type ProfileGender, type Stage } from "./components/home/types";
import { AboutGameModal, HelpPanel, ResearchersModal } from "./components/map/HomeModals";
import {
  clampLevel,
  DEFAULT_PREFERENCES,
  getBaseFontSizeClass,
  getBrightnessMultiplier,
  normalizePreferencesRow,
  type UserPreferences,
} from "@/lib/preferences";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { clearClientCaches } from "@/lib/clear-client-caches";



type ProgressRecord = {
  level_number: number;
  unlocked: boolean;
  completed: boolean;
  approval_status: string | null;
};


type LeaderboardEntry = {
  rank: number;
  student_id: string;
  student_name: string;
  profile_icon: string | null;
  total_points: number;
  total_stars: number;
  levels_completed: number;
  average_score: number;
  total_time_seconds: number;
};

const LEADERBOARD_MEDALS: Record<number, string> = {
  1: "/assets/misc-buttons/Medal 1 Button.png",
  2: "/assets/misc-buttons/Medal 2 Button.png",
  3: "/assets/misc-buttons/Medal 3 Button.png",
};

const CLICK_SOUND_SRC = "/assets/soundtrack/mixkit-classic-click-1117.wav";

function resolveAuthIdentifier(identifier: string): { email: string; lrn: string | null } | null {
  const trimmed = identifier.trim();

  if (!trimmed) {
    return null;
  }

  if (trimmed.includes("@")) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(trimmed)) {
      return null;
    }

    return { email: trimmed, lrn: null };
  }

  return { email: `${trimmed}@solvead.local`, lrn: trimmed };
}

function normalizeRole(value: unknown): AccountRole | null {
  if (value === "teacher" || value === "student") {
    return value;
  }

  return null;
}

const PREFERRED_ROLE_KEY = "solvead:preferred-role";

function rememberPreferredRole(role: AccountRole) {
  try {
    window.sessionStorage.setItem(PREFERRED_ROLE_KEY, role);
  } catch {
    // ignore (private mode)
  }
}

function consumePreferredRole(): AccountRole | null {
  try {
    const value = window.sessionStorage.getItem(PREFERRED_ROLE_KEY);
    window.sessionStorage.removeItem(PREFERRED_ROLE_KEY);
    return normalizeRole(value);
  } catch {
    return null;
  }
}

/** Asks the server for this account's role. Roles are never chosen by the browser. */
async function fetchServerRole(): Promise<AccountRole | null> {
  try {
    const response = await fetch("/api/auth/bootstrap", { method: "POST" });
    if (!response.ok) return null;
    const body = (await response.json()) as { role?: unknown };
    return normalizeRole(body.role);
  } catch {
    return null;
  }
}

async function claimTeacherRole(code: string, names?: { firstName: string; lastName: string }) {
  const response = await fetch("/api/auth/claim-teacher", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, first_name: names?.firstName, last_name: names?.lastName }),
  });
  const body = (await response.json().catch(() => ({}))) as { role?: string; error?: string };
  if (!response.ok || body.role !== "teacher") {
    throw new Error(body.error ?? "Could not verify the teacher code.");
  }
}

function extractTeacherProfile(activeUser: User): { firstName: string; lastName: string } | null {
  const rawFirst = String(activeUser.user_metadata?.first_name ?? "").trim();
  const rawLast = String(activeUser.user_metadata?.last_name ?? "").trim();
  const rawFull = String(activeUser.user_metadata?.full_name ?? "").trim();
  const parts = rawFull ? rawFull.split(" ") : [];
  const resolvedFirst = rawFirst || parts[0] || "";
  const resolvedLast = rawLast || parts.slice(1).join(" ") || "";

  if (!resolvedFirst && !resolvedLast) {
    return null;
  }

  return { firstName: resolvedFirst, lastName: resolvedLast };
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return "Network error while contacting authentication service.";
}

/**
 * Where Supabase sends the user back after Gmail sign-in / email confirmation.
 * Use the site the user is actually on, so a mis-set NEXT_PUBLIC_APP_URL (e.g.
 * localhost baked into a production build) can't send them to the wrong place.
 * This origin must be allowed under Supabase Auth -> URL Configuration.
 */
function getAppOrigin() {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return process.env.NEXT_PUBLIC_APP_URL || "https://solvead.vercel.app";
}

export default function Home() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sliderSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastVolumeRef = useRef(DEFAULT_PREFERENCES.volume_level);
  const lastSfxRef = useRef(DEFAULT_PREFERENCES.sfx_level);

  const [stage, setStage] = useState<Stage>("auth");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authRole, setAuthRole] = useState<AccountRole>("student");
  const [pendingRole, setPendingRole] = useState<AccountRole>("student");
  const [form, setForm] = useState<HomeForm>({ firstName: "", lastName: "", lrn: "", password: "", teacherCode: "" });
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState("Sign in with Gmail, LRN, or email + password.");
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [selectedGender, setSelectedGender] = useState<ProfileGender | null>(null);
  const [selectedProfileIcon, setSelectedProfileIcon] = useState<string | null>(null);
  const [activeLevel, setActiveLevel] = useState(1);
  const [levelProgress, setLevelProgress] = useState<Map<number, ProgressRecord>>(new Map());
  const [unlockedCelebration, setUnlockedCelebration] = useState<{ level: number; expiresAt: number } | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showResearchersModal, setShowResearchersModal] = useState(false);
  const [showAboutGame, setShowAboutGame] = useState(false);
  const [lrnInput, setLrnInput] = useState("");
  const [isSavingLrn, setIsSavingLrn] = useState(false);
  const [leaderboardRows, setLeaderboardRows] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [leaderboardFetched, setLeaderboardFetched] = useState(false);
  const activeSessionUserRef = useRef<string | null>(null);
  const [leaderboardExpanded, setLeaderboardExpanded] = useState(false);
  const [rewardTotals, setRewardTotals] = useState<{ points: number; stars: number }>({ points: 0, stars: 0 });
  const [streak, setStreak] = useState(0);
  // Phones held upright get a "rotate" prompt on the map; students may choose to play in portrait anyway.
  const [allowPortrait, setAllowPortrait] = useState(false);
  const mapScrollRef = useRef<HTMLDivElement | null>(null);
  const { isMobileViewport, isMobilePortrait, viewportWidth, viewportHeight } = useResponsiveScale();

  const filteredProfileIcons = useMemo(
    () => PROFILE_ICONS.filter((icon) => !selectedGender || icon.gender === selectedGender),
    [selectedGender],
  );

  const syncBackgroundAudio = useCallback((nextPreferences?: UserPreferences) => {
    const audio = document.getElementById("student-portal-bgm") as HTMLAudioElement | null;
    if (!audio) {
      return;
    }

    const resolved = nextPreferences ?? preferences;
    const gain = clampLevel(resolved.volume_level) / 100;
    audio.volume = gain;

    if (gain <= 0) {
      if (!audio.paused) {
        audio.pause();
      }
      return;
    }

    if (audio.paused) {
      void audio.play().catch(() => {
        // Autoplay can be blocked if the browser has not received user interaction.
      });
    }
  }, [preferences]);

  const playClickSound = useCallback(() => {
    syncBackgroundAudio();
    const gain = clampLevel(preferences.sfx_level) / 100;
    if (gain <= 0) {
      return;
    }

    const audio = audioRef.current;
    if (!audio || !audio.src) {
      if (typeof window !== "undefined") {
        const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioContextClass) {
          const context = new AudioContextClass();
          const oscillator = context.createOscillator();
          const gainNode = context.createGain();

          oscillator.type = "triangle";
          oscillator.frequency.value = 880;
          gainNode.gain.value = Math.min(gain, 1) * 0.14;

          oscillator.connect(gainNode);
          gainNode.connect(context.destination);
          oscillator.start();
          oscillator.stop(context.currentTime + 0.06);

          oscillator.onended = () => {
            void context.close();
          };
        }
      }
      return;
    }

    audio.volume = gain;
    audio.currentTime = 0;
    void audio.play().catch(() => {
      // Autoplay can be blocked if the browser has not received user interaction.
    });
  }, [preferences, syncBackgroundAudio]);

  useEffect(() => {
    if (stage !== "home") {
      return;
    }

    syncBackgroundAudio();
  }, [stage, syncBackgroundAudio]);

  useEffect(() => {
    document.documentElement.dataset.solveadStage = stage;
    window.dispatchEvent(new CustomEvent("solvead:stage-change", { detail: stage }));

    return () => {
      delete document.documentElement.dataset.solveadStage;
      window.dispatchEvent(new CustomEvent("solvead:stage-change", { detail: "auth" }));
    };
  }, [stage]);

  useEffect(() => {
    if (stage !== "home") {
      return;
    }

    const handleResume = () => {
      syncBackgroundAudio();
    };

    window.addEventListener("pointerdown", handleResume, { once: true });
    window.addEventListener("keydown", handleResume, { once: true });

    return () => {
      window.removeEventListener("pointerdown", handleResume);
      window.removeEventListener("keydown", handleResume);
    };
  }, [stage, syncBackgroundAudio]);

  const fetchPreferences = useCallback(async (userId: string) => {
    if (!supabase) {
      setPreferences(DEFAULT_PREFERENCES);
      return;
    }

    const { data } = await supabase
      .from("user_preferences")
      .select(
        "language, font_size, contrast_mode, dark_mode, sound_enabled, volume_level, brightness_level, sfx_level",
      )
      .eq("user_id", userId)
      .maybeSingle();

    setPreferences(normalizePreferencesRow(data));
  }, [supabase]);

  const fetchLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    setLeaderboardError(null);

    try {
      const response = await fetch("/api/leaderboards/top-students", { method: "GET" });
      const payload = (await response.json()) as { rows?: LeaderboardEntry[]; error?: string };

      if (!response.ok) {
        setLeaderboardError(payload.error ?? "Could not load leaderboard.");
        return;
      }

      setLeaderboardRows(payload.rows ?? []);
    } catch {
      setLeaderboardError("Could not load leaderboard.");
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  const ensureAuthSession = useCallback(
    async (activeUser: User) => {
      if (!supabase) {
        return null;
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();

      if (sessionError) {
        setStatus(`Session check failed: ${sessionError.message}`);
        return null;
      }

      if (sessionData.session?.user?.id === activeUser.id) {
        return sessionData.session;
      }

      const { data: refreshedData, error: refreshError } = await supabase.auth.refreshSession();

      if (refreshError) {
        setStatus("Session not ready. Please sign in again.");
        return null;
      }

      if (refreshedData.session?.user?.id === activeUser.id) {
        return refreshedData.session;
      }

      setStatus("Session mismatch. Please sign in again.");
      return null;
    },
    [supabase],
  );

  const ensureUserBootstrap = useCallback(async (): Promise<AccountRole> => {
    // The server assigns 'student' to new accounts; teachers are promoted with a code.
    return (await fetchServerRole()) ?? "student";
  }, []);

  const handleSignedInUser = useCallback(async (activeUser: User, preferredRole?: AccountRole) => {
    if (!supabase) {
      setStatus("Supabase is not configured.");
      return;
    }

    const session = await ensureAuthSession(activeUser);

    if (!session) {
      return;
    }

    setUser(activeUser);
    const role = await ensureUserBootstrap();
    const wantedRole = preferredRole ?? consumePreferredRole();

    if (role === "teacher") {
      setStatus("Teacher account detected. Opening teacher dashboard...");
      window.location.assign("/teacher");
      return;
    }

    const { data: existingProfile, error } = await supabase
      .from("player_profiles")
      .select("first_name, last_name, lrn, profile_icon, onboarding_complete")
      .eq("user_id", activeUser.id)
      .maybeSingle();

    if (error) {
      setStatus(`Profile lookup failed: ${error.message}`);
      return;
    }

    let profileRecord = existingProfile as PlayerProfile | null;

    // Signed in from the Teacher tab, but the account is not a teacher yet:
    // ask for the teacher sign-up code before creating a student profile.
    if (!profileRecord && wantedRole === "teacher") {
      setPendingRole("teacher");
      setStage("role");
      setStatus("Enter your teacher sign-up code to open the teacher dashboard.");
      return;
    }

    if (!profileRecord) {
      const fallbackName = String(activeUser.user_metadata?.full_name ?? "Player One").split(" ");
      const firstName = String(activeUser.user_metadata?.first_name ?? fallbackName[0] ?? "Player");
      const lastName = String(activeUser.user_metadata?.last_name ?? fallbackName.slice(1).join(" ") ?? "User");

      const { data: insertedProfile, error: insertError } = await supabase
        .from("player_profiles")
        .upsert({
          user_id: activeUser.id,
          first_name: firstName,
          last_name: lastName,
          lrn: activeUser.user_metadata?.lrn ?? null,
          profile_icon: null,
          onboarding_complete: false,
        })
        .select("first_name, last_name, lrn, profile_icon, onboarding_complete")
        .single();

      if (insertError) {
        setStatus(`Unable to create profile: ${insertError.message}`);
        return;
      }

      profileRecord = insertedProfile as PlayerProfile;
    }

    const profileGender = profileRecord.profile_icon
      ? PROFILE_ICONS.find((icon) => icon.src === profileRecord.profile_icon)?.gender ?? null
      : null;

    setProfile(profileRecord);
    setSelectedProfileIcon(profileRecord.profile_icon);
    setSelectedGender(profileGender);
    await fetchPreferences(activeUser.id);

    const { data: progressRows } = await supabase
      .from("level_progress")
      .select("level_number, unlocked, completed, approval_status")
      .eq("user_id", activeUser.id)
      .order("level_number", { ascending: true });

    setLevelProgress(new Map(((progressRows ?? []) as ProgressRecord[]).map((row) => [row.level_number, row])));

    // Points and stars for the map's progress bar (RLS: students read only their own rewards).
    const { data: rewardRows } = await supabase
      .from("user_rewards")
      .select("reward_type, points, stars")
      .eq("user_id", activeUser.id);
    const totals = { points: 0, stars: 0 };
    for (const row of (rewardRows ?? []) as Array<{ reward_type: string; points: number | null; stars: number | null }>) {
      if (row.reward_type === "points") totals.points += row.points ?? 0;
      if (row.reward_type === "star") totals.stars += row.stars ?? 0;
    }
    setRewardTotals(totals);

    // Daily streak from the student's own submitted attempts (RLS: own rows only).
    const { data: attemptRows } = await supabase
      .from("activity_attempts")
      .select("submitted_at")
      .eq("student_id", activeUser.id)
      .not("submitted_at", "is", null)
      .order("submitted_at", { ascending: false })
      .limit(400);
    setStreak(computeStreak(((attemptRows ?? []) as Array<{ submitted_at: string | null }>).map((row) => row.submitted_at)));

    if (profileRecord.onboarding_complete) {
      setStage("home");
      setStatus(`Welcome back, ${profileRecord.first_name}!`);
    } else {
      setStage(profileGender ? "profile" : "gender");
      setStatus(profileGender ? "Select your profile icon to continue." : "Choose male or female to continue.");
    }
  }, [ensureAuthSession, ensureUserBootstrap, fetchPreferences, supabase]);


  useEffect(() => {
    if (!supabase) {
      return;
    }

    let cancelled = false;

    const checkSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (cancelled) {
        return;
      }

      if (!session?.user) {
        activeSessionUserRef.current = null;
        setStatus("Sign in with Gmail, LRN, or email + password.");
        setStage("auth");
        return;
      }

      if (activeSessionUserRef.current === session.user.id) {
        return;
      }

      activeSessionUserRef.current = session.user.id;
      await handleSignedInUser(session.user);
    };

    void checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session?.user) {
        activeSessionUserRef.current = null;
        setUser(null);
        setProfile(null);
        setSelectedProfileIcon(null);
        setSelectedGender(null);
        setStage("auth");
        setStatus("Session ended. Please log in again.");
        return;
      }

      if (activeSessionUserRef.current === session.user.id && event !== "SIGNED_OUT") {
        return;
      }

      activeSessionUserRef.current = session.user.id;
      void handleSignedInUser(session.user);
    });

    return () => {
      cancelled = true;
      activeSessionUserRef.current = null;
      subscription.unsubscribe();
    };
  }, [handleSignedInUser, supabase]);

  useEffect(() => {
    if (stage === "home" && !leaderboardFetched) {
      setLeaderboardFetched(true);
      void fetchLeaderboard();
    }
  }, [fetchLeaderboard, leaderboardFetched, stage]);

  // Subscribe to level_progress changes for the current student so the level map
  // updates immediately when a teacher clicks Proceed (no manual reload needed).
  useEffect(() => {
    if (!supabase) {
      return;
    }

    if (stage !== "home") {
      return;
    }

    let cancelled = false;
    let cleanupChannel: (() => void) | null = null;

    void (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user?.id;
      if (!userId || cancelled) {
        return;
      }

      const channel = supabase
        .channel(`student-level-progress-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "level_progress",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            const row = (payload.new ?? {}) as {
              level_number?: number;
              unlocked?: boolean;
              completed?: boolean;
              approval_status?: string | null;
            };
            const levelNumber = typeof row.level_number === "number" ? row.level_number : null;
            if (levelNumber === null) {
              return;
            }

            let didJustUnlock = false;

            setLevelProgress((previous) => {
              const next = new Map(previous);
              const existing = next.get(levelNumber);
              const updated: ProgressRecord = {
                level_number: levelNumber,
                unlocked: typeof row.unlocked === "boolean" ? row.unlocked : existing?.unlocked ?? false,
                completed: typeof row.completed === "boolean" ? row.completed : existing?.completed ?? false,
                approval_status:
                  typeof row.approval_status === "string" || row.approval_status === null
                    ? row.approval_status
                    : existing?.approval_status ?? null,
              };
              const wasUnlocked = existing?.unlocked === true;
              const isUnlockedNow = updated.unlocked === true;
              didJustUnlock = !wasUnlocked && isUnlockedNow;
              next.set(levelNumber, updated);
              return next;
            });

            if (didJustUnlock && levelNumber > 1) {
              const expiresAt = Date.now() + 5000;
              setUnlockedCelebration({ level: levelNumber, expiresAt });
              setStatus(`Level ${levelNumber} is now unlocked! Open it from the map.`);
            }
          },
        )
        .subscribe();

      cleanupChannel = () => {
        void supabase.removeChannel(channel);
      };

      if (cancelled && cleanupChannel) {
        cleanupChannel();
        cleanupChannel = null;
      }
    })();

    return () => {
      cancelled = true;
      if (cleanupChannel) {
        cleanupChannel();
        cleanupChannel = null;
      }
    };
  }, [stage, supabase, setStatus]);

  // Portrait map: start scrolled so the next level is in view.
  useEffect(() => {
    const scroller = mapScrollRef.current;
    if (!scroller || !isMobilePortrait || stage !== "home" || !allowPortrait) return;
    const target = findNextLevel(levelProgress) ?? 1;
    const position = LEVEL_POSITIONS.find((entry) => entry.level === target);
    if (!position) return;
    const mapWidth = scroller.scrollWidth;
    scroller.scrollLeft = Math.max(0, (parseFloat(position.left) / 100) * mapWidth - scroller.clientWidth / 2);
  }, [allowPortrait, isMobilePortrait, levelProgress, stage, viewportHeight, viewportWidth]);

  useEffect(() => {
    if (!unlockedCelebration) {
      return;
    }
    const remaining = unlockedCelebration.expiresAt - Date.now();
    if (remaining <= 0) {
      setUnlockedCelebration(null);
      return;
    }
    const timer = window.setTimeout(() => setUnlockedCelebration(null), remaining);
    return () => window.clearTimeout(timer);
  }, [unlockedCelebration]);

  useEffect(() => {
    if (preferences.volume_level > 0) {
      lastVolumeRef.current = preferences.volume_level;
    }
  }, [preferences.volume_level]);

  useEffect(() => {
    if (preferences.sfx_level > 0) {
      lastSfxRef.current = preferences.sfx_level;
    }
  }, [preferences.sfx_level]);

  useEffect(() => {
    return () => {
      if (sliderSaveTimer.current) {
        clearTimeout(sliderSaveTimer.current);
      }
    };
  }, []);

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!supabase) {
      setStatus("Supabase is not configured.");
      return;
    }

    if (!form.firstName || !form.lastName || !form.lrn || !form.password) {
      setStatus("Please complete First name, Last name, LRN or Gmail, and Password.");
      return;
    }

    const parsedIdentifier = resolveAuthIdentifier(form.lrn);
    if (!parsedIdentifier) {
      setStatus("Registration failed: Please enter a valid LRN or Gmail address.");
      return;
    }

    if (authRole === "teacher" && parsedIdentifier.lrn !== null) {
      setStatus("Registration failed: Teacher accounts must use a valid Gmail or email address.");
      return;
    }

    if (authRole === "teacher" && !form.teacherCode.trim()) {
      setStatus("Registration failed: Enter the teacher sign-up code from your administrator.");
      return;
    }

    setIsLoading(true);

    let data: Awaited<ReturnType<typeof supabase.auth.signUp>>["data"] | null = null;
    let error: Awaited<ReturnType<typeof supabase.auth.signUp>>["error"] | null = null;

    try {
      const response = await supabase.auth.signUp({
        email: parsedIdentifier.email,
        password: form.password,
        options: {
          emailRedirectTo: getAppOrigin(),
          data: {
            first_name: form.firstName,
            last_name: form.lastName,
            lrn: parsedIdentifier.lrn,
          },
        },
      });

      data = response.data;
      error = response.error;
    } catch (caughtError) {
      setStatus(`Registration failed: ${getErrorMessage(caughtError)}`);
      setIsLoading(false);
      return;
    }

    if (error) {
      setStatus(`Registration failed: ${error.message}`);
      setIsLoading(false);
      return;
    }

    if (data.user) {
      if (data.session) {
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });

        if (authRole === "teacher") {
          try {
            await claimTeacherRole(form.teacherCode.trim(), { firstName: form.firstName, lastName: form.lastName });
          } catch (claimError) {
            setStatus(`Account created, but teacher access was not granted: ${getErrorMessage(claimError)}`);
            setIsLoading(false);
            return;
          }
          setStatus("Teacher registration complete. Opening teacher dashboard...");
          window.location.assign("/teacher");
          setIsLoading(false);
          return;
        }

        await ensureUserBootstrap();

        await supabase.from("player_profiles").upsert({
          user_id: data.user.id,
          first_name: form.firstName,
          last_name: form.lastName,
          lrn: parsedIdentifier.lrn,
          onboarding_complete: false,
        });
      }
    }

    setStatus(
      authRole === "teacher" && !data.session
        ? "Registration complete. Confirm your email, then log in on the Teacher tab and enter your sign-up code."
        : "Registration complete. You can now log in with LRN or Gmail + password.",
    );
    setAuthMode("login");
    setForm((previous) => ({ ...previous, password: "" }));
    setIsLoading(false);
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!supabase) {
      setStatus("Supabase is not configured.");
      return;
    }

    if (!form.lrn || !form.password) {
      setStatus("Enter your LRN or Gmail and password.");
      return;
    }

    const parsedIdentifier = resolveAuthIdentifier(form.lrn);
    if (!parsedIdentifier) {
      setStatus("Login failed: Please enter a valid LRN or Gmail address.");
      return;
    }

    if (authRole === "teacher" && parsedIdentifier.lrn !== null) {
      setStatus("Login failed: Teacher accounts must use a valid Gmail or email address.");
      return;
    }

    setIsLoading(true);

    let data: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>["data"] | null = null;
    let error: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>["error"] | null = null;

    try {
      const response = await supabase.auth.signInWithPassword({
        email: parsedIdentifier.email,
        password: form.password,
      });

      data = response.data;
      error = response.error;
    } catch (caughtError) {
      setStatus(`Login failed: ${getErrorMessage(caughtError)}`);
      setIsLoading(false);
      return;
    }

    if (error || !data.user) {
      setStatus(`Login failed: ${error?.message ?? "No user returned"}`);
      setIsLoading(false);
      return;
    }

    if (data.session) {
      await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
    }

    await handleSignedInUser(data.user, authRole);
    setIsLoading(false);
  };

  const handleGoogleLogin = async () => {
    if (!supabase) {
      setStatus("Supabase is not configured.");
      return;
    }

    setIsLoading(true);
    rememberPreferredRole(authRole);

    let error: Awaited<ReturnType<typeof supabase.auth.signInWithOAuth>>["error"] | null = null;

    try {
      const response = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getAppOrigin(),
        },
      });

      error = response.error;
    } catch (caughtError) {
      setStatus(`Google sign in failed: ${getErrorMessage(caughtError)}`);
      setIsLoading(false);
      return;
    }

    if (error) {
      setStatus(`Google sign in failed: ${error.message}`);
      setIsLoading(false);
    }
  };

  const handleProfileConfirm = async () => {
    if (!supabase || !user || !selectedProfileIcon) {
      setStatus("Please select a profile icon first.");
      return;
    }

    setIsLoading(true);

    const { error } = await supabase
      .from("player_profiles")
      .update({ profile_icon: selectedProfileIcon, onboarding_complete: true })
      .eq("user_id", user.id);

    if (error) {
      setStatus(`Could not save profile icon: ${error.message}`);
      setIsLoading(false);
      return;
    }

    setProfile((previous) =>
      previous
        ? {
            ...previous,
            profile_icon: selectedProfileIcon,
            onboarding_complete: true,
          }
        : previous,
    );
    setStage("home");
    setStatus("Profile saved. Welcome to SolveAd!");
    setIsLoading(false);
  };

  const isGoogleUser = user?.app_metadata?.provider === "google";

  const handleSaveLrn = async () => {
    if (!supabase || !user) {
      return;
    }

    const trimmed = lrnInput.trim();
    if (!trimmed) {
      setStatus(getCopy(preferences.language).enterLrn);
      return;
    }

    setIsSavingLrn(true);

    const { data, error } = await supabase
      .from("player_profiles")
      .update({ lrn: trimmed })
      .eq("user_id", user.id)
      .select("first_name, last_name, lrn, profile_icon, onboarding_complete")
      .single();

    if (error) {
      const copy = getCopy(preferences.language);
      const isDuplicate =
        error.code === "23505" ||
        /duplicate key|unique constraint/i.test(error.message);
      setStatus(isDuplicate ? copy.lrnAlreadyTaken : `Could not save LRN: ${error.message}`);
      setIsSavingLrn(false);
      return;
    }

    if (data) {
      setProfile(data as PlayerProfile);
    }
    setLrnInput("");
    setStatus(getCopy(preferences.language).lrnSaved);
    setIsSavingLrn(false);
  };

  const handleGenderSelect = (gender: ProfileGender) => {
    playClickSound();
    setSelectedGender(gender);
    setSelectedProfileIcon(null);
    setStage("profile");
    setStatus("Select your profile icon to continue.");
  };

  const handleRoleConfirm = async () => {
    if (!supabase || !user) {
      setStatus("Please sign in again to continue.");
      return;
    }

    setIsLoading(true);

    if (pendingRole === "teacher") {
      try {
        await claimTeacherRole(form.teacherCode.trim(), extractTeacherProfile(user) ?? undefined);
      } catch (claimError) {
        setStatus(getErrorMessage(claimError));
        setIsLoading(false);
        return;
      }
      setStatus("Teacher access granted. Opening teacher dashboard...");
      setIsLoading(false);
      window.location.assign("/teacher");
      return;
    }

    setStatus("Continuing as a student. Loading your profile...");
    await handleSignedInUser(user, "student");
    setIsLoading(false);
  };

  const handleSignOut = async () => {
    if (!supabase) {
      return;
    }

    activeSessionUserRef.current = null;
    await supabase.auth.signOut();
    clearClientCaches();
    setStage("auth");
    setUser(null);
    setProfile(null);
    setSelectedProfileIcon(null);
    setSelectedGender(null);
    setLevelProgress(new Map());
    setPendingRole("student");
    setLeaderboardRows([]);
    setLeaderboardError(null);
    setLeaderboardFetched(false);
    setStatus("Signed out.");
  };

  const savePreferences = async (nextPreferences: UserPreferences) => {
    if (!supabase || !user) {
      setPreferences(nextPreferences);
      return;
    }

    setPreferences(nextPreferences);

    const { error } = await supabase
      .from("user_preferences")
      .upsert({ user_id: user.id, ...nextPreferences }, { onConflict: "user_id" });

    if (error) {
      setStatus(`Could not save settings: ${error.message}`);
      return;
    }

    setStatus(getCopy(nextPreferences.language).statusSettingsSaved);
  };

  const savePreferencesDebounced = (nextPreferences: UserPreferences) => {
    setPreferences(nextPreferences);

    if (sliderSaveTimer.current) {
      clearTimeout(sliderSaveTimer.current);
    }

    sliderSaveTimer.current = setTimeout(() => {
      void savePreferences(nextPreferences);
    }, 250);
  };

  const onLevelClick = (level: number) => {
    playClickSound();
    setActiveLevel(level);
    setStatus(formatCopy(getCopy(preferences.language).mapOpening, { level }));
    router.push(`/student/levels/${level}`);
  };

  const authBackgroundStyle = {
    backgroundImage: "url('/assets/backgrounds/auth-bg.jpeg')",
  };

  const homeBackgroundStyle = {
    backgroundImage: preferences.dark_mode
      ? "url('/assets/backgrounds/background-5.webp')"
      : "url('/assets/backgrounds/home-map.webp')",
  };

  const baseFontSizeClass = getBaseFontSizeClass(preferences.font_size);

  const brightnessMultiplier = getBrightnessMultiplier(preferences.brightness_level);
  const isVolumeMuted = preferences.volume_level <= 0;
  const isSfxMuted = preferences.sfx_level <= 0;
  const copy = getCopy(preferences.language);
  const nextLevel = findNextLevel(levelProgress);
  const portraitMap = isMobilePortrait && stage === "home";
  const portraitMapWidth = Math.round(((viewportHeight || 1) * 16) / 9);

  const renderRotateNotice = () => (
    <RotateNotice
      brightnessMultiplier={brightnessMultiplier}
      copy={copy}
      homeBackgroundStyle={homeBackgroundStyle}
      setAllowPortrait={setAllowPortrait}
    />
  );

  const renderAuth = () => (
    <AuthScreen
      authBackgroundStyle={authBackgroundStyle}
      authMode={authMode}
      authRole={authRole}
      form={form}
      handleGoogleLogin={handleGoogleLogin}
      handleLogin={handleLogin}
      handleRegister={handleRegister}
      isLoading={isLoading}
      setAuthMode={setAuthMode}
      setAuthRole={setAuthRole}
      setForm={setForm}
      status={status}
    />
  );

  const renderRoleSelection = () => (
    <TeacherAccessScreen
      authBackgroundStyle={authBackgroundStyle}
      form={form}
      handleRoleConfirm={handleRoleConfirm}
      handleSignOut={handleSignOut}
      isLoading={isLoading}
      pendingRole={pendingRole}
      setForm={setForm}
      setPendingRole={setPendingRole}
      status={status}
    />
  );

  const renderGenderSelection = () => (
    <GenderScreen
      authBackgroundStyle={authBackgroundStyle}
      handleGenderSelect={handleGenderSelect}
      handleSignOut={handleSignOut}
      status={status}
    />
  );

  const renderProfileSelection = () => (
    <ProfileScreen
      authBackgroundStyle={authBackgroundStyle}
      filteredProfileIcons={filteredProfileIcons}
      handleSignOut={handleSignOut}
      playClickSound={playClickSound}
      selectedProfileIcon={selectedProfileIcon}
      setSelectedProfileIcon={setSelectedProfileIcon}
      setStage={setStage}
      setStatus={setStatus}
      status={status}
    />
  );

  const renderConfirmation = () => (
    <ConfirmScreen
      authBackgroundStyle={authBackgroundStyle}
      handleProfileConfirm={handleProfileConfirm}
      isLoading={isLoading}
      selectedProfileIcon={selectedProfileIcon}
      setStage={setStage}
      status={status}
    />
  );

  const renderHome = () => (
    <div className={`relative h-[100dvh] overflow-hidden bg-[#d9a55d] ${baseFontSizeClass}`}>
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ ...homeBackgroundStyle, filter: `brightness(${brightnessMultiplier})` }}
      />
      <div className="solvead-overlay absolute inset-0" />

      {/* Only the map itself scrolls (portrait); every control below is pinned to the screen. */}
      <div
        ref={mapScrollRef}
        data-portrait={portraitMap ? "true" : undefined}
        // Portrait phones: keep the map's landscape shape at full height and pan sideways.
        className={portraitMap ? "absolute inset-0 overflow-x-auto overflow-y-hidden overscroll-x-contain" : "absolute inset-0"}
      >
        <div className="relative h-full" style={portraitMap ? { width: `${portraitMapWidth}px` } : undefined}>
        {portraitMap ? (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center"
              style={{ ...homeBackgroundStyle, filter: `brightness(${brightnessMultiplier})` }}
            />
            <div aria-hidden="true" className="solvead-overlay absolute inset-0" />
          </>
        ) : null}
      <div
        className="absolute inset-0 z-10"
        role="group"
        aria-label={copy.hudLevels}
        // Arrow keys move between levels in order (Tab works too).
        onKeyDown={(event) => {
          const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
          const step = keys[event.key];
          if (!step) return;
          const current = (event.target as HTMLElement).closest<HTMLElement>("[data-level]");
          if (!current) return;
          const target = Math.min(15, Math.max(1, Number(current.dataset.level) + step));
          event.currentTarget.querySelector<HTMLElement>(`[data-level="${target}"]`)?.focus();
          event.preventDefault();
        }}
      >
        {LEVEL_POSITIONS.map((position) => {
          const progress = levelProgress.get(position.level);
          const state = mapMarkerState(position.level, progress, nextLevel);
          const hint =
            state === "locked"
              ? formatCopy(copy.mapLevelLocked, { level: position.level })
              : state === "awaiting"
                ? formatCopy(copy.mapLevelAwaiting, { level: position.level })
                : state === "redo"
                  ? formatCopy(copy.mapLevelRedo, { level: position.level })
                  : formatCopy(copy.mapLevel, { level: position.level });

          return (
            <MapLevelMarker
              key={position.level}
              level={position.level}
              left={position.left}
              top={position.top}
              locked={state === "locked"}
              active={activeLevel === position.level}
              hint={hint}
              size={levelIconSize(portraitMap ? portraitMapWidth : undefined)}
              onSelect={() => {
                if (state === "locked") {
                  playClickSound();
                  setStatus(hint);
                  return;
                }
                onLevelClick(position.level);
              }}
            />
          );
        })}
      </div>

        </div>
      </div>

      {unlockedCelebration ? (
        <div
          className="pointer-events-none absolute left-1/2 top-6 z-40 phone:top-16 -translate-x-1/2 rounded-full border-2 border-amber-300 bg-emerald-500/95 px-5 py-2 text-sm font-black text-white shadow-lg"
          role="status"
          aria-live="polite"
        >
          {formatCopy(copy.mapUnlocked, { level: unlockedCelebration.level })}
        </div>
      ) : null}

      <div className="absolute top-[7rem] left-[max(1rem,env(safe-area-inset-left))] z-[25] phone:top-[4.25rem] phone:left-[max(0.5rem,env(safe-area-inset-left))]">
          {leaderboardExpanded ? (
            <div className="panel-card max-h-[calc(100dvh-8rem)] w-72 overflow-y-auto rounded-2xl border-[#8a6330]/45 bg-[#f4e1b6]/95 px-3 py-2 shadow-[0_10px_18px_rgba(53,29,7,0.3)] phone:max-h-[calc(100dvh-4.75rem)]">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setLeaderboardExpanded(false);
                }}
                className="flex w-full items-center justify-between gap-2"
              >
                <h3 className="ribbon-title text-sm text-[#5a3818]">{copy.leaderboards}</h3>
                <span className="text-[#5a3818]">✕</span>
              </button>
              <div className="mt-2 overflow-hidden rounded-xl border border-[#8d6131]/40 bg-[#d9a55d] px-3 py-2">
                <div className="mb-2 flex items-center gap-2">
                  <Image src="/assets/misc-buttons/Trophy Button.png" alt="Top players" width={22} height={22} className="h-5 w-5 object-contain" />
                  <p className="text-sm font-black text-[#5a3818]">{copy.topPlayers}</p>
                </div>
                {leaderboardLoading ? (
                  <p className="text-sm font-semibold text-[#6b4827]">{copy.loadingLabel}</p>
                ) : leaderboardError ? (
                  <p className="text-sm font-semibold text-[#6b4827]">{leaderboardError}</p>
                ) : leaderboardRows.length === 0 ? (
                  <p className="text-sm font-semibold text-[#6b4827]">{copy.noPlayersYet}</p>
                ) : (
                  <div className="space-y-1">
                    {leaderboardRows.slice(0, 10).map((row) => {
                      const medalSrc = LEADERBOARD_MEDALS[row.rank];

                      return (
                        <div
                          key={row.student_id}
                          className="flex items-center justify-between rounded-lg bg-[#f3d29f]/70 px-2 py-1.5 text-sm font-bold text-[#5a3818]"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {medalSrc ? (
                              <Image
                                src={medalSrc}
                                alt={`Medal ${row.rank}`}
                                width={24}
                                height={24}
                                className="h-5 w-5 object-contain"
                              />
                            ) : (
                              <span className="font-black">#{row.rank}</span>
                            )}
                            <span className="truncate">{row.student_name}</span>
                          </div>
                          <span className="shrink-0">{row.total_points} pts</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
          </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setLeaderboardExpanded(true);
              }}
              aria-label={copy.rankingsLabel}
              className="block transition-transform hover:scale-110 active:scale-95"
            >
              <span className="flex h-[60px] w-[60px] items-center justify-center rounded-full shadow-[0_8px_16px_rgba(53,29,7,0.3)] phone:h-14 phone:w-14">
                <Image
                  src="/assets/misc-buttons/Leaderboards Button.png"
                  alt=""
                  width={64}
                  height={64}
                  className="h-full w-full object-contain"
                />
              </span>
            </button>
          )}
      </div>

      {/* Map feedback is a toast: it fades out ~5s after each new message (CSS, see .solvead-map-toast).
          On portrait phones it sits above the stats box. */}
      <p
        key={status}
        role="status"
        aria-live="polite"
        className="solvead-map-toast pointer-events-none absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] z-20 max-w-[min(55vw,34rem)] rounded-lg bg-[#f8edcf]/95 px-3 py-2 text-xs font-extrabold text-[#5f4220] shadow phone:bottom-14 phone:left-[max(0.5rem,env(safe-area-inset-left))] phone:max-w-[calc(100vw-1rem)] phone:landscape:bottom-[max(0.5rem,env(safe-area-inset-bottom))] phone:landscape:max-w-[55vw]"
      >
        {status}
      </p>

      {showSettings ? (
        <SettingsPanel
          copy={copy}
          handleSaveLrn={handleSaveLrn}
          handleSignOut={handleSignOut}
          isGoogleUser={isGoogleUser}
          isSavingLrn={isSavingLrn}
          lrnInput={lrnInput}
          playClickSound={playClickSound}
          preferences={preferences}
          profile={profile}
          savePreferences={savePreferences}
          savePreferencesDebounced={savePreferencesDebounced}
          setLrnInput={setLrnInput}
          setShowAboutGame={setShowAboutGame}
          setShowHelp={setShowHelp}
          setShowResearchersModal={setShowResearchersModal}
          setShowSettings={setShowSettings}
        />
      ) : null}

      {showHelp ? <HelpPanel copy={copy} /> : null}

      <ProfileButton />

      <div className="absolute top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] z-30 flex items-center gap-3 phone:top-[max(0.5rem,env(safe-area-inset-top))] phone:right-[max(0.5rem,env(safe-area-inset-right))] phone:gap-0.5">
        <button
          type="button"
          aria-pressed={!isVolumeMuted}
          aria-label={`${copy.volume}: ${isVolumeMuted ? "Off" : "On"}`}
          onClick={() => {
            playClickSound();
            const restoreVolume = lastVolumeRef.current > 0
              ? lastVolumeRef.current
              : DEFAULT_PREFERENCES.volume_level;
            const nextVolume = isVolumeMuted ? restoreVolume : 0;
            const next = {
              ...preferences,
              volume_level: nextVolume,
            };
            savePreferencesDebounced(next);
            syncBackgroundAudio(next);
          }}
          className="block border-0 bg-transparent p-0 shadow-none transition hover:scale-105"
        >
          <span className="flex h-14 w-14 phone:h-[52px] phone:w-[52px]">
            <Image
              src="/assets/misc-buttons/Volume Button.png"
              alt=""
              width={56}
              height={56}
              className={`h-full w-full object-contain ${isVolumeMuted ? "grayscale opacity-60" : ""}`}
            />
          </span>
        </button>

        <button
          type="button"
          aria-pressed={!isSfxMuted}
          aria-label={`${copy.soundEffects}: ${isSfxMuted ? "Off" : "On"}`}
          onClick={() => {
            playClickSound();
            const restoreSfx = lastSfxRef.current > 0
              ? lastSfxRef.current
              : DEFAULT_PREFERENCES.sfx_level;
            const nextSfx = isSfxMuted ? restoreSfx : 0;
            const next = {
              ...preferences,
              sfx_level: nextSfx,
            };
            savePreferencesDebounced(next);
            syncBackgroundAudio(next);
          }}
          className="block border-0 bg-transparent p-0 shadow-none transition hover:scale-105"
        >
          <span className="flex h-14 w-14 phone:h-[52px] phone:w-[52px]">
            <Image
              src="/assets/misc-buttons/Sound Effects Button.png"
              alt=""
              width={56}
              height={56}
              className={`h-full w-full object-contain ${isSfxMuted ? "grayscale opacity-60" : ""}`}
            />
          </span>
        </button>

        <button
          type="button"
          className="block border-0 bg-transparent p-0 shadow-none transition hover:scale-105"
          onClick={() => {
            playClickSound();
            setShowSettings((previous) => !previous);
            setShowHelp(false);
          }}
          aria-label={copy.menuLabel}
          aria-expanded={showSettings}
        >
          <span className="flex h-14 w-14 phone:h-[52px] phone:w-[52px]">
            <Image
              src="/assets/misc-buttons/3%20Horizontal%20Lines%20Button.png"
              alt=""
              width={56}
              height={56}
              className="h-full w-full object-contain"
            />
          </span>
        </button>
      </div>

      <MapHud
        stars={rewardTotals.stars}
        points={rewardTotals.points}
        streak={streak}
        labels={{ summary: copy.hudSummary, stars: copy.hudStars, points: copy.hudPoints, streak: copy.hudStreak }}
      />

      {showResearchersModal ? (
        <ResearchersModal isMobileViewport={isMobileViewport} onClose={() => setShowResearchersModal(false)} />
      ) : null}

      {showAboutGame ? <AboutGameModal isMobileViewport={isMobileViewport} onClose={() => setShowAboutGame(false)} /> : null}

      <audio ref={audioRef} src={CLICK_SOUND_SRC} preload="auto" />
    </div>
  );

  // Only the landscape map needs rotating; sign-in and onboarding work in portrait.
  if (isMobilePortrait && stage === "home" && !allowPortrait) {
    return renderRotateNotice();
  }

  if (stage === "profile") {
    return renderProfileSelection();
  }

  if (stage === "role") {
    return renderRoleSelection();
  }

  if (stage === "gender") {
    return renderGenderSelection();
  }

  if (stage === "confirm") {
    return renderConfirmation();
  }

  if (stage === "home") {
    return renderHome();
  }

  return renderAuth();
}

