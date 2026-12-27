import { Logo } from '@/components/brand/Logo'
import { useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useCurrentUser } from '@/features/auth/auth-context'
import { ROLE_HOME } from '@/features/auth/roles'
import { useFeatureState } from '@/features/flags/useFeatures'
import { NAV, visibleNav } from './nav'
import { Sidebar } from './Sidebar'
import { SidebarNav } from './SidebarNav'
import { Topbar } from './Topbar'

const COLLAPSE_KEY = 'sidebar-collapsed'

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1'
  } catch {
    return false
  }
}

/** Sidebar, top bar and content area shared by every signed-in screen. */
export function AppShell() {
  const user = useCurrentUser()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [sheetOpen, setSheetOpen] = useState(false)
  const features = useFeatureState()
  // Screens whose feature is off never appear, here or in the search and the mobile menu.
  const items = useMemo(
    () => visibleNav(NAV[user.role], (f) => f === undefined || (features.ready && features.has(f))),
    [user.role, features],
  )

  const toggle = () => {
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1')
      } catch {
        /* ignore */
      }
      return !value
    })
  }

  // Move focus to the content on navigation so keyboard and screen-reader users land on the page.
  useEffect(() => {
    document.getElementById('main')?.focus({ preventScroll: true })
  }, [location.pathname])

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-screen bg-bg">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <Sidebar
          items={items}
          homePath={ROLE_HOME[user.role]}
          collapsed={collapsed}
          onToggle={toggle}
        />
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="left"
            className="gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-text md:hidden [&>button]:text-sidebar-text"
          >
            <SheetTitle className="flex h-[56px] items-center border-b border-sidebar-border px-4">
              <Logo onDark />
            </SheetTitle>
            <SheetDescription className="sr-only">Navigation</SheetDescription>
            <TooltipProvider>
              <SidebarNav items={items} onNavigate={() => setSheetOpen(false)} />
            </TooltipProvider>
          </SheetContent>
        </Sheet>
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar items={items} onOpenMenu={() => setSheetOpen(true)} />
          <main id="main" tabIndex={-1} className="flex-1 p-4 outline-none sm:p-6">
            <div className="mx-auto max-w-[1280px] md:mx-0 has-[[data-wide]]:max-w-none">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  )
}
