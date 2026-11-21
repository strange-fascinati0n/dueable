CREATE TABLE "peer_rating" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"rater_id" uuid NOT NULL,
	"ratee_id" uuid NOT NULL,
	"score" integer NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "peer_rating_score_ck" CHECK ("peer_rating"."score" between 1 and 5),
	CONSTRAINT "peer_rating_not_self_ck" CHECK ("peer_rating"."rater_id" <> "peer_rating"."ratee_id"),
	CONSTRAINT "peer_rating_comment_len_ck" CHECK (char_length("peer_rating"."comment") <= 500)
);
--> statement-breakpoint
CREATE TABLE "peer_review_round" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"title" text NOT NULL,
	"created_by_id" uuid NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "peer_rating" ADD CONSTRAINT "peer_rating_round_id_peer_review_round_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."peer_review_round"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_rating" ADD CONSTRAINT "peer_rating_rater_id_user_id_fk" FOREIGN KEY ("rater_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_rating" ADD CONSTRAINT "peer_rating_ratee_id_user_id_fk" FOREIGN KEY ("ratee_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_review_round" ADD CONSTRAINT "peer_review_round_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_review_round" ADD CONSTRAINT "peer_review_round_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "peer_rating_round_rater_ratee_uq" ON "peer_rating" USING btree ("round_id","rater_id","ratee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "peer_review_round_open_uq" ON "peer_review_round" USING btree ("project_id") WHERE "peer_review_round"."closed_at" is null;--> statement-breakpoint
CREATE INDEX "peer_review_round_project_idx" ON "peer_review_round" USING btree ("project_id","created_at");