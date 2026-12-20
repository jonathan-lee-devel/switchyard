import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';

const browser = join(import.meta.dirname, '../browser');
const types: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.ico': 'image/x-icon',
};
const engine = new AngularNodeAppEngine();

const handler = createNodeRequestHandler(async (request, response) => {
  // The browser's scripts and styles, as express.static would serve them.
  const path = normalize(decodeURIComponent((request.url ?? '/').split('?')[0] ?? '/'));
  const file = join(browser, path);
  if (path !== '/' && file.startsWith(browser) && existsSync(file) && statSync(file).isFile()) {
    response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).pipe(response);
    return;
  }
  const rendered = await engine.handle(request);
  if (rendered) {
    await writeResponseToNodeResponse(rendered, response);
  } else {
    response.statusCode = 404;
    response.end();
  }
});

if (isMainModule(import.meta.url)) {
  createServer(handler).listen(Number(process.env['PORT'] ?? 4000));
}

export const reqHandler = handler;
