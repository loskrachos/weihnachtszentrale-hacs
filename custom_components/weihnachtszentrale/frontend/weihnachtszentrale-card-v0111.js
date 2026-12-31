/* v0.11.1: configurable backend light control; no device IDs embedded. */
class WeihnachtszentraleCard extends HTMLElement {
  setConfig(config) {
    this.config=config||{};
    if(!['overview','configuration','actions'].includes(this.config.view||'overview'))throw new Error('Unbekannte Weihnachtszentrale-Ansicht.');
  }
  _canManageDevices(){return this._hass?.user?.is_admin===true}
  _view(){return this.config?.view||'overview'}
  connectedCallback(){
    if(this.settings&&this._hass)this._load();
    if(!this._timer)this._timer=setInterval(()=>{if(this._hass&&this.settings&&this._view()!=='configuration')this._refreshActions()},60000);
  }
  disconnectedCallback(){clearInterval(this._timer);this._timer=null;this._actionRequest=(this._actionRequest||0)+1}

  set hass(value) {
    this._hass = value;
    if(this._root&&this.settings&&this._view()==='configuration'){
      const signature=JSON.stringify(this.settings.devices.map(d=>this._lightCapabilities(d.entity_id)));
      if(signature!==this._capabilitiesSignature||this._renderedAdmin!==this._canManageDevices()){this._capabilitiesSignature=signature;this.render()}
    }
    if(this._root&&this._view()==='overview')this._showDeviceStates();
    if (!this._root) {
      this._root = this.attachShadow({mode:'open'});
      this._load();
    }
  }
  async _load() {
    try {
      this._invalidatePreview();
      this.settings = await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/get'});
      this.error = '';this._notice='';this._dirty=false;this._modeDraft=false;
    } catch (e) { this.error = String(e.message || e); }
    this.render();
    if(this.settings&&this._view()!=='configuration')await this._refreshActions();
  }
  _el(tag, props={}, children=[]) {
    const e=document.createElement(tag);
    for (const [k,v] of Object.entries(props)) {
      if(k==='text') e.textContent=v;
      else if(k==='className') e.className=v;
      else e[k]=v;
    }
    if(['input','select'].includes(tag))e.addEventListener('change',()=>{this._dirty=true;this._invalidatePreview()});
    for(const child of children) e.append(child);
    return e;
  }
  _field(label, control) {
    const wrapper=this._el('label',{},[this._el('span',{text:label}),control]);
    return wrapper;
  }
  _select(values, current, onChange) {
    const e=this._el('select');
    for(const [value,label] of values) {
      const o=this._el('option',{value,text:label});o.selected=value===current;e.append(o);
    }
    e.addEventListener('change',()=>onChange(e.value));return e;
  }
  _invalidatePreview() {
    this._previewRequest=(this._previewRequest||0)+1;
    this.preview=null;this._actionRequest=(this._actionRequest||0)+1;this._actions=null;
    const panel=this._root?.querySelector('.preview');
    if(panel)panel.replaceChildren(this._el('p',{className:'small',text:'Vorschau nach Änderungen neu berechnen.'}));
  }
  async _calculatePreview(panel, button) {
    const request=(this._previewRequest||0)+1;this._previewRequest=request;
    button.disabled=true;
    panel.replaceChildren(this._el('p',{text:'Berechne Zeiten …'}));
    try {
      const result=await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/preview',settings:JSON.parse(JSON.stringify(this.settings))});
      if(request!==this._previewRequest)return;
      if(result.model_version!=='0.11.1')throw new Error('Backend v0.11.1 fehlt. Python-Dateien aktualisieren und Home Assistant neu starten.');
      this.preview=result;this._showPreview(panel);
    } catch(e) {
      if(request===this._previewRequest)panel.replaceChildren(this._el('p',{className:'error',text:String(e.message||e)}));
    } finally {button.disabled=false}
  }
  _showPreview(panel) {
    panel.replaceChildren();if(!this.preview)return;
    const p=this.preview;
    panel.append(this._el('p',{className:'small',text:'Vorschau der aktuellen Eingaben · Zeitzone '+p.timezone+' · keine Gerätebefehle. Rollladensperre wird über die gespeicherten Zuordnungen und angebundenen Schließaktionen ausgewertet. Zeitpunkte zeigen Regeln; Zeitfenster zeigen ihre Zuordnung innerhalb eines Tages. Noch keine Gerätebefehle.'}));
    const names={morning_on:'Morgen an',morning_off:'Morgen aus',evening_on:'Abend an',evening_off:'Abend aus'};
    const format=new Intl.DateTimeFormat('de-DE',{timeZone:p.timezone,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});
    for(const day of p.days){
      panel.append(this._el('h3',{text:day.date.split('-').reverse().join('.')}));
      const grid=this._el('div',{className:'grid'});
      for(const rule of day.rules){
        const box=this._el('div',{className:'entry'},[this._el('strong',{text:names[rule.key]}),this._el('p',{text:rule.at?format.format(new Date(rule.at)):'Nicht berechenbar'})]);
        if(rule.warning)box.append(this._el('p',{className:'error',text:rule.warning}));grid.append(box);
      }
      panel.append(grid);
      if(day.windows?.length){
        panel.append(this._el('p',{className:'small',text:'Zeitfenster nach Startdatum:'}));
        for(const w of day.windows)panel.append(this._el('p',{className:'small',text:(w.profile==='morning'?'Morgens':'Abends')+': '+format.format(new Date(w.start))+' → '+format.format(new Date(w.end))}));
      }
      for(const warning of day.warnings)panel.append(this._el('p',{className:'error',text:warning.replace('morning:','Morgens:').replace('evening:','Abends:')}));
    }
    panel.append(this._el('h3',{text:'Geräteteilnahme'}));
    if(!p.devices.length)panel.append(this._el('p',{text:'Noch keine Dekoelemente eingerichtet.'}));
    const profiles={morning:'Morgens',evening:'Abends',both:'Morgens und abends'};
    for(const d of p.devices){
      panel.append(this._el('p',{className:'small',text:(d.name||d.entity_id)+': '+(d.eligible?profiles[d.profile]:d.reason)}));
      if(d.eligible){
        panel.append(this._el('p',{className:'small',text:'Laut Zeitplan jetzt: '+(d.scheduled_on?'AN':'AUS')+' (berechnet, kein Gerätestatus)'}));
        if(!d.effective_windows?.length)panel.append(this._el('p',{className:'small',text:'Keine berechenbaren Zeitfenster.'}));
        for(const w of d.effective_windows||[])panel.append(this._el('p',{className:'small',text:'Wirksam: '+format.format(new Date(w.start))+' → '+format.format(new Date(w.end))}));
      }
    }
    for(const warning of p.warnings||[])panel.append(this._el('p',{className:'error',text:'Vorheriger Starttag: '+warning.replace('morning:','Morgens:').replace('evening:','Abends:')}));
  }
  _addDevice(entityId) {
    if(!entityId)return;
    if(!this._canManageDevices()){this.error='Nur Administratoren dürfen Lichter hinzufügen.';this.render();return;}
    if(this.settings.devices.some(d=>d.entity_id===entityId)) {
      this.error='Dieses Gerät ist bereits eingetragen: '+entityId;
      this.render();return;
    }
    if(!this._hass.states[entityId]||!['switch','light'].includes(entityId.split('.')[0])) {
      this.error='Bitte einen vorhandenen Schalter oder eine Leuchte auswählen.';
      this.render();return;
    }
    if(!this._matchesLabel(entityId)){this.error='Das Gerät passt nicht zum gewählten Label-Filter.';this.render();return}
    this._dirty=true;this._invalidatePreview();this.error='';
    this.settings.devices.push({id:(crypto.randomUUID?crypto.randomUUID():String(Date.now())),entity_id:entityId,name:this._hass.states[entityId]?.attributes?.friendly_name||entityId,enabled:true,season:'full',profile:'evening',cover:''});
    this.render();
  }
  _labelFilterValue(){
    if(this._labelFilter===undefined){
      try{this._labelFilter=window.localStorage?.getItem('weihnachtszentrale.deviceLabel')||''}catch(_){this._labelFilter=''}
    }
    return this._labelFilter;
  }
  _setLabelFilter(value){
    this._labelFilter=value;
    try{window.localStorage?.setItem('weihnachtszentrale.deviceLabel',value)}catch(_){}
    this.render();
  }
  async _loadLabelRegistry(){
    if(this._labelsLoading)return;
    this._labelsLoading=true;this._labelsError='';
    try{
      const [labels,entities,devices]=await Promise.all([
        'config/label_registry/list','config/entity_registry/list','config/device_registry/list'
      ].map(type=>this._hass.connection.sendMessagePromise({type})));
      if(![labels,entities,devices].every(Array.isArray))throw new Error('Ungültige Label-Daten erhalten.');
      this._labelData={labels,entities:new Map(entities.map(e=>[e.entity_id,e])),devices:new Map(devices.map(d=>[d.id,d]))};
    }catch(e){this._labelData=null;this._labelsError=String(e.message||e)}
    finally{
      this._labelsLoading=false;
      if(this._root&&this._view()==='configuration'&&(this._section||'times')==='devices')this.render();
    }
  }
  _matchesLabel(entityId){
    const label=this._labelFilterValue();
    if(!label)return true;
    if(!this._labelData?.labels.some(l=>l.label_id===label))return false;
    const entity=this._labelData.entities.get(entityId);
    return !!(entity?.labels?.includes(label)||this._labelData.devices.get(entity?.device_id)?.labels?.includes(label));
  }
  _deviceChoices(){
    const registered=new Set(this.settings.devices.map(d=>d.entity_id));
    return Object.keys(this._hass.states).filter(x=>['switch','light'].includes(x.split('.')[0])&&!registered.has(x)&&this._matchesLabel(x)).sort();
  }
  _devicePicker(card){
    const label=this._labelFilterValue();
    if(!this._labelData&&!this._labelsLoading&&!this._labelsError)this._loadLabelRegistry();
    const filter=document.createElement('select');filter.className='label-filter';filter.setAttribute?.('aria-label','Geräteauswahl nach Label filtern');
    const options=[['','Alle Geräte (kein Label-Filter)'],...(this._labelData?.labels||[]).slice().sort((a,b)=>a.name.localeCompare(b.name,'de')).map(l=>[l.label_id,l.name])];
    if(label&&!options.some(([id])=>id===label))options.push([label,this._labelData?'Gewähltes Label nicht mehr vorhanden':'Gewähltes Label (noch nicht geladen)']);
    for(const [value,text] of options){const option=this._el('option',{value,text});option.selected=value===label;filter.append(option)}
    filter.addEventListener('change',()=>this._setLabelFilter(filter.value));
    const reset=this._el('button',{text:'Filter zurücksetzen',disabled:!label});
    reset.addEventListener('click',()=>this._setLabelFilter(''));
    const refresh=this._el('button',{text:this._labelsLoading?'Labels werden geladen …':'Labels aktualisieren',disabled:!!this._labelsLoading});
    refresh.addEventListener('click',()=>{this._loadLabelRegistry();this.render()});
    card.append(this._el('h3',{text:'➕ Gerät hinzufügen'}),this._el('div',{className:'actions label-actions'},[this._field('Label-Filter',filter),refresh,reset]));
    if(this._labelsError)card.append(this._el('p',{className:'error',text:'Labels konnten nicht geladen werden: '+this._labelsError+' · Erneut aktualisieren oder „Alle Geräte“ wählen.'}));
    else if(label&&this._labelData&&!this._labelData.labels.some(l=>l.label_id===label))card.append(this._el('p',{className:'error',text:'Das gewählte Label wurde entfernt. Bitte ein anderes Label oder „Alle Geräte“ wählen.'}));
    else if(this._labelData&&!this._labelData.labels.length)card.append(this._el('p',{className:'small',text:'Noch keine Labels in Home Assistant eingerichtet.'}));
    const choices=this._deviceChoices();
    const picker=this._select([['','Gerät auswählen'],...choices.map(x=>[x,(this._hass.states[x]?.attributes?.friendly_name||x)+' ('+x+')'])],'',()=>{});
    picker.className='device-picker';picker.disabled=!choices.length;
    const add=this._el('button',{text:'Gerät hinzufügen',disabled:!choices.length});
    add.addEventListener('click',()=>this._addDevice(picker.value));
    card.append(this._el('div',{className:'actions device-actions'},[picker,add]));
    card.append(this._el('p',{className:'small',text:choices.length+' auswählbare Geräte · Filter gilt nur fürs Hinzufügen und wird in diesem Browser gemerkt. Labels an Entität oder HA-Gerät zählen; vorhandene Teilnehmer bleiben unverändert.'}));
    if(!choices.length&&!this._labelsLoading)card.append(this._el('p',{text:'Keine weiteren passenden Leuchten oder Schalter vorhanden.'}));
  }
  _eventOptions(key,current){
    const all={fixed:'Uhrzeit',sunrise:'Sonnenaufgang',sunset:'Sonnenuntergang',dawn:'Morgendämmerung',dusk:'Abenddämmerung'};
    const values=key.startsWith('morning')?['fixed','sunrise','dawn']:['fixed','sunset','dusk'];
    if(!values.includes(current))values.push(current);
    return values.map(x=>[x,all[x]+((key.startsWith('morning')?['fixed','sunrise','dawn']:['fixed','sunset','dusk']).includes(x)?'':' (bestehende Regel)')]);
  }
  async _saveSettings(button){
    button.disabled=true;
    try{
      let payload=JSON.parse(JSON.stringify(this.settings));
      const scope=this._view()==='overview'?'season':(this._section||'times')==='times'?'times':'devices';
      if(scope==='devices')for(const d of payload.devices)if(d.fields){d.turn_on=Object.fromEntries(Object.entries(d.turn_on||{}).filter(([key])=>d.fields.includes(key)))}
      if(this._view()==='overview'){
        const latest=await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/get'});
        payload={...latest,season:payload.season};
      }
      await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/save',settings:payload,scope});
      if(scope==='times'){this.settings.times=payload.times}else if(scope==='devices'){this.settings.devices=payload.devices}else this.settings=payload;
      this.error='';this._notice='';this._dirty=false;this._modeDraft=false;alert('Gespeichert');
      if(this._view()==='overview')this.render();
      if(this._view()!=='configuration')await this._refreshActions();
    }catch(e){this.error=String(e.message||e);this.render()}
    finally{button.disabled=false}
  }
  _renderParty(panel,data){
    const party=this._el('button',{text:data.party_active?'Partymodus beenden':'Partymodus starten',className:'primary'});
    party.setAttribute?.('aria-pressed',String(Boolean(data.party_active)));
    party.addEventListener('click',async()=>{
      party.disabled=true;
      try{
        await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/party',active:!data.party_active});
        await this._refreshEngine();
      }catch(e){panel.append(this._el('p',{className:'error',text:String(e.message||e)}))}
      finally{party.disabled=false}
    });
    panel.replaceChildren(this._el('h4',{text:'Partymodus'}),party);
    if(data.party_active)panel.append(this._el('p',{className:'status-banner',text:'Partymodus aktiv · automatische Ausschaltungen und angebundene Schließfahrten warten.'}));
    if(data.pending_off?.length)panel.append(this._el('p',{className:'small',text:'Ausstehende Ausschaltungen: '+data.pending_off.length}));
  }
  async _refreshEngine(){
    const panel=this._root?.querySelector('.engine-status');if(!panel)return;
    const partyPanel=this._root.querySelector('.party-controls');
    try{
      const data=await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/engine'});
      if(data.model_version!=='0.11.1')throw new Error('Backend v0.11.1 fehlt.');
      this._engineData=data;this._showDeviceStates();
      this._renderParty(partyPanel,data);
      panel.replaceChildren(this._el('h3',{text:'⚡ Automatik'}),this._el('p',{className:'status-banner',text:data.enabled?'Automatik aktiv · läuft auch ohne geöffnetes Dashboard.':'Automatik pausiert · es werden keine Schaltbefehle gesendet.'}));
      const help=this._el('details',{className:'technical-details'});help.append(this._el('summary',{text:'Hinweise zur Automatik'}));
      help.append(this._el('p',{className:'small',text:'Aktivieren wendet den gespeicherten Zeitplan sofort auf alle Geräte mit aktiver Teilnahme an. Pausieren stoppt die Automatik und lässt die Lichter unverändert. Modus Aus schaltet bei aktiver Automatik die teilnehmenden Lichter aus.'}));
      const button=this._el('button',{text:data.enabled?'Automatik pausieren':'Automatik aktivieren',className:'primary'});
      button.addEventListener('click',async()=>{
        button.disabled=true;
        try{await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/enable',enabled:!data.enabled});await this._refreshEngine()}
        catch(e){panel.append(this._el('p',{className:'error',text:String(e.message||e)}))}
        finally{button.disabled=false}
      });panel.append(button);
      for(const [entity,error] of Object.entries(data.errors||{}))panel.append(this._el('p',{className:'error',text:entity+': '+error}));
      panel.append(this._el('p',{className:'small',text:data.covers?.enabled?'🏠 Rollladenkoordination aktiv':'🏠 Rollladenkoordination deaktiviert'}));
      help.append(this._el('p',{className:'small',text:(data.covers?.enabled?'Rollladenkoordination aktiv. ':'Rollladenkoordination deaktiviert. ')+'Rollladensperre: nur abendliche Schließanforderungen über Weihnachtszentrale; morgens keine Änderung. „Keiner“ deaktiviert die Zuordnung. Pausierte Automatik hält neue automatische Schließanforderungen nicht zurück.'}));
      panel.append(help);
      if(data.covers?.pending?.length){
        panel.append(this._el('h3',{text:'Ausstehende Rollladenfahrten'}));
        for(const item of data.covers.pending){
          panel.append(this._el('p',{className:item.status==='waiting'?'small':'error',text:item.cover+' → '+item.position+' % · '+(item.message||item.status)+(item.blocked_by?.length?' · '+item.blocked_by.join(', '):'')}));
          const cancel=this._el('button',{text:'Verwerfen: '+item.cover});
          cancel.addEventListener('click',async()=>{
            cancel.disabled=true;
            try{await this._hass.callService('weihnachtszentrale','cancel_cover_close',{cover_entity:item.cover});await this._refreshEngine()}
            catch(e){panel.append(this._el('p',{className:'error',text:String(e.message||e)}));cancel.disabled=false}
          });panel.append(cancel);
        }
      }
      for(const item of data.covers?.history||[])panel.append(this._el('p',{className:'small',text:item.cover+' · '+item.result}));
      if(data.history?.length){
        panel.append(this._el('h3',{text:'Letzte Schaltbefehle'}));
        for(const item of data.history.slice(-5).reverse())panel.append(this._el('p',{className:'small',text:new Date(item.at).toLocaleString('de-DE')+' · '+item.entity_id+' · '+(item.action==='on'?'AN':'AUS')+' · '+item.result}));
      }
    }catch(e){
      panel.replaceChildren(this._el('p',{className:'error',text:String(e.message||e)}));
      partyPanel.replaceChildren(this._el('h4',{text:'Partymodus'}),
        this._el('p',{className:'error',text:'Status konnte nicht geladen werden.'}));
    }
  }
  async _refreshCoverOptions(){
    const panel=this._root?.querySelector('.cover-options');if(!panel)return;
    try{
      const data=await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/cover_options'});
      if(typeof data?.options?.enabled!=='boolean')throw new Error('Rollladenoptionen konnten nicht geladen werden.');
      if(!this._coverDraft)this._coverDraft={enabled:data.options.enabled,expiry:data.options.expiry};
      const enabled=document.createElement('input');enabled.type='checkbox';enabled.checked=this._coverDraft.enabled;
      const expiry=document.createElement('input');expiry.type='time';expiry.value=this._coverDraft.expiry;
      enabled.addEventListener('change',()=>{this._coverDraft.enabled=enabled.checked});
      expiry.addEventListener('change',()=>{this._coverDraft.expiry=expiry.value});
      const message=this._el('p',{className:'small'});
      const save=this._el('button',{text:'Rollladeneinstellungen speichern',className:'primary'});
      const reload=this._el('button',{text:'Einstellungen neu laden'});reload.addEventListener('click',()=>{this._coverDraft=null;this._refreshCoverOptions()});
      save.addEventListener('click',async()=>{
        save.disabled=true;
        try{await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/cover_options',options:{enabled:enabled.checked,expiry:expiry.value}});message.textContent='Gespeichert.'}
        catch(e){message.textContent=String(e.message||e)}finally{save.disabled=false}
      });
      const fields=this._el('div',{className:'grid'},[
        this._field('Abendliche Rollladenkoordination aktiv',enabled),
        this._field('Ausstehende Schließungen spätestens verwerfen um',expiry)]);
      panel.replaceChildren(this._el('h3',{text:'🏠 Optionale Rollladenkoordination'}),fields,
        this._el('p',{className:'small',text:'Standardmäßig aus. Deaktivieren verwirft wartende Fahrten ohne Bewegung. Neue Schließanfragen laufen dann direkt durch. Die Ablaufzeit ist keine Öffnungszeit. Vorhandene Sicherheitsprüfungen bleiben erforderlich.'}),this._el('div',{className:'actions'},[save,reload]),message);
    }catch(e){panel.replaceChildren(this._el('p',{className:'error',text:String(e.message||e)}))}
  }
  _renderOverview(card){
    const controls=this._el('div',{className:'overview-controls'});
    const mode=this._el('section',{className:'section-entry'});
    mode.append(this._el('h3',{text:'🎄 Weihnachtsmodus'}));
    const modes=this._el('div',{className:'mode-buttons'});modes.setAttribute?.('role','group');modes.setAttribute?.('aria-label','Weihnachtsmodus');
    for(const [value,text] of [['off','Aus'],['reduced','Reduziert'],['full','Vollbetrieb']]){
      const selected=value===this.settings.season,button=this._el('button',{text,className:selected?'primary':''});
      button.setAttribute?.('aria-pressed',String(selected));
      button.addEventListener('click',()=>{if(value===this.settings.season)return;this.settings.season=value;this._dirty=true;this._modeDraft=true;this._invalidatePreview();this.render();this._refreshActions()});modes.append(button);
    }mode.append(modes);
    if(this._modeDraft)mode.append(this._el('p',{className:'small',text:'Auswahl noch nicht gespeichert.'}));
    const save=this._el('button',{text:'Modus speichern',className:'primary'});save.addEventListener('click',()=>this._saveSettings(save));
    mode.append(this._el('div',{className:'actions'},[save]),
      this._el('div',{className:'party-controls'},[this._el('h4',{text:'Partymodus'})]));
    controls.append(mode,this._el('section',{className:'engine-status'}));card.append(controls);this._refreshEngine();
    const deviceGroup=this._el('section',{className:'section-entry'});
    deviceGroup.append(this._el('h3',{text:'💡 Aktuelle Gerätestände'}));
    const states=this._el('div',{className:'device-states'});deviceGroup.append(states);card.append(deviceGroup);this._showDeviceStates();
    card.append(this._el('h3',{text:'🕒 Nächste vier Aktionen'}));
    const panel=this._el('div',{className:'action-list'});card.append(panel);this._actionControls(card);
  }
  _lightCapabilities(entityId){
    if(!entityId.startsWith('light.'))return {};
    const a=this._hass.states[entityId]?.attributes||{},m=a.supported_color_modes||[];
    const rgb=m.some(x=>['hs','xy','rgb','rgbw','rgbww'].includes(x));
    return {brightness:m.some(x=>['brightness','color_temp','hs','xy','rgb','rgbw','rgbww','white'].includes(x)),
      rgb,kelvin:m.includes('color_temp')&&Number.isFinite(a.min_color_temp_kelvin)&&Number.isFinite(a.max_color_temp_kelvin),
      min:a.min_color_temp_kelvin,max:a.max_color_temp_kelvin,
      effects:(a.supported_features&4)&&Array.isArray(a.effect_list)?a.effect_list.filter(x=>typeof x==='string'&&x.length):[],
      transition:!!(a.supported_features&32)};
  }
  _fields(d){return d.fields??Object.keys(d.turn_on||{})}
  _extraSettings(d,box){
    const cap=this._lightCapabilities(d.entity_id),current=this._fields(d);
    const labels={brightness_pct:'Helligkeit',effect:'Effekt',rgb_color:'Farbe',color_temp_kelvin:'Farbtemperatur',transition:'Übergangszeit'};
    const available={brightness_pct:cap.brightness,effect:!!cap.effects?.length,rgb_color:cap.rgb,color_temp_kelvin:cap.kelvin,transition:cap.transition};
    if(!Object.values(available).some(Boolean)&&!current.length)return;
    const row=this._el('div',{className:'device-section'});
    const button=this._el('button',{text:current.length?'⚙ Zusatzfelder auswählen':'⚙ Weitere Einstellmöglichkeiten vorhanden'});
    const selection=this._el('div',{className:'field-selection',hidden:true});
    let chosen=[...current];const inputs={};
    selection.append(this._el('p',{className:'small',text:'1. Felder auswählen und speichern. 2. Werte unten einstellen und Geräteeinstellungen speichern. Effekt, Farbe und Farbtemperatur sind Alternativen.'}));
    for(const [key,label] of Object.entries(labels)){
      if(!available[key]&&!current.includes(key))continue;
      const check=this._el('input',{type:'checkbox',checked:chosen.includes(key),disabled:!available[key]&&!current.includes(key)});inputs[key]=check;
      check.addEventListener('change',()=>{
        chosen=chosen.filter(k=>k!==key);
        if(check.checked){
          if(['effect','rgb_color','color_temp_kelvin'].includes(key)){
            chosen=chosen.filter(k=>!['effect','rgb_color','color_temp_kelvin'].includes(k));
            for(const k of ['effect','rgb_color','color_temp_kelvin'])if(inputs[k]&&k!==key)inputs[k].checked=false;
          }
          chosen.push(key);
        }
      });
      selection.append(this._field(label+(available[key]?'':' (derzeit nicht verfügbar)'),check));
    }
    const status=this._el('p',{className:'small'}),save=this._el('button',{text:'Feldauswahl speichern'});
    save.addEventListener('click',async()=>{
      save.disabled=true;try{
        await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/device_fields',entity_id:d.entity_id,fields:chosen});
        d.fields=[...chosen];selection.hidden=true;this._notice='Feldauswahl gespeichert. Werte und entfernte Zusatzfelder mit „Geräteeinstellungen speichern“ übernehmen.';this._dirty=true;this._invalidatePreview();this.render();
      }catch(e){status.textContent=String(e.message||e)}finally{save.disabled=false}
    });
    const cancel=this._el('button',{text:'Abbrechen'});cancel.addEventListener('click',()=>{selection.hidden=true;chosen=[...this._fields(d)];for(const [key,input] of Object.entries(inputs))input.checked=chosen.includes(key)});
    selection.append(this._el('div',{className:'actions'},[save,cancel]),status);
    button.addEventListener('click',()=>selection.hidden=!selection.hidden);
    row.append(button,selection);box.append(row);
    if(!current.length)return;
    const table=this._el('div',{className:'settings-table'});
    table.append(this._el('h4',{text:'✨ Einschalteinstellungen'}));
    const update=(key,value)=>{d.turn_on={...(d.turn_on||{}),[key]:value}};
    for(const key of current){
      let input;const value=d.turn_on?.[key];
      if(key==='effect'){
        const choices=[['','Effekt auswählen'],...(cap.effects||[]).map(x=>[x,x])];
        if(value&&!choices.some(x=>x[0]===value))choices.push([value,value+' (nicht mehr verfügbar)']);
        input=this._select(choices,value||'',v=>{if(!v){if(d.turn_on)delete d.turn_on.effect}else update(key,v)});
      }else if(key==='rgb_color'){
        input=this._el('input',{type:'color',value:'#'+(value||[255,255,255]).map(v=>v.toString(16).padStart(2,'0')).join('')});
        input.addEventListener('change',()=>update(key,[1,3,5].map(i=>parseInt(input.value.slice(i,i+2),16))));
      }else{
        const bounds=key==='brightness_pct'?[1,100]:key==='transition'?[0,300]:[cap.min??1000,cap.max??40000];
        input=this._el('input',{type:'number',min:bounds[0],max:bounds[1],value:value===undefined?'':String(value),placeholder:'Noch nicht festgelegt'});
        input.addEventListener('change',()=>{if(input.value===''){if(d.turn_on)delete d.turn_on[key]}else update(key,Number(input.value))});
      }
      table.append(this._field(labels[key]+(key==='brightness_pct'?' (%)':key==='transition'?' (Sekunden)':key==='color_temp_kelvin'?' (Kelvin)':''),input));
      if(value===undefined)table.append(this._el('p',{className:'small',text:'Noch kein gespeicherter Wert für '+labels[key]+'. Erst ein gewählter Wert wird angewendet.'}));
    }
    table.append(this._el('p',{className:'small',text:'Wirksame Lichtwerte ändern sich erst mit „Geräteeinstellungen speichern“. Das gilt auch beim Entfernen eines Zusatzfelds.'}));box.append(table);
  }
  _renderActionsPage(card){
    const intro=this._el('section',{className:'section-entry'});
    intro.append(this._el('h3',{text:'🗓 Zeitplan · nächste 24 Stunden'}),this._el('p',{className:'small',text:'Geplante Schaltungen nach gespeicherten Regeln. Ausgeführte Befehle und Automatikstatus stehen auf der Übersicht.'}));card.append(intro);
    card.append(this._el('div',{className:'action-list'}));this._actionControls(card);
  }
  _actionControls(card){
    const refresh=this._el('button',{text:'Aktionen aktualisieren'});refresh.addEventListener('click',()=>this._refreshActions());const controls=this._el('div',{className:'actions'});controls.append(refresh);
    const reload=this._el('button',{text:'Gespeicherte Einstellungen neu laden'});reload.addEventListener('click',()=>this._load());controls.append(reload);card.append(controls);
  }
  async _setLight(entityId,on){
    this._tilePending=this._tilePending||new Set();this._tileErrors=this._tileErrors||{};
    if(this._tilePending.has(entityId))return;
    this._tilePending.add(entityId);delete this._tileErrors[entityId];this._showDeviceStates();
    try{
      const data=await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/light',entity_id:entityId,on});
      if(data.model_version!=='0.11.1')throw new Error('Passendes Backend für die Lichtkacheln fehlt.');
      this._engineData=data;await this._refreshEngine();
    }catch(e){this._tileErrors[entityId]=String(e.message||e)}
    finally{this._tilePending.delete(entityId);this._showDeviceStates()}
  }
  _showDeviceStates(){
    const panel=this._root?.querySelector('.device-states');if(!panel||!this.settings)return;
    panel.replaceChildren();
    if(!this.settings.devices.length)panel.append(this._el('p',{text:'Noch keine Dekoelemente eingerichtet.'}));
    const tiles=this._el('div',{className:'light-tiles'});panel.append(tiles);
    for(const d of this.settings.devices){
      const actual=this._hass.states[d.entity_id],last=this._engineData?.last_commands?.[d.entity_id];
      const noFeedback=d.no_feedback===true,unavailable=!actual||actual.state==='unavailable';
      const value=unavailable?'unavailable':noFeedback?(last?.action||'unknown'):actual.state;
      const known=['on','off'].includes(value),pending=this._tilePending?.has(d.entity_id);
      const tile=this._el('section',{className:'light-tile tile-'+(known?value:'unknown')});
      const icon=this._el('ha-state-icon',{className:'tile-icon',stateObj:actual||{entity_id:d.entity_id,state:'unavailable',attributes:{}},stateValue:known?value:undefined});
      const override=this._hass.entities?.[d.entity_id]?.icon||actual?.attributes?.icon;if(override)icon.icon=override;
      icon.setAttribute?.('aria-hidden','true');
      const heading=this._el('div',{className:'tile-heading'},[icon,this._el('strong',{text:d.name||d.entity_id})]);tile.append(heading);
      const label=known?(value==='on'?'Ein':'Aus'):(unavailable?'Nicht erreichbar':'Unbekannt');
      tile.append(this._el('span',{className:'state-badge',text:label+(noFeedback&&known?' · angenommen':'')}));
      if(noFeedback)tile.append(this._el('p',{className:'small',text:'Ohne Rückmeldung'+(!known&&!unavailable?' · noch kein Befehl':'')}));
      if(!d.enabled)tile.append(this._el('p',{className:'small',text:'Automatische Teilnahme deaktiviert'}));
      const controls=this._el('div',{className:'tile-controls'});
      for(const [on,text] of [[true,'Ein'],[false,'Aus']]){
        const button=this._el('button',{text,disabled:unavailable||!!pending,className:on?'tile-on-button':'tile-off-button'});
        button.setAttribute?.('aria-label',(d.name||d.entity_id)+(on?' einschalten':' ausschalten'));
        button.addEventListener('click',()=>this._setLight(d.entity_id,on));controls.append(button);
      }tile.append(controls);
      if(pending)tile.append(this._el('p',{className:'small',text:'Wird geschaltet …'}));
      if(this._tileErrors?.[d.entity_id]){const error=this._el('p',{className:'error',text:this._tileErrors[d.entity_id]});error.setAttribute?.('role','alert');tile.append(error)}
      const details=this._el('details',{className:'technical-details'});details.append(this._el('summary',{text:'Technische Details'}),this._el('p',{className:'small',text:d.entity_id}));
      if(noFeedback)details.append(this._el('p',{className:'small',text:'Ohne Zustandsrückmeldung · tatsächlicher Zustand unbestätigt.'}));
      if(last)details.append(this._el('p',{className:'small',text:'Letzter übergebener Befehl: '+(last.action==='on'?'Ein':'Aus')+' · '+new Date(last.at).toLocaleString('de-DE',{timeZone:this._hass.config?.time_zone||'Europe/Berlin'})+' · '+(last.source==='manual'?'Kachelbedienung':'Automatik')+(noFeedback?' · tatsächlicher Zustand unbestätigt':'')}));
      tile.append(details);tiles.append(tile);
    }
  }
  async _refreshActions(){
    if(!this.settings||!this._root)return;
    if(this._view()==='overview')this._refreshEngine();
    const request=(this._actionRequest||0)+1;this._actionRequest=request;
    let panel=this._root.querySelector('.action-list');if(!panel)return;
    panel.replaceChildren(this._el('p',{text:'Aktionen werden berechnet …'}));
    try{
      if(!this._dirty){
        const latest=await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/get'});
        if(request!==this._actionRequest)return;
        if(JSON.stringify(latest)!==JSON.stringify(this.settings)){
          this.settings=latest;this.render();panel=this._root.querySelector('.action-list');
        }
      }
      const result=await this._hass.connection.sendMessagePromise({type:'weihnachtszentrale/actions',settings:JSON.parse(JSON.stringify(this.settings))});
      if(request!==this._actionRequest)return;
      if(result.model_version!=='0.11.1')throw new Error('Backend v0.11.1 fehlt. Python-Dateien aktualisieren und Home Assistant neu starten.');
      this._actions=result;this._showActions(panel);
    }catch(e){if(request===this._actionRequest)panel.replaceChildren(this._el('p',{className:'error',text:String(e.message||e)}))}
  }
  _showActions(panel){
    panel.replaceChildren();if(!this._actions)return;
    const data=this._actions;
    const format=new Intl.DateTimeFormat('de-DE',{timeZone:data.timezone,day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});
    panel.append(this._el('p',{className:'small',text:(this._dirty?'Vorschau ungespeicherter Eingaben. ':'Gespeicherte Regeln. ')+'Berechnet: '+format.format(new Date(data.generated_at))+' · bis '+format.format(new Date(data.until))}));
    const groups=this._view()==='overview'?data.actions.slice(0,4):data.actions;
    if(!groups.length)panel.append(this._el('p',{text:'Keine weiteren Aktionen geplant'}));
    for(const group of groups){
      const box=this._el('div',{className:'entry'});box.append(this._el('strong',{className:'action-time',text:'🕒 '+format.format(new Date(group.at))}));
      for(const key of ['on','off'])if(group[key]?.length){
        const row=this._el('div',{className:'action-row'});
        row.append(this._el('span',{className:'action-badge',text:key==='on'?'💡 Einschalten':'⏻ Ausschalten'}));
        const list=this._el('ul',{className:'action-devices'});
        for(const d of group[key])list.append(this._el('li',{text:d.name||d.entity_id}));row.append(list);box.append(row);
      }
      const details=this._el('details',{className:'technical-details'});details.append(this._el('summary',{text:'Technische Details'}));
      for(const key of ['on','off'])if(group[key]?.length){
        details.append(this._el('p',{className:'small',text:(key==='on'?'Einschalten: ':'Ausschalten: ')+group[key].map(d=>d.entity_id).join(', ')}));
        const covers=[...new Set(group[key].map(d=>d.cover).filter(Boolean))];
        if(covers.length)details.append(this._el('p',{className:'small',text:'Rollladenbezug: '+covers.join(', ')+' – Sperre nur bei angebundener Schließautomation.'}));
      }box.append(details);
      panel.append(box);
    }
    for(const warning of data.warnings||[])panel.append(this._el('p',{className:'error',text:warning.replace('morning:','Morgens:').replace('evening:','Abends:')}));
  }
  render() {
    if(!this._root)return;
    this._renderedAdmin=this._canManageDevices();
    this._root.innerHTML=`<style>
      :host{display:block;width:100%;min-width:0;max-width:none;box-sizing:border-box;color:var(--primary-text-color);container-type:inline-size;--wz-green:#287d46;--wz-line:#48a064;accent-color:var(--wz-green)}
      *,*::before,*::after{box-sizing:border-box}
      ha-card{display:block;width:100%;min-width:0;max-width:none;padding:16px}
      h2{font-size:1.15rem;margin:0 0 12px}h3{font-size:1rem;margin:18px 0 8px}
      .config-tabs{display:flex;flex-wrap:wrap;gap:8px;border-bottom:2px solid var(--wz-line);padding:8px 0 14px;margin-bottom:16px}
      .device-section,.settings-table{border-top:1px solid var(--divider-color);margin-top:16px;padding-top:12px}
      .settings-table>label{display:grid;grid-template-columns:minmax(150px,1fr) minmax(140px,2fr);align-items:center;border-bottom:1px solid var(--divider-color);padding:10px 0;margin:0;gap:16px}
      .field-selection{border:1px solid var(--divider-color);padding:16px;border-radius:8px;margin-top:12px}
      .field-selection>label{display:flex;flex-direction:row-reverse;justify-content:flex-end;gap:12px;padding:10px 0;border-bottom:1px solid var(--divider-color)}
      h4{margin:0 0 12px}.entry>strong{font-size:1rem}.entry>p{margin:5px 0 12px}
      .grid{display:grid;width:100%;min-width:0;grid-template-columns:minmax(0,1fr);gap:10px}
      .grid>*{min-width:0}
      label{display:flex;min-width:0;flex-direction:column;gap:5px;font-size:.84rem;color:var(--secondary-text-color)}
      select,input,button{font:inherit;min-width:0;max-width:100%;padding:9px;border-radius:7px;background:var(--card-background-color);color:var(--primary-text-color);border:1px solid var(--divider-color)}
      label>select,label>input:not([type="checkbox"]){display:block;width:100%}
      input[type="checkbox"]{align-self:flex-start;width:auto}
      .entry{min-width:0;border:1px solid var(--divider-color);padding:12px;border-radius:10px;margin:8px 0;overflow-wrap:anywhere}
      .device-entry,.section-entry,.cover-options,.engine-status,.action-list>.entry{min-width:0;border-radius:10px;overflow-wrap:anywhere;border:2px solid var(--secondary-text-color);border-inline-start:5px solid var(--wz-line);background:var(--secondary-background-color,var(--card-background-color));padding:16px;margin:22px 0;box-shadow:0 2px 8px rgba(0,0,0,.12)}
      .device-entry>strong,.section-entry>strong{display:block;font-size:1.05rem;padding-bottom:8px}
      .device-entry .device-section,.device-entry .settings-table{border-top:1px solid var(--divider-color)}
      .light-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}
      .light-tile{display:flex;flex-direction:column;--tile-color:var(--secondary-text-color);border:2px solid var(--tile-color);border-radius:10px;padding:12px;min-width:0;background:var(--card-background-color)}
      .tile-on{--tile-color:#49a76c}.tile-off{--tile-color:#d56767}.tile-unknown{--tile-color:var(--secondary-text-color)}
      .tile-heading{display:flex;align-items:center;gap:8px;min-height:36px;margin-bottom:8px}.tile-heading>strong{overflow-wrap:anywhere;font-size:.92rem}
      .tile-icon{color:var(--tile-color);--mdc-icon-size:26px;flex:none}.light-tile .state-badge{border-color:var(--tile-color);font-weight:600}
      .tile-controls{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:auto;padding-top:10px}.tile-controls>button{min-height:44px;padding:6px;font-size:.85rem}.light-tile>.small{margin:8px 0;font-size:.75rem}.tile-on-button{border-color:#49a76c}.tile-off-button{border-color:#d56767}
      .light-tile .technical-details{border-top:1px solid var(--divider-color);padding-top:12px}
      @container (max-width:379px){.light-tiles{grid-template-columns:minmax(0,1fr)}}
      @container (min-width:700px){.light-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
      @container (min-width:1000px){.light-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}
      @container (min-width:1250px){.light-tiles{grid-template-columns:repeat(5,minmax(0,1fr))}}
      .mode-buttons{display:flex;flex-wrap:wrap;gap:8px}.mode-buttons>button{flex:1;min-height:44px}
      .party-controls{margin-top:16px;padding-top:12px;border-top:1px solid var(--divider-color)}
      .party-controls h4{margin:0 0 8px}
      .overview-controls{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
      .overview-controls>.section-entry,.overview-controls>.engine-status{margin:12px 0}
      .status-banner{font-weight:600}.status-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px 16px;padding:14px 0;border-bottom:1px solid var(--divider-color)}
      .status-row:last-child{border-bottom:0}.status-row>.technical-details{grid-column:1/-1}
      .state-badge,.action-badge{display:inline-block;background:var(--card-background-color);border:1px solid var(--wz-line);border-radius:8px;padding:5px 10px;font-size:.85rem}.state-error{border-color:var(--error-color);color:var(--error-color)}
      .technical-details{margin-top:10px}.technical-details summary{font-size:.8rem;color:var(--secondary-text-color);cursor:pointer}.technical-details summary:focus-visible{outline:2px solid var(--wz-line)}
      .action-time{display:block;font-size:1.05rem}.action-row{display:grid;grid-template-columns:minmax(130px,160px) minmax(0,1fr);gap:12px;align-items:start;padding:14px 0;border-bottom:1px solid var(--divider-color)}
      .action-devices{margin:0;padding-left:20px}.action-devices>li{padding:3px 0}.action-list>.entry{margin:16px 0}
      @container (min-width:800px){.overview-controls{grid-template-columns:minmax(0,1fr) minmax(0,2fr)}}
      @container (max-width:599px){.status-row,.action-row{grid-template-columns:minmax(0,1fr)}.state-badge,.action-badge{justify-self:start}}
      .times>.entry{margin:0}.section-entry>h3,.cover-options>h3,.engine-status>h3{margin-top:0}
      .entry label{margin-top:8px}
      .entry button{margin-top:10px}
      .actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center;min-width:0;margin-top:15px}
      .label-actions{align-items:flex-end}.label-actions>label{flex:0 1 300px}.label-actions select,.label-actions>button{min-height:44px}.label-actions>button{margin-top:0}
      select:focus-visible,input:focus-visible,button:focus-visible{outline:2px solid var(--wz-line);outline-offset:2px}
      button:disabled{cursor:default;opacity:.55}
      .device-actions>select{flex:1 1 220px;width:0;min-width:0;max-width:640px}
      button{cursor:pointer;white-space:normal} .primary{background:var(--wz-green);color:white;border:0}
      .small{font-size:.8rem;color:var(--secondary-text-color);overflow-wrap:anywhere} .error{color:var(--error-color);overflow-wrap:anywhere}
      @container (min-width:600px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @container (min-width:1000px){.grid{grid-template-columns:repeat(4,minmax(0,1fr))}.cover-options>.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @container (max-width:599px){.settings-table>label{grid-template-columns:minmax(0,1fr);gap:6px}.actions{align-items:stretch;flex-direction:column}.actions>select,.actions>button,.label-actions>label{width:100%;flex:none;max-width:100%}}
    </style>`;
    const card=this._el('ha-card');this._root.append(card);
    const titles={overview:'Übersicht',configuration:'Konfiguration',actions:'Kommende Aktionen'};
    card.append(this._el('h2',{text:'🎄 Weihnachtszentrale v0.11.1 – '+titles[this._view()]}));
    if(this.error)card.append(this._el('p',{className:'error',text:this.error}));
    if(!this.settings)return;
    if(this._view()==='overview'){this._renderOverview(card);return}
    if(this._view()==='actions'){this._renderActionsPage(card);return}
    const section=this._section||'times';
    const navigation=this._el('div',{className:'config-tabs'});
    for(const [key,label] of [['times','🕒 Zeiten'],['devices','💡 Geräte'],['settings','⚙ Einstellungen']]){
      const tab=this._el('button',{text:label,className:key===section?'primary':''});
      tab.addEventListener('click',()=>{this._section=key;this.render()});navigation.append(tab);
    }card.append(navigation);
    card.append(this._el('p',{className:'small',text:'Zeiten, Geräte und Einstellungen werden getrennt gespeichert. Nicht gespeicherte Eingaben bleiben beim Seitenwechsel erhalten.'}));
    if(this._notice)card.append(this._el('p',{className:'notice',text:this._notice}));
    if(section==='settings'){
      card.append(this._el('div',{className:'cover-options'}));this._refreshCoverOptions();return;
    }
    if(section==='times'){
    card.append(this._el('h3',{text:'🕒 Zentrale Zeiten'}));
    const times=this._el('div',{className:'grid times'});
    for(const [key,name] of [['morning_on','Morgen an'],['morning_off','Morgen aus'],['evening_on','Abend an'],['evening_off','Abend aus']]) {
      const t=this.settings.times[key];t.twilight=t.twilight||'civil';const cell=this._el('div',{className:'entry section-entry'});
      cell.append(this._el('strong',{text:name}));
      cell.append(this._field('Auslöser',this._select(this._eventOptions(key,t.event),t.event,v=>{t.event=v;twilight.disabled=!['dawn','dusk'].includes(v)})));
      const twilight=this._select([['civil','Bürgerlich (6°)'],['nautical','Nautisch (12°)'],['astronomical','Astronomisch (18°)']],t.twilight,v=>t.twilight=v);
      twilight.disabled=!['dawn','dusk'].includes(t.event);
      cell.append(this._field('Dämmerungstyp (bei Dämmerung)',twilight));
      const ti=this._el('input',{type:'time',value:t.time});ti.addEventListener('change',()=>t.time=ti.value);
      cell.append(this._field('Uhrzeit (bei fester Zeit)',ti));
      const off=this._el('input',{type:'number',min:-180,max:180,value:String(t.offset)});off.addEventListener('change',()=>t.offset=Number(off.value));
      cell.append(this._field('Sonnen-Offset (Minuten)',off));times.append(cell);
    }card.append(times);
    }else{
    this._capabilitiesSignature=JSON.stringify(this.settings.devices.map(d=>this._lightCapabilities(d.entity_id)));
    card.append(this._el('h3',{text:'💡 Dekoelemente'}));
    for(const d of this.settings.devices){
      const box=this._el('div',{className:'entry device-entry'});
      const title=this._el('strong',{text:d.name||d.entity_id});box.append(title);
      box.append(this._el('p',{className:'small',text:d.entity_id}));
      const grid=this._el('div',{className:'grid'});
      grid.append(this._field('Zeitprofil',this._select([['morning','Morgens'],['evening','Abends'],['both','Beides']],d.profile,v=>d.profile=v)));
      grid.append(this._field('Saison',this._select([['full','Nur Vollbetrieb'],['both','Auch reduziert']],d.season,v=>d.season=v)));
      const covers=[['','Keiner'],...Object.keys(this._hass.states).filter(x=>x.startsWith('cover.')).sort().map(x=>[x,x])];
      grid.append(this._field('Abends offen halten: Rollladen (optional)',this._select(covers,d.cover,v=>d.cover=v)));
      const enabled=this._el('input',{type:'checkbox',checked:d.enabled});enabled.addEventListener('change',()=>d.enabled=enabled.checked);
      grid.append(this._field('Teilnahme aktiv',enabled));
      const noFeedback=this._el('input',{type:'checkbox',checked:d.no_feedback===true});
      noFeedback.addEventListener('change',()=>{d.no_feedback=noFeedback.checked});
      grid.append(this._field('Keine Zustandsrückmeldung (z. B. 433 MHz)',noFeedback));box.append(grid);
      this._extraSettings(d,box);
      if(this._canManageDevices()){const rm=this._el('button',{text:'Entfernen'});rm.addEventListener('click',()=>{this._dirty=true;this._invalidatePreview();this.settings.devices=this.settings.devices.filter(x=>x.id!==d.id);this.render()});box.append(rm);}card.append(box);
    }
    if(this._canManageDevices())this._devicePicker(card);
    else card.append(this._el('p',{className:'small',text:'Lichter hinzufügen und entfernen können nur Administratoren.'}));
    }
    const actions=this._el('div',{className:'actions'});const save=this._el('button',{text:section==='times'?'Zeiten speichern':'Geräteeinstellungen speichern',className:'primary'});const reload=this._el('button',{text:'Neu laden'});
    save.addEventListener('click',()=>this._saveSettings(save));
    reload.addEventListener('click',()=>this._load());actions.append(save,reload);card.append(actions);
    if(section==='times'){
    const previewGroup=this._el('div',{className:'entry section-entry'});card.append(previewGroup);
    previewGroup.append(this._el('h3',{text:'Zeitvorschau – heute und morgen'}));
    const previewButton=this._el('button',{text:'Vorschau berechnen'});
    const panel=this._el('div',{className:'preview'});
    previewButton.addEventListener('click',()=>this._calculatePreview(panel,previewButton));
    previewGroup.append(previewButton,panel);
    if(this.preview)this._showPreview(panel);
    }
  }
  // Spanned HA sections can contain more than twelve grid columns.
  // "full" follows the complete section width; height follows the content.
  getGridOptions(){return {columns:'full',rows:'auto'}}
  getCardSize(){return 8}
}
if(!customElements.get||!customElements.get('weihnachtszentrale-card'))customElements.define('weihnachtszentrale-card',WeihnachtszentraleCard);
window.customCards=window.customCards||[];
window.customCards.push({type:'weihnachtszentrale-card',name:'Weihnachtszentrale (Prototyp)',description:'Konfiguration von Dekoelementen und Zeitregeln'});
