import {
  BookOpenText,
  ChevronsUpDown,
  FileText,
  LifeBuoy,
  ListChecks,
  LogOut,
  PanelRight,
  Settings,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { LogoMark } from "@/components/blocks/Logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Tour } from "@/features/tour/Tour";
import { cn } from "@/lib/utils";
import { useLogout, useMe } from "./auth";
import { errorMessage } from "./format";
import { PageAsideProvider, usePageAside } from "./page-aside";
import { ThemeToggle } from "./ThemeToggle";

/** The open-source project, opened from the version beside the name. */
const REPO_URL = "https://github.com/lxrbckl-labs/Project-Resume";

const NAV = [
  { to: "/", label: "Resumes", icon: FileText, group: "Build", tour: "nav-resumes" },
  {
    to: "/knowledge",
    label: "Knowledge base",
    icon: BookOpenText,
    group: "Build",
    tour: "nav-knowledge",
  },
  {
    to: "/instructions",
    label: "Build instructions",
    icon: ListChecks,
    group: "Build",
    tour: "nav-instructions",
  },
  { to: "/guide", label: "Guide", icon: LifeBuoy, group: "Manage", tour: "nav-guide" },
  { to: "/settings", label: "Settings", icon: Settings, group: "Manage", tour: "nav-settings" },
] as const;

const GROUPS = ["Build", "Manage"] as const;

function isActive(pathname: string, to: string) {
  return to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);
}

function Navigation() {
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();

  // On a narrow screen the sidebar is a sheet: close it after choosing a screen. (This component
  // mounts each time the sheet opens, so only a change of path counts, not the first render.)
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (isMobile) setOpenMobile(false);
  }, [pathname, isMobile, setOpenMobile]);

  return (
    <SidebarContent>
      {/* The tour points at the groups together, not at the empty space under them. */}
      <div data-tour="nav">
        {GROUPS.map((group) => (
          <SidebarGroup key={group}>
            <SidebarGroupLabel>{group}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {NAV.filter((item) => item.group === group).map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive(pathname, item.to)}
                      tooltip={item.label}
                    >
                      <NavLink to={item.to} end={item.to === "/"} data-tour={item.tour}>
                        <item.icon />
                        <span>{item.label}</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </div>
    </SidebarContent>
  );
}

function AccountMenu() {
  const me = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const { isMobile } = useSidebar();
  const username = me.data?.username ?? "";

  const signOut = () =>
    logout.mutate(undefined, {
      onSuccess: () => navigate("/login", { replace: true }),
      onError: (error) => toast.error("Could not sign out", { description: errorMessage(error) }),
    });

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" tooltip="Account" aria-label={`Account: ${username}`}>
              <span
                className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-sm font-medium uppercase transition-[width,height] group-data-[collapsible=icon]:size-10"
                aria-hidden="true"
              >
                {username.slice(0, 1) || "?"}
              </span>
              <span className="grid min-w-0 flex-1 text-left leading-tight">
                <span className="truncate text-sm font-medium">{username}</span>
                <span className="truncate text-xs text-muted-foreground">Signed in</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={isMobile ? "top" : "right"}
            align="end"
            className="min-w-48"
            sideOffset={8}
          >
            <DropdownMenuLabel className="truncate">{username}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate("/settings?tab=account")}>
              <Settings />
              Account
            </DropdownMenuItem>
            <DropdownMenuItem disabled={logout.isPending} onSelect={signOut}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** The app's frame around the screens that are not the editor: navigation, theme, sign-out. */
/** Opens and closes the right sidebar; shown only while a page is using it. */
function AsideToggle() {
  const { inUse, open, toggle } = usePageAside();
  if (!inUse) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="max-lg:hidden"
          aria-label={open ? "Close the right sidebar" : "Open the right sidebar"}
          aria-expanded={open}
          onClick={toggle}
        >
          <PanelRight />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{open ? "Close sidebar" : "Open sidebar"}</TooltipContent>
    </Tooltip>
  );
}

/** The right sidebar: beside the body, as tall as the window, filled by the page (PageAside). */
function AsidePanel() {
  const { setTarget, inUse, open } = usePageAside();
  const shown = inUse && open;
  return (
    <aside
      aria-label="Page sidebar"
      aria-hidden={!shown}
      inert={!shown}
      className={cn(
        "h-svh shrink-0 overflow-hidden text-sidebar-foreground transition-[width] duration-200 ease-out max-lg:hidden",
        shown ? "w-64" : "w-0",
      )}
    >
      <div ref={setTarget} className="h-full w-64 overflow-y-auto py-2 pr-2" />
    </aside>
  );
}

export default function AppLayout() {
  return (
    <PageAsideProvider>
      <Shell />
    </PageAsideProvider>
  );
}

function Shell() {
  const { pathname } = useLocation();
  const current = NAV.find((item) => isActive(pathname, item.to));

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader>
          {/* The name plate: the logo and name are a label (no click, focus or selection); the
              version beside the name is a link to the project's source. */}
          <div className="flex items-center gap-2 overflow-hidden p-2 select-none group-data-[collapsible=icon]:p-0">
            <LogoMark className="transition-[width,height] group-data-[collapsible=icon]:size-10" />
            {/* The name's box is trimmed to its capitals (no space above the M or below the
                baseline), so centring it puts the letters, not the line, level with the logo. */}
            <span className="flex min-w-0 flex-1 items-baseline gap-1.5 leading-none group-data-[collapsible=icon]:hidden">
              <span className="font-heading text-[2rem] font-semibold tracking-tight whitespace-nowrap [text-box:trim-both_cap_alphabetic]">
                Resume
              </span>
              <a
                href={REPO_URL}
                target="_blank"
                rel="noreferrer noopener"
                title="Open the project on GitHub"
                aria-label={`Version ${__APP_VERSION__}: open the project on GitHub`}
                className="shrink-0 rounded-sm text-[0.6875rem] text-muted-foreground tabular-nums [text-box:trim-both_cap_alphabetic] outline-none transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                v{__APP_VERSION__}
              </a>
            </span>
          </div>
        </SidebarHeader>
        <Navigation />
        <SidebarFooter>
          <AccountMenu />
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      {/* The body is a rounded panel of its own height: it scrolls inside, the window does not. */}
      <SidebarInset className="h-svh min-w-0 overflow-hidden md:h-[calc(100svh-1rem)] md:border">
        <div
          data-app-scroller
          className="min-h-0 flex-1 overflow-y-auto overscroll-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {/* See-through: the page scrolls underneath and shows blurred. */}
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-transparent px-3 backdrop-blur-[16px] md:px-4">
            <SidebarTrigger aria-label="Toggle navigation" data-tour="nav-toggle" />
            <Separator
              orientation="vertical"
              className="mr-1 data-vertical:h-4 data-vertical:self-center"
            />
            <span className="truncate text-sm font-medium">{current?.label ?? "Resume"}</span>
            <div className="ml-auto flex items-center gap-1">
              <ThemeToggle />
              <AsideToggle />
            </div>
          </header>
          <div className="mx-auto flex min-h-[calc(100%-3.5rem)] w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-8 md:py-8">
            <Outlet />
          </div>
        </div>
      </SidebarInset>
      <AsidePanel />
      <Tour />
    </SidebarProvider>
  );
}
