(function () {
  'use strict';
  const E = window.BolSaathiEngine;
  if (!E) throw new Error('BolSaathi conversational engine failed to load');
  const $ = (id) => document.getElementById(id);
  const KEY = 'bolsaathi-repair-ledger-v1';
  const STATUSES = ['Pending', 'In Repair', 'Ready', 'Delivered'];
  const seedJobs = [
    {id:'job-ravi',customerName:'Ravi Sharma',deviceModel:'Samsung A14',issue:'charging',estimateAmount:800,advancePaid:200,deliveryDate:'Friday',status:'In Repair',createdAt:'2026-11-16T09:15:00.000Z'},
    {id:'job-meena',customerName:'Meena Patil',deviceModel:'Redmi Note 12',issue:'screen',estimateAmount:2400,advancePaid:1000,deliveryDate:'Friday',status:'Ready',createdAt:'2026-11-16T10:30:00.000Z'},
    {id:'job-iqbal',customerName:'Iqbal Khan',deviceModel:'Moto G54',issue:'battery',estimateAmount:1400,advancePaid:500,deliveryDate:'Saturday',status:'Pending',createdAt:'2026-11-16T11:45:00.000Z'},
    {id:'job-pooja',customerName:'Pooja Rao',deviceModel:'iPhone 11',issue:'speaker',estimateAmount:1200,advancePaid:1200,deliveryDate:'Monday',status:'Delivered',createdAt:'2026-11-15T14:10:00.000Z'}
  ];
  const demoUtterances = [
    ['➕ New job', 'Neha ka Samsung M14 phone, charging problem, estimate 800 rupees, 200 advance, Friday ready.'],
    ['✅ Confirm', 'Haan, save karo'],
    ['✎ Correct advance', 'Advance 300 tha'],
    ['₹ Change estimate', 'Estimate 900 kar do'],
    ['📆 Friday jobs', 'Friday ko kaunse phones ready hain?'],
    ['💸 Ravi balance', 'Ravi ka kitna balance baaki hai?'],
    ['✓ Ready status', 'Neha ka phone ready ho gaya'],
    ['🚚 Deliver', 'Meena ka phone delivered mark karo'],
    ['❔ Missing details', 'Rahul ka phone, charging problem, estimate 900, advance 100'],
    ['📱 Answer model', 'Redmi Note 11'],
    ['🗓 Answer day', 'Kal ready'],
  ];
  let jobs = loadJobs();
  let draft = null;
  let currentFilter = 'All';
  let highlightedIds = new Set();
  let referencedId = 'job-ravi';
  let currentReply = 'Ek example try karo. Har job save karne se pehle main aapse confirm karunga.';
  let currentTranscript = '';
  let soundOn = true;
  let recognition = null;
  let listening = false;
  let processedSpeech = false;
  let pointerDownAt = null;
  let pointerStartedListen = false;
  let activeMessage = '';
  let toastTimer;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function safe(value) {
    return String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function stamp() { return new Date().toISOString(); }
  function eventEntry(detail, when) {return {detail,at:when || stamp()};}
  function loadJobs() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw !== null) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.every(x=>x && typeof x.customerName==='string' && typeof x.id==='string' && STATUSES.includes(x.status))) return arr;
      }
    } catch (err) { console.warn('Saved demo ledger unavailable', err); }
    return seedJobs.map(j=>({...j,history:[eventEntry('Demo job created',j.createdAt)]}));
  }
  function saveJobs() {
    try {localStorage.setItem(KEY,JSON.stringify(jobs));$('ledgerUpdated').textContent='Saved just now';}
    catch(err){ console.warn('Could not persist ledger:',err); toast('Storage blocked: changes may not persist after reload.'); $('ledgerUpdated').textContent='Storage unavailable'; }
    renderLedger();
  }
  function toast(message) {
    const target = $('toast'); target.textContent=message; target.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer=setTimeout(()=>target.classList.add('hidden'),3900);
  }
  function speak(message) {
    if (!soundOn || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(message.replace(/₹/g,'rupees '));
      const voices = window.speechSynthesis.getVoices();
      const selectedLang = $('voiceLanguage').value;
      u.lang = selectedLang;
      const chosen = voices.find(v=>v.lang.toLowerCase()===selectedLang.toLowerCase()) || voices.find(v=>/^(hi|en)-in$/i.test(v.lang));
      if(chosen) u.voice=chosen;
      u.rate=.96;u.pitch=1;
      window.speechSynthesis.speak(u);
    } catch(err) {console.warn('Speech synthesis unavailable',err);}
  }
  function reply(message, voiced=true) {
    currentReply=message;
    $('reply').textContent=message;
    if(voiced) speak(message);
  }
  function showTranscript(message) {currentTranscript=message;$('transcript').textContent=message;}
  function updateAssistantState() {
    $('assistantState').textContent=listening?'● Listening…':draft?'● In conversation':'● Ready';
    $('assistantState').classList.toggle('listening',listening);
    $('micButton').classList.toggle('listening',listening);
    $('micButton').setAttribute('aria-pressed',String(listening));
    $('micLabel').textContent=listening?'Listening to you…':'Hold or tap to speak';
    $('micHint').textContent=listening?'Tap again to finish':'Tap once to start · tap again to stop';
  }
  function addHistory(job,detail) {
    if(!Array.isArray(job.history)) job.history=[];
    job.history.push(eventEntry(detail));
  }
  function renderConfirmation() {
    const target=$('confirmation');
    const missing=draft?E.missingSlot(draft):null;
    if(!draft || missing || invalidMoney(draft)) {target.classList.add('hidden');return;}
    const b=E.balance(draft);
    const fields=[
      ['Customer',draft.customerName],['Device',draft.deviceModel],['Issue',draft.issue],['Delivery',draft.deliveryDate],
      ['Estimate',E.toMoney(draft.estimateAmount)],['Advance paid',E.toMoney(draft.advancePaid)],['Balance due',E.toMoney(b)]
    ];
    $('confirmDetails').innerHTML=fields.map(([k,v])=>`<div class="confirm-field${k==='Balance due'?' due':''}"><small>${safe(k)}</small><strong>${safe(v)}</strong></div>`).join('');
    target.classList.remove('hidden');
  }
  function invalidMoney(job) {return Number(job.advancePaid)>Number(job.estimateAmount);}
  function promptDraft() {
    renderConfirmation();renderChips();updateAssistantState();
    if(!draft)return;
    const missing=E.missingSlot(draft);
    if(missing){reply(E.prompt[missing]);return;}
    if(invalidMoney(draft)) {reply(`Advance ${E.toMoney(draft.advancePaid)} estimate ${E.toMoney(draft.estimateAmount)} se zyada hai. Sahi advance ya estimate bataiye.`);return;}
    reply(E.jobSummary(draft));
  }
  function mergeDraft(slots) {
    for(const key of E.required) if(slots[key]!==null && slots[key]!==undefined && slots[key]!=='') draft[key]=slots[key];
  }
  function createDraftFrom(text) {
    draft={customerName:null,deviceModel:null,issue:null,estimateAmount:null,advancePaid:null,deliveryDate:null,status:'Pending',_draftEdits:[]};
    mergeDraft(E.extractSlots(text));
    highlightedIds.clear();currentFilter='All';
    promptDraft();renderLedger();
  }
  function continueDraft(text,intent) {
    if(intent==='reject') {draft=null;renderConfirmation();renderChips();updateAssistantState();reply('Theek hai. Job save nahi hua. Naya job bol sakte hain.');return;}
    if(intent==='confirm') {
      const missing=E.missingSlot(draft);
      if(missing||invalidMoney(draft)){promptDraft();return;}
      const job={...draft,id:'job-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),createdAt:stamp(),history:[]};
      addHistory(job,`Voice-confirmed job created · ${E.toMoney(E.balance(job))} due`);
      for(const edit of (draft._draftEdits || [])) addHistory(job,edit);
      jobs.unshift(job);draft=null;referencedId=job.id;highlightedIds=new Set([job.id]);
      saveJobs();renderConfirmation();renderChips();updateAssistantState();
      reply(`${job.customerName} ka ${job.deviceModel} job save ho gaya. Balance ${E.toMoney(E.balance(job))}. Trust Trail mein record ho gaya.`);
      toast('✓ Confirmed and saved. Trust Trail updated.');return;
    }
    const before={...draft};
    const updates=E.extractSlots(text);
    const patch=E.patchFrom(text);
    mergeDraft(updates);
    mergeDraft(patch);
    if(intent==='correct') {
      for(const key of Object.keys(patch)) {
        if(before[key] !== undefined && before[key] !== null && before[key]!==draft[key]) {
          draft._draftEdits.push(`Before confirmation: ${key} corrected from ${key==='advancePaid'||key==='estimateAmount'?E.toMoney(before[key]):before[key]} to ${key==='advancePaid'||key==='estimateAmount'?E.toMoney(draft[key]):draft[key]}`);
        }
      }
    }
    const missing=E.missingSlot(draft);
    if(missing){
      const single=E.parseFollowup(text,missing);
      if(single!==null && single!==undefined) draft[missing]=single;
    }
    // Correction of a single missing value can be a bare number, weekday or model name.
    if(missing===E.missingSlot(draft) && !Object.keys(patch).length && !Object.values(updates).some(v=>v!==null)) {
      reply(`Samajh nahi aaya. ${E.prompt[missing]||'Kya correct karna hai?'}`);
      return;
    }
    promptDraft();
  }
  function lookupName(raw) {
    const q=E.normalizeText(raw);
    return jobs.some(j=> {
      const first=j.customerName.toLowerCase().split(' ')[0];
      return first.length>2 && new RegExp('\\b'+first.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b').test(q);
    });
  }
  function getReferenced(text) {
    const job=E.targetJob(text,jobs,referencedId);
    if(!job)return null;
    if(!lookupName(text) && /\b(?:ka|ki|ke)\s+(?:phone|mobile|balance)\b/i.test(text) && /\b[A-Z][a-z]+\s+ka\b/.test(text)) {
      // Do not silently use an unrelated job when a new customer was named.
      return null;
    }
    referencedId=job.id;
    return job;
  }
  function applyCorrection(text) {
    const job=getReferenced(text);
    if(!job){reply('Kaunsi job correct karni hai? Pehle customer ka naam boliye.');return;}
    const patch=E.patchFrom(text);
    const keys=Object.keys(patch);
    if(!keys.length){reply('Kya badalna hai? Jaise “Advance 300 tha” ya “Estimate 900 kar do”.');return;}
    const next={...job,...patch};
    if(invalidMoney(next)){reply(`Rukiye. Advance ${E.toMoney(next.advancePaid)} estimate se zyada ho raha hai. Sahi amount batayein.`);return;}
    const changes=keys.filter(k=>job[k]!==patch[k]);
    if(!changes.length){reply(`${job.customerName} ka record pehle se waise hi hai. Due ${E.toMoney(E.balance(job))}.`);return;}
    for(const k of changes){addHistory(job,`${k}: ${k.toLowerCase().includes('amount')||k==='advancePaid'?E.toMoney(job[k]):job[k]} → ${k.toLowerCase().includes('amount')||k==='advancePaid'?E.toMoney(patch[k]):patch[k]}`);job[k]=patch[k];}
    highlightedIds=new Set([job.id]);saveJobs();
    reply(`${job.customerName} ka ${changes.map(k=>k==='advancePaid'?'advance':k==='estimateAmount'?'estimate':k).join(' aur ')} update ho gaya. Naya balance ${E.toMoney(E.balance(job))}. Change Trust Trail mein saved hai.`);
    toast('✓ Correction saved with an audit trail.');
  }
  function changeStatus(job,newStatus) {
    if(!job || !STATUSES.includes(newStatus))return;
    if(job.status===newStatus){highlightedIds=new Set([job.id]);renderLedger();reply(`${job.customerName} ka status already ${newStatus} hai.`);return;}
    const prev=job.status;job.status=newStatus;referencedId=job.id;
    addHistory(job,`Status: ${prev} → ${newStatus}`);
    highlightedIds=new Set([job.id]);saveJobs();
    const due=E.balance(job);
    reply(`${job.customerName} ka ${job.deviceModel} ab ${newStatus} hai.${newStatus==='Ready'?' WhatsApp pickup update tayyar hai.':''}${newStatus==='Delivered'&&due>0?' Dhyaan dein: '+E.toMoney(due)+' abhi due hai.':''}`);
    if(newStatus==='Ready')toast('✓ Ready status saved. WhatsApp preview available.');
  }
  function applyStatus(text) {
    const status=E.statusFrom(text),job=getReferenced(text);
    if(!status){reply('Kaunsa status? Pending, In Repair, Ready, ya Delivered.');return;}
    if(!job){reply('Kis customer ka phone update karna hai?');return;}
    changeStatus(job,status);
  }
  function applyBalance(text) {
    const job=getReferenced(text);
    if(!job){reply('Kis customer ka balance chahiye? Naam boliye.');return;}
    highlightedIds=new Set([job.id]);currentFilter='All';renderLedger();
    reply(`${job.customerName} ka ${job.deviceModel}. Estimate ${E.toMoney(job.estimateAmount)}, paid ${E.toMoney(job.advancePaid)}, aur balance ${E.toMoney(E.balance(job))} baaki hai.`);
  }
  function applyRetrieval(text) {
    const result=E.searchJobs(text,jobs);
    highlightedIds=new Set(result.map(x=>x.id));currentFilter='All';renderLedger();
    const day=E.getDate(text);
    if(!result.length){reply(`${day||'Is search'} ke liye koi matching job nahi mila.`);return;}
    const items=result.slice(0,5).map(j=>`${j.customerName}, ${j.deviceModel}, ${j.status}`).join('; ');
    reply(`${day?day+' delivery ke liye ':''}${result.length} job${result.length===1?'':'s'} mile: ${items}${result.length>5?'; aur '+(result.length-5)+' aur.':''}.`);
  }
  function handleUtterance(text) {
    const clean=String(text||'').trim().replace(/\s+/g,' ').replace(/[.!?]$/,'');
    if(!clean)return;
    if(listening)stopListening();
    showTranscript(clean);
    if(draft){continueDraft(clean,E.classify(clean));return;}
    const intent=E.classify(clean);
    switch(intent){
      case 'confirm':reply('Abhi koi naya job pending confirmation nahi hai. Naya repair boliye.');break;
      case 'reject':reply('Koi pending job nahi hai. Aap naya job bol sakte hain.');break;
      case 'correct':applyCorrection(clean);break;
      case 'balance':applyBalance(clean);break;
      case 'retrieve':applyRetrieval(clean);break;
      case 'status':applyStatus(clean);break;
      default:createDraftFrom(clean);
    }
  }
  function renderChips() {
    const target=$('demoChips');target.innerHTML='';
    let options=demoUtterances;
    if(draft) options=[['✅ Say confirm','Haan, save karo'],['✎ Correct advance','Advance 300 tha'],['₹ Correct estimate','Estimate 900 kar do'],['❌ Cancel','Cancel'],['📱 Model answer','Redmi Note 11'],['🗓 Delivery answer','Friday ready']];
    options.forEach(([label,value],i)=>{
      const b=el('button','chip'+(i===0?' highlight-chip':''),label);
      b.type='button';b.title=value;b.setAttribute('aria-label',label+': '+value);
      b.addEventListener('click',()=>handleUtterance(value));target.appendChild(b);
    });
  }
  function renderLedger() {
    $('pendingCount').textContent=jobs.filter(j=>j.status==='Pending'||j.status==='In Repair').length;
    $('readyCount').textContent=jobs.filter(j=>j.status==='Ready').length;
    $('totalDue').textContent=E.toMoney(jobs.reduce((sum,j)=>sum+E.balance(j),0));
    $('jobCount').textContent=jobs.length;
    for(const b of document.querySelectorAll('.filter')) b.classList.toggle('active',b.dataset.filter===currentFilter);
    const target=$('jobList');target.innerHTML='';
    const sorted=[...jobs].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    const visible=sorted.filter(j=>currentFilter==='All'||j.status===currentFilter);
    const banner=$('matchBanner');
    if(highlightedIds.size){banner.classList.remove('hidden');banner.textContent=`✦ ${highlightedIds.size} voice-matched job${highlightedIds.size===1?'':'s'} highlighted below`;}
    else banner.classList.add('hidden');
    if(!visible.length)target.appendChild(el('div','empty','No jobs in this category. Try speaking to add one!'));
    visible.forEach(job=>{
      const card=el('article','job'+(highlightedIds.has(job.id)?' highlighted':''));card.dataset.jobId=job.id;
      const statusClass='status-'+job.status.toLowerCase().replace(/\s+/g,'-');
      card.innerHTML=`<div class="job-top"><div class="job-avatar">${safe(job.customerName.slice(0,1).toUpperCase())}</div><div class="job-info"><div class="job-name">${safe(job.customerName)}</div><div class="job-model">${safe(job.deviceModel)}</div></div><span class="status ${statusClass}">${safe(job.status)}</span></div><div class="job-meta"><span>🛠 ${safe(job.issue)}</span><span>📅 ${safe(job.deliveryDate)}</span></div><div class="job-money"><div><small>Estimate</small><strong>${safe(E.toMoney(job.estimateAmount))}</strong></div><div><small>Paid</small><strong>${safe(E.toMoney(job.advancePaid))}</strong></div><div><small>Balance due</small><strong class="due">${safe(E.toMoney(E.balance(job)))}</strong></div></div>`;
      const actions=el('div','job-actions');
      const history=el('button','action','⌁ View history');history.type='button';history.addEventListener('click',()=>openHistory(job));actions.appendChild(history);
      if(job.status==='Pending'||job.status==='In Repair') {
        const ready=el('button','action','✓ Mark ready');ready.type='button';ready.addEventListener('click',()=>{showTranscript(`${job.customerName} ka phone ready ho gaya`);changeStatus(job,'Ready');});actions.appendChild(ready);
      } else if(job.status==='Ready') {
        const deliver=el('button','action','✓ Mark delivered');deliver.type='button';deliver.addEventListener('click',()=>{showTranscript(`${job.customerName} ka phone delivered mark karo`);changeStatus(job,'Delivered');});actions.appendChild(deliver);
      }
      const wa=el('button','action whatsapp','↗ WhatsApp update');wa.type='button';wa.addEventListener('click',()=>openWhatsApp(job));actions.appendChild(wa);
      card.appendChild(actions);target.appendChild(card);
    });
  }
  function openModal(){ $('modalBackdrop').classList.remove('hidden');$('closeModal').focus(); }
  function closeModal(){ $('modalBackdrop').classList.add('hidden'); }
  function openHistory(job) {
    referencedId=job.id;
    $('modalEyebrow').textContent='VOICE-CONFIRMED CHANGE LOG';
    $('modalTitle').textContent=`${job.customerName} · Trust Trail`;
    const history=Array.isArray(job.history)?job.history:[];
    $('modalBody').textContent=history.length?history.slice().reverse().map(item=>`${new Date(item.at).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}\n${item.detail}`).join('\n\n────────────\n\n'):'No changes logged yet.';
    $('whatsappLink').classList.add('hidden');$('copyMessage').textContent='Copy history';
    $('modalHelp').textContent='A locally stored, timestamped history. It is not a cryptographic receipt.';
    activeMessage=$('modalBody').textContent;openModal();
  }
  function openWhatsApp(job) {
    referencedId=job.id;
    $('modalEyebrow').textContent='CUSTOMER MESSAGE · PREVIEW ONLY';
    $('modalTitle').textContent=`${job.customerName} · WhatsApp update`;
    const line=job.status==='Ready'?'Aapka phone pickup ke liye ready hai.':job.status==='Delivered'?'Aapke phone ki delivery record ho gayi hai.':`Aapke phone ka repair status: ${job.status}.`;
    activeMessage=`Namaste ${job.customerName}! 👋\n\nBolSaathi Repair Shop se update:\n📱 Phone: ${job.deviceModel}\n🛠 Issue: ${job.issue}\n✅ ${line}\n📅 Promised day: ${job.deliveryDate}\n💰 Estimate: ${E.toMoney(job.estimateAmount)}\n💳 Advance: ${E.toMoney(job.advancePaid)}\n💵 Balance: ${E.toMoney(E.balance(job))}\n\nDhanyavaad!`;
    $('modalBody').textContent=activeMessage;
    $('whatsappLink').href='https://wa.me/?text='+encodeURIComponent(activeMessage);
    $('whatsappLink').classList.remove('hidden');$('copyMessage').textContent='Copy message';
    $('modalHelp').textContent='Preview only. WhatsApp opens separately; select a recipient and send manually. Nothing is auto-sent.';
    openModal();
  }
  function listeningUI(value){listening=value;updateAssistantState();}
  function startListening() {
    const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SpeechRecognition){reply('Is browser mein speech recognition supported nahi hai. Chrome par try karein, ya demo chips use karein.');toast('Mic recognition unavailable. Demo chips work without a microphone.');return;}
    if(!window.isSecureContext && location.protocol!=='file:'){reply('Microphone ke liye HTTPS ya localhost chahiye. Demo chips tab bhi kaam karenge.');return;}
    try {
      if('speechSynthesis' in window)window.speechSynthesis.cancel();
      recognition=new SpeechRecognition();
      recognition.lang=$('voiceLanguage').value;
      recognition.continuous=true;
      recognition.interimResults=true;
      recognition.maxAlternatives=1;
      processedSpeech=false;
      recognition.onstart=()=>listeningUI(true);
      recognition.onresult=(event)=>{
        let interim='';let final='';
        for(let i=event.resultIndex;i<event.results.length;i++){
          const phrase=event.results[i][0].transcript;
          if(event.results[i].isFinal)final+=' '+phrase;
          else interim+=' '+phrase;
        }
        if(interim&&!processedSpeech)showTranscript(interim.trim()+' …');
        if(final.trim()&&!processedSpeech){processedSpeech=true;stopListening();handleUtterance(final.trim());}
      };
      recognition.onerror=event=>{
        listeningUI(false);
        if(event.error==='no-speech'){reply('Awaaz nahi sun paaya. Dobara try karein.');return;}
        if(event.error==='aborted')return;
        const msg=event.error==='not-allowed'?'Microphone permission allow karein.':'Voice recognition error: '+event.error+'. Demo chips use karein.';
        reply(msg);toast(msg);
      };
      recognition.onend=()=>{if(listening)listeningUI(false);};
      recognition.start();listeningUI(true);
    } catch(err) {listeningUI(false);reply('Mic start nahi ho paya. Chrome + localhost/HTTPS use karein. Demo chips available hain.');}
  }
  function stopListening() {
    if(recognition){try{recognition.stop();}catch(err){}recognition=null;}
    listeningUI(false);
  }
  function toggleListening(){if(listening)stopListening();else startListening();}
  function wire() {
    $('micButton').addEventListener('pointerdown',event=>{
      if(event.button!==undefined && event.button!==0)return;
      pointerDownAt=Date.now();pointerStartedListen=!listening;toggleListening();
    });
    $('micButton').addEventListener('pointerup',()=>{
      if(pointerDownAt!==null&&Date.now()-pointerDownAt>450&&pointerStartedListen&&listening)stopListening();
      pointerDownAt=null;
    });
    $('micButton').addEventListener('pointercancel',()=>{if(pointerStartedListen&&listening)stopListening();pointerDownAt=null;});
    $('micButton').addEventListener('click',event=>{if(event.detail===0)toggleListening();});
    $('typeForm').addEventListener('submit',event=>{event.preventDefault();const input=$('typedUtterance');handleUtterance(input.value);input.value='';});
    $('soundToggle').addEventListener('click',()=>{soundOn=!soundOn;$('soundToggle').innerHTML=soundOn?'🔊 <span>Voice on</span>':'🔇 <span>Voice off</span>';if(!soundOn&&'speechSynthesis' in window)window.speechSynthesis.cancel();toast(soundOn?'Spoken replies enabled.':'Spoken replies muted.');});
    $('replayReply').addEventListener('click',()=>speak(currentReply));
    $('confirmJob').addEventListener('click',()=>handleUtterance('Haan save karo'));
    $('editJob').addEventListener('click',()=>{reply('Bilkul. Boliye: “Advance 300 tha”, “Estimate 900 kar do”, ya koi aur correction.');$('typedUtterance').focus();});
    $('cancelJob').addEventListener('click',()=>handleUtterance('Cancel'));
    $('filters').addEventListener('click',event=>{const button=event.target.closest('[data-filter]');if(!button)return;currentFilter=button.dataset.filter;highlightedIds.clear();renderLedger();});
    $('resetDemo').addEventListener('click',()=>{
      if(!window.confirm('Reset BolSaathi to the original 4 demo jobs? Your local changes will be replaced.'))return;
      jobs=seedJobs.map(j=>({...j,history:[eventEntry('Demo job created',j.createdAt)]}));draft=null;highlightedIds.clear();currentFilter='All';referencedId='job-ravi';saveJobs();renderConfirmation();renderChips();updateAssistantState();showTranscript('Demo reset');reply('Demo reset ho gaya. Chaar repair jobs ready hain. “Friday ko kaunse phones ready hain?” try karo.');toast('✓ Restored 4 demonstration jobs.');
    });
    $('closeModal').addEventListener('click',closeModal);
    $('modalBackdrop').addEventListener('click',event=>{if(event.target===$('modalBackdrop'))closeModal();});
    document.addEventListener('keydown',event=>{if(event.key==='Escape')closeModal();});
    $('copyMessage').addEventListener('click',async()=>{
      try {await navigator.clipboard.writeText(activeMessage);toast('✓ Copied to clipboard.');}
      catch(err){toast('Clipboard blocked by browser; select and copy the preview text.');}
    });
  }
  wire();renderLedger();renderChips();updateAssistantState();
  // Test harness: expose a narrowly scoped entry point only for the demo's automated tests.
  window.BolSaathiDemo={handleUtterance,getState:()=>({jobs:structuredClone(jobs),draft:draft?structuredClone(draft):null,reply:currentReply,highlightedIds:[...highlightedIds]})};
})();
