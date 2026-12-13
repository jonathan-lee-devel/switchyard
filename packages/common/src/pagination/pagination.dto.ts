export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** Query parameters accepted by paginated list endpoints. Pages are 1-based. */
export interface PaginationQueryDto {
  page?: number;
  pageSize?: number;
}

/** Envelope returned by paginated list endpoints. */
export interface PaginatedResponseDto<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

/** Wraps one page of items in a {@link PaginatedResponseDto}, deriving `totalPages`. */
export function toPaginatedResponse<T>(
  items: T[],
  page: number,
  pageSize: number,
  totalItems: number,
): PaginatedResponseDto<T> {
  return {
    items,
    page,
    pageSize,
    totalItems,
    totalPages: pageSize > 0 ? Math.ceil(totalItems / pageSize) : 0,
  };
}
