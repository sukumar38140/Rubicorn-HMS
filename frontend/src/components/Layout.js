import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import {
  LayoutDashboard, Users, Stethoscope, Calendar, BedDouble,
  FlaskConical, Pill, ReceiptIndianRupee, BarChart3, UserCog, LogOut, Heart, Menu, X, ClipboardCheck, UserPlus
} from "lucide-react";
import { useState } from "react";

const NAV = [
  { to: "/", key: "dashboard", icon: LayoutDashboard, roles: "all" },
  { to: "/patients/new", key: "new_patient", icon: UserPlus, roles: ["admin","frontdesk","doctor","nurse"] },
  { to: "/patients", key: "patients", icon: Users, roles: "all" },
  { to: "/opd", key: "opd", icon: Stethoscope, roles: ["admin","doctor","frontdesk","nurse"] },
  { to: "/appointments", key: "appointments", icon: Calendar, roles: ["admin","doctor","frontdesk"] },
  { to: "/ipd", key: "ipd", icon: BedDouble, roles: ["admin","doctor","nurse"] },
  { to: "/lab", key: "lab", icon: FlaskConical, roles: ["admin","doctor","labtech"] },
  { to: "/pharmacy", key: "pharmacy", icon: Pill, roles: ["admin","pharmacist","doctor"] },
  { to: "/billing", key: "billing", icon: ReceiptIndianRupee, roles: ["admin","frontdesk"] },
  { to: "/reports", key: "reports", icon: BarChart3, roles: ["admin","doctor"] },
  { to: "/staff", key: "staff", icon: UserCog, roles: ["admin"] },
  { to: "/attendance", key: "attendance", icon: ClipboardCheck, roles: "all" },
  { to: "/insurance", key: "insurance", icon: ClipboardCheck, roles: ["admin","frontdesk"] },
];

const roleBadgeColor = {
  admin: "bg-blue-100 text-blue-800",
  doctor: "bg-blue-100 text-blue-800",
  frontdesk: "bg-amber-100 text-amber-800",
  pharmacist: "bg-emerald-100 text-emerald-800",
  labtech: "bg-violet-100 text-violet-800",
  nurse: "bg-pink-100 text-pink-800",
};

export default function Layout() {
  const { user, logout } = useAuth();
  const { lang, setLang, t } = useI18n();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);

  const visibleNav = NAV.filter(n => n.roles === "all" || n.roles.includes(user?.role));

  const onLogout = async () => {
    await logout();
    nav("/login");
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar - desktop */}
      <aside className="hidden lg:flex flex-col w-64 fixed inset-y-0 left-0" style={{ backgroundColor: "#1e40af" }}>
        <div className="px-6 py-6 border-b border-white/10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center">
            <Heart className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-white font-display font-semibold text-lg leading-tight">Rubicorn HMS</div>
            <div className="text-white/60 text-xs">Hospital Management</div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleNav.map(({ to, key, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/"} data-testid={`nav-${key}`}
              className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}>
              <Icon className="w-4 h-4" />
              <span>{t(key)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-white/10">
          <button onClick={onLogout} data-testid="logout-btn" className="sidebar-link w-full text-left">
            <LogOut className="w-4 h-4" />
            <span>{t("logout")}</span>
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-4 py-3 bg-white border-b">
        <div className="flex items-center gap-2">
          <button onClick={() => setOpen(!open)} data-testid="mobile-menu-btn">
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <span className="font-display font-semibold text-blue-900">Rubicorn HMS</span>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full ${roleBadgeColor[user?.role]}`}>{user?.role}</span>
      </div>
      {open && (
        <div className="lg:hidden fixed inset-0 z-30 bg-black/40" onClick={() => setOpen(false)}>
          <aside className="w-64 h-full flex flex-col" style={{ backgroundColor: "#1e40af" }} onClick={e => e.stopPropagation()}>
            <div className="px-6 py-6 border-b border-white/10 mt-12">
              <div className="text-white font-display font-semibold">Rubicorn HMS</div>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {visibleNav.map(({ to, key, icon: Icon }) => (
                <NavLink key={to} to={to} end={to === "/"} onClick={() => setOpen(false)}
                  className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}>
                  <Icon className="w-4 h-4" />
                  <span>{t(key)}</span>
                </NavLink>
              ))}
              <button onClick={onLogout} className="sidebar-link w-full text-left">
                <LogOut className="w-4 h-4" /> {t("logout")}
              </button>
            </nav>
          </aside>
        </div>
      )}

      <main className="flex-1 lg:ml-64 pt-12 lg:pt-0 min-h-screen">
        <header className="hidden lg:flex items-center justify-between px-8 py-4 bg-white border-b border-slate-100">
          <div>
            <h1 className="font-display font-semibold text-xl text-slate-900">Rubicorn Hospital</h1>
            <p className="text-xs text-slate-500">Madanapalle, Andhra Pradesh • Hospital Management System</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setLang(lang === "en" ? "te" : "en")} className="text-xs px-3 py-1.5 border rounded-full hover:bg-slate-50" data-testid="lang-toggle">
              {lang === "en" ? "తెలుగు" : "English"}
            </button>
            <div className="text-right">
              <div className="text-sm font-medium text-slate-900" data-testid="user-name">{user?.name}</div>
              <span className={`inline-block text-xs px-2 py-0.5 rounded-full ${roleBadgeColor[user?.role]}`} data-testid="user-role">{user?.role}</span>
            </div>
            <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center font-semibold">
              {user?.name?.[0]?.toUpperCase()}
            </div>
          </div>
        </header>
        <div className="p-6 lg:p-8 max-w-screen-2xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
