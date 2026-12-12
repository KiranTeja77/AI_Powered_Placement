import type { ReactNode } from 'react'
import { FileSearch, ListChecks, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'
import { Logo } from '@/components/brand/Logo'

interface AuthLayoutProps {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

const POINTS = [
  {
    icon: FileSearch,
    title: 'Resume skill-gap analysis',
    text: 'See which skills a role needs and where your resume shows them.',
  },
  {
    icon: ShieldCheck,
    title: 'Secure online assessments',
    text: 'Clear rules and consent before a test, and alerts that are for review, not proof.',
  },
  {
    icon: ListChecks,
    title: 'Drive eligibility and shortlists',
    text: 'Official criteria checked in the open, with missing data marked unknown.',
  },
] as const

/** The brand panel: the one place in the app where a large tinted area is allowed. */
function BrandPanel() {
  return (
    <aside className="hidden border-r border-border bg-brand-panel lg:col-span-5 lg:flex lg:min-h-screen lg:flex-col lg:px-12 lg:py-8">
      <Link to="/" aria-label="PlaceWise home" className="w-fit">
        <Logo />
      </Link>
      <div className="my-auto max-w-md py-12">
        <p className="text-auth font-semibold text-text">
          Placement preparation for every department
        </p>
        <p className="mt-3 text-base text-text-muted">
          One place to prepare, practise and be considered for campus drives.
        </p>
        <ul className="mt-8 grid gap-5">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="text-base font-medium text-text">{title}</p>
                <p className="mt-0.5 text-sm text-text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-sm text-text-muted">
        For students, faculty and the training &amp; placement cell
      </p>
    </aside>
  )
}

/**
 * Two columns from 1024 px: a light brand panel and the form. Below that, a compact brand bar and
 * the form. No gradient, pattern or image.
 */
export function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  return (
    <div data-auth-layout className="min-h-screen bg-surface lg:grid lg:grid-cols-12">
      <BrandPanel />
      <header className="flex h-[56px] items-center border-b border-border bg-brand-panel px-4 lg:hidden">
        <Link to="/" aria-label="PlaceWise home">
          <Logo />
        </Link>
      </header>
      <main className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-7 lg:min-h-screen lg:py-12">
        <div className="mx-auto w-full max-w-[400px] [&_input]:h-[40px]! [&_button[role=combobox]]:h-[40px]!">
          <h1 className="text-xl font-semibold text-text">{title}</h1>
          {description && <p className="mt-2 text-base text-text-muted">{description}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 text-base text-text-muted">{footer}</div>}
          <p className="mt-8 text-sm text-text-muted">
            Having trouble signing in? Contact your T&amp;P office.
          </p>
        </div>
      </main>
    </div>
  )
}

/** Form-level error summary shown above the submit button. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-sm border border-danger px-3 py-2 text-base text-danger">
      {message}
    </p>
  )
}
