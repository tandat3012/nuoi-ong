CREATE TYPE "public"."cod_settlement_status" AS ENUM('PENDING_APPROVAL', 'CONFIRMED', 'REJECTED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "cod_settlement_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"settlement_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"amount" numeric(18, 0) NOT NULL,
	CONSTRAINT "uq_cod_settlement_orders_pair" UNIQUE("settlement_id","order_id"),
	CONSTRAINT "ck_cod_settlement_orders_amount" CHECK ("cod_settlement_orders"."amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "cod_settlement_orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cod_settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"settlement_number" integer GENERATED ALWAYS AS IDENTITY (sequence name "cod_settlements_settlement_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"farm_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"shipper_member_id" uuid NOT NULL,
	"settlement_date" date NOT NULL,
	"status" "cod_settlement_status" DEFAULT 'PENDING_APPROVAL' NOT NULL,
	"order_count" integer NOT NULL,
	"total_amount" numeric(18, 0) NOT NULL,
	"note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by_member_id" uuid,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_cod_settlements_number" UNIQUE("settlement_number"),
	CONSTRAINT "ck_cod_settlements_totals" CHECK ("cod_settlements"."order_count" > 0 AND "cod_settlements"."total_amount" >= 0 AND "cod_settlements"."total_amount" <= 9007199254740991),
	CONSTRAINT "ck_cod_settlements_review" CHECK (
        ("cod_settlements"."status" = 'PENDING_APPROVAL' AND "cod_settlements"."reviewed_at" IS NULL AND "cod_settlements"."reviewed_by_member_id" IS NULL AND "cod_settlements"."rejection_reason" IS NULL AND "cod_settlements"."cancelled_at" IS NULL)
        OR ("cod_settlements"."status" = 'CONFIRMED' AND "cod_settlements"."reviewed_at" IS NOT NULL AND "cod_settlements"."reviewed_by_member_id" IS NOT NULL AND "cod_settlements"."rejection_reason" IS NULL AND "cod_settlements"."cancelled_at" IS NULL)
        OR ("cod_settlements"."status" = 'REJECTED' AND "cod_settlements"."reviewed_at" IS NOT NULL AND "cod_settlements"."reviewed_by_member_id" IS NOT NULL AND "cod_settlements"."rejection_reason" IS NOT NULL AND length(trim("cod_settlements"."rejection_reason")) > 0 AND "cod_settlements"."cancelled_at" IS NULL)
        OR ("cod_settlements"."status" = 'CANCELLED' AND "cod_settlements"."cancelled_at" IS NOT NULL AND "cod_settlements"."reviewed_at" IS NULL AND "cod_settlements"."reviewed_by_member_id" IS NULL AND "cod_settlements"."rejection_reason" IS NULL)
      )
);
--> statement-breakpoint
ALTER TABLE "cod_settlements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "store_orders" ADD COLUMN "cod_settlement_id" uuid;--> statement-breakpoint
ALTER TABLE "cod_settlement_orders" ADD CONSTRAINT "cod_settlement_orders_settlement_id_cod_settlements_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."cod_settlements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cod_settlement_orders" ADD CONSTRAINT "cod_settlement_orders_order_id_store_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."store_orders"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cod_settlements" ADD CONSTRAINT "cod_settlements_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cod_settlements" ADD CONSTRAINT "cod_settlements_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cod_settlements" ADD CONSTRAINT "cod_settlements_shipper_member_id_farm_members_id_fk" FOREIGN KEY ("shipper_member_id") REFERENCES "public"."farm_members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cod_settlements" ADD CONSTRAINT "cod_settlements_reviewed_by_member_id_farm_members_id_fk" FOREIGN KEY ("reviewed_by_member_id") REFERENCES "public"."farm_members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_cod_settlement_orders_order" ON "cod_settlement_orders" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_cod_settlements_farm_status_submitted" ON "cod_settlements" USING btree ("farm_id","status","submitted_at" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE INDEX "idx_cod_settlements_shipper_submitted" ON "cod_settlements" USING btree ("farm_id","shipper_member_id","submitted_at" DESC NULLS LAST,"id");--> statement-breakpoint
ALTER TABLE "store_orders" ADD CONSTRAINT "store_orders_cod_settlement_id_cod_settlements_id_fk" FOREIGN KEY ("cod_settlement_id") REFERENCES "public"."cod_settlements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_store_orders_cod_settlement" ON "store_orders" USING btree ("cod_settlement_id");