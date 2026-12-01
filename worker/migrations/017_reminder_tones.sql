UPDATE reminders SET tone = 'normal' WHERE tone IN ('friendly', 'funny');
UPDATE reminders SET tone = 'important' WHERE tone = 'urgent';
UPDATE reminders SET tone = 'critical' WHERE tone = 'aggressive';
