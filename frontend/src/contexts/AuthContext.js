import { createContext, useContext, useEffect, useState } from "react";
import api from "@/lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cached = localStorage.getItem("rh_user");
    const token = localStorage.getItem("rh_token");
    if (cached && token) {
      setUser(JSON.parse(cached));
      api.get("/auth/me").then((r) => {
        setUser(r.data);
        localStorage.setItem("rh_user", JSON.stringify(r.data));
      }).catch(() => {
        localStorage.removeItem("rh_token");
        localStorage.removeItem("rh_user");
        setUser(null);
      }).finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email, password) => {
    const res = await api.post("/auth/login", { email, password });
    localStorage.setItem("rh_token", res.data.token);
    localStorage.setItem("rh_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    try { await api.post("/auth/logout"); } catch {}
    localStorage.removeItem("rh_token");
    localStorage.removeItem("rh_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
