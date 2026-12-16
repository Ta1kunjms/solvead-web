"use client";

// Home-map panels and modals, moved out of src/app/page.tsx (markup unchanged).
import Image from "next/image";
import type { getCopy } from "@/lib/i18n";

type Copy = ReturnType<typeof getCopy>;

type ResearcherProfile = {
  id: string;
  name: string;
  role: string;
  school: string;
  email: string;
  description: string;
  image: string;
};

const RESEARCHER_PROFILES: ResearcherProfile[] = [
  {
    id: "researcher-1",
    name: "Trisha Krisbiene M. Batiancila",
    role: "BSEd Mathematics",
    school: "Mindanao State University General Santos",
    email: "trishakrisbiene.batiancila@msugensan.edu.ph",
    description: "Focuses on game-integrated classroom learning designs for better student engagement.",
    image: "/assets/researchers/researcher-1.jpg",
  },
  {
    id: "researcher-2",
    name: "Irene Mae B. Lastrella",
    role: "BSEd Mathematics",
    school: "Mindanao State University General Santos",
    email: "irenemae.lastrella@msugensan.edu.ph",
    description: "Handles assessment flow and learner analytics alignment for level progression.",
    image: "/assets/researchers/researcher-3.png",
  },
  {
    id: "researcher-3",
    name: "Windl Chris Sam C. Perocho",
    role: "BSEd Mathematics",
    school: "Mindanao State University General Santos",
    email: "windlchrissam.perocho@msugensan.edu.ph",
    description: "Builds gameplay and reward systems with accessibility and clear learner feedback.",
    image: "/assets/researchers/researcher-2.jpg",
  },
];

export function HelpPanel({ copy }: { copy: Copy }) {
  return (
    <div className="panel-card absolute top-20 right-[max(1rem,env(safe-area-inset-right))] z-40 max-h-[calc(100dvh-5.5rem)] w-[min(92vw,360px)] overflow-y-auto p-4 phone:top-[3.75rem] phone:right-[max(0.5rem,env(safe-area-inset-right))] phone:max-h-[calc(100dvh-4.25rem)]">
      <h3 className="ribbon-title text-lg text-[#543617]">{copy.helpInfo}</h3>
      <div className="mt-3 space-y-3 text-xs font-semibold text-[#5f4426]">
        <div>
          <p className="font-black text-[#4f3415]">{copy.howToUse}</p>
          <p>Login, choose male or female, pick a profile icon if first-time, and click map levels to start activities.</p>
        </div>
        <div>
          <p className="font-black text-[#4f3415]">{copy.gameMechanics}</p>
          <p>Each numbered map icon is a level. Hover to preview and click to open the level activity.</p>
        </div>
        <div>
          <p className="font-black text-[#4f3415]">{copy.loginGuide}</p>
          <p>Use Gmail for OAuth login, or register using first name, last name, LRN, and password.</p>
        </div>
      </div>
    </div>
  );
}

