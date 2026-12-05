import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router";
import { useMe } from "./auth";

// Each screen is its own lazy chunk. The files are owned by the feature folders.
const LoginPage = lazy(() => import("@/features/auth/LoginPage"));
const AppLayout = lazy(() => import("@/app/AppLayout"));
const ResumesPage = lazy(() => import("@/features/resumes/ResumesPage"));
const EditorPage = lazy(() => import("@/features/editor/EditorPage"));
const KnowledgePage = lazy(() => import("@/features/knowledge/KnowledgePage"));
const InstructionsPage = lazy(() => import("@/features/instructions/InstructionsPage"));
const GuidePage = lazy(() => import("@/features/guide/GuidePage"));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage"));

function RequireSession() {
  const me = useMe();
  if (me.isLoading) return null;
  if (!me.data) return <Navigate to="/login" replace />;
  return <Outlet />;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireSession />}>
            {/* The editor fills the window; the other screens sit inside the app layout. */}
            <Route path="/resumes/:id" element={<EditorPage />} />
            <Route element={<AppLayout />}>
              <Route index element={<ResumesPage />} />
              <Route path="/knowledge" element={<KnowledgePage />} />
              <Route path="/instructions" element={<InstructionsPage />} />
              <Route path="/guide" element={<GuidePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
