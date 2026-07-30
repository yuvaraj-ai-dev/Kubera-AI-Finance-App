const tintColorLight = '#10b981'; // Emerald
const tintColorDark = '#10b981';

export default {
  light: {
    text: '#0f172a', // slate-900
    textSecondary: '#64748b', // slate-500
    background: '#f8fafc', // slate-50
    surface: '#ffffff',
    surfaceLight: '#f1f5f9',
    border: '#e2e8f0',
    primary: '#10b981',
    secondary: '#f59e0b',
    danger: '#ef4444',
    tint: tintColorLight,
    tabIconDefault: '#94a3b8',
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: '#f8fafc', // slate-50
    textSecondary: '#94a3b8', // slate-400
    background: '#0d0f12', // deep dark slate
    surface: '#151922', // slate card
    surfaceLight: '#1f2533',
    border: '#262f40',
    primary: '#10b981', // emerald
    secondary: '#f59e0b', // gold/amber
    danger: '#ef4444', // rose red
    tint: tintColorDark,
    tabIconDefault: '#475569',
    tabIconSelected: tintColorDark,
  },
};

