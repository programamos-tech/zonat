import type { ReactNode } from 'react'
import { LoginThemeToggle } from '@/components/auth/login-theme-toggle'
import { cn } from '@/lib/utils'

/** Base de las pantallas sin menú: inicio de sesión y selección de tienda. */
export function AuthShell({
  title,
  subtitle,
  wide,
  children,
}: {
  title: string
  subtitle: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <div
      data-auth-page
      className="flex min-h-dvh flex-col bg-white px-4 text-zinc-900 dark:bg-neutral-950 dark:text-zinc-100"
    >
      <div className="flex shrink-0 justify-end pt-4">
        <LoginThemeToggle />
      </div>

      <main className={cn('mx-auto flex w-full flex-1 flex-col justify-center py-8', wide ? 'max-w-3xl' : 'max-w-md')}>
        <header className="mb-6 flex flex-col items-center text-center md:mb-8">
          <img src="/zonat-logo.png" alt="ZONA T" className="h-20 w-20 object-contain" />
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{title}</h1>
          <p className="mt-1 text-base text-zinc-500 dark:text-zinc-400">{subtitle}</p>
        </header>
        {children}
      </main>

      <footer className="flex shrink-0 items-center justify-center gap-3 pb-6 text-xs text-zinc-500">
        <span>Powered by</span>
        <span className="flex flex-col items-center gap-1">
          {/* El logo es blanco: en modo claro se invierte */}
          <img src="/berea.png" alt="Berea" width={320} height={70} className="h-4 w-auto opacity-70 invert dark:invert-0" />
          <span className="whitespace-nowrap text-[6px] uppercase leading-none">Sistemas comerciales</span>
        </span>
      </footer>
    </div>
  )
}
