CREATE TABLE "meeting_absence_notice" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meeting_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"withdrawn_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_absence_notice_reason_len_ck" CHECK (char_length("meeting_absence_notice"."reason") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "meeting_proposal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"title" text NOT NULL,
	"location" text,
	"meeting_url" text,
	"agenda" text DEFAULT '' NOT NULL,
	"meeting_id" uuid,
	"official_option_id" uuid,
	"withdrawn_at" timestamp with time zone,
	"created_by_id" uuid NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_proposal_title_len_ck" CHECK (char_length("meeting_proposal"."title") between 1 and 100),
	CONSTRAINT "meeting_proposal_location_len_ck" CHECK (coalesce(char_length("meeting_proposal"."location"), 0) <= 200),
	CONSTRAINT "meeting_proposal_agenda_len_ck" CHECK (char_length("meeting_proposal"."agenda") <= 4000)
);
--> statement-breakpoint
CREATE TABLE "meeting_proposal_answer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"option_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"answer" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_proposal_answer_ck" CHECK ("meeting_proposal_answer"."answer" in ('free', 'busy'))
);
--> statement-breakpoint
CREATE TABLE "meeting_proposal_option" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_proposal_option_time_ck" CHECK ("meeting_proposal_option"."ends_at" > "meeting_proposal_option"."starts_at" and "meeting_proposal_option"."ends_at" - "meeting_proposal_option"."starts_at" <= interval '8 hours')
);
--> statement-breakpoint
ALTER TABLE "meeting_absence_notice" ADD CONSTRAINT "meeting_absence_notice_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_absence_notice" ADD CONSTRAINT "meeting_absence_notice_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_proposal" ADD CONSTRAINT "meeting_proposal_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_proposal" ADD CONSTRAINT "meeting_proposal_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_proposal" ADD CONSTRAINT "meeting_proposal_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_proposal_answer" ADD CONSTRAINT "meeting_proposal_answer_option_id_meeting_proposal_option_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."meeting_proposal_option"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_proposal_answer" ADD CONSTRAINT "meeting_proposal_answer_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_proposal_option" ADD CONSTRAINT "meeting_proposal_option_proposal_id_meeting_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."meeting_proposal"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_absence_notice_uq" ON "meeting_absence_notice" USING btree ("meeting_id","user_id");--> statement-breakpoint
CREATE INDEX "meeting_proposal_project_idx" ON "meeting_proposal" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_proposal_answer_uq" ON "meeting_proposal_answer" USING btree ("option_id","user_id");--> statement-breakpoint
CREATE INDEX "meeting_proposal_option_proposal_idx" ON "meeting_proposal_option" USING btree ("proposal_id");