"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { Check, ImageOff, Upload } from "lucide-react";
import { useAuthenticatedRequest } from "@/features/auth";
import { imageLoader } from "@/shared/lib/cloudinary-image";
import { cn } from "@/shared/lib/utils";
import { uploadStoreImage } from "../api/store-admin.api";
import {
  isVndAmount,
  STORE_IMAGE_TYPES,
  storeAdminError,
  validateStoreImage,
} from "../store-admin.logic";
import type {
  StoreImage,
  StoreVariant,
  StoreVariantInput,
} from "../types/store-admin";
import { Button } from "@/shared/components/ui/button";
import { ErrorAlert } from "@/shared/components/ui/error-alert";
import { FormDialog } from "@/shared/components/ui/form-dialog";
import { Input } from "@/shared/components/ui/input";
import { StoreItemPicker } from "./store-item-picker";

export function StoreVariantForm({
  farmId,
  productId,
  variant,
  images,
  onImageUploaded,
  onSubmit,
  onClose,
}: {
  farmId: string;
  productId: string;
  variant?: StoreVariant;
  images: StoreImage[];
  onImageUploaded: (image: StoreImage) => void;
  onSubmit: (input: StoreVariantInput) => Promise<unknown>;
  onClose: () => void;
}) {
  const request = useAuthenticatedRequest();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(
    variant?.imageId ?? null,
  );
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleQuickUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;
    const invalid = validateStoreImage(file);
    if (invalid) {
      setUploadError(`${file.name}: ${invalid}`);
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      const { data } = await uploadStoreImage(
        request,
        farmId,
        productId,
        file,
        variant?.name ?? "",
      );
      onImageUploaded(data);
      setSelectedImageId(data.id);
    } catch (failure) {
      setUploadError(storeAdminError(failure));
    } finally {
      setUploading(false);
    }
  };

  return (
    <FormDialog
      errorMessage={storeAdminError}
      title={variant ? "Sửa quy cách bán" : "Thêm quy cách bán"}
      description="Vật tư đầu tiên là của trại đang chọn và quyết định đơn vị của quy cách; các trại khác tự gắn vật tư cùng đơn vị."
      contentClassName="sm:max-w-xl"
      onClose={onClose}
      onSubmit={(data) => {
        const price = String(data.get("price") ?? "").trim();
        if (!isVndAmount(price)) {
          throw {
            status: 400,
            message:
              "Giá bán phải là số nguyên từ 0 đến 9.007.199.254.740.991 đồng.",
          };
        }
        return onSubmit({
          ...(variant ? {} : { itemId: String(data.get("itemId")) }),
          name: String(data.get("name")).trim(),
          price,
          quantityStep: String(data.get("quantityStep")).trim(),
          active: data.get("active") === "on",
          imageId: selectedImageId,
        });
      }}
    >
      {!variant && <StoreItemPicker farmId={farmId} />}
      <label className="block space-y-2 text-sm font-medium">
        Tên quy cách
        <Input
          name="name"
          required
          maxLength={255}
          pattern=".*\S.*"
          title="Tên quy cách không được để trống hoặc chỉ gồm khoảng trắng."
          placeholder="Chai 500ml"
          defaultValue={variant?.name}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-2 text-sm font-medium">
          Giá bán (VNĐ)
          <Input
            name="price"
            required
            inputMode="numeric"
            pattern="0|[1-9][0-9]{0,17}"
            title="Giá bán phải là số nguyên VNĐ không âm (ví dụ: 250000)."
            defaultValue={variant?.price}
          />
        </label>
        <label className="block space-y-2 text-sm font-medium">
          Bước số lượng
          <Input
            name="quantityStep"
            required
            inputMode="decimal"
            pattern="(0|[1-9][0-9]{0,14})(\.[0-9]{1,3})?"
            title="Bước số lượng phải là số không âm, tối đa 3 chữ số thập phân (ví dụ: 1 hoặc 0.5)."
            defaultValue={variant?.quantityStep ?? "1"}
          />
        </label>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium">Ảnh riêng của quy cách</p>
            <p className="text-xs text-muted-foreground">
              Để trống sẽ dùng ảnh đại diện của sản phẩm.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            isLoading={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-3.5" aria-hidden="true" />
            Tải ảnh mới
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept={STORE_IMAGE_TYPES.join(",")}
            hidden
            onChange={(event) => void handleQuickUpload(event.target.files)}
          />
        </div>
        {uploadError && <ErrorAlert message={uploadError} />}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setSelectedImageId(null)}
            aria-pressed={selectedImageId === null}
            className={cn(
              "relative flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border p-2 text-center text-xs transition-colors cursor-pointer",
              selectedImageId === null
                ? "border-primary bg-primary/5 font-medium text-foreground ring-2 ring-primary/30"
                : "border-border text-muted-foreground hover:bg-muted/50",
            )}
          >
            <ImageOff className="size-4" aria-hidden="true" />
            <span>Ảnh mặc định</span>
            {selectedImageId === null && (
              <Check
                className="absolute right-1.5 top-1.5 size-3.5 text-primary"
                aria-hidden="true"
              />
            )}
          </button>
          {images.map((image, index) => {
            const isSelected = selectedImageId === image.id;
            return (
              <button
                key={image.id}
                type="button"
                onClick={() => setSelectedImageId(image.id)}
                aria-label={image.alt || `Chọn ảnh ${index + 1}`}
                aria-pressed={isSelected}
                className={cn(
                  "relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted/20 transition-all cursor-pointer",
                  isSelected
                    ? "border-primary ring-2 ring-primary/30"
                    : "border-border opacity-80 hover:opacity-100",
                )}
              >
                <Image
                  src={image.url}
                  loader={imageLoader(image.url)}
                  alt={image.alt || `Ảnh ${index + 1}`}
                  fill
                  sizes="140px"
                  className="object-cover"
                />
                {isSelected && (
                  <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs">
                    <Check className="size-3" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          name="active"
          defaultChecked={variant?.active ?? true}
          className="size-4"
        />
        Đang bán
      </label>
    </FormDialog>
  );
}
