import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const screenshotDirectory = process.env.APRINCAR_PREWRITING_ROTATION_SCREENSHOTS;
const screenshot = async (page, name) => {
  if (screenshotDirectory) await page.screenshot({ path: path.join(screenshotDirectory, name) });
};

const html = await readFile(new URL('../games/prewriting-trails/game.html', import.meta.url));
const server = http.createServer((req, res) => {
  if (req.url === '/game') return res.writeHead(200, { 'content-type': 'text/html' }).end(html);
  res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{border:0;margin:0;width:100%;height:100%;display:block}</style><iframe title="Caminhos" src="/game"></iframe>');
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, chromiumSandbox:true});
test.after(async () => { await browser.close(); await new Promise(resolve => server.close(resolve)); });

test('retains completed ink and abandons an active stroke after rotation', {timeout:120000}, async () => {
  const page = await browser.newPage({viewport:{width:390,height:844}, hasTouch:true, isMobile:true});
  const errors=[]; page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    if (window.parent !== window) return;
    window.__messages = [];
    window.addEventListener('DOMContentLoaded', () => {
      const iframe = document.querySelector('iframe');
      iframe.addEventListener('load', () => {
        const channel = new MessageChannel();
        channel.port1.onmessage = ({data}) => {
          if (!data?.requestId) return;
          window.__messages.push(data.type);
          const payload = data.type === 'session.start' ? {sessionId:'synthetic'} : data.type === 'storage.get' ? {nextLevel:1} : {};
          channel.port1.postMessage({type:'host.response',requestId:data.requestId,ok:true,payload});
        };
        channel.port1.start(); iframe.contentWindow.postMessage({type:'APRINCAR_CONNECT',protocolVersion:1}, '*', [channel.port2]);
      }, {once:true});
    }, {once:true});
  });
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const frame = await (await page.locator('iframe').elementHandle()).contentFrame();
    await frame.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.inputReady);
    const read = () => frame.evaluate(() => window.__APRINCAR_GAME_STATE__);
    let state = await read();
    const point = async (x,y) => {const rect=await frame.locator('canvas').boundingBox();const zone=state.targets.find(t=>t.kind==='draw-zone');return {x:rect.x+(zone.x+x*zone.w)*rect.width/state.viewport.width,y:rect.y+(zone.y+y*zone.h)*rect.height/state.viewport.height};};
    let a=await point(-.3,0), b=await point(0,0);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[b]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await frame.waitForFunction(() => window.__APRINCAR_GAME_STATE__.strokeCount===1);
    await screenshot(page, 'before-390.png');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[b]});
    await frame.waitForFunction(() => window.__APRINCAR_GAME_STATE__.strokeCount===2);
    await page.setViewportSize({width:568,height:320});
    await frame.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.viewport?.width===568, null, {timeout:10000});
    state=await read();
    assert.equal(state.strokeCount,1);
    assert.equal(state.level,1);
    assert.equal(state.attempts ?? 0,0);
    assert.equal((await page.evaluate(() => window.__messages)).filter(x=>x==='evidence.submit').length,0);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal((await read()).strokeCount,1);
    await screenshot(page, 'after-568.png');
    await page.setViewportSize({width:390,height:844});
    await frame.waitForFunction(() => window.__APRINCAR_GAME_STATE__?.viewport?.width===390, null, {timeout:10000});
    assert.equal((await read()).strokeCount,1);
    assert.deepEqual(errors,[]);
    await cdp.detach();
  } finally { await page.close(); }
});
