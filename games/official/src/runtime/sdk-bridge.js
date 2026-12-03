(()=>{
  let port=null, readyResolve;
  const pending=new Map();
  const REQUEST_TIMEOUT_MS=15000;
  const connected=new Promise(r=>readyResolve=r);
  const demoEvents=[];
  function emitDemo(type,payload){demoEvents.push({type,payload,at:Date.now()});window.dispatchEvent(new CustomEvent('aprincar-demo-event',{detail:{type,payload}}));}
  addEventListener('message',event=>{
    if(event.source!==window.parent||port||event.data?.type!=='APRINCAR_CONNECT'||event.data?.protocolVersion!==1||!event.ports?.[0]) return;
    port=event.ports[0];
    window.AprincarAudio?.setMuted(event.data.muted===true);
    port.onmessage=ev=>{const m=ev.data;if(m?.type==='host.audio'){window.AprincarAudio?.setMuted(m.muted===true);return;}if(m?.type!=='host.response'||!m.requestId)return;const p=pending.get(m.requestId);if(!p)return;pending.delete(m.requestId);clearTimeout(p.timer);m.ok?p.resolve(m.payload):p.reject(new Error(m.error||'Host error'));};
    port.onmessageerror=()=>{for(const [id,p] of pending){clearTimeout(p.timer);p.reject(new Error('Game host connection failed'));pending.delete(id);}};
    port.start();readyResolve();port.postMessage({type:'game.ready',payload:{protocolVersion:1}});
  });
  async function request(type,payload={}){
    await Promise.race([connected,new Promise(r=>setTimeout(r,350))]);
    if(!port){emitDemo(type,payload);return {demo:true};}
    const requestId=crypto.randomUUID();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(requestId);reject(new Error('Game host request timed out'));},REQUEST_TIMEOUT_MS);
      pending.set(requestId,{resolve,reject,timer});
      try{port.postMessage({type,requestId,payload});}
      catch(error){clearTimeout(timer);pending.delete(requestId);reject(error);}
    });
  }
  window.aprincar={
    request,
    session:{start:(p={})=>request('session.start',p),complete:(p={})=>request('session.complete',p),abandon:(p={})=>request('session.abandon',p)},
    evidence:{submit:p=>request('evidence.submit',p)},
    rewards:{request:p=>request('reward.request',p)},
    storage:{get:key=>request('storage.get',{key}),set:(key,value)=>request('storage.set',{key,value}),remove:key=>request('storage.remove',{key})},
    capability:{request:(name,payload)=>request('capability.request',{name,payload})},
    demoEvents
  };
})();
