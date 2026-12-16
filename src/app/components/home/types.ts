// Shared types and constants for the home page (src/app/page.tsx) and its screens.

export type Stage = "auth" | "role" | "gender" | "profile" | "confirm" | "home";
export type AuthMode = "login" | "register";
export type AccountRole = "student" | "teacher";
export type ProfileGender = "male" | "female";

export type PlayerProfile = {
  first_name: string;
  last_name: string;
  lrn: string | null;
  profile_icon: string | null;
  onboarding_complete: boolean;
};

export type HomeForm = { firstName: string; lastName: string; lrn: string; password: string; teacherCode: string };

export const PROFILE_ICONS = [
  { id: 1, src: "/assets/profiles/female-1.png", gender: "female" },
  { id: 2, src: "/assets/profiles/male-2.png", gender: "male" },
  { id: 3, src: "/assets/profiles/male-3.png", gender: "male" },
  { id: 4, src: "/assets/profiles/female-4.png", gender: "female" },
  { id: 5, src: "/assets/profiles/female-5.png", gender: "female" },
  { id: 6, src: "/assets/profiles/female-6.png", gender: "female" },
  { id: 7, src: "/assets/profiles/male-7.png", gender: "male" },
  { id: 8, src: "/assets/profiles/male-8.png", gender: "male" },
  { id: 9, src: "/assets/profiles/male-9.png", gender: "male" },
  { id: 10, src: "/assets/profiles/male-10.png", gender: "male" },
  { id: 11, src: "/assets/profiles/female-11.png", gender: "female" },
  { id: 12, src: "/assets/profiles/male-12.png", gender: "male" },
  { id: 13, src: "/assets/profiles/female-13.png", gender: "female" },
  { id: 14, src: "/assets/profiles/female-14.png", gender: "female" },
  { id: 15, src: "/assets/profiles/female-15.png", gender: "female" },
] as const;

export type ProfileIcon = (typeof PROFILE_ICONS)[number];

export const GENDER_BUTTONS: Record<ProfileGender, string> = {
  male: "/assets/misc-buttons/male-button.png",
  female: "/assets/misc-buttons/female-button.png",
};
