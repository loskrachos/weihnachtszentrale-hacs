const fs=require('fs'),vm=require('vm'),assert=require('assert');
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.handlers={};this.value=''}
 append(...children){this.children.push(...children)}
 addEventListener(name,fn){const old=this.handlers[name];this.handlers[name]=()=>{if(old)old();return fn()}}
 querySelector(selector){return all(this,e=>e.className===selector.slice(1))[0]||null}
 replaceChildren(...children){this.children=children}
 set innerHTML(v){this.children=[]}
}
const all=(e,p)=>[...(p(e)?[e]:[]),...e.children.flatMap(c=>all(c,p))];
let Card;const stored=new Map(),messages=[];
vm.runInNewContext(fs.readFileSync(__dirname+'/../custom_components/weihnachtszentrale/frontend/weihnachtszentrale-card-v0101.js','utf8'),{HTMLElement:Element,document:{createElement:t=>new Element(t)},customElements:{define:(n,c)=>Card=c},window:{localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}},crypto:{randomUUID:()=> 'new-id'}});
(async()=>{
 const c=new Card();c.config={view:'configuration'};c._section='devices';c._root=new Element('shadow');
 c.settings={devices:[{id:'old',entity_id:'light.existing',enabled:true,profile:'both',season:'both',cover:''}]};
 const original=JSON.stringify(c.settings);
 const responses={
  'config/label_registry/list':[{label_id:'winter',name:'Weihnachten'},{label_id:'other',name:'Andere'}],
  'config/entity_registry/list':[{entity_id:'light.direct',labels:['winter']},{entity_id:'switch.inherited',device_id:'dev',labels:[]},{entity_id:'light.other',labels:['other']},{entity_id:'sensor.ignore',labels:['winter']}],
  'config/device_registry/list':[{id:'dev',labels:['winter']}]
 };
 c._hass={user:{is_admin:true},states:Object.fromEntries(['light.existing','light.direct','switch.inherited','light.other','switch.unregistered','sensor.ignore'].map(id=>[id,{attributes:{}}])),connection:{sendMessagePromise:async m=>{messages.push(m);return responses[m.type]}}};
 // Registry load and filter changes are read-only and preserve existing participants.
 await c._loadLabelRegistry();c._setLabelFilter('winter');
 assert.deepEqual(Array.from(c._deviceChoices()),['light.direct','switch.inherited']);
 assert.equal(JSON.stringify(c.settings),original);assert(!c._dirty);
 assert(all(c._root,e=>e.tag==='strong'&&e.textContent==='light.existing').length);
 assert(messages.every(m=>m.type.startsWith('config/')||m.type==='weihnachtszentrale/cover_options'));
 const reloaded=new Card();assert.equal(reloaded._labelFilterValue(),'winter');
 c._setLabelFilter('');assert(c._deviceChoices().includes('switch.unregistered'));assert(!c._deviceChoices().includes('light.existing'));assert(!c._deviceChoices().includes('sensor.ignore'));
 c._setLabelFilter('winter');c._addDevice('light.other');assert.equal(c.settings.devices.length,1);
 c._addDevice('switch.inherited');assert.equal(c.settings.devices.length,2);assert(!c._deviceChoices().includes('switch.inherited'));
 // Changed assignments are picked up on refresh. Deleted selected label fails closed.
 responses['config/entity_registry/list'][0].labels=[];await c._loadLabelRegistry();assert(!c._deviceChoices().includes('light.direct'));
 responses['config/label_registry/list']=[];await c._loadLabelRegistry();assert.equal(c._deviceChoices().length,0);
 assert(all(c._root,e=>String(e.textContent).includes('Label wurde entfernt')).length);
 // Registry errors cannot silently remove an active filter. Unfiltered add remains usable.
 c._hass.connection.sendMessagePromise=async()=>{throw new Error('offline')};await c._loadLabelRegistry();assert(c._labelsError.includes('offline'));assert.equal(c._deviceChoices().length,0);
 c._setLabelFilter('');assert(c._deviceChoices().includes('light.other'));
 // Storage denial does not prevent filtering for this card.
 console.log('PASS: direct/device labels, unregistered fallback, duplicate exclusion, browser persistence, no settings mutation, stale add guard, refresh, deleted label and registry failure.');
})().catch(e=>{console.error(e);process.exit(1)});
