import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useTheme } from "./theme";

/** The light / dark switch: a click flips it, and the icon turns into the new one. */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const dark = theme === "dark";
  const Icon = dark ? Moon : Sun;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          data-tour="theme"
          aria-label={dark ? "Dark theme. Switch to light" : "Light theme. Switch to dark"}
          onClick={() => setTheme(dark ? "light" : "dark")}
        >
          <span
            key={theme}
            className="inline-flex animate-in duration-300 ease-out fade-in zoom-in-50 spin-in-90"
          >
            <Icon />
          </span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{dark ? "Dark theme" : "Light theme"}</TooltipContent>
    </Tooltip>
  );
}
