/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { getMyProfile } from "../features/user/api/userService";
import { getMe, logoutUser } from "../features/auth/api/authService";
import sessionManager from "../services/sessionManager";
import { createLogger } from "../utils/logger";

const log = createLogger("UserContext");
const UserContext = createContext(null);

/**
 * @hook useUser
 * @description Hook untuk mengakses data user global dan fungsi refresh.
 */
export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
};

/**
 * @component UserProvider
 * @description Provider untuk mengelola state user secara global dan menghindari multiple API calls.
 *
 * Bootstrap sesi memakai GET /auth/me. Cookie HttpOnly dikirim otomatis;
 * jika access token sudah kedaluwarsa, apiFetch akan mencoba refresh sekali.
 */
export const UserProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [session, setSession] = useState(null);

  const fetchUser = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const authResponse = await getMe();
      const authData = authResponse?.data;

      if (authData?.csrfToken) {
        sessionManager.setCsrfToken(authData.csrfToken);
      }
      const metadata = sessionManager.updateSessionMetadata(authData);
      setSession(metadata || sessionManager.getSessionMetadata());

      let userData = authData?.user || null;

      try {
        const profileResponse = await getMyProfile();
        if (profileResponse?.status === "success") {
          userData = profileResponse.data;
        }
      } catch (profileError) {
        if (profileError?.status === 401) throw profileError;
        // Gangguan jaringan pada profil tidak boleh menghapus sesi yang valid.
        log.warn("Gagal memuat profil lengkap:", profileError.message);
      }

      if (!userData) {
        setUser(null);
        return;
      }

      if (
        userData.userStatus &&
        userData.userStatus !== "ACTIVE" &&
        userData.userStatus !== "FREE"
      ) {
        log.warn(`Akun berstatus ${userData.userStatus}, sesi diakhiri.`);
        await logoutUser();
        setUser(null);
        setSession(null);
        window.location.assign(`/login?status=${encodeURIComponent(userData.userStatus)}`);
        return;
      }

      setUser(userData);
    } catch (err) {
      if (err?.status !== 401) {
        log.warn("Gagal memuat sesi:", err.message);
      }
      setUser(null);
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  useEffect(() => {
    const handleCleanup = () => {
      setUser(null);
      setSession(null);
    };
    const handleSessionUpdated = (event) => {
      setSession(event.detail || sessionManager.getSessionMetadata());
    };

    window.addEventListener("wesign:auth-cleanup", handleCleanup);
    window.addEventListener("wesign:session-updated", handleSessionUpdated);

    return () => {
      window.removeEventListener("wesign:auth-cleanup", handleCleanup);
      window.removeEventListener("wesign:session-updated", handleSessionUpdated);
    };
  }, []);

  /**
   * @function refreshUser
   * @description Memaksa update data user (misal setelah edit profil/avatar).
   */
  const refreshUser = useCallback(async () => {
    await fetchUser();
  }, [fetchUser]);

  /**
   * @function clearUser
   * @description Membersihkan state user (saat logout).
   */
  const clearUser = useCallback(() => {
    setUser(null);
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      setUser,
      loading,
      error,
      session,
      refreshUser,
      clearUser,
    }),
    [user, loading, error, session, refreshUser, clearUser]
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
};

export default UserContext;
