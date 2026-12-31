import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ApiError, apiFetch } from "@/lib/api";
import { useShop } from "@/store/shop";

export type AuthAddress = {
  _id?: string;
  label?: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
  isDefault?: boolean;
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatar?: string;
  role: "customer" | "admin";
  addresses: AuthAddress[];
  createdAt?: string;
};

type AuthResponse = { token: string; user: AuthUser };
type MeResponse = { user: AuthUser };

type AuthState = {
  token: string | null;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (name: string, email: string, password: string) => Promise<AuthUser>;
  loginWithGoogle: (credential: string) => Promise<AuthUser>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  updateProfile: (input: { name?: string; phone?: string }) => Promise<AuthUser>;
};

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,

      login: async (email, password) => {
        const data = await apiFetch<AuthResponse>("/auth/login", {
          method: "POST",
          body: { email, password },
        });
        set({ token: data.token, user: data.user });
        void useShop.getState().loadUserCart(data.token, data.user.id, { mergeGuest: true });
        return data.user;
      },

      register: async (name, email, password) => {
        const data = await apiFetch<AuthResponse>("/auth/register", {
          method: "POST",
          body: { name, email, password },
        });
        set({ token: data.token, user: data.user });
        void useShop.getState().loadUserCart(data.token, data.user.id, { mergeGuest: true });
        return data.user;
      },

      loginWithGoogle: async (credential) => {
        const data = await apiFetch<AuthResponse>("/auth/google", {
          method: "POST",
          body: { credential },
        });
        set({ token: data.token, user: data.user });
        void useShop.getState().loadUserCart(data.token, data.user.id, { mergeGuest: true });
        return data.user;
      },

      logout: () => {
        // Wipe the previous account's cart/order views from this browser so the
        // next person on this device cannot see them.
        useShop.getState().clearForLogout();
        set({ token: null, user: null });
      },

      refreshMe: async () => {
        const token = get().token;
        if (!token) return;
        try {
          const data = await apiFetch<MeResponse>("/auth/me", { token });
          set({ user: data.user });
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            useShop.getState().clearForLogout();
            set({ token: null, user: null });
          }
        }
      },

      updateProfile: async (input) => {
        const token = get().token;
        if (!token) throw new ApiError("Not signed in", 401);
        const data = await apiFetch<MeResponse>("/auth/profile", {
          method: "PUT",
          token,
          body: input,
        });
        set({ user: data.user });
        return data.user;
      },
    }),
    {
      name: "k2-auth",
      partialize: (state) => ({ token: state.token, user: state.user }),
      onRehydrateStorage: () => (state) => {
        // Restore the signed-in user's own cart after a page refresh.
        if (state?.token && state.user?.id) {
          void useShop.getState().loadUserCart(state.token, state.user.id);
        }
      },
    },
  ),
);
