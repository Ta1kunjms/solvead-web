type Props = {
  baseFontSizeClass: string;
  brightnessMultiplier: number;
  darkMode: boolean;
  children: React.ReactNode;
};

/** Background and spacing shared by the lesson, activity and rewards pages. */
export function StudentPageFrame({ baseFontSizeClass, brightnessMultiplier, darkMode, children }: Props) {
  return (
    <main
      className={`student-page min-h-screen px-6 py-10 text-[#3f2a12] phone:px-3 phone:py-4 ${baseFontSizeClass}`}
      style={{
        backgroundColor: "#d9a55d",
        backgroundImage: darkMode
          ? "url('/assets/backgrounds/homepage-darkmode.webp')"
          : "url('/assets/backgrounds/level-background.webp')",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
        filter: `brightness(${brightnessMultiplier})`,
      }}
    >
      {children}
    </main>
  );
}
