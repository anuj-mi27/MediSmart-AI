import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { BrandLogo } from '../../assets/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../utils/cn';
import { Button } from '../ui/Button';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Services', to: '/services' },
  { label: 'How It Works', to: '/#how-it-works', isHash: true },
  { label: 'Doctors', to: '/doctors' },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  const handleHowItWorksClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setMobileOpen(false);
    if (location.pathname === '/') {
      const target = document.getElementById('how-it-works');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigate('/#how-it-works');
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const accountDestination =
    user && (!user.emailVerified || !user.phoneVerified)
      ? '/verify-pending'
      : user?.role === 'PATIENT'
        ? '/patient/dashboard'
        : user?.role === 'DOCTOR'
          ? '/doctor/dashboard'
          : user?.role === 'ADMIN'
            ? '/admin/dashboard'
            : '/auth-success';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <BrandLogo variant="dark" />
        </Link>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((item) =>
            item.isHash ? (
              <a
                key={item.label}
                href={item.to}
                onClick={handleHowItWorksClick}
                className={cn(
                  'rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  location.pathname === '/' && location.hash === '#how-it-works'
                    ? 'bg-teal-50 text-teal-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                )}
              >
                {item.label}
              </a>
            ) : (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive && !(item.to === '/' && location.hash === '#how-it-works')
                      ? 'bg-teal-50 text-teal-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  )
                }
              >
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        {/* Desktop actions */}
        <div className="hidden items-center gap-2.5 lg:flex">
          {user ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                to={accountDestination}
                leftIcon={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {user.fullName.split(' ')[0]} ({user.role})
              </Button>
              <Button
                variant="ghost"
                size="sm"
                isLoading={loggingOut}
                onClick={handleLogout}
                leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Logout
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" to="/login">
                Login
              </Button>
              <Button variant="primary" size="sm" to="/register">
                Get Started
              </Button>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 lg:hidden cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 lg:hidden"
        >
          <nav className="flex flex-col space-y-1" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) =>
              item.isHash ? (
                <a
                  key={item.label}
                  href={item.to}
                  onClick={handleHowItWorksClick}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                >
                  {item.label}
                </a>
              ) : (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-3 py-2.5 text-sm font-medium',
                      isActive
                        ? 'bg-teal-50 text-teal-700'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    )
                  }
                >
                  {item.label}
                </NavLink>
              )
            )}
          </nav>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            {user ? (
              <>
                <Button variant="secondary" to={accountDestination} fullWidth>
                  Account
                </Button>
                <Button variant="outline" isLoading={loggingOut} onClick={handleLogout} fullWidth>
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" to="/login" fullWidth>
                  Login
                </Button>
                <Button variant="primary" to="/register" fullWidth>
                  Get Started
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
