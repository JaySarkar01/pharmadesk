"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  LogIn,
  Mail,
} from "lucide-react";
import { useForm } from "react-hook-form";
import {
  sendPasswordResetAction,
  signInWithPasswordAction,
} from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  type ForgotPasswordInput,
  forgotPasswordSchema,
  type LoginInput,
  loginSchema,
} from "@/lib/validations/auth";

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [serverError, setServerError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const forgotForm = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onLoginSubmit(values: LoginInput) {
    setServerError(null);
    const result = await signInWithPasswordAction(values);

    if (!result.ok) {
      setServerError(result.error ?? "Invalid email or password.");
      return;
    }

    router.push(result.redirectTo ?? "/dashboard");
    router.refresh();
  }

  async function onForgotSubmit(values: ForgotPasswordInput) {
    setServerError(null);
    setResetMessage(null);
    const result = await sendPasswordResetAction(values);

    if (!result.ok) {
      setServerError(result.error ?? "Unable to send reset link.");
      return;
    }

    setResetMessage(
      result.message ??
        "If an account exists for that email, a password reset link has been sent."
    );
  }

  if (mode === "forgot") {
    return (
      <form
        onSubmit={forgotForm.handleSubmit(onForgotSubmit)}
        noValidate
        className="space-y-4"
      >
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        {resetMessage && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>{resetMessage}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="reset-email">Account Email</Label>
          <Input
            id="reset-email"
            type="email"
            placeholder="owner@pharmacy.in"
            aria-invalid={!!forgotForm.formState.errors.email}
            {...forgotForm.register("email")}
          />
          {forgotForm.formState.errors.email && (
            <p className="text-xs text-destructive">
              {forgotForm.formState.errors.email.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={forgotForm.formState.isSubmitting}
          className="h-10 w-full gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
        >
          {forgotForm.formState.isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Sending Reset Link...
            </>
          ) : (
            <>
              <Mail className="size-4" />
              Send Password Reset Email
            </>
          )}
        </Button>

        <button
          type="button"
          onClick={() => {
            setMode("login");
            setServerError(null);
            setResetMessage(null);
          }}
          className="inline-flex w-full items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to Sign In
        </button>
      </form>
    );
  }

  return (
    <form
      onSubmit={loginForm.handleSubmit(onLoginSubmit)}
      noValidate
      className="space-y-4"
    >
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="email">Email or Username</Label>
        <Input
          id="email"
          type="text"
          autoComplete="username"
          placeholder="owner@pharmacy.in"
          aria-invalid={!!loginForm.formState.errors.email}
          {...loginForm.register("email")}
        />
        {loginForm.formState.errors.email && (
          <p className="text-xs text-destructive">
            {loginForm.formState.errors.email.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <button
            type="button"
            onClick={() => {
              setMode("forgot");
              setServerError(null);
            }}
            className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            Forgot password?
          </button>
        </div>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          aria-invalid={!!loginForm.formState.errors.password}
          {...loginForm.register("password")}
        />
        {loginForm.formState.errors.password && (
          <p className="text-xs text-destructive">
            {loginForm.formState.errors.password.message}
          </p>
        )}
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={loginForm.formState.isSubmitting}
        className="h-10 w-full gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
      >
        {loginForm.formState.isSubmitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Signing In...
          </>
        ) : (
          <>
            <LogIn className="size-4" />
            Sign In
          </>
        )}
      </Button>
    </form>
  );
}
