import { describe, expect, it } from 'vitest';
import { toQueryParams } from './destinationService';

describe('toQueryParams', () => {
  it('joins arrays, keeps scalars and drops empty values', () => {
    expect(
      toQueryParams({
        q: 'goa',
        category: ['beaches', 'cafes'],
        budget: [],
        personality: undefined,
        country: '',
        sort: 'name',
        page: 2,
      }),
    ).toEqual({ q: 'goa', category: 'beaches,cafes', sort: 'name', page: 2 });
  });
});
