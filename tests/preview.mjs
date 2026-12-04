import { preview } from 'vite';

await preview({
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
  plugins: [{
    name: 'cloudflare-index-redirect',
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1');
        if (url.pathname !== '/index.html') return next();

        response.writeHead(307, { Location: '/' + url.search });
        response.end();
      });
    },
  }],
});
