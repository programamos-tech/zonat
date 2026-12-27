import { useSyncExternalStore } from 'react'

const COLORS = {
  light: { cash: '#2f9e2a', transfer: '#2a78d6', axis: '#71717a', grid: 'rgba(0,0,0,0.07)', surface: '#ffffff', ink: '#27272a' },
  dark: { cash: '#3d9b3a', transfer: '#3987e5', axis: '#a1a1aa', grid: 'rgba(255,255,255,0.08)', surface: '#101012', ink: '#f4f4f5' },
}

const subscribeTheme = (onChange: () => void) => {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}
const isDark = () => document.documentElement.classList.contains('dark')

export const compactCop = (value: number) => {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 1 })}M`
  if (value >= 1_000) return `$${Math.round(value / 1_000)}k`
  return `$${Math.round(value)}`
}

/** Colores de las gráficas según el tema claro u oscuro. */
export const useChartColors = () =>
  useSyncExternalStore(subscribeTheme, isDark, () => false) ? COLORS.dark : COLORS.light