export function ResearchersModal({ isMobileViewport, onClose }: { isMobileViewport: boolean; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        style={isMobileViewport ? { transform: "scale(0.5)", transformOrigin: "center" } : undefined}
        className="relative w-full max-w-5xl rounded-2xl border-4 border-[#c9a670] bg-gradient-to-b from-[#f7e9c8] via-[#e7c98e] to-[#d7a95f] p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Researchers profile"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full bg-[#f7e2b7] w-10 h-10 flex items-center justify-center text-[#5a3818] font-bold text-lg shadow hover:bg-[#f1d5a0] transition"
          aria-label="Close profile modal"
        >
          ✕
        </button>

        <div className="text-center mb-6">
          <h2 className="ribbon-title text-2xl text-[#533414]">RESEARCH TEAM</h2>
          <p className="mt-1 text-sm font-semibold text-[#6b4827]">Meet the minds behind SOLVEAD</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {RESEARCHER_PROFILES.map((researcher) => (
            <article
              key={researcher.id}
              className="bg-white/70 rounded-xl border-2 border-[#b3894d] p-4 text-center hover:scale-105 transition-transform"
            >
              <Image
                src={researcher.image}
                alt={researcher.name}
                width={120}
                height={120}
                className="mx-auto h-24 w-24 rounded-full border-4 border-[#e6c78a] object-cover shadow-lg"
              />
              <p className="mt-3 text-base font-black text-[#5b3717]">{researcher.name}</p>
              <p className="text-sm font-semibold text-[#6c4827]">{researcher.role}</p>
              <p className="mt-1 text-xs font-medium text-[#8a6a3d]">{researcher.school}</p>
              <p className="mt-3 text-xs font-semibold text-[#5a3d16] leading-relaxed">{researcher.description}</p>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AboutGameModal({ isMobileViewport, onClose }: { isMobileViewport: boolean; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-3 sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        style={isMobileViewport ? { transform: "scale(0.5)", transformOrigin: "center" } : undefined}
        className="relative w-[90vw] max-w-4xl rounded-2xl border-4 border-[#c9a670] bg-gradient-to-b from-[#f7e9c8] via-[#e7c98e] to-[#d7a95f] p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="About the Game"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 rounded-full bg-[#f7e2b7] w-8 h-8 flex items-center justify-center text-[#5a3818] font-bold shadow hover:bg-[#f1d5a0] transition"
          aria-label="Close about modal"
        >
          ✕
        </button>

        <div className="text-center mb-6">
          <h2 className="ribbon-title text-2xl text-[#533414]">ABOUT THE GAME</h2>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white/60 rounded-xl border-2 border-[#b3894d] p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-2xl">📐</span>
              <h3 className="ribbon-title text-lg text-[#4f3313]">Game Overview</h3>
            </div>
            <p className="text-sm font-semibold text-[#5a3d16] leading-relaxed">
              SOLVEAD is a Peace-Embedded Gamified Learning Tool (PEGLT) developed to facilitate the acquisition of Grade 9 first-quarter Geometry competencies through a structured, interactive, and mastery-driven digital environment. The game comprises fifteen progressively sequenced levels, each integrating discussion, guided activities, and assessment components to ensure coherent knowledge construction and skill reinforcement. Advancement is contingent upon demonstrated mastery.
            </p>
          </div>

          <div className="bg-white/60 rounded-xl border-2 border-[#b3894d] p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-2xl">💡</span>
              <h3 className="ribbon-title text-lg text-[#4f3313]">Objectives</h3>
            </div>
            <p className="text-sm font-semibold text-[#5a3d16] leading-relaxed">
              The primary objective of SOLVEAD is to holistically develop learners by integrating cognitive and socio-emotional dimensions of learning. It aims to deepen students&apos; conceptual understanding of Geometry while cultivating peace awareness, including conflict prevention, resolution, and mediation skills.
            </p>
          </div>

          <div className="bg-white/60 rounded-xl border-2 border-[#b3894d] p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-2xl">📊</span>
              <h3 className="ribbon-title text-lg text-[#4f3313]">Game Structure</h3>
            </div>
            <p className="text-sm font-semibold text-[#5a3d16] leading-relaxed">
              SOLVEAD uses a level-based progression system with fifteen stages, each with conceptual discussion, interactive application, and formative assessment. Gamification elements, rewards, point systems, and immediate feedback enhance motivation and support learner autonomy.
            </p>
          </div>

          <div className="bg-white/60 rounded-xl border-2 border-[#b3894d] p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-2xl">🕊️</span>
              <h3 className="ribbon-title text-lg text-[#4f3313]">Peace Education</h3>
            </div>
            <p className="text-sm font-semibold text-[#5a3d16] leading-relaxed">
              Aligned with UNESCO IBE framework, SOLVEAD integrates peace education principles through scenario-based narratives that emphasize conflict prevention, resolution, and mediation skills, fostering a respectful and collaborative learning environment.
            </p>
          </div>
        </div>

        <div className="mt-4 text-center text-xs font-semibold text-[#6b4a22]">
          Version {new Date().getFullYear()} Taikun. All rights reserved.
        </div>
      </div>
    </div>
  );
}
