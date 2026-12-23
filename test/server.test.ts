import { afterAll, describe, expect, test } from 'vitest';
import { everything } from '../src/data/dataset';
import { createServer, type Response } from '../src/engine/server';
import { NEWEST_FIRST } from '../src/engine/types';
import { dataset, store } from './records';

const replies: Response[] = [];
const server = createServer(store, (reply) => replies.push(reply));
afterAll(() => server.close());
const all = everything(dataset);

describe('the worker', () => {
  test('a newer filter cancels the older one, which never answers', async () => {
    replies.length = 0;
    const first = server.filter(1, all, NEWEST_FIRST);
    const second = server.filter(2, { ...all, type: 0 }, NEWEST_FIRST);
    const third = server.filter(3, { ...all, type: 1 }, NEWEST_FIRST);
    await Promise.all([first, second, third]);
    expect(replies.map((r) => r.kind === 'filtered' && r.result.id)).toEqual([3]);
  });

  test('rows for a replaced result set are refused, not answered from the new one', async () => {
    await server.filter(4, all, NEWEST_FIRST);
    await server.filter(5, { ...all, type: 2 }, NEWEST_FIRST);
    replies.length = 0;
    server.rows(1, 4, NEWEST_FIRST, 0, 100);
    server.rows(2, 5, NEWEST_FIRST, 0, 100);
    const [old, current] = replies as Extract<Response, { kind: 'rows' }>[];
    expect(old.rows).toBeNull();
    expect(current.rows).toHaveLength(100);
    expect(new Set(current.rows?.map((row) => row.type))).toEqual(new Set([dataset.types[2]]));
  });

  test('every record can be reached: the last block of the unfiltered table is the oldest', async () => {
    await server.filter(6, all, NEWEST_FIRST);
    replies.length = 0;
    server.rows(1, 6, NEWEST_FIRST, store.size - 3, store.size + 97);
    const [last] = replies as Extract<Response, { kind: 'rows' }>[];
    expect(last.rows?.map((row) => row.id)).toEqual([2, 1, 0]);
  });
});
