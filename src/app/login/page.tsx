'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/auth-context'
import { cn } from '@/lib/utils'
import { AuthShell } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cardShell } from '@/lib/card-shell'

const loginSchema = z.object({
  email: z.string().email('Escribe un correo válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
})

type LoginFormData = z.infer<typeof loginSchema>

const labelClass = 'text-base font-medium text-zinc-900 dark:text-zinc-50'
const errorClass = 'mt-1.5 text-sm text-red-600 dark:text-red-400'
const invalidClass = 'border-red-500 dark:border-red-500'

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const { login } = useAuth()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  })

  const onSubmit = async (data: LoginFormData) => {
    setError('')

    const success = await login(data.email, data.password)

    if (success) {
      if (typeof window !== 'undefined') {
        const savedUser = localStorage.getItem('zonat_user')
        if (savedUser) {
          const userData = JSON.parse(savedUser)
          const isSuperAdmin =
            userData.role === 'superadmin' ||
            userData.role === 'Super Admin' ||
            userData.role === 'Super Administrador'

          const isGestorVirtual = userData.role?.toLowerCase() === 'gestor_tienda_virtual'

          if (isSuperAdmin) {
            router.push('/select-store')
          } else if (isGestorVirtual) {
            router.push('/inventory/virtual-store')
          } else {
            router.push('/reportes')
          }
        } else {
          router.push('/reportes')
        }
      } else {
        router.push('/reportes')
      }
    } else {
      setError('No pudimos iniciar sesión. Revisa el correo y la contraseña.')
    }
  }

  return (
    <AuthShell title="Iniciar sesión" subtitle="Entra con tu correo y tu contraseña">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className={cn(cardShell, 'space-y-5 p-4 md:p-6')}>
        <div>
          <label htmlFor="email" className={labelClass}>
            Correo
          </label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="tu@correo.com"
            aria-invalid={!!errors.email}
            aria-describedby={errors.email && 'email-error'}
            className={cn('mt-1.5', errors.email && invalidClass)}
            {...register('email')}
          />
          {errors.email && (
            <p id="email-error" className={errorClass}>
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="password" className={labelClass}>
            Contraseña
          </label>
          <div className="relative mt-1.5">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password && 'password-error'}
              className={cn('pr-12', errors.password && invalidClass)}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 dark:hover:text-zinc-100"
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            >
              {showPassword ? <EyeOff className="h-5 w-5" strokeWidth={1.5} /> : <Eye className="h-5 w-5" strokeWidth={1.5} />}
            </button>
          </div>
          {errors.password && (
            <p id="password-error" className={errorClass}>
              {errors.password.message}
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-base text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting && <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={1.5} aria-hidden />}
          {isSubmitting ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
    </AuthShell>
  )
}
