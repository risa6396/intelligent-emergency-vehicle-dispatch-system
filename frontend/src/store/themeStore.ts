import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ThemeState {
  theme: 'dark' | 'light';
  toggle: () => void;
}

const apply = (t: 'dark' | 'light') => document.documentElement.classList.toggle('dark', t === 'dark');

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      toggle: () => {
        const next = get().theme === 'dark' ? 'light' : 'dark';
        apply(next);
        set({ theme: next });
      },
    }),
    { name: 'ievds-theme', onRehydrateStorage: () => (s) => s && apply(s.theme) },
  ),
);
