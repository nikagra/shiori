-- A card's latest reviews, read when it's graded right without a peek: a run
-- of LEECH_RESET_STREAK right answers counts its lapses afresh
-- (shared/scheduler.ts).
CREATE INDEX review_log_card ON review_log (card_id, id);
