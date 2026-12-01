import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
export default defineConfig({
  plugins: [react(),{
    name:'academia-classes-transport',
    configureServer(server){
      // Only this API path can upgrade. Other API WebSockets must fail closed;
      // Vite HMR keeps its own path and is not a business transport.
      server.httpServer?.prependListener('upgrade',(request,socket)=>{
        const url=new URL(request.url??'/', 'http://localhost');
        if(url.pathname.startsWith('/api/')&&(!/^\/api\/v1\/classes\/socket\.io\/?$/.test(url.pathname)
          ||url.searchParams.get('transport')!=='websocket')){
          socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
        }
      });
      server.middlewares.use((request,response,next)=>{
        const url=new URL(request.url??'/', 'http://localhost');
        if(/^\/api\/v1\/classes\/socket\.io\/?$/.test(url.pathname)&&url.searchParams.get('transport')==='polling'){
          response.statusCode=400;response.setHeader('Cache-Control','no-store');response.end();return;
        }
        next();
      });
    },
  },{
    name:'academia-content-policy',
    transformIndexHtml:{order:'post',handler(html,context){
      // Autorizar solo los scripts inline que introduce la herramienta (preamble de React/HMR).
      // El build actual no los necesita; nunca permitir unsafe-inline/eval para scripts.
      const hashes=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
        .filter(([,attributes,body])=>! /\bsrc\s*=/i.test(attributes)&&body.trim().length>0)
        .map(([, ,body])=>`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
      return html.replace('__ACADEMIA_SCRIPTS__',["'self'",'https://www.youtube.com',...hashes].join(' '))
        .replace('__ACADEMIA_CONNECTIONS__',context.server
          ?"'self' ws://localhost:5173 ws://127.0.0.1:5173":"'self'");
    }},
  }],
  server: { host: 'localhost', port: 5173, strictPort: true, cors:false,
    proxy: {
      '^/api/v1/classes/socket\\.io/?(?:\\?|$)':{target:process.env.API_PROXY_TARGET??'http://api:3000',ws:true,changeOrigin:false},
      '/api': { target: process.env.API_PROXY_TARGET ?? 'http://api:3000', changeOrigin: false,ws:false },
      '/health': { target: process.env.API_PROXY_TARGET ?? 'http://api:3000', changeOrigin: false,ws:false },
    } },
  preview:{cors:false},
  test: { environment: 'node', coverage: {
    provider: 'v8',
    include: ['src/**/*.{ts,tsx}'],
    exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.spec.{ts,tsx}', 'src/**/*.d.ts'],
    reporter: ['text-summary', 'html', 'lcov', 'json-summary'],
    reportsDirectory: 'coverage',
  } }
});
