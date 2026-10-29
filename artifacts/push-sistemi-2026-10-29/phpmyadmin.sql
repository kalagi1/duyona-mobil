CREATE TABLE IF NOT EXISTS `user_notification_preferences` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `push_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `messages_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `social_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `rooms_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `room_reminders_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `psychology_content_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `marketing_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `web_info_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `marketing_frequency` VARCHAR(20) NOT NULL DEFAULT 'balanced',
  `timezone` VARCHAR(64) NOT NULL DEFAULT 'Europe/Istanbul',
  `created_at` TIMESTAMP NULL, `updated_at` TIMESTAMP NULL,
  PRIMARY KEY (`id`), UNIQUE KEY `unp_user_unique` (`user_id`),
  CONSTRAINT `unp_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_dispatches` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `category` VARCHAR(40) NOT NULL,
  `dedupe_key` VARCHAR(191) NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'sent',
  `source_type` VARCHAR(60) NULL, `source_id` BIGINT UNSIGNED NULL,
  `opened_at` TIMESTAMP NULL, `created_at` TIMESTAMP NULL, `updated_at` TIMESTAMP NULL,
  PRIMARY KEY (`id`), UNIQUE KEY `nd_user_dedupe_unique` (`user_id`,`dedupe_key`),
  KEY `nd_user_category_created` (`user_id`,`category`,`created_at`),
  CONSTRAINT `nd_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_campaigns` (
  `id` CHAR(36) NOT NULL, `admin_id` BIGINT UNSIGNED NOT NULL,
  `title` VARCHAR(100) NOT NULL, `body` VARCHAR(500) NOT NULL,
  `category` VARCHAR(40) NOT NULL DEFAULT 'marketing', `audience` VARCHAR(30) NOT NULL DEFAULT 'all',
  `target_type` VARCHAR(20) NOT NULL DEFAULT 'screen', `target_value` VARCHAR(500) NULL,
  `scheduled_at` TIMESTAMP NULL, `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
  `sent_count` INT UNSIGNED NOT NULL DEFAULT 0, `failed_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `started_at` TIMESTAMP NULL, `completed_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP NULL, `updated_at` TIMESTAMP NULL,
  PRIMARY KEY (`id`), KEY `nc_status_schedule` (`status`,`scheduled_at`),
  CONSTRAINT `nc_admin_fk` FOREIGN KEY (`admin_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_content_pool` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, `created_by` BIGINT UNSIGNED NULL,
  `title` VARCHAR(100) NOT NULL DEFAULT 'Bugünün psikoloji notu', `body` VARCHAR(500) NOT NULL,
  `screen_path` VARCHAR(120) NOT NULL DEFAULT '/discover/updates', `interest_tags` JSON NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1, `last_sent_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP NULL, `updated_at` TIMESTAMP NULL,
  PRIMARY KEY (`id`), CONSTRAINT `ncp_admin_fk` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `notification_content_pool` (`title`,`body`,`screen_path`,`is_active`,`created_at`,`updated_at`)
SELECT 'Bugünün psikoloji notu','Bir odaya girip neden geldiğini unuttun mu? Bunun bir açıklaması olabilir.','/discover/updates',1,NOW(),NOW()
WHERE NOT EXISTS (SELECT 1 FROM `notification_content_pool` LIMIT 1);
INSERT INTO `notification_content_pool` (`title`,`body`,`screen_path`,`is_active`,`created_at`,`updated_at`) VALUES
('Bugünün psikoloji notu','Bazen neden hayır diyemiyoruz? Sınır koymanın psikolojisini keşfet.','/discover/updates',1,NOW(),NOW()),
('Bugünün psikoloji notu','Sürekli aynı konuşmayı düşünüyor musun?','/discover/updates',1,NOW(),NOW()),
('Bugünün psikoloji notu','Dinlenirken bile suçluluk hissediyor musun?','/discover/updates',1,NOW(),NOW()),
('Bugünün psikoloji notu','Neden bazı şeyleri sürekli erteliyoruz?','/discover/updates',1,NOW(),NOW()),
('Bugünün psikoloji notu','Herkesi memnun etmek neden bu kadar yorucu?','/discover/updates',1,NOW(),NOW()),
('Bugünün psikoloji notu','Zihnimiz neden özellikle geceleri daha fazla düşünüyor?','/discover/updates',1,NOW(),NOW()),
('Bugünün psikoloji notu','Kendinle nasıl konuştuğunu hiç fark ettin mi?','/discover/updates',1,NOW(),NOW()),
('Bugünün psikoloji notu','Bazen hiçbir şey yapmak istememenin nedenleri neler olabilir?','/discover/updates',1,NOW(),NOW()),
('Bugünün psikoloji notu','Her şeyi kontrol etmeye çalışmak neden yorucu?','/discover/updates',1,NOW(),NOW());
