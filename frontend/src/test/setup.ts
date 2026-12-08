import '@testing-library/jest-dom/vitest';

const localStorageMock = {
  getItem: (key: string) => {
    const value = localStorageMock.store[key];
    return value ?? null;
  },

  setItem: (key: string, value: string) => {
    localStorageMock.store[key] = value;
  },

  removeItem: (key: string) => {
    delete localStorageMock.store[key];
  },

  clear: () => {
    localStorageMock.store = {};
  },

  store: {} as Record<string, string>,
};

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
});