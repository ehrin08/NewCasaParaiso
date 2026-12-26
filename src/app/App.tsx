import { BrowserRouter, Route, Routes } from 'react-router';
import type { Home } from '../../shared/api.ts';
import { HOMES } from '../../shared/roles.ts';
import { AuthProvider } from '../auth/AuthProvider.tsx';
import { CheckEmailPage } from '../pages/CheckEmailPage.tsx';
import { ConfirmEmailPage } from '../pages/ConfirmEmailPage.tsx';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage.tsx';
import { GoogleCallbackPage } from '../pages/GoogleCallbackPage.tsx';
import { ResetPasswordPage } from '../pages/ResetPasswordPage.tsx';
import { SignInPage } from '../pages/SignInPage.tsx';
import { SignUpPage } from '../pages/SignUpPage.tsx';
import { HOURS_ROUTES, HoursRoute } from '../pages/hours/HoursRoute.tsx';
import { SERVICE_ROUTES, ServicesRoute } from '../pages/services/ServicesRoute.tsx';
import { ToastProvider } from './components/ToastProvider.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { GuestRoutes, HomeRoute, NotFoundRoute, RootRoute } from './gates.tsx';
import { PageChanges } from './PageChanges.tsx';

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <ToastProvider>
            <PageChanges />
            <Routes>
              <Route path="/" element={<RootRoute />} />
              <Route element={<GuestRoutes />}>
                <Route path="/sign-in" element={<SignInPage />} />
                <Route path="/sign-up" element={<SignUpPage />} />
                <Route path="/check-email" element={<CheckEmailPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              </Route>
              {/* Not a guest route: it shows at once and decides for itself (5.9). */}
              <Route path="/google-callback" element={<GoogleCallbackPage />} />
              {/* Nor are these: an email link opens its form whoever is signed in. */}
              <Route path="/confirm-email" element={<ConfirmEmailPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              {(Object.keys(HOMES) as Home[]).map((home) => (
                <Route key={home} path={HOMES[home].path} element={<HomeRoute home={home} />} />
              ))}
              {SERVICE_ROUTES.map(({ path, ...view }) => (
                <Route key={path} path={path} element={<ServicesRoute {...view} />} />
              ))}
              {HOURS_ROUTES.map(({ path, page }) => (
                <Route key={path} path={path} element={<HoursRoute page={page} />} />
              ))}
              <Route path="*" element={<NotFoundRoute />} />
            </Routes>
          </ToastProvider>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
