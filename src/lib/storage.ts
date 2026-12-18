// Web: tarayıcının kendi localStorage'ı kullanılır.
export const authStorage = typeof window !== 'undefined' ? window.localStorage : undefined;
