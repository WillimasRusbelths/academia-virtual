import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { test,expect } from '@playwright/test';
import { classesVite } from '../support/classes-vite';

// This upstream only probes RFC6455 transport. It is deliberately not the
// class gateway, authentication, chat protocol or a production TLS endpoint.
test('exact same-origin WebSocket proxy preserves Origin; polling/wildcards stay closed and CSP permits the connection',async({page})=>{
  const seen:Array<{path:string;origin:string|undefined}>=[];
  const upstream=createServer((_request,response)=>{response.statusCode=404;response.end();});
  upstream.on('upgrade',(request,socket)=>{
    seen.push({path:request.url??'',origin:request.headers.origin});
    const accept=createHash('sha1').update(String(request.headers['sec-websocket-key'])+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    // Empty final text frame then close; no academic or identity payload.
    socket.end(Buffer.from([0x81,0x00,0x88,0x00]));socket.on('error',()=>{});
  });
  await new Promise<void>(resolve=>upstream.listen(0,'127.0.0.1',resolve));
  const address=upstream.address();if(!address||typeof address==='string')throw new Error('Transport probe has no address.');
  const vite=await classesVite(`http://127.0.0.1:${address.port}`);
  try{
    await page.goto('/');
    const csp=await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("connect-src 'self'");expect(csp).not.toContain('connect-src *');
    const result=await page.evaluate(()=>new Promise<string>(resolve=>{
      const ws=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/api/v1/classes/socket.io/?EIO=4&transport=websocket`);
      const timer=setTimeout(()=>{ws.close();resolve('timeout');},3000);
      ws.onopen=()=>{clearTimeout(timer);resolve('open');};ws.onerror=()=>{clearTimeout(timer);resolve('error');};
    }));
    expect(result).toBe('open');expect(seen).toEqual([{path:'/api/v1/classes/socket.io/?EIO=4&transport=websocket',origin:'http://localhost:5173'}]);
    expect((await page.request.get('/api/v1/classes/socket.io/?EIO=4&transport=polling')).status()).toBe(400);
    for(const path of ['/api/v1/classes/socket.io/extra','/api/v1/classes/other-socket','/api/v1/other']){
      expect(await page.evaluate(path=>new Promise<string>(resolve=>{
        const ws=new WebSocket(`ws://${location.host}${path}?EIO=4&transport=websocket`);
        const timer=setTimeout(()=>{ws.close();resolve('timeout');},2000);
        ws.onopen=()=>{clearTimeout(timer);ws.close();resolve('open');};ws.onerror=()=>{clearTimeout(timer);resolve('error');};
      }),path)).toBe('error');
    }
    expect(seen).toHaveLength(1);
  }finally{await vite.close();await new Promise<void>((resolve,reject)=>upstream.close(error=>error?reject(error):resolve()));}
});
