CREATE TABLE "report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"title" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"template" text NOT NULL,
	"highlights" text,
	"problems" text,
	"next_steps" text,
	"created_by_id" uuid NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_template_ck" CHECK ("report"."template" in ('adviser', 'funder')),
	CONSTRAINT "report_range_ck" CHECK ("report"."end_date" >= "report"."start_date"),
	CONSTRAINT "report_title_len_ck" CHECK (char_length("report"."title") between 1 and 100),
	CONSTRAINT "report_notes_len_ck" CHECK (coalesce(char_length("report"."highlights"), 0) <= 2000 and coalesce(char_length("report"."problems"), 0) <= 2000 and coalesce(char_length("report"."next_steps"), 0) <= 2000)
);
--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "report_project_idx" ON "report" USING btree ("project_id","updated_at");