import { create } from 'zustand';
import type { DemoStep } from '../types';

export interface Toast { id: number; tone: 'info' | 'warn' | 'crit' | 'ok'; title: string; body?: string }

interface LiveState {
  connected: boolean;
  toasts: Toast[];
  demoSteps: DemoStep[];
  demoOpen: boolean;
  setConnected: (v: boolean) => void;
  toast: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
  addDemoStep: (s: DemoStep) => void;
  clearDemo: () => void;
  setDemoOpen: (v: boolean) => void;
}

let nextId = 1;

export const useLiveStore = create<LiveState>((set, get) => ({
  connected: false,
  toasts: [],
  demoSteps: [],
  demoOpen: false,
  setConnected: (connected) => set({ connected }),
  toast: (t) => {
    const id = nextId++;
    set({ toasts: [...get().toasts.slice(-3), { ...t, id }] });
    setTimeout(() => get().dismiss(id), t.tone === 'crit' ? 12000 : 6000);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  addDemoStep: (s) => set({ demoSteps: s.step === 1 ? [s] : [...get().demoSteps, s], demoOpen: true }),
  clearDemo: () => set({ demoSteps: [], demoOpen: false }),
  setDemoOpen: (demoOpen) => set({ demoOpen }),
}));
