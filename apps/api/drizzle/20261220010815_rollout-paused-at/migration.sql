-- A rollout records when it was paused (`pausedAt`) rather than only whether it is
-- (`paused`), so its schedule can wait while paused and pick up where it stopped. A
-- rollout paused before now counts as paused from now: when it was paused is unknown.
UPDATE "flag_states"
SET "strategy" = ("strategy" - 'paused') || jsonb_build_object(
	'pausedAt',
	CASE
		WHEN ("strategy" ->> 'paused')::boolean
			THEN to_jsonb(to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
		ELSE 'null'::jsonb
	END
)
WHERE "strategy" ->> 'kind' = 'rollout';
