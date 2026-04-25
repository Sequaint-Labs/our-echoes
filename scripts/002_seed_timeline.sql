-- Seed initial timeline events for Peter Norman Tudhope Nelson
-- Born: 16 June 1952 - Passed: 24 March 2026

INSERT INTO timeline_events (event_date, title, description, display_order) VALUES
('1952-06-16', 'Born in South Africa', 'Peter Norman Tudhope Nelson was born on 16 June 1952.', 1),
('2026-03-24', 'Passed Away', 'Peter passed away peacefully on 24 March 2026, surrounded by loved ones.', 100)
ON CONFLICT DO NOTHING;
