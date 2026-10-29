ALTER TABLE `direct_conversation_participants`
  ADD COLUMN `cleared_before_message_id` BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER `hidden_at`;
