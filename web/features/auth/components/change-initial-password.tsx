"use client";

import { SignOutButton, useAuth, useClerk } from "@clerk/nextjs";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { FieldError } from "@/shared/components/ui/field-error";
import { Input } from "@/shared/components/ui/input";
import { personnelError } from "@/features/personnel/personnel.logic";
import { useAuthenticatedRequest } from "../hooks/use-authenticated-request";
import type { AuthContextResponse } from "../types/auth-context";

export function ChangeInitialPassword() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const router = useRouter();
  const request = useAuthenticatedRequest();
  const [attempt, setAttempt] = useState(0);
  const [required, setRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };
  const errorFocus = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorFocus.current?.focus();
  }, [error]);
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      router.replace("/sign-in");
      return;
    }
    let cancelled = false;
    void request<AuthContextResponse>("/auth/me")
      .then((context) => {
        if (cancelled) return;
        if (!context.user.mustChangePassword) router.replace("/dashboard");
        else {
          setRequired(true);
          setError(null);
        }
      })
      .catch((cause) => {
        if (!cancelled) setError(personnelError(cause).message);
      });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, request, router, attempt]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!currentPassword) {
      nextErrors.currentPassword = "Vui lòng nhập mật khẩu hiện tại.";
    }
    if (!newPassword) {
      nextErrors.newPassword = "Vui lòng nhập mật khẩu mới.";
    } else if (newPassword.length < 8 || newPassword.length > 1024) {
      nextErrors.newPassword = "Mật khẩu mới phải có từ 8 đến 1024 ký tự.";
    } else if (currentPassword && currentPassword === newPassword) {
      nextErrors.newPassword = "Mật khẩu mới phải khác mật khẩu ban đầu.";
    }
    if (!confirmation) {
      nextErrors.confirmation = "Vui lòng nhập lại mật khẩu mới.";
    } else if (newPassword && newPassword !== confirmation) {
      nextErrors.confirmation = "Mật khẩu xác nhận chưa khớp.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(null);
      return;
    }
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await request("/auth/change-initial-password", {
        method: "POST",
        data: { currentPassword, newPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      setChanged(true);
      await signOut({ redirectUrl: "/sign-in" });
    } catch (cause) {
      const parsed = personnelError(cause);
      setError(parsed.message);
      const mapped: Record<string, string> = { ...parsed.fieldErrors };
      if (parsed.fieldErrors.initialPassword && !mapped.newPassword) {
        mapped.newPassword = parsed.fieldErrors.initialPassword;
      }
      setFieldErrors(mapped);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-5 py-10">
      <h1 className="text-2xl font-semibold">Đổi mật khẩu ban đầu</h1>
      <p className="text-sm text-muted-foreground">
        Đặt mật khẩu riêng trước khi sử dụng hệ thống. Sau khi lưu, bạn cần đăng
        nhập lại.
      </p>
      {error && (
        <div ref={errorFocus} tabIndex={-1}>
          <ErrorAlert
            message={error}
            onRetry={
              !required ? () => setAttempt((value) => value + 1) : undefined
            }
          />
        </div>
      )}
      {changed ? (
        <>
          <p role="status">
            Mật khẩu đã được đổi. Đăng nhập lại bằng mật khẩu mới.
          </p>
          <Button onClick={() => void signOut({ redirectUrl: "/sign-in" })}>
            Đến trang đăng nhập
          </Button>
        </>
      ) : required ? (
        <form noValidate onSubmit={submit} className="space-y-4">
          <label className="block space-y-1 text-sm font-medium">
            <span>Mật khẩu hiện tại <span className="text-destructive">*</span></span>
            <Input
              type="password"
              autoComplete="current-password"
              required
              maxLength={1024}
              hasError={!!fieldErrors.currentPassword}
              aria-describedby={
                fieldErrors.currentPassword ? "current-password-error" : undefined
              }
              value={currentPassword}
              onChange={(event) => {
                setCurrentPassword(event.target.value);
                clearFieldError("currentPassword");
              }}
            />
            <FieldError
              id="current-password-error"
              message={fieldErrors.currentPassword}
            />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Mật khẩu mới <span className="text-destructive">*</span></span>
            <Input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={1024}
              hasError={!!fieldErrors.newPassword}
              aria-describedby={
                fieldErrors.newPassword ? "new-password-error" : undefined
              }
              value={newPassword}
              onChange={(event) => {
                setNewPassword(event.target.value);
                clearFieldError("newPassword");
              }}
            />
            <FieldError id="new-password-error" message={fieldErrors.newPassword} />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Nhập lại mật khẩu mới <span className="text-destructive">*</span></span>
            <Input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={1024}
              hasError={!!fieldErrors.confirmation}
              aria-describedby={
                fieldErrors.confirmation ? "confirm-password-error" : undefined
              }
              value={confirmation}
              onChange={(event) => {
                setConfirmation(event.target.value);
                clearFieldError("confirmation");
              }}
            />
            <FieldError
              id="confirm-password-error"
              message={fieldErrors.confirmation}
            />
          </label>
          <Button type="submit" isLoading={busy}>
            Đổi mật khẩu và đăng nhập lại
          </Button>
        </form>
      ) : (
        !error && <p role="status">Đang kiểm tra tài khoản…</p>
      )}
      <SignOutButton>
        <Button variant="outline">Đăng xuất</Button>
      </SignOutButton>
    </main>
  );
}
