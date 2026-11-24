CREATE TABLE "copilot_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"day" date NOT NULL,
	"feature" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "copilot_usage_feature_ck" CHECK ("copilot_usage"."feature" in ('risk', 'extract', 'draft'))
);
--> statement-breakpoint
CREATE TABLE "risk_brief" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"day" date NOT NULL,
	"data" jsonb NOT NULL,
	"ai" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_dismissal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"risk_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "risk_dismissal_key_len_ck" CHECK (char_length("risk_dismissal"."risk_key") <= 80)
);
--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "source_meeting_id" uuid;--> statement-breakpoint
ALTER TABLE "report" ADD COLUMN "summary" text;--> statement-breakpoint
ALTER TABLE "report" ADD COLUMN "summary_ai_assisted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "report" ADD COLUMN "summary_by_id" uuid;--> statement-breakpoint
ALTER TABLE "assistant_daily" ADD COLUMN "copilot_calls" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "copilot_usage" ADD CONSTRAINT "copilot_usage_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_brief" ADD CONSTRAINT "risk_brief_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_dismissal" ADD CONSTRAINT "risk_dismissal_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_dismissal" ADD CONSTRAINT "risk_dismissal_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "copilot_usage_project_day_feature_uq" ON "copilot_usage" USING btree ("project_id","day","feature");--> statement-breakpoint
CREATE UNIQUE INDEX "risk_brief_project_day_uq" ON "risk_brief" USING btree ("project_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "risk_dismissal_uq" ON "risk_dismissal" USING btree ("user_id","project_id","day","risk_key");--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_source_meeting_id_meeting_id_fk" FOREIGN KEY ("source_meeting_id") REFERENCES "public"."meeting"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_summary_by_id_user_id_fk" FOREIGN KEY ("summary_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_summary_len_ck" CHECK (coalesce(char_length("report"."summary"), 0) <= 4000);