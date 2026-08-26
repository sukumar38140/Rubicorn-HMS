import { createContext, useContext, useState } from "react";

const STRINGS = {
  en: {
    dashboard: "Dashboard", new_patient: "New Patient", patients: "Patients", opd: "OPD Queue",
    appointments: "Appointments", ipd: "IPD / Beds", lab: "Laboratory", pharmacy: "Pharmacy",
    billing: "Billing", reports: "Reports", staff: "Staff & Users", attendance: "Attendance",
    insurance: "Insurance", logout: "Logout", welcome: "Welcome",
  },
  te: {
    dashboard: "డాష్‌బోర్డ్", new_patient: "కొత్త పేషెంట్", patients: "పేషెంట్లు", opd: "OPD క్యూ",
    appointments: "అపాయింట్‌మెంట్లు", ipd: "IPD / బెడ్లు", lab: "ల్యాబ్", pharmacy: "ఫార్మసీ",
    billing: "బిల్లింగ్", reports: "నివేదికలు", staff: "సిబ్బంది", attendance: "హాజరు",
    insurance: "ఇన్సూరెన్స్", logout: "లాగ్ అవుట్", welcome: "స్వాగతం",
  }
};

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(localStorage.getItem("rh_lang") || "en");
  const set = (l) => { localStorage.setItem("rh_lang", l); setLang(l); };
  const t = (k) => STRINGS[lang]?.[k] || STRINGS.en[k] || k;
  return <I18nContext.Provider value={{ lang, t, setLang: set }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
