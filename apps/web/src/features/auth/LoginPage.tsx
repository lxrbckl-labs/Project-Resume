import { BookOpenText, Bot, CircleAlert, FileText, LogIn } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { useLogin, useMe } from "@/app/auth";
import { errorMessage } from "@/app/format";
import { ThemeToggle } from "@/app/ThemeToggle";
import BlurText from "@/components/bits/BlurText";
import SpotlightCard from "@/components/bits/SpotlightCard";
import { LogoMark } from "@/components/blocks/Logo";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { ApiFailure } from "@/lib/api";

const POINTS = [
  {
    icon: FileText,
    title: "Resumes that stay yours",
    body: "One base resume, tailored copies per job, every change in the history.",
  },
  {
    icon: BookOpenText,
    title: "A knowledge base behind them",
    body: "Your experience, projects and documents, kept in one place.",
  },
  {
    icon: Bot,
    title: "Agents do the typing",
    body: "Claude and other agents build from your notes through MCP, by your rules.",
  },
];

/** Sign-in for the one user. */
export default function LoginPage() {
  const me = useMe();
  const login = useLogin();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  if (me.data) return <Navigate to="/" replace />;

  const wrongPair = login.error instanceof ApiFailure && login.error.status === 401;
  const message = login.error
    ? wrongPair
      ? "That username and password do not match. Try again."
      : errorMessage(login.error)
    : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (login.isPending) return;
    login.mutate({ username: username.trim(), password }, { onSuccess: () => navigate("/") });
  };

  return (
    <div className="relative grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="absolute top-3 right-3 z-10">
        <ThemeToggle />
      </div>

      <main className="flex items-center justify-center px-5 py-16">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5">
            <LogoMark className="size-9" />
            <span className="font-heading text-xl font-semibold tracking-tight">Maiora</span>
          </div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            Use the username and password set for this server.
          </p>

          <form onSubmit={submit} noValidate>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="login-username">Username</FieldLabel>
                <Input
                  id="login-username"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  required
                  className="h-10"
                  value={username}
                  aria-invalid={wrongPair || undefined}
                  onChange={(event) => setUsername(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="login-password">Password</FieldLabel>
                <Input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="h-10"
                  value={password}
                  aria-invalid={wrongPair || undefined}
                  aria-describedby={message ? "login-error" : undefined}
                  onChange={(event) => setPassword(event.target.value)}
                />
                {/* The slot keeps its height so the form does not jump when the error shows. */}
                <div className="min-h-5 w-full" aria-live="polite">
                  {message ? (
                    <p
                      id="login-error"
                      className="flex items-start gap-1.5 text-sm text-destructive"
                    >
                      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      {message}
                    </p>
                  ) : null}
                </div>
              </Field>
              <Button
                type="submit"
                size="lg"
                className="h-10 w-full"
                disabled={login.isPending || !username.trim() || !password}
              >
                {login.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <LogIn data-icon="inline-start" />
                )}
                Sign in
              </Button>
            </FieldGroup>
          </form>
          <p className="mt-8 text-xs text-muted-foreground">
            Maiora v{__APP_VERSION__} · self-hosted, single user
          </p>
        </div>
      </main>

      <aside className="relative hidden overflow-hidden border-l bg-muted/40 lg:flex lg:items-center lg:justify-center">
        <div
          className="absolute inset-0 bg-dot-grid [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
          aria-hidden="true"
        />
        <div className="relative w-full max-w-md px-10">
          <BlurText
            text="Your experience, shaped for every job."
            trigger="load"
            delay={70}
            className="font-heading text-4xl leading-[1.1] font-semibold tracking-tight"
          />
          <p className="mt-4 text-pretty text-muted-foreground">
            A resume builder you run yourself, with content your agents can work on.
          </p>
          <ul className="mt-8 grid gap-3">
            {POINTS.map((point) => (
              <li key={point.title}>
                <SpotlightCard className="flex items-start gap-3 p-4" proximity={60}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
                    <point.icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{point.title}</span>
                    <span className="block text-sm text-muted-foreground">{point.body}</span>
                  </span>
                </SpotlightCard>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
