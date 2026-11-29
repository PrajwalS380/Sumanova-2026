import { Suspense, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AppBackground } from './AppBackground';
import { InstallPrompt } from './InstallPrompt';
import { ScreenLoader } from './ScreenLoader';
import { BottomDock } from './BottomDock';
import { DARK_TABS, TAB_PATHS } from './nav';
import { blocksSwipe, swipeTarget } from './tabSwipe';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';

/** Signed-in layout: pearl backdrop, soft page transitions, five-tab bottom bar on the main tabs. */
export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const onTab = TAB_PATHS.includes(location.pathname);
  const fullBleed = DARK_TABS.includes(location.pathname);
  // swipe left / right between the main tabs (touch events: unlike pointer events they are not cancelled when a
  // vertical list starts scrolling)
  const touch = useRef<{ x: number; y: number; t: number; blocked: boolean } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    if (!onTab || e.touches.length !== 1) return (touch.current = null);
    const p = e.touches[0];
    touch.current = { x: p.clientX, y: p.clientY, t: performance.now(), blocked: blocksSwipe(e.target, p.clientX, window.innerWidth) };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s || s.blocked || !onTab) return;
    const p = e.changedTouches[0];
    const to = swipeTarget(location.pathname, p.clientX - s.x, p.clientY - s.y, performance.now() - s.t);
    if (to) {
      haptic(8);
      navigate(to, { replace: true });
    }
  };
  return (
    <div className="relative h-full overflow-hidden" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {!fullBleed && <AppBackground />}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.main
          key={location.pathname}
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.8 }}
          className={cn('absolute inset-0 overflow-y-auto overscroll-contain will-change-transform', onTab && !fullBleed && 'pb-[calc(84px+var(--safe-bottom))]')}
        >
          <Suspense fallback={<ScreenLoader />}>
            <Outlet />
          </Suspense>
        </motion.main>
      </AnimatePresence>
      <BottomDock />
      <InstallPrompt />
    </div>
  );
}
