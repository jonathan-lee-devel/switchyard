import { toPaginatedResponse } from './pagination.dto.js';

describe('toPaginatedResponse', () => {
  it('derives totalPages, rounding up a partial last page', () => {
    expect(toPaginatedResponse(['a', 'b'], 3, 2, 5)).toEqual({
      items: ['a', 'b'],
      page: 3,
      pageSize: 2,
      totalItems: 5,
      totalPages: 3,
    });
  });

  it('reports zero pages for an empty result', () => {
    expect(toPaginatedResponse([], 1, 20, 0).totalPages).toBe(0);
  });

  it('does not divide by zero when pageSize is 0', () => {
    expect(toPaginatedResponse([], 1, 0, 10).totalPages).toBe(0);
  });
});
