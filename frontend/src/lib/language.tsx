"use client";

import { createContext, ReactNode, useContext, useEffect, useState } from "react";

export interface LanguageOption {
  code: string;
  label: string;
  aiName: string;
  speechLang: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en", label: "English", aiName: "English", speechLang: "en-IN" },
  { code: "hi", label: "हिन्दी (Hindi)", aiName: "Hindi", speechLang: "hi-IN" },
  { code: "bn", label: "বাংলা (Bengali)", aiName: "Bengali", speechLang: "bn-IN" },
  { code: "ta", label: "தமிழ் (Tamil)", aiName: "Tamil", speechLang: "ta-IN" },
  { code: "te", label: "తెలుగు (Telugu)", aiName: "Telugu", speechLang: "te-IN" },
  { code: "mr", label: "मराठी (Marathi)", aiName: "Marathi", speechLang: "mr-IN" },
];

const UI_TEXT: Record<string, { careerFinder: string; mentorsPeers: string; documents: string; progress: string; startCta: string }> = {
  en: {
    careerFinder: "Career Finder",
    mentorsPeers: "Mentors & Peers",
    documents: "My Documents",
    progress: "My Progress",
    startCta: "Find My Best Career (Free)",
  },
  hi: {
    careerFinder: "करियर खोजें",
    mentorsPeers: "मेंटर और साथी",
    documents: "मेरे दस्तावेज़",
    progress: "मेरी प्रगति",
    startCta: "मेरा सही करियर जानें (मुफ़्त)",
  },
  bn: {
    careerFinder: "ক্যারিয়ার খুঁজুন",
    mentorsPeers: "মেন্টর ও সহপাঠী",
    documents: "আমার নথিপত্র",
    progress: "আমার অগ্রগতি",
    startCta: "সেরা ক্যারিয়ার খুঁজুন (বিনামূল্যে)",
  },
  ta: {
    careerFinder: "தொழில் வழிகாட்டி",
    mentorsPeers: "வழிகாட்டிகள் & நண்பர்கள்",
    documents: "என் ஆவணங்கள்",
    progress: "என் முன்னேற்றம்",
    startCta: "சிறந்த தொழிலைக் கண்டறியவும்",
  },
  te: {
    careerFinder: "కెరీర్ గైడ్",
    mentorsPeers: "మెంటర్లు & మిత్రులు",
    documents: "నా డాక్యుమెంట్లు",
    progress: "నా పురోగతి",
    startCta: "నా బెస్ట్ కెరీర్ కనుగొనండి",
  },
  mr: {
    careerFinder: "करिअर शोधा",
    mentorsPeers: "मेंटर आणि मित्र",
    documents: "माझी कागदपत्रे",
    progress: "माझी प्रगती",
    startCta: "योग्य करिअर निवडा (मोफत)",
  },
};

interface LanguageContextValue {
  language: LanguageOption;
  setLanguageCode: (code: string) => void;
  t: (typeof UI_TEXT)["en"];
}

const LanguageContext = createContext<LanguageContextValue>({
  language: SUPPORTED_LANGUAGES[0],
  setLanguageCode: () => {},
  t: UI_TEXT.en,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<LanguageOption>(SUPPORTED_LANGUAGES[0]);

  useEffect(() => {
    const saved = localStorage.getItem("youtho_language");
    const found = SUPPORTED_LANGUAGES.find((l) => l.code === saved);
    if (found) setLanguage(found);
  }, []);

  function setLanguageCode(code: string) {
    const found = SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0];
    setLanguage(found);
    localStorage.setItem("youtho_language", found.code);
  }

  return (
    <LanguageContext.Provider value={{ language, setLanguageCode, t: UI_TEXT[language.code] || UI_TEXT.en }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
