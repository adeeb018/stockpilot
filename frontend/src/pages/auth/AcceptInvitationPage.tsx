import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, CheckCircle2, Copy, Eye, EyeOff, Layers } from "lucide-react";
import { authApi } from "@/api/auth.api";
import { organizationsApi } from "@/api/organizations.api";
import { useAuthStore } from "@/store/auth.store";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { InvitationAcceptResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";

const acceptSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(20, "Invitation token must be at least 20 characters")
      .max(2048, "Invalid token length"),
    full_name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(150, "Max 150 characters"),
    password: z
      .string()
      .min(12, "Password must be at least 12 characters")
      .max(128, "Password cannot exceed 128 characters"),
    confirm_password: z.string(),
  })
  .refine((data) => data.password === data.confirm_password, {
    path: ["confirm_password"],
    message: "Passwords do not match",
  });

type AcceptFormValues = z.infer<typeof acceptSchema>;

export function AcceptInvitationPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get("token") ?? "";

  const rememberOrganization = useAuthStore((s) => s.rememberOrganization);
  const setTokens = useAuthStore((s) => s.setTokens);
  const setUser = useAuthStore((s) => s.setUser);
  const setBootstrapping = useAuthStore((s) => s.setBootstrapping);

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [acceptedResult, setAcceptedResult] = useState<{
    response: InvitationAcceptResponse;
    password: string;
  } | null>(null);
  const [copiedOrgId, setCopiedOrgId] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptFormValues>({
    resolver: zodResolver(acceptSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      token: tokenFromUrl,
      full_name: "",
      password: "",
      confirm_password: "",
    },
  });

  const onSubmit = async (values: AcceptFormValues) => {
    setServerError(null);
    try {
      const response = await organizationsApi.acceptInvitation({
        token: values.token,
        full_name: values.full_name,
        password: values.password,
      });
      rememberOrganization({
        organizationId: response.organization_id,
        email: response.email,
      });
      setAcceptedResult({ response, password: values.password });
      toast.success("Account activated", response.message);
    } catch (err) {
      setServerError(parseApiError(err, "Unable to accept invitation").message);
    }
  };

  const handleSignInNow = async () => {
    if (!acceptedResult) return;
    setSigningIn(true);
    try {
      const tokens = await authApi.login({
        email: acceptedResult.response.email,
        password: acceptedResult.password,
        organization_id: acceptedResult.response.organization_id,
      });
      setTokens(tokens);
      const profile = await authApi.me();
      setUser(profile);
      setBootstrapping(false);
      navigate("/", { replace: true });
    } catch (err) {
      toast.error("Sign in failed", parseApiError(err).message);
      setSigningIn(false);
    }
  };

  const handleCopyOrgId = async () => {
    if (!acceptedResult) return;
    try {
      await navigator.clipboard.writeText(acceptedResult.response.organization_id);
      setCopiedOrgId(true);
      setTimeout(() => setCopiedOrgId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">
            Accept StockPilot Invitation
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Set up your user account to join your organization workspace
          </p>
        </div>

        <Card className="border-slate-200/90 shadow-sm">
          <CardContent className="p-6">
            {acceptedResult ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <div className="text-xs leading-relaxed">
                    <p className="font-semibold">{acceptedResult.response.message}</p>
                    <p className="mt-0.5 text-emerald-800">
                      Registered email: <strong>{acceptedResult.response.email}</strong>
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Organization ID
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="font-mono text-xs text-slate-900 break-all">
                      {acceptedResult.response.organization_id}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyOrgId()}
                      aria-label="Copy organization ID"
                      className="shrink-0 rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-800"
                    >
                      {copiedOrgId ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <Button onClick={() => void handleSignInNow()} isLoading={signingIn}>
                    Sign in to Dashboard
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      navigate("/login", {
                        state: {
                          organizationId: acceptedResult.response.organization_id,
                          email: acceptedResult.response.email,
                        },
                      })
                    }
                  >
                    Go to Sign In page
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                {serverError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                  >
                    {serverError}
                  </div>
                )}

                <FormField
                  id="accept-token"
                  label="Invitation token"
                  required
                  hint={
                    tokenFromUrl
                      ? "Token loaded automatically from your invitation link."
                      : "Paste the invitation token from your email link."
                  }
                  error={errors.token?.message}
                >
                  <Input
                    id="accept-token"
                    readOnly={Boolean(tokenFromUrl)}
                    placeholder="organization_id.invitation_id.secret"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className={tokenFromUrl ? "bg-slate-50 font-mono text-xs" : "font-mono text-xs"}
                    error={Boolean(errors.token)}
                    {...register("token")}
                  />
                </FormField>

                <FormField
                  id="accept-full-name"
                  label="Full name"
                  required
                  error={errors.full_name?.message}
                >
                  <Input
                    id="accept-full-name"
                    placeholder="Alex Rivera"
                    autoComplete="name"
                    error={Boolean(errors.full_name)}
                    {...register("full_name")}
                  />
                </FormField>

                <FormField
                  id="accept-password"
                  label="Create password"
                  required
                  hint="Minimum 12 characters."
                  error={errors.password?.message}
                >
                  <div className="relative">
                    <Input
                      id="accept-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      className="pr-10"
                      error={Boolean(errors.password)}
                      {...register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </FormField>

                <FormField
                  id="accept-confirm-password"
                  label="Confirm password"
                  required
                  error={errors.confirm_password?.message}
                >
                  <Input
                    id="accept-confirm-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    error={Boolean(errors.confirm_password)}
                    {...register("confirm_password")}
                  />
                </FormField>

                <Button type="submit" className="w-full" isLoading={isSubmitting}>
                  Accept invitation &amp; create account
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-500">
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
