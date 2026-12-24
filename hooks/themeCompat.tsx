import React from 'react';
const Theme = { dark: true, colors: { primary: '#fff', background: '#000', card: '#000', text: '#fff', border: '#333', notification: '#fff' } };
export const DarkTheme = Theme;
export const DefaultTheme = Theme;
export const ThemeProvider = ({children}) => children;
export const useTheme = () => Theme;
