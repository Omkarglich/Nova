import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { BottomNav } from './BottomNav';
import { UiProvider } from '../store/UiContext';

function Shell() {
  return (
    <div className="min-h-dvh bg-ink text-cream">
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-40 -top-48 size-[520px] rounded-full bg-primary/[0.13] blur-[130px]" />
        <div className="absolute -right-32 top-0 size-[420px] rounded-full bg-sky/[0.08] blur-[120px]" />
        <div className="absolute bottom-0 left-1/3 size-[440px] rounded-full bg-pink/[0.06] blur-[130px]" />
      </div>

      <Sidebar />
      <div className="relative z-10 lg:pl-[252px]">
        <Topbar />
        <main className="mx-auto w-full max-w-[1280px] px-3 pb-28 pt-4 sm:px-5 sm:pt-6 lg:px-8 lg:pb-12">
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  );
}

export function Layout() {
  return (
    <UiProvider>
      <Shell />
    </UiProvider>
  );
}
