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
    port.onmessage=ev=>{const m=ev.data;
      if(m?.type==='host.mouseCancel'){
        window.dispatchEvent(new CustomEvent('aprincar-mouse-cancel'));
        return;
      }
      if(m?.type==='host.audio'){window.AprincarAudio?.setMuted(m.muted===true);return;}if(m?.type!=='host.response'||!m.requestId)return;const p=pending.get(m.requestId);if(!p)return;pending.delete(m.requestId);clearTimeout(p.timer);clearTimeout(p.retryTimer);m.ok?p.resolve(m.payload):p.reject(new Error(m.error||'Host error'));};
    port.onmessageerror=()=>{for(const [id,p] of pending){clearTimeout(p.timer);clearTimeout(p.retryTimer);p.reject(new Error('Game host connection failed'));pending.delete(id);}};
    port.start();readyResolve();port.postMessage({type:'game.ready',payload:{protocolVersion:1}});
  });
  async function request(type,payload={},stableRequestId){
    // In the sandbox even session.start must reach the host. A busy parent
    // can deliver the channel after Phaser has already initialized.
    if(!port && window.parent!==window){
      let timer;
      try{
        await Promise.race([connected,new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(new Error('Game host connection timed out')),REQUEST_TIMEOUT_MS);
        })]);
      }finally{clearTimeout(timer);}
    }else if(!port){
      await Promise.race([connected,new Promise(r=>setTimeout(r,350))]);
    }
    if(!port){emitDemo(type,payload);return {demo:true};}
    const requestId=stableRequestId??crypto.randomUUID();
    if(typeof requestId!=='string'||!requestId.length||requestId.length>128)throw new Error('Invalid request ID');
    if(pending.has(requestId))throw new Error('Request ID already pending');
    // Capture the attempt once. A retry must have the same ID and exact payload.
    const message={type,requestId,payload:structuredClone(payload)};
    return new Promise((resolve,reject)=>{
      const fail=error=>{const item=pending.get(requestId);if(!item)return;pending.delete(requestId);clearTimeout(item.timer);clearTimeout(item.retryTimer);reject(error);};
      const timer=setTimeout(()=>fail(new Error('Game host request timed out')),REQUEST_TIMEOUT_MS);
      const retryTimer=(type==='evidence.submit'||type==='reward.request'||type==='storage.paintCommit')?setTimeout(()=>{
        if(!pending.has(requestId))return;
        try{port.postMessage(message);}catch(error){fail(error);}
      },REQUEST_TIMEOUT_MS/2):undefined;
      pending.set(requestId,{resolve,reject,timer,retryTimer});
      try{port.postMessage(message);}
      catch(error){fail(error);}
    });
  }
  window.aprincar={
    request,
    requestExit:()=>{if(!port)return false;try{port.postMessage({type:'APRINCAR_REQUEST_EXIT'});return true;}catch{return false;}},
    session:{start:(p={})=>request('session.start',p),complete:(p={})=>request('session.complete',p),abandon:(p={})=>request('session.abandon',p)},
    evidence:{submit:(p,id)=>request('evidence.submit',p,id)},
    rewards:{request:(p,id)=>request('reward.request',p,id)},
    storage:{get:key=>request('storage.get',{key}),set:(key,value)=>request('storage.set',{key,value}),advanceLevel:(nextLevel,key='round-progress:v1')=>request('storage.advanceLevel',{key,nextLevel}),paintCommit:(action,id,value,existing,expectedRevision)=>request('storage.paintCommit',{action,id,...(action==='save'?{value,existing,expectedRevision}:action==='delete'?{expectedRevision}:{})}),remove:key=>request('storage.remove',{key})},
    capability:{request:(name,payload)=>request('capability.request',{name,payload})},
    demoEvents
  };
})();
