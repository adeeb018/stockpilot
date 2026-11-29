import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, Copy, Check, Eye, EyeOff, Layers } from "lucide-react";
import { authApi } from "@/api/auth.api";
import { useAuthStore } from "@/store/auth.store";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import type { RegisterResponse } from "@/types/api";
import { parseApiError } from "@/utils/errors";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const registerSchema = z.object({
  organization_name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(150, "Organization name cannot exceed 150 characters"),
  organization_slug: z
    .string()
    .trim()
    .min(3, "Slug must be at least 3 characters")
    .max(100, "Slug cannot exceed 100 characters")
    .regex(SLUG_REGEX, "Use lowercase letters, numbers, and single hyphens only"),
  full_name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(150, "Full name cannot exceed 150 characters"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z
    .string()
    .min(12, "Password must be at least 12 characters")
    .max(128, "Password cannot exceed 128 characters"),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export function RegisterPage() {
  const navigate = useNavigate();
  const rememberOrganization = useAuthStore((s) => s.rememberOrganization);
  const setTokens = useAuthStore((s) => s.setTokens);
  const setUser = useAuthStore((s) => s.setUser);
  const setBootstrapping = useAuthStore((s) => s.setBootstrapping);

  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [createdAccount, setCreatedAccount] = useState<{
    response: RegisterResponse;
    values: RegisterFormValues;
  } | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      organization_name: "",
      organization_slug: "",
      full_name: "",
      email: "",
      password: "",
    },
  });

  const orgNameField = register("organization_name", {
    onChange: (e) => {
      if (!slugEditedManually) {
        setValue("organization_slug", slugify(e.target.value), {
          shouldValidate: false,
        });
      }
    },
  });

  const orgSlugField = register("organization_slug", {
    onChange: () => setSlugEditedManually(true),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const response = await authApi.register(values);
      rememberOrganization({
        organizationId: response.organization_id,
        name: values.organization_name,
        slug: values.organization_slug,
        email: values.email,
      });
      setCreatedAccount({ response, values });
      toast.success("Organization created", "Your owner account is ready.");
    } catch (err) {
      setServerError(parseApiError(err, "Registration failed").message);
    }
  };

  const handleSignInNow = async () => {
    if (!createdAccount) return;
    setSigningIn(true);
    try {
      const tokens = await authApi.login({
        email: createdAccount.values.email,
        password: createdAccount.values.password,
        organization_id: createdAccount.response.organization_id,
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
    if (!createdAccount) return;
    try {
      await navigator.clipboard.writeText(createdAccount.response.organization_id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">
            Create your StockPilot workspace
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Provisions an isolated tenant organization and owner account
          </p>
        </div>

        <Card className="border-slate-200/90 shadow-sm">
          <CardContent className="p-6">
            {createdAccount ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <div className="text-xs leading-relaxed">
                    <p className="font-semibold">{createdAccount.response.message}</p>
                    <p className="mt-0.5 text-emerald-800">
                      Save your Organization ID below—StockPilot requires it when signing in.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Organization ID
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="font-mono text-xs text-slate-900 break-all">
                      {createdAccount.response.organization_id}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyOrgId()}
                      aria-label="Copy organization ID"
                      className="shrink-0 rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-800"
                    >
                      {copiedId ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <Button onClick={() => void handleSignInNow()} isLoading={signingIn}>
                    Continue to Dashboard
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      navigate("/login", {
                        state: {
                          organizationId: createdAccount.response.organization_id,
                          email: createdAccount.values.email,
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
                  id="organization_name"
                  label="Organization name"
                  required
                  error={errors.organization_name?.message}
                >
                  <Input
                    id="organization_name"
                    placeholder="Acme Logistics"
                    autoComplete="organization"
                    error={Boolean(errors.organization_name)}
                    aria-describedby={
                      errors.organization_name ? "organization_name-error" : undefined
                    }
                    {...orgNameField}
                  />
                </FormField>

                <FormField
                  id="organization_slug"
                  label="Organization slug"
                  required
                  hint="Lowercase letters, numbers, and hyphens (3–100 chars)."
                  error={errors.organization_slug?.message}
                >
                  <Input
                    id="organization_slug"
                    placeholder="acme-logistics"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    error={Boolean(errors.organization_slug)}
                    aria-describedby={
                      errors.organization_slug
                        ? "organization_slug-hint organization_slug-error"
                        : "organization_slug-hint"
                    }
                    {...orgSlugField}
                  />
                </FormField>

                <FormField
                  id="full_name"
                  label="Full name"
                  required
                  error={errors.full_name?.message}
                >
                  <Input
                    id="full_name"
                    placeholder="Alex Rivera"
                    autoComplete="name"
                    error={Boolean(errors.full_name)}
                    aria-describedby={errors.full_name ? "full_name-error" : undefined}
                    {...register("full_name")}
                  />
                </FormField>

                <FormField
                  id="email"
                  label="Work email"
                  required
                  error={errors.email?.message}
                >
                  <Input
                    id="email"
                    type="email"
                    placeholder="alex@acme.com"
                    autoComplete="email"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    error={Boolean(errors.email)}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    {...register("email")}
                  />
                </FormField>

                <FormField
                  id="password"
                  label="Password"
                  required
                  hint="Minimum 12 characters (enforced by StockPilot backend)."
                  error={errors.password?.message}
                >
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      className="pr-10"
                      error={Boolean(errors.password)}
                      aria-describedby={
                        errors.password ? "password-hint password-error" : "password-hint"
                      }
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

                <Button type="submit" className="w-full" isLoading={isSubmitting}>
                  Create organization
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-500">
          Already have an organization account?{" "}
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

