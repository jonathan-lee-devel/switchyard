-- Every instance starts with the three environments most apps run in. Flags keep
-- a separate state in each one.
INSERT INTO "environments" ("key", "name", "production", "position") VALUES
	('development', 'Development', false, 0),
	('staging', 'Staging', false, 1),
	('production', 'Production', true, 2);
