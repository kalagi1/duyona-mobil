-- Önce aşağıdaki SELECT ile etkilenen kayıtları inceleyin.
-- Yalnızca zamanı henüz gelmemiş, katılıma açılmamış ve otomatik kapatılmış odalar.
-- Kullanıcı tarafından bitirilen odalar ve geçmiş tarihli odalar değiştirilmez.
SELECT id, room_id, room_title, scheduled_at, is_ended, ended_reason, join_window_opened_at
FROM rooms
WHERE room_mode = 'planned'
  AND scheduled_at > NOW()
  AND join_window_opened_at IS NULL
  AND is_ended = 1
  AND ended_reason IN ('owner_absent_timeout', 'empty_room');

-- Backend dosyalarını yükledikten sonra bu UPDATE'i çalıştırın.
UPDATE rooms
SET is_ended = 0, owner_left_at = NULL, ended_reason = NULL, updated_at = NOW()
WHERE room_mode = 'planned'
  AND scheduled_at > NOW()
  AND join_window_opened_at IS NULL
  AND is_ended = 1
  AND ended_reason IN ('owner_absent_timeout', 'empty_room');

-- Geçmiş tarihli kayıtlar için yalnızca teşhis; bunlar otomatik açılmaz.
SELECT id, room_id, room_title, scheduled_at, is_ended, ended_reason, join_window_opened_at
FROM rooms WHERE room_mode = 'planned' ORDER BY scheduled_at DESC;
