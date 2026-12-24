import {
  type EnvironmentDto,
  type FlagDto,
  type FlagStrategyDto,
  FlagType,
} from '@jdevel/switchyard-common';
import { attributeUsers, describeKinds, flagCount } from './attribute-usage';

const env = (key: string): EnvironmentDto => ({ key, name: key, production: false });

const everyone: FlagStrategyDto = { kind: 'everyone', serve: true };
const rollout: FlagStrategyDto = {
  kind: 'rollout',
  serve: true,
  bucketBy: 'orgId',
  steps: [],
  pausedAt: null,
};
const targeting: FlagStrategyDto = {
  kind: 'targeting',
  rules: [{ attribute: 'orgId', operator: 'is-one-of', values: ['1'], serve: true }],
  fallthrough: false,
};

function flag(key: string, strategies: Record<string, FlagStrategyDto>): FlagDto {
  return {
    key,
    name: key,
    description: '',
    type: FlagType.Boolean,
    values: [false, true],
    createdAt: '',
    updatedAt: '',
    // Off, which keeps the strategy and so still counts.
    environments: Object.fromEntries(
      Object.entries(strategies).map(([name, strategy]) => [
        name,
        { enabled: false, killedAt: null, strategy },
      ]),
    ),
  };
}

describe('attributeUsers', () => {
  it('groups where each flag uses the attribute by how, in environment order', () => {
    const [dev, qa, prod] = [env('dev'), env('qa'), env('prod')];
    const used = flag('used', { prod: targeting, dev: rollout, qa: targeting });
    const users = attributeUsers(
      'orgId',
      [used, flag('unused', { dev: everyone })],
      [dev, qa, prod],
    );

    expect(users).toEqual([
      {
        flag: used,
        uses: [
          { kind: 'rollout', environments: [dev] },
          { kind: 'targeting', environments: [qa, prod] },
        ],
      },
    ]);
    expect(describeKinds(users)).toBe('rollout, targeting');
  });

  it('tells names apart by case', () => {
    expect(attributeUsers('orgid', [flag('used', { dev: rollout })], [env('dev')])).toEqual([]);
  });
});

describe('flagCount', () => {
  it('counts one flag and many', () => {
    expect(flagCount(1)).toBe('1 flag');
    expect(flagCount(2)).toBe('2 flags');
  });
});
