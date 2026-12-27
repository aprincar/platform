import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { runInNewContext } from 'node:vm'

function memory() {
 let Scene, now=0
 const document=new EventTarget()
 const window={AprincarBaseScene:class {},AprincarConstants:{},createAprincarPhaserConfig:(scene)=>{Scene=scene}}
 runInNewContext(readFileSync(new URL('../src/games/memory-animals.js',import.meta.url),'utf8'),{window, Phaser:{Game:class {}}, document, performance:{now:()=>now}})
 const scene=new Scene()
 scene.events=new EventEmitter()
 const cards=[false,false].map(()=>({scaleX:1, face:{visible:false},getData(key){assert.equal(key,'frontGfx');return this.face}}))
 const frame=(t)=>{ now=t;scene.events.emit('postupdate',t,16) }
 return {scene,document,cards,frame}
}

test('memory waits for two fully revealed faces, then resolves once even with slow frames',()=>{
 const {scene,cards,frame}=memory()
 let calls=0
 scene.afterPairVisible(cards,()=>calls++)
 frame(800)
 cards[0].face.visible=true
 cards[1].face.visible=true
 cards[1].scaleX=0.5
 frame(1100)
 cards[1].scaleX=1
 frame(1400)
 frame(1609)
 assert.equal(calls,0)
 frame(1610)
 frame(1900)
 assert.equal(calls,1)
 assert.equal(scene.events.listenerCount('postupdate'),0)
})
test('memory excludes hidden time and detaches on scene cleanup',()=>{
 const {scene,document,cards,frame}=memory()
 let calls=0
 scene.afterPairVisible(cards,()=>calls++)
 cards.forEach(card=>card.face.visible=true)
 frame(0)
 frame(449)
 assert.equal(calls,0)
 document.hidden=true
 document.dispatchEvent(new Event('visibilitychange'))
 frame(5000)
 document.hidden=false
 document.dispatchEvent(new Event('visibilitychange'))
 frame(5100)
 frame(5309)
 assert.equal(calls,0)
 frame(5310)
 assert.equal(calls,1)
 scene.afterPairVisible(cards,()=>calls++)
 scene.removeMemoryControls()
 frame(6000)
 frame(8000)
 assert.equal(calls,1)
 assert.equal(scene.events.listenerCount('postupdate'),0)
})
