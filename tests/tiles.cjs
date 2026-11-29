const fs=require('fs'),vm=require('vm'),assert=require('assert');
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.handlers={};this.value='';this.attrs={}}
 append(...children){this.children.push(...children)}
 addEventListener(name,fn){this.handlers[name]=fn}
 setAttribute(k,v){this.attrs[k]=v}
 querySelector(selector){return all(this,e=>e.className===selector.slice(1))[0]||null}
 replaceChildren(...children){this.children=children}
 set innerHTML(v){this.children=[]}
}
const all=(e,p)=>[...(p(e)?[e]:[]),...e.children.flatMap(c=>all(c,p))];let Card;
vm.runInNewContext(fs.readFileSync(__dirname+'/../custom_components/weihnachtszentrale/frontend/weihnachtszentrale-card-v0100.js','utf8'),{HTMLElement:Element,document:{createElement:t=>new Element(t)},customElements:{define:(n,c)=>Card=c},window:{},crypto:{},alert:()=>{}});
(async()=>{
 const c=new Card();c.config={view:'overview'};c._root=new Element('shadow');
 c.settings={season:'full',devices:[{entity_id:'light.tree',name:'Baum',enabled:true},{entity_id:'switch.rf',name:'Funkstern',no_feedback:true,enabled:false},{entity_id:'light.missing',name:'Fehlend',enabled:true}]};
 let data={model_version:'0.10.0',enabled:true,last_commands:{},covers:{},history:[],errors:{}};let sent=[],finish;
 c._hass={states:{'light.tree':{entity_id:'light.tree',state:'on',attributes:{icon:'mdi:pine-tree'}},'switch.rf':{entity_id:'switch.rf',state:'off',attributes:{}}},entities:{'light.tree':{icon:'mdi:string-lights'}},connection:{sendMessagePromise:async m=>{if(m.type==='weihnachtszentrale/light'){sent.push(m);return new Promise(r=>finish=r)}return data}}};
 c.render();await c._refreshEngine();
 const tiles=()=>all(c._root,e=>e.tag==='section'&&e.className?.startsWith('light-tile'));
 const text=e=>all(e,x=>!!x.textContent).map(x=>x.textContent).join(' ');
 assert.equal(tiles().length,3);assert(tiles()[0].className.includes('tile-on'));assert(text(tiles()[1]).includes('Unbekannt'));assert(text(tiles()[1]).includes('Teilnahme deaktiviert'));
 assert.equal(all(tiles()[0],e=>e.tag==='ha-state-icon')[0].icon,'mdi:string-lights');
 assert(all(tiles()[2],e=>e.tag==='button').every(e=>e.disabled));
 const draft=JSON.stringify(c.settings),pending=c._setLight('switch.rf',true);await c._setLight('switch.rf',false);assert.equal(sent.length,1);
 assert(all(tiles()[1],e=>e.tag==='button').every(e=>e.disabled));assert(text(tiles()[1]).includes('Wird geschaltet'));
 data={...data,last_commands:{'switch.rf':{action:'on',source:'manual',at:'2026-11-29T10:00:00+01:00'}}};finish(data);await pending;
 assert(text(tiles()[1]).includes('Ein · angenommen'));assert(tiles()[1].className.includes('tile-on'));assert.equal(JSON.stringify(c.settings),draft);
 c._hass.connection.sendMessagePromise=async()=>{throw new Error('Schaltfehler')};await c._setLight('switch.rf',false);
 assert(text(tiles()[1]).includes('Ein · angenommen'));assert(text(tiles()[1]).includes('Schaltfehler'));assert(all(tiles()[1],e=>e.attrs.role==='alert').length);
 assert(!all(tiles()[1],e=>e.tag==='button').some(e=>e.disabled));
 c._hass.states['light.tree'].state='off';c._showDeviceStates();assert(tiles()[0].className.includes('tile-off'));
 console.log('PASS: icon override, reported/assumed/unknown/unavailable tiles, disabled participation, pending duplicate guard, explicit command payload, failure retains assumption, no settings mutation.');
})().catch(e=>{console.error(e);process.exit(1)});
