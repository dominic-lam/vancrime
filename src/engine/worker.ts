import { loadStore } from './load';
import { createServer, type Request, type Response } from './server';

const post = (response: Response) => postMessage(response);
let server: ReturnType<typeof createServer> | null = null;

addEventListener('message', (event: MessageEvent<Request>) => {
  const request = event.data;
  switch (request.kind) {
    case 'load':
      loadStore(request.types, request.neighbourhoods, (loaded, total) =>
        post({ kind: 'progress', loaded, total }),
      ).then(
        (store) => {
          server = createServer(store, post);
          post({ kind: 'ready' });
        },
        (error: unknown) => post({ kind: 'failed', message: String(error) }),
      );
      break;
    case 'filter':
      void server?.filter(request.id, request.filter, request.sort);
      break;
    case 'rows':
      server?.rows(request.request, request.id, request.sort, request.start, request.end);
      break;
  }
});
