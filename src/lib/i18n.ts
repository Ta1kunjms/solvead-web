import type { AppLanguage } from "@/lib/preferences";

type CopyKey =
  | "hudStreak"
  | "streakDays"
  | "mapLevel"
  | "mapLevelLocked"
  | "mapLevelAwaiting"
  | "mapLevelRedo"
  | "mapLockedLabel"
  | "mapOpening"
  | "mapUnlocked"
  | "hudLevels"
  | "hudStars"
  | "hudPoints"
  | "hudSummary"
  | "menuLabel"
  | "rankingsLabel"
  | "signOut"
  | "rotateTitle"
  | "rotateBody"
  | "playAnyway"
  | "noPlayersYet"
  | "loadingLabel"
  | "leaderboards"
  | "topPlayers"
  | "settings"
  | "volume"
  | "brightness"
  | "soundEffects"
  | "aboutTheGame"
  | "aboutText"
  | "researchersProfile"
  | "language"
  | "fontSize"
  | "highContrast"
  | "darkMode"
  | "defaultSize"
  | "largeSize"
  | "extraLargeSize"
  | "helpInfo"
  | "howToUse"
  | "gameMechanics"
  | "loginGuide"
  | "statusSettingsSaved"
  | "rewardCenter"
  | "growthTracker"
  | "backToMap"
  | "completedLevels"
  | "avgBestScore"
  | "recentMilestones"
  | "rewardsSummary"
  | "latestCompletedLevels"
  | "noCompletedLevels"
  | "levelLesson"
  | "lessonComingSoon"
  | "levelActivities"
  | "levelLessonCardTitle"
  | "levelActivityCardEmptyTitle"
  | "activityModalClose"
  | "activityModalNoHtml"
  | "activityModalOpenList"
  | "activityModalOpenNewTab"
  | "requiredMissions"
  | "completeRequiredActivities"
  | "noPublishedActivities"
  | "backToLevel"
  | "returnToMap"
  | "openPptResource"
  | "geometryFocus"
  | "lrn"
  | "enterLrn"
  | "saveLrn"
  | "lrnSaved"
  | "lrnAlreadyTaken";

