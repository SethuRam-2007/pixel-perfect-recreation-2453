import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Hexagon, Loader2, Lock } from "lucide-react";

import { LoadingPanel } from "@/components/flaglens/state-panels";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/flaglens/visuals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ApiError,
  flaglensApi,
  getApiBaseUrl,
  getAuthToken,
  getErrorMessage,
  setAuthToken,
  subscribeUnauthorized,
} from "@/lib/flaglens-api";
import type { AuthConfigResponse, AuthUser } from "@/lib/flaglens-types";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  authConfig: AuthConfigResponse | null;
  authError: string | null;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthConfigResponse | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearClientSession = useCallback(
    (message: string | null) => {
      setAuthToken(null);
      setUser(null);
      setAuthError(message);
      try {
        window.sessionStorage.removeItem("flaglens.selectedProjectId");
        window.sessionStorage.removeItem("flaglens.activeAsyncJobs");
      } catch {
        // Ignore storage errors in restricted environments.
      }
      void queryClient.cancelQueries();
      queryClient.clear();
    },
    [queryClient],
  );

  useEffect(() => {
    return subscribeUnauthorized((detail) => {
      clearClientSession(detail || "Your session has expired. Please sign in again.");
    });
  }, [clearClientSession]);

  useEffect(() => {
    let cancelled = false;
    async function bootstrapAuth() {
      setIsAuthLoading(true);
      try {
        const config = await flaglensApi.getAuthConfig();
        if (!cancelled) {
          setAuthConfig(config);
        }
      } catch {
        // Allow login form to render and report connectivity errors on submit.
      }

      const existingToken = getAuthToken();
      if (!existingToken) {
        if (!cancelled) {
          setUser(null);
          setIsAuthLoading(false);
        }
        return;
      }

      try {
        const me = await flaglensApi.getMe();
        if (!cancelled) {
          setUser(me.user);
          setAuthError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setAuthToken(null);
          setUser(null);
          if (err instanceof ApiError && err.status === 401) {
            setAuthError("Your previous session has expired. Please sign in again.");
          }
        }
      } finally {
        if (!cancelled) {
          setIsAuthLoading(false);
        }
      }
    }

    void bootstrapAuth();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      setAuthError(null);
      try {
        const res = await flaglensApi.login(username, password);
        try {
          window.sessionStorage.removeItem("flaglens.selectedProjectId");
          window.sessionStorage.removeItem("flaglens.activeAsyncJobs");
        } catch {
          // Ignore storage errors.
        }
        queryClient.clear();
        setAuthToken(res.access_token);
        setUser(res.user);
        void queryClient.invalidateQueries({ queryKey: ["flaglens"] });
      } catch (error) {
        setAuthError(getErrorMessage(error));
        throw error;
      }
    },
    [queryClient],
  );

  const register = useCallback(
    async (username: string, password: string) => {
      setAuthError(null);
      try {
        const res = await flaglensApi.register(username, password);
        try {
          window.sessionStorage.removeItem("flaglens.selectedProjectId");
          window.sessionStorage.removeItem("flaglens.activeAsyncJobs");
        } catch {
          // Ignore storage errors.
        }
        queryClient.clear();
        setAuthToken(res.access_token);
        setUser(res.user);
        void queryClient.invalidateQueries({ queryKey: ["flaglens"] });
      } catch (error) {
        setAuthError(getErrorMessage(error));
        throw error;
      }
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      if (getAuthToken()) {
        await flaglensApi.logout();
      }
    } catch {
      // Clear local credentials even if the session already expired server-side.
    } finally {
      clearClientSession(null);
    }
  }, [clearClientSession]);

  const value: AuthContextValue = {
    user,
    isAuthenticated: Boolean(user),
    isAuthLoading,
    authConfig,
    authError,
    login,
    register,
    logout,
    clearAuthError: () => setAuthError(null),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useOptionalAuthContext(): AuthContextValue | null {
  return useContext(AuthContext);
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuthContext must be used inside AuthProvider.");
  }
  return ctx;
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { isAuthenticated, isAuthLoading, authConfig, authError, login, register, clearAuthError } =
    useAuthContext();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (isAuthLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-md">
          <LoadingPanel title="Verifying FlagLens session..." rows={3} />
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <>{children}</>;
  }

  const registrationAllowed = authConfig?.registration_enabled !== false;
  const authReady = authConfig?.auth_ready ?? true;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      if (mode === "register" && registrationAllowed) {
        await register(username.trim(), password);
      } else {
        await login(username.trim(), password);
      }
      setPassword("");
    } catch {
      // Error surfaced via authError state.
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Panel className="w-full max-w-md p-6 sm:p-7">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Hexagon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-base font-semibold text-foreground">FlagLens</h1>
              <p className="text-[11px] text-muted-foreground">Authenticated Workspace Access</p>
            </div>
          </div>
          <Badge variant="outline" className="rounded-sm font-mono text-[10px]">
            <Lock className="mr-1 size-3" aria-hidden="true" />
            Bearer Session
          </Badge>
        </div>

        {!authReady ? (
          <div
            className="mb-4 border border-danger/40 bg-danger/5 px-3 py-2.5 text-xs text-danger"
            role="alert"
          >
            Backend authentication is not configured (missing FLAGLENS_AUTH_SECRET). Contact the
            administrator to configure authentication before signing in.
          </div>
        ) : null}

        {authError ? (
          <div
            className="mb-4 flex items-start gap-2 border border-danger/40 bg-danger/5 px-3 py-2.5 text-xs text-danger"
            role="alert"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{authError}</span>
          </div>
        ) : null}

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-foreground">Username</span>
            <Input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                if (authError) clearAuthError();
              }}
              placeholder="e.g. dev.user"
              required
              minLength={3}
              maxLength={40}
              className="h-9 text-xs"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-foreground">Password</span>
            <Input
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (authError) clearAuthError();
              }}
              placeholder={mode === "register" ? "At least 8 characters" : "Enter password"}
              required
              minLength={8}
              maxLength={128}
              className="h-9 text-xs"
            />
          </label>

          <Button type="submit" className="w-full" disabled={submitting || !authReady}>
            {submitting ? <Loader2 className="animate-spin" /> : null}
            {mode === "register" && registrationAllowed ? "Create Account & Sign In" : "Sign In"}
          </Button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-[11px] text-muted-foreground">
          <span>
            Backend:{" "}
            <code className="font-mono text-[10px] text-foreground">{getApiBaseUrl()}</code>
          </span>
          {registrationAllowed ? (
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setMode((prev) => (prev === "login" ? "register" : "login"));
              }}
              className="font-medium text-primary hover:underline"
            >
              {mode === "login" ? "Need an account? Register" : "Already have an account? Sign in"}
            </button>
          ) : (
            <span>Registration disabled</span>
          )}
        </div>
      </Panel>
    </div>
  );
}
