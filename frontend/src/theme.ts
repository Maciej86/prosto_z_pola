import { createTheme, type MantineColorsTuple } from '@mantine/core';

// Paleta przeniesiona z theme/styles.css (estetyka editorial / organic)
const forest: MantineColorsTuple = [
  '#f0f5f1', '#e0eae3', '#bfd3c8', '#9bbcaa', '#7da890',
  '#6a9b80', '#5f9577', '#4d8064', '#426f57', '#21402c',
];

const tomato: MantineColorsTuple = [
  '#fdeeea', '#f9d9d0', '#f1b1a1', '#ea866d', '#e46245',
  '#e14b2c', '#d9482b', '#c13d22', '#a8341c', '#8e2a15',
];

const honey: MantineColorsTuple = [
  '#fdf6e3', '#f9e9bf', '#f2d27f', '#ecbc44', '#e7aa1d',
  '#e0a219', '#cf9114', '#ab7610', '#875c0c', '#6a4708',
];

export const theme = createTheme({
  primaryColor: 'tomato',
  primaryShade: 6,
  colors: { forest, tomato, honey },
  fontFamily: "'Hanken Grotesk', system-ui, sans-serif",
  headings: {
    fontFamily: "'Fraunces', Georgia, serif",
    fontWeight: '600',
  },
  defaultRadius: 'md',
  // wartości pomocnicze dostępne przez theme.other.*
  other: {
    paper: '#F4EFE3',
    paper2: '#ECE4D2',
    ink: '#20271F',
    cream: '#FBF8F0',
    line: '#D9CFB8',
    moss: '#6F8C5A',
  },
});
