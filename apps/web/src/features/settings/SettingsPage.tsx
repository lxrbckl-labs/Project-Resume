import { TRASH_DAYS_DEFAULT, TRASH_DAYS_OPTIONS } from "@resume/schema";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, History, KeyRound, LayoutDashboard, LogOut, Trash2, User } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { useLogout, useMe } from "@/app/auth";
import { errorMessage } from "@/app/format";
import {
  TOAST_POSITIONS,
  TOAST_SECONDS,
  type ToastPosition,
  useNotificationPrefs,
} from "@/app/notifications";
import { PageAside } from "@/app/page-aside";
import { usePreferences } from "@/app/preferences";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ActivityTab } from "./ActivityTab";
import { ChangePasswordDialog } from "./ChangePasswordDialog";
import { TokensTab } from "./TokensTab";

const SECTIONS = [
  { id: "tokens", label: "Agent tokens", icon: KeyRound },
  { id: "activity", label: "Activity", icon: History },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "trash", label: "Trash", icon: Trash2 },
  { id: "account", label: "Account", icon: User },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

const sectionElement = (id: SectionId) => document.getElementById(`settings-${id}`);
const scroller = () => document.querySelector<HTMLElement>("[data-app-scroller]");

/** Which section is at the top of the page body as it scrolls. */
function useActiveSection(): [SectionId, (id: SectionId) => void] {
  const [active, setActive] = useState<SectionId>("tokens");
  // A section just jumped to stays marked until you scroll yourself: near the bottom of the page
  // several sections fit on screen at once and the scroll position cannot tell them apart.
  const pinned = useRef<SectionId | null>(null);
  useEffect(() => {
    const box = scroller();
    if (!box) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (pinned.current) {
        setActive(pinned.current);
        return;
      }
      // A section counts once its top has passed a line a little below the app header.
      const line = box.getBoundingClientRect().top + 120;
      let found: SectionId = "tokens";
      for (const section of SECTIONS) {
        const element = sectionElement(section.id);
        if (element && element.getBoundingClientRect().top <= line) found = section.id;
      }
      // At the very bottom the last section may never reach the line.
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) found = "account";
      setActive(found);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const release = () => {
      pinned.current = null;
    };
    measure();
    box.addEventListener("scroll", queue, { passive: true });
    box.addEventListener("wheel", release, { passive: true });
    box.addEventListener("touchmove", release, { passive: true });
    window.addEventListener("keydown", release);
    const resized = new ResizeObserver(queue);
    resized.observe(box);
    if (box.firstElementChild) resized.observe(box.firstElementChild);
    return () => {
      box.removeEventListener("scroll", queue);
      box.removeEventListener("wheel", release);
      box.removeEventListener("touchmove", release);
      window.removeEventListener("keydown", release);
      resized.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  const pin = useCallback((id: SectionId) => {
    pinned.current = id;
    setActive(id);
  }, []);
  return [active, pin];
}

function goTo(id: SectionId, smooth = true) {
  sectionElement(id)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
}

/** The list of sections for the right sidebar: where you are, and a click jumps there. */
function SectionNav({ active, onPick }: { active: SectionId; onPick: (id: SectionId) => void }) {
  return (
    <nav aria-label="Settings sections" className="flex flex-col gap-0.5">
      <p className="px-2 pt-2 pb-2 text-xs font-medium text-sidebar-foreground/70">On this page</p>
      {SECTIONS.map((section) => {
        const here = section.id === active;
        return (
          <button
            key={section.id}
            type="button"
            aria-current={here ? "location" : undefined}
            onClick={() => {
              onPick(section.id);
              goTo(section.id);
            }}
            className={cn(
              "relative flex h-8 items-center gap-2 rounded-md px-2 text-left text-sm outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:size-4 [&_svg]:shrink-0",
              here
                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                : "text-sidebar-foreground/70",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-brand transition-opacity",
                here ? "opacity-100" : "opacity-0",
              )}
            />
            <section.icon />
            {section.label}
          </button>
        );
      })}
    </nav>
  );
}

const POSITION_LABELS: Record<ToastPosition, string> = {
  "top-left": "Top left",
  "top-center": "Top centre",
  "top-right": "Top right",
  "bottom-left": "Bottom left",
  "bottom-center": "Bottom centre",
  "bottom-right": "Bottom right",
};

function DashboardSection() {
  const { preferences, setPreferences } = usePreferences();
  return (
    <section className="grid gap-4" aria-labelledby="dashboard-heading">
      <div className="min-w-0 space-y-1">
        <h2 id="dashboard-heading" className="font-heading text-base font-medium">
          Dashboard
        </h2>
        <p className="max-w-xl text-sm text-muted-foreground">
          What the Resumes page shows above your resumes. Saved in this browser.
        </p>
      </div>
      <div className="divide-y rounded-xl border bg-card">
        <label
          htmlFor="show-views-timeline"
          className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3"
        >
          <span className="min-w-0">
            <span className="block text-sm font-medium">Views heatmap</span>
            <span className="block text-sm text-muted-foreground">
              The heatmap of days your shared resumes were viewed, and by whom.
            </span>
          </span>
          <Switch
            id="show-views-timeline"
            checked={preferences.showViewsTimeline}
            onCheckedChange={(showViewsTimeline) => setPreferences({ showViewsTimeline })}
          />
        </label>
      </div>
    </section>
  );
}

function TrashSection() {
  const client = useQueryClient();
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings.get });
  const save = useMutation({
    mutationFn: (trashDays: number) => api.settings.update({ trashDays }),
    onSuccess: (saved) => {
      client.setQueryData(["settings"], saved);
      // A shorter limit can clear resumes straight away.
      void client.invalidateQueries({ queryKey: ["resumes"] });
      toast.success(`The trash now clears after ${saved.trashDays} days`);
    },
    onError: (error) =>
      toast.error("Could not change the trash setting", { description: errorMessage(error) }),
  });
  const days = save.isPending ? save.variables : (settings.data?.trashDays ?? TRASH_DAYS_DEFAULT);

  return (
    <section className="grid gap-4" aria-labelledby="trash-heading">
      <div className="min-w-0 space-y-1">
        <h2 id="trash-heading" className="font-heading text-base font-medium">
          Trash
        </h2>
        <p className="max-w-xl text-sm text-muted-foreground">
          A resume moved to the trash can be restored until it is cleared. After that it is deleted
          for good, with its history and share links.
        </p>
      </div>
      <div className="divide-y rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Clear the trash after</p>
            <p className="text-sm text-muted-foreground">
              Counted from the day each resume was trashed. Saved on the server.
            </p>
          </div>
          <ToggleGroup
            type="single"
            variant="outline"
            value={String(days)}
            disabled={settings.isPending || save.isPending}
            aria-label="Days before a trashed resume is deleted for good"
            onValueChange={(value) => (value ? save.mutate(Number(value)) : undefined)}
          >
            {TRASH_DAYS_OPTIONS.map((option) => (
              <ToggleGroupItem key={option} value={String(option)}>
                {option} d
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>
    </section>
  );
}

function NotificationsSection() {
  const { prefs, setPrefs } = useNotificationPrefs();
  return (
    <section className="grid gap-4" aria-labelledby="notifications-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 id="notifications-heading" className="font-heading text-base font-medium">
            Notifications
          </h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            The short messages that confirm an action or report a problem. Saved in this browser.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() =>
            toast("This is a test notification", {
              description: `It stays for ${prefs.seconds} seconds.`,
            })
          }
        >
          <Bell data-icon="inline-start" />
          Send a test
        </Button>
      </div>
      <div className="divide-y rounded-xl border bg-card">
        {/* A phone has no room to choose: notifications span the bottom of the screen there. */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 max-md:hidden">
          <div className="min-w-0">
            <p className="text-sm font-medium">Position</p>
            <p className="text-sm text-muted-foreground">
              Where they appear on the screen: {POSITION_LABELS[prefs.position].toLowerCase()}.
            </p>
          </div>
          <div
            role="radiogroup"
            aria-label="Notification position"
            className="grid aspect-video w-44 grid-cols-3 grid-rows-2 gap-1 rounded-lg border bg-background p-1"
          >
            {TOAST_POSITIONS.map((position) => {
              const chosen = position === prefs.position;
              return (
                // biome-ignore lint/a11y/useSemanticElements: a picture of the screen, not a form row
                <button
                  key={position}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  aria-label={POSITION_LABELS[position]}
                  title={POSITION_LABELS[position]}
                  onClick={() => setPrefs({ position })}
                  className={cn(
                    "group flex rounded-md p-1 outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
                    position.startsWith("top") ? "items-start" : "items-end",
                    position.endsWith("left")
                      ? "justify-start"
                      : position.endsWith("right")
                        ? "justify-end"
                        : "justify-center",
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-7 rounded-full transition-colors",
                      chosen ? "bg-brand" : "bg-border group-hover:bg-muted-foreground/50",
                    )}
                  />
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Duration</p>
            <p className="text-sm text-muted-foreground">How long each one stays before it goes.</p>
          </div>
          <ToggleGroup
            type="single"
            variant="outline"
            value={String(prefs.seconds)}
            aria-label="Notification duration"
            onValueChange={(value) => (value ? setPrefs({ seconds: Number(value) }) : undefined)}
          >
            {TOAST_SECONDS.map((seconds) => (
              <ToggleGroupItem key={seconds} value={String(seconds)}>
                {seconds} s
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>
    </section>
  );
}

function AccountTab() {
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const [changingPassword, setChangingPassword] = useState(false);

  const facts = [
    { label: "Username", value: me.data?.username },
    { label: "Version", value: me.data ? `v${me.data.version}` : undefined },
    { label: "Server", value: window.location.origin },
  ];

  return (
    <section className="grid gap-4" aria-labelledby="account-heading">
      <div className="space-y-1">
        <h2 id="account-heading" className="font-heading text-base font-medium">
          Account
        </h2>
        <p className="text-sm text-muted-foreground">
          Resume has one user. The username is set by the container's{" "}
          <code className="font-mono text-xs">RESUME_USERNAME</code>; the password starts as{" "}
          <code className="font-mono text-xs">RESUME_PASSWORD</code> and can be changed here.
        </p>
      </div>
      <dl className="divide-y rounded-xl border bg-card">
        {facts.map((fact) => (
          <div key={fact.label} className="flex items-center justify-between gap-4 px-4 py-3">
            <dt className="text-sm text-muted-foreground">{fact.label}</dt>
            <dd className="min-w-0 truncate text-sm font-medium">
              {fact.value ?? <Skeleton className="h-4 w-24" />}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Password</p>
          <p className="text-sm text-muted-foreground">
            Change it any time. Other browsers are signed out when you do.
          </p>
        </div>
        <Button variant="outline" onClick={() => setChangingPassword(true)}>
          <KeyRound data-icon="inline-start" />
          Change password
        </Button>
      </div>
      <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Sign out</p>
          <p className="text-sm text-muted-foreground">
            Ends this browser's session. Agent tokens keep working.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={logout.isPending}
          onClick={() =>
            logout.mutate(undefined, {
              onSuccess: () => navigate("/login", { replace: true }),
              onError: (error) =>
                toast.error("Could not sign out", { description: errorMessage(error) }),
            })
          }
        >
          {logout.isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <LogOut data-icon="inline-start" />
          )}
          Sign out
        </Button>
      </div>
    </section>
  );
}

/** Settings as one column: agent tokens, the activity log, the dashboard, notifications, the account. */
export default function SettingsPage() {
  const [params] = useSearchParams();
  const [active, pin] = useActiveSection();

  // Older links name a section as ?tab=account: open at that section.
  const requested = params.get("tab");
  useEffect(() => {
    const wanted = SECTIONS.find((section) => section.id === requested);
    if (!wanted) return;
    pin(wanted.id);
    goTo(wanted.id, false);
  }, [requested, pin]);

  return (
    <>
      <PageHeader
        title="Settings"
        description="Connect agents, see what they did, and manage notifications and your session."
      />
      <PageAside>
        <SectionNav active={active} onPick={pin} />
      </PageAside>
      <div className="flex flex-col gap-10">
        <div id="settings-tokens" className="scroll-mt-20">
          <TokensTab />
        </div>
        <div id="settings-activity" className="scroll-mt-20">
          <ActivityTab />
        </div>
        <div id="settings-dashboard" className="scroll-mt-20">
          <DashboardSection />
        </div>
        <div id="settings-notifications" className="scroll-mt-20">
          <NotificationsSection />
        </div>
        <div id="settings-trash" className="scroll-mt-20">
          <TrashSection />
        </div>
        <div id="settings-account" className="scroll-mt-20">
          <AccountTab />
        </div>
      </div>
    </>
  );
}
