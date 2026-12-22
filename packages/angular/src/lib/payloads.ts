import type { FlagConfigDto, FlagRemovedDto, FlagSnapshotDto } from '@jdevel/switchyard-common';

// Checks on what the stream sends, before the SDK trusts it. They check the fields the
// SDK reads, not every rule the API keeps, so an event a later API extends still passes.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isFlagConfig(value: unknown): value is FlagConfigDto {
  return (
    isRecord(value) &&
    typeof value['key'] === 'string' &&
    Array.isArray(value['values']) &&
    typeof value['enabled'] === 'boolean' &&
    typeof value['killed'] === 'boolean' &&
    isRecord(value['strategy']) &&
    typeof value['strategy']['kind'] === 'string' &&
    typeof value['updatedAt'] === 'string'
  );
}

export function isFlagSnapshot(value: unknown): value is FlagSnapshotDto {
  return isRecord(value) && Array.isArray(value['flags']) && value['flags'].every(isFlagConfig);
}

export function isFlagRemoval(value: unknown): value is FlagRemovedDto {
  return isRecord(value) && typeof value['key'] === 'string';
}