const COPY: Record<AppLanguage, Record<CopyKey, string>> = {
  English: {
    hudStreak: "Day streak",
    streakDays: "{days}-day streak",
    mapLevel: "Level {level}",
    mapLevelLocked: "Level {level} is locked. Your teacher unlocks it after approving the previous level.",
    mapLevelAwaiting: "Level {level} is completed and awaiting your teacher's approval.",
    mapLevelRedo: "Your teacher asked you to redo Level {level}.",
    mapLockedLabel: "Locked",
    mapOpening: "Opening Level {level}…",
    mapUnlocked: "Level {level} is now unlocked!",
    hudLevels: "Levels",
    hudStars: "Stars",
    hudPoints: "Points",
    hudSummary: "Your stars, points and day streak",
    menuLabel: "Menu",
    rankingsLabel: "Rankings",
    signOut: "Sign out",
    rotateTitle: "Rotate your phone",
    rotateBody: "The map works best in landscape. Turn your phone sideways, or play in portrait.",
    playAnyway: "Play in portrait",
    noPlayersYet: "No players yet.",
    loadingLabel: "Loading…",
    leaderboards: "LEADERBOARDS",
    topPlayers: "Top 1-10 Players",
    settings: "SETTINGS",
    volume: "Volume",
    brightness: "Brightness",
    soundEffects: "Sound Effects",
    aboutTheGame: "About the Game",
    aboutText: "SolveAd is a game-inspired thesis platform where students complete map levels and activities.",
    researchersProfile: "Researchers' Profile",
    language: "Language",
    fontSize: "Font Size",
    highContrast: "High Contrast",
    darkMode: "Dark Mode",
    defaultSize: "Default",
    largeSize: "Large",
    extraLargeSize: "Extra Large",
    helpInfo: "Help & Info",
    howToUse: "How to use the app",
    gameMechanics: "Game mechanics",
    loginGuide: "Login guide",
    statusSettingsSaved: "Settings saved.",
    rewardCenter: "Reward Center",
    growthTracker: "Your Growth Tracker",
    backToMap: "Back to Map",
    completedLevels: "Completed Levels",
    avgBestScore: "Avg Best Score",
    recentMilestones: "Recent Milestones",
    rewardsSummary: "Rewards Summary",
    latestCompletedLevels: "Latest Completed Levels",
    noCompletedLevels: "No completed levels yet. Finish activities to unlock milestones.",
    levelLesson: "Lesson",
    lessonComingSoon: "Lesson coming soon",
    levelActivities: "Activities",
    levelLessonCardTitle: "Review & Learn",
    levelActivityCardEmptyTitle: "Start Activities",
    activityModalClose: "Close",
    activityModalNoHtml: "This activity does not have an HTML file yet.",
    activityModalOpenList: "Open activity list",
    activityModalOpenNewTab: "Open in new tab",
    requiredMissions: "Required Missions",
    completeRequiredActivities: "Complete all required activities to unlock the next level.",
    noPublishedActivities: "No published activities yet for this level.",
    backToLevel: "Back to Level",
    returnToMap: "Return to Map",
    openPptResource: "Open PPT Resource",
    geometryFocus: "Geometry Focus",
    lrn: "LRN (Learner Reference Number)",
    enterLrn: "Enter your LRN",
    saveLrn: "Save LRN",
    lrnSaved: "LRN saved.",
    lrnAlreadyTaken: "That LRN is already used by another account.",
  },
  Filipino: {
    hudStreak: "Sunod-sunod",
    streakDays: "{days} araw na sunod-sunod",
    mapLevel: "Antas {level}",
    mapLevelLocked: "Naka-lock ang Antas {level}. Bubuksan ito ng iyong guro pagkatapos aprubahan ang naunang antas.",
    mapLevelAwaiting: "Tapos na ang Antas {level} at naghihintay ng pag-apruba ng iyong guro.",
    mapLevelRedo: "Pinapaulit ng iyong guro ang Antas {level}.",
    mapLockedLabel: "Naka-lock",
    mapOpening: "Binubuksan ang Antas {level}…",
    mapUnlocked: "Bukas na ang Antas {level}!",
    hudLevels: "Antas",
    hudStars: "Bituin",
    hudPoints: "Puntos",
    hudSummary: "Iyong mga bituin, puntos at sunod-sunod na araw",
    menuLabel: "Menu",
    rankingsLabel: "Ranggo",
    signOut: "Mag-sign out",
    rotateTitle: "I-rotate ang iyong telepono",
    rotateBody: "Mas maganda ang mapa kapag naka-landscape. Ipihit ang telepono, o maglaro nang naka-portrait.",
    playAnyway: "Maglaro nang naka-portrait",
    noPlayersYet: "Wala pang manlalaro.",
    loadingLabel: "Naglo-load…",
    leaderboards: "LEADERBOARDS",
    topPlayers: "Nangungunang 1-10 na Manlalaro",
    settings: "SETTINGS",
    volume: "Lakas ng Tunog",
    brightness: "Liwanag",
    soundEffects: "Sound Effects",
    aboutTheGame: "Tungkol sa Laro",
    aboutText: "Ang SolveAd ay isang game-inspired na thesis platform kung saan kinukumpleto ng mga estudyante ang mga level at aktibidad sa mapa.",
    researchersProfile: "Profile ng mga Researcher",
    language: "Wika",
    fontSize: "Laki ng Font",
    highContrast: "Mataas na Contrast",
    darkMode: "Dark Mode",
    defaultSize: "Default",
    largeSize: "Malaki",
    extraLargeSize: "Sobrang Laki",
    helpInfo: "Tulong at Impormasyon",
    howToUse: "Paano gamitin ang app",
    gameMechanics: "Mekaniks ng laro",
    loginGuide: "Gabay sa pag-login",
    statusSettingsSaved: "Na-save ang settings.",
    rewardCenter: "Sentro ng Gantimpala",
    growthTracker: "Iyong Growth Tracker",
    backToMap: "Bumalik sa Mapa",
    completedLevels: "Nakumpletong Levels",
    avgBestScore: "Average na Pinakamataas na Iskor",
    recentMilestones: "Pinakabagong Milestones",
    rewardsSummary: "Buod ng Gantimpala",
    latestCompletedLevels: "Pinakahuling Nakumpletong Levels",
    noCompletedLevels: "Wala pang nakumpletong level. Tapusin ang activities para makakuha ng milestones.",
    levelLesson: "Aralin",
    lessonComingSoon: "Paparating pa lang ang aralin",
    levelActivities: "Mga Aktibidad",
    levelLessonCardTitle: "Balikan at Matuto",
    levelActivityCardEmptyTitle: "Simulan ang Mga Aktibidad",
    activityModalClose: "Isara",
    activityModalNoHtml: "Wala pang HTML file ang aktibidad na ito.",
    activityModalOpenList: "Buksan ang listahan ng aktibidad",
    activityModalOpenNewTab: "Buksan sa bagong tab",
    requiredMissions: "Mga Kailangang Mission",
    completeRequiredActivities: "Tapusin ang lahat ng kailangang aktibidad para ma-unlock ang susunod na level.",
    noPublishedActivities: "Wala pang na-publish na activities para sa level na ito.",
    backToLevel: "Bumalik sa Level",
    returnToMap: "Bumalik sa Mapa",
    openPptResource: "Buksan ang PPT Resource",
    geometryFocus: "Pokos sa Geometry",
    lrn: "LRN (Learner Reference Number)",
    enterLrn: "Ilagay ang iyong LRN",
    saveLrn: "I-save ang LRN",
    lrnSaved: "Na-save ang LRN.",
    lrnAlreadyTaken: "Ang LRN na iyon ay ginagamit na ng ibang account.",
  },
};

export function getCopy(language: AppLanguage): Record<CopyKey, string> {
  return COPY[language] ?? COPY.English;
}

/** Fills `{name}` placeholders in a copy string. */
export function formatCopy(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
