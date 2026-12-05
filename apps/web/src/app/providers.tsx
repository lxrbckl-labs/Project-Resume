import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-mobile";
import { ApiFailure } from "@/lib/api";
import { DEFAULT_NOTIFICATION_PREFS, useNotificationPrefs } from "./notifications";
// Applies the stored light/dark choice before anything renders (every screen, the editor too).
import "./theme";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: (count, error) => !(error instanceof ApiFailure && error.status < 500) && count < 2,
    },
  },
});

/** The toaster, placed and timed by the notification settings. */
function AppToaster() {
  const { prefs } = useNotificationPrefs();
  const mobile = useIsMobile();
  return (
    <Toaster
      position={mobile ? DEFAULT_NOTIFICATION_PREFS.position : prefs.position}
      duration={prefs.seconds * 1000}
    />
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{children}</TooltipProvider>
      <AppToaster />
    </QueryClientProvider>
  );
}
