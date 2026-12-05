"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, Keyboard, ScanLine, Search } from "lucide-react";
import { useAuthContext } from "@/features/auth";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { PageHeader } from "@/shared/components/ui/page-header";
import { managementPrimaryActionClassName } from "@/shared/lib/management-ui";
import { parseScan, scanPath } from "./scan.logic";
import { BeeLoader } from "@/shared/components/ui/bee-loader";

function Scanner({ farmId }: { farmId: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [running, setRunning] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const navigating = useRef(false);
  function open(value: string) {
    const parsed = parseScan(value, window.location.origin);
    if (!parsed) {
      setError(
        "QR không phải nhãn tài sản, mặt hàng hay tồn kho của hệ thống này. Bạn có thể nhập mã tài sản trực tiếp.",
      );
      return false;
    }
    if (navigating.current) return true;
    navigating.current = true;
    setRunning(false);
    setCameraReady(false);
    router.push(scanPath(parsed));
    return true;
  }
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    let controls: { stop: () => void } | undefined;
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error("UNSUPPORTED");
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        if (cancelled) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        controls = await new BrowserQRCodeReader().decodeFromStream(
          stream,
          video.current!,
          (result, _error, scanner) => {
            if (!cancelled && result && openRef.current(result.getText()))
              scanner.stop();
          },
        );
        if (!cancelled) setCameraReady(true);
        if (cancelled) {
          controls.stop();
          stream.getTracks().forEach((track) => track.stop());
        }
      } catch (failure) {
        stream?.getTracks().forEach((track) => track.stop());
        if (!cancelled) {
          setRunning(false);
          setCameraReady(false);
          setError(
            failure instanceof DOMException &&
              failure.name === "NotAllowedError"
              ? "Chưa được phép dùng camera. Cho phép camera trong trình duyệt hoặc nhập mã bên dưới."
              : "Không mở được camera. Kiểm tra thiết bị và kết nối HTTPS, hoặc nhập mã bên dưới.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [running]);
  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Tra cứu QR"
        description="Quét nhãn QR hoặc nhập mã để mở nhanh thông tin trong trang trại đang chọn."
      />
      <section className="mx-auto max-w-6xl overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <ScanLine className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-semibold">Tra cứu tài sản bằng QR</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">Chọn cách quét phù hợp với thiết bị của bạn.</p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${running ? "border-sky-500/20 bg-sky-500/10 text-sky-700 dark:text-sky-400" : "border-border bg-muted/40 text-muted-foreground"}`} role="status">
            {running ? <><span className="size-1.5 animate-pulse rounded-full bg-sky-600" />{cameraReady ? "Đang quét" : "Đang mở camera"}</> : <><Check className="size-3.5" aria-hidden="true" />Sẵn sàng</>}
          </span>
        </header>

        <div className="grid min-w-0 gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
          <section aria-labelledby="qr-camera-heading" className="min-w-0 space-y-4">
            <div className="flex items-center gap-2">
              <Camera className="size-4 text-primary" aria-hidden="true" />
              <h3 id="qr-camera-heading" className="text-sm font-semibold">Quét bằng camera</h3>
            </div>
            <div className="relative isolate aspect-[4/3] overflow-hidden rounded-xl border border-border bg-muted/30">
              <video
                ref={video}
                autoPlay
                muted
                playsInline
                aria-label="Hình ảnh camera quét QR"
                className={running ? "absolute inset-0 size-full bg-black object-cover" : "hidden"}
              />
              {!running && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <ScanLine className="size-7" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold">Sẵn sàng quét mã</p>
                  <p className="mt-1 max-w-sm text-sm text-muted-foreground">Camera chỉ bật sau khi bạn chọn mở và tự tắt khi dừng hoặc rời trang.</p>
                </div>
              </div>}
              {running && <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
                <div className="relative aspect-square w-[58%] max-w-64 rounded-2xl border-2 border-white/90 shadow-[0_0_0_999px_rgb(0_0_0/20%)]">
                  <span className="absolute -left-0.5 -top-0.5 size-6 rounded-tl-xl border-l-4 border-t-4 border-primary" />
                  <span className="absolute -right-0.5 -top-0.5 size-6 rounded-tr-xl border-r-4 border-t-4 border-primary" />
                  <span className="absolute -bottom-0.5 -left-0.5 size-6 rounded-bl-xl border-b-4 border-l-4 border-primary" />
                  <span className="absolute -bottom-0.5 -right-0.5 size-6 rounded-br-xl border-b-4 border-r-4 border-primary" />
                </div>
              </div>}
            </div>
            <Button
              className={running ? "w-full" : `w-full ${managementPrimaryActionClassName}`}
              variant={running ? "outline" : "default"}
              onClick={() => {
                setError("");
                setCameraReady(false);
                setRunning((value) => !value);
              }}
            >
              <Camera className="size-4" aria-hidden="true" />
              {running ? "Dừng camera" : "Mở camera quét QR"}
            </Button>
            {error && <ErrorAlert message={error} />}
          </section>

          <section aria-labelledby="qr-manual-heading" className="flex min-w-0 flex-col rounded-xl border border-border bg-muted/20 p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Keyboard className="size-4 text-primary" aria-hidden="true" />
              <h3 id="qr-manual-heading" className="text-sm font-semibold">Nhập mã thủ công</h3>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">Không dùng được camera? Nhập mã tài sản hoặc dán URL trên nhãn QR.</p>
            <form
              className="mt-5 flex flex-1 flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                open(code);
              }}
            >
              <label htmlFor="asset-scan-code" className="text-sm font-medium">Mã tài sản hoặc URL nhãn</label>
              <Input
                id="asset-scan-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
                maxLength={2048}
                placeholder="Ví dụ: AST-SMOKER-001"
                autoComplete="off"
              />
              <Button type="submit" variant="outline" className="mt-auto w-full" disabled={!code.trim()}>
                <Search className="size-4" aria-hidden="true" />Tra cứu
              </Button>
            </form>
          </section>
        </div>
        <p className="border-t border-border bg-muted/20 px-5 py-3 text-xs text-muted-foreground sm:px-6">
          Hỗ trợ nhãn QR tài sản, mặt hàng và tồn kho trong trang trại đang chọn.
          <span className="sr-only"> Trang trại {farmId}</span>
        </p>
      </section>
    </div>
  );
}

export function QrScanner() {
  const { selectedFarmId, isLoading, error } = useAuthContext();
  if (isLoading) return <BeeLoader label="Đang tải trang trại…" />;
  if (error)
    return (
      <ErrorAlert message="Không tải được quyền truy cập trang trại. Vui lòng tải lại trang." />
    );
  if (!selectedFarmId)
    return <p role="status">Chọn trang trại trước khi quét tài sản.</p>;
  return <Scanner key={selectedFarmId} farmId={selectedFarmId} />;
}
