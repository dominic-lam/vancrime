import { buildStore, type ColumnFile, type Manifest, type RecordStore } from './store';
import blockUrl from '../../data/records/block.bin?url';
import blocksUrl from '../../data/records/blocks.bin?url';
import dayUrl from '../../data/records/day.bin?url';
import manifestUrl from '../../data/records/manifest.json?url';
import minuteUrl from '../../data/records/minute.bin?url';
import neighbourhoodUrl from '../../data/records/neighbourhood.bin?url';
import typeUrl from '../../data/records/type.bin?url';

const URLS: Record<ColumnFile, string> = {
  day: dayUrl,
  minute: minuteUrl,
  type: typeUrl,
  neighbourhood: neighbourhoodUrl,
  block: blockUrl,
  blocks: blocksUrl,
};

async function open(url: string): Promise<globalThis.Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response;
}

/** Download the column files at once and unzip each as it arrives. */
export async function loadStore(
  types: string[],
  neighbourhoods: string[],
  onProgress: (loaded: number, total: number) => void,
): Promise<RecordStore> {
  const manifest = (await (await open(manifestUrl)).json()) as Manifest;
  const total = Object.values(manifest.bytes).reduce((a, b) => a + b, 0);
  let loaded = 0;

  const unzip = async (url: string): Promise<ArrayBuffer> => {
    const { body } = await open(url);
    if (!body) throw new Error(`Empty reply for ${url}`);
    const count = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, controller) {
        loaded += chunk.byteLength;
        onProgress(loaded, total);
        controller.enqueue(chunk);
      },
    });
    const unzipped = body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'));
    return new Response(unzipped).arrayBuffer();
  };

  const names = Object.keys(URLS) as ColumnFile[];
  const buffers = await Promise.all(names.map((name) => unzip(URLS[name])));
  const files = Object.fromEntries(names.map((name, i) => [name, buffers[i]])) as Record<
    ColumnFile,
    ArrayBuffer
  >;
  return buildStore(manifest, types, neighbourhoods, files);
}
