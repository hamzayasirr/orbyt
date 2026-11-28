import { Suspense, type ReactNode } from "react";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { MobileNavigation } from "@/components/layout/MobileNavigation";

interface AppShellProps {
  children: ReactNode;
}

/** Same footprint as the sidebar while its pathname-dependent state streams in. */
function SidebarPlaceholder() {
  return <div aria-hidden="true" className="sticky top-0 hidden h-dvh w-[84px] shrink-0 bg-background md:block lg:w-[264px]" />;
}

/**
 * Persistent application shell frame containing the desktop/tablet left
 * navigation rail and mobile bottom bar. Keeps navigation stateful across routes.
 *
 * The navigation reads `usePathname()`. On dynamic routes (e.g. /u/[username])
 * the pathname is only known at request time, so the navigation is wrapped in
 * Suspense boundaries; static routes still prerender it fully.
 */
export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-dvh w-full bg-background text-foreground">
      <Suspense fallback={<SidebarPlaceholder />}>
        <AppSidebar />
      </Suspense>
      <div className="min-w-0 flex-1 pb-20 md:pb-0">{children}</div>
      <Suspense fallback={null}>
        <MobileNavigation />
      </Suspense>
    </div>
  );
}
