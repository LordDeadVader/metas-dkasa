/**
 * Marca do app — troque aqui nome, cores, fonte e logo.
 * Depois de trocar `public/brand/logo.png` (1024x1024), rode `npm run icons`.
 * As cores do manifest do PWA também saem deste arquivo (ver vite.config.ts).
 */
export const brand = {
  appName: 'Metas DKasa',
  shortName: 'DKasa',
  description: 'Planejamento financeiro do casal: dívidas, gastos, poupança, renda e patrimônio.',
  /** Cor principal (botões, destaques). */
  primary: '#10b981',
  /** Cor secundária (gráficos, acentos). */
  secondary: '#6366f1',
  /** Cor de fundo do tema escuro — também usada no splash e na barra do sistema. */
  darkBackground: '#0b1120',
  lightBackground: '#f8fafc',
  /** Família da fonte. Para trocar, instale outra @fontsource e ajuste src/main.tsx. */
  fontFamily: "'Inter Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  /** Caminho da logo dentro de /public. */
  logo: 'brand/logo.svg',
} as const;

export type Brand = typeof brand;
