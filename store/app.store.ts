import { create } from 'zustand';

interface AppState {
  colorTheme: 'green' | 'red';
  setColorTheme: (theme: 'green' | 'red') => void;
  toggleColorTheme: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  colorTheme: 'green',
  setColorTheme: (theme) => set({ colorTheme: theme }),
  toggleColorTheme: () =>
    set((state) => ({ colorTheme: state.colorTheme === 'green' ? 'red' : 'green' })),
}));
