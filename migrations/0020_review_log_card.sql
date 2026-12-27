-- A card's latest reviews, read at each grade: a run of LEECH_RESET_STREAK
-- right answers in a row counts its lapses afresh (shared/scheduler.ts).
CREATE INDEX review_log_card ON review_log (card_id, id);
