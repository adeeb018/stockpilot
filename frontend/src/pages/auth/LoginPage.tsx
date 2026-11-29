import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Layers, Building2 } from "lucide-react";
import { authApi } from "@/api/auth.api";
import { useAuthStore } from "@/store/auth.store";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { parseApiError } from "@/utils/errors";

const loginSchema = z.object({
  organization_id: z
    .string()
    .trim()
    .uuid("Enter a valid organization UUID"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address"),
  password: z
    .string()
    .min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const savedOrganizations = useAuthStore((s) => s.savedOrganizations);
  const setTokens = useAuthStore((s) => s.setTokens);
  const setUser = useAuthStore((s) => s.setUser);
  const setBootstrapping = useAuthStore((s) => s.setBootstrapping);
  const rememberOrganization = useAuthStore((s) => s.rememberOrganization);

  const prefillState = (location.state as {
    from?: string;
    organizationId?: string;
    email?: string;
  } | null) ?? null;

  const defaultOrgId =
    prefillState?.organizationId || savedOrganizations[0]?.organizationId || "";
  const defaultEmail = prefillState?.email || savedOrganizations[0]?.email || "";

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      organization_id: defaultOrgId,
      email: defaultEmail,
      password: "",
    },
  });

  const currentOrgId = watch("organization_id");

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const tokens = await authApi.login(values);
      setTokens(tokens);
      const profile = await authApi.me();
      setUser(profile);
      setBootstrapping(false);
      rememberOrganization({
        organizationId: values.organization_id,
        email: values.email,
      });
      toast.success("Signed in", `Welcome back, ${profile.full_name}`);
      const target =
        prefillState?.from && prefillState.from !== "/login"
          ? prefillState.from
          : "/";
      navigate(target, { replace: true });
    } catch (err) {
      const parsed = parseApiError(err, "Unable to sign in");
      setServerError(parsed.message);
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
            Sign in to StockPilot
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Multi-tenant inventory &amp; order operations
          </p>
        </div>

        <Card className="border-slate-200/90 shadow-sm">
          <CardContent className="p-6">
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              {serverError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {serverError}
                </div>
              )}

              {savedOrganizations.length > 0 && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="saved-org-picker"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
                  >
                    <Building2 className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                    Recent Organizations
                  </label>
                  <Select
                    id="saved-org-picker"
                    value={
                      savedOrganizations.some((o) => o.organizationId === currentOrgId)
                        ? currentOrgId
                        : ""
                    }
                    onChange={(e) => {
                      const selected = savedOrganizations.find(
                        (o) => o.organizationId === e.target.value,
                      );
                      if (selected) {
                        setValue("organization_id", selected.organizationId, {
                          shouldValidate: true,
                        });
                        if (selected.email) {
                          setValue("email", selected.email, { shouldValidate: true });
                        }
                      }
                    }}
                  >
                    <option value="">Select a saved organization…</option>
                    {savedOrganizations.map((org) => (
                      <option key={org.organizationId} value={org.organizationId}>
                        {org.name ? `${org.name} (${org.organizationId.slice(0, 8)}…)` : org.organizationId}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <FormField
                id="organization_id"
                label="Organization ID"
                required
                hint="UUID of the tenant organization you are signing in to."
                error={errors.organization_id?.message}
              >
                <Input
                  id="organization_id"
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  error={Boolean(errors.organization_id)}
                  aria-describedby={
                    errors.organization_id
                      ? "organization_id-hint organization_id-error"
                      : "organization_id-hint"
                  }
                  {...register("organization_id")}
                />
              </FormField>

              <FormField
                id="email"
                label="Email address"
                required
                error={errors.email?.message}
              >
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="you@company.com"
                  error={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  {...register("email")}
                />
              </FormField>

              <FormField
                id="password"
                label="Password"
                required
                error={errors.password?.message}
              >
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    className="pr-10"
                    error={Boolean(errors.password)}
                    aria-describedby={errors.password ? "password-error" : undefined}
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
                Sign in
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-500">
          Need a new organization workspace?{" "}
          <Link
            to="/register"
            className="font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
          >
            Create an organization
          </Link>
        </p>
      </div>
    </div>
  );
}

