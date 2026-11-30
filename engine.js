/* BolSaathi conversational engine: deterministic, testable, and offline-capable intent logic.
 * Microphone recognition is handled separately by the browser in app.js.
 */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.BolSaathiEngine = api;
})(typeof window !== 'undefined' ? window : globalThis, function() {
  'use strict';
  const WEEKDAYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  const HINDI_DAYS = {somvar:'Monday',mangalvar:'Tuesday',budhvar:'Wednesday',guruwar:'Thursday',guruvaar:'Thursday',shukravar:'Friday',shanivar:'Saturday',ravivar:'Sunday'};
  const KNOWN_BRANDS = ['samsung','redmi','xiaomi','mi','vivo','oppo','realme','oneplus','iphone','apple','motorola','moto','nokia','poco','infinix','iqoo','nothing','honor','tecno'];
  const ISSUE_WORDS = [
    ['charging', /charg(?:ing|er|e)?|charge nahi|port|च[ाा]र्ज/i],
    ['screen', /screen|display|glass|touch|स्क्रीन|डिस्प्ले/i],
    ['battery', /battery|बैटरी/i],
    ['speaker', /speaker|sound|audio|स्पीकर/i],
    ['camera', /camera|कैमरा/i],
    ['water damage', /water damage|paani|pani|पानी/i],
    ['network', /network|signal|नेटवर्क/i],
    ['software', /software|hang|restart|boot|सॉफ्टवेयर/i],
    ['microphone', /microphone|mic problem|माइक/i]
  ];
  const required = ['customerName','deviceModel','issue','estimateAmount','advancePaid','deliveryDate'];
  const prompt = {
    customerName: 'Customer ka naam kya hai?',
    deviceModel: 'Kaunsa phone model hai? Jaise Samsung A14.',
    issue: 'Phone mein kya problem hai?',
    estimateAmount: 'Repair ka estimate kitne rupees hai?',
    advancePaid: 'Kitna advance mila? Nahi mila toh zero bolo.',
    deliveryDate: 'Kab tak ready karna hai? Jaise Friday ya kal.'
  };
  function clean(str) { return String(str || '').trim().replace(/\s+/g,' '); }
  const HINDI_WORDS = [
    ['रवि','ravi'],['मीना','meena'],['इकबाल','iqbal'],['पूजा','pooja'],['नेहा','neha'],['राहुल','rahul'],
    ['सैमसंग','samsung'],['रेडमी','redmi'],['वीवो','vivo'],['ओप्पो','oppo'],['वनप्लस','oneplus'],
    ['आईफोन','iphone'],['मोटोरोला','motorola'],['पोको','poco'],['रियलमी','realme'],
    ['चार्जिंग','charging'],['बैटरी','battery'],['स्क्रीन','screen'],['डिस्प्ले','display'],
    ['स्पीकर','speaker'],['कैमरा','camera'],['शुक्रवार','friday'],['शनिवार','saturday'],
    ['रविवार','sunday'],['सोमवार','monday'],['मंगलवार','tuesday'],['बुधवार','wednesday'],
    ['गुरुवार','thursday'],['एडवांस','advance'],['अडवांस','advance'],['जमा','jama'],
    ['रुपये','rupees'],['रुपए','rupees'],['खर्चा','kharcha'],['अनुमान','estimate'],
    ['तैयार','ready'],['डिलीवर','delivered'],['कितना','kitna'],['कितने','kitne'],
    ['बाकी','baki'],['कौनसे','kaunse'],['कौन','kaun'],['फोन','phone'],['मॉडल','model'],
    ['समस्या','problem'],['कल','kal'],['आज','aaj'],['कर दो','kar do'],['हो गया','ho gaya'],
    ['था','tha'],['है','hai'],['का','ka'],['की','ki'],['के','ke'],['हाँ','haan'],['हां','haan'],
    ['नहीं','nahi'],['नाम','naam'],['सही','sahi'],['सेव','save']
  ];
  function norm(str) {
    let out=clean(str).toLowerCase().replace(/[₹,]/g,' ').replace(/[०-९]/g,ch=>String(ch.charCodeAt(0)-0x0966));
    for(const [hindi,english] of HINDI_WORDS) out=out.replaceAll(hindi,english);
    return out;
  }
  function titleCase(str) { return clean(str).replace(/\b[a-z]/g, ch=>ch.toUpperCase()); }
  function numberFrom(str) {
    if (str === null || str === undefined || str === '') return null;
    const n = Number(String(str).replace(/,/g,''));
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  function parseAmount(text, field) {
    const s = norm(text);
    const tokens = field === 'estimateAmount' ? ['estimate','est','kharcha','cost','price','lagbhag','total','repair cost','quotation','अंदाजा','अंदाज़ा'] : ['advance','paid','jama','deposit','diya','diye','अडवांस','एडवांस','जमा'];
    const token = '(?:' + tokens.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|') + ')';
    const post = s.match(new RegExp(token + '\\s*(?:is|hai|tha|thi|to|rupees|rs|rupaye|₹|of|ko|mein|me|ke|ki|kar do|karo|=|:|-)*\\s*(\\d+(?:\\.\\d{1,2})?)','i'));
    if (post) return numberFrom(post[1]);
    const pre = s.match(new RegExp('(\\d+(?:\\.\\d{1,2})?)\\s*(?:rs|rupees|rupaye)?\\s*' + token,'i'));
    if (pre) return numberFrom(pre[1]);
    return null;
  }
  function getDate(s, now) {
    const q = norm(s);
    const date = now || new Date();
    if (/\b(aaj|today|आज)\b/.test(q)) return 'Today';
    if (/\b(kal|tomorrow|कल)\b/.test(q)) return 'Tomorrow';
    for (const [h, english] of Object.entries(HINDI_DAYS)) if (q.includes(h)) return english;
    const day = WEEKDAYS.find(day => new RegExp('\\b'+day+'\\b','i').test(q));
    if (day) return titleCase(day);
    // Date readout is still label-based to make spoken weekday searching dependable.
    const dateMatch = q.match(/\b(\d{1,2})\s*(nov|dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct)[a-z]*\b/);
    if (dateMatch) return titleCase(dateMatch[0]);
    return null;
  }
  function extractName(raw) {
    const s = clean(raw);
    let m = s.match(/(?:^|[,.]\s*)([\p{L}\p{M}][\p{L}\p{M}\s]{1,35}?)\s+(?:ka|ki|ke|का|की|के)\s+/iu);
    if (m) {
      const words = m[1].replace(/^(?:new job|naya job|customer|for)\s+/i,'').trim();
      if (words && !/^(advance|estimate|phone|repair|status|kitna|konsa|kaunsa)$/i.test(words)) return titleCase(norm(words));
    }
    m = s.match(/(?:customer|naam|name|for)\s*(?:is|hai|:)?\s*([A-Za-z]+(?:\s+[A-Za-z]+)?)/i);
    if (m && !/^(ka|ki|ke|is|hai)$/i.test(m[1])) return titleCase(m[1]);
    return null;
  }
  function extractDevice(raw) {
    const s = norm(raw);
    const brand = KNOWN_BRANDS.find(b => new RegExp('\\b'+b+'\\b','i').test(s));
    if (!brand) return null;
    // Keep phone family/model but stop before issue, money, delivery or status clauses.
    const start = s.search(new RegExp('\\b'+brand+'\\b','i'));
    let tail = s.slice(start).split(/[,;.]|\b(?:charging|screen|display|battery|speaker|camera|water|network|software|estimate|advance|cost|price|kharcha|friday|monday|tuesday|wednesday|thursday|saturday|sunday|kal|today|tomorrow|ready|problem|issue|ka|ki|ke|wala|wali|mein|me|total|paid|deliver(?:ed|y)?)\b/i)[0].trim();
    tail = tail.replace(/\s+phone\b.*$/i,'').replace(/\s+mobile\b.*$/i,'').replace(/\s+set\b.*$/i,'').trim();
    const words = tail.split(/\s+/).slice(0,4).filter(Boolean);
    if (!words.length) return titleCase(brand);
    let model = words.join(' ');
    model = model.replace(/^mi /,'Mi ').replace(/^iphone\b/i,'iPhone').replace(/^iqoo\b/i,'iQOO');
    return titleCase(model).replace(/^Iphone/,'iPhone').replace(/^Iqoo/,'iQOO');
  }
  function extractIssue(s) {
    const found = ISSUE_WORDS.find(([name, regex]) => regex.test(s));
    return found ? found[0] : null;
  }
  function extractSlots(raw) {
    const text = clean(raw);
    return {
      customerName: extractName(text), deviceModel: extractDevice(text), issue: extractIssue(text),
      estimateAmount: parseAmount(text, 'estimateAmount'), advancePaid: parseAmount(text,'advancePaid'),
      deliveryDate: getDate(text)
    };
  }
  function missingSlot(draft) {
    return required.find(key => draft[key] === null || draft[key] === undefined || draft[key] === '');
  }
  function balance(job) { return Math.max(0, Number(job.estimateAmount||0) - Number(job.advancePaid||0)); }
  function classify(raw) {
    const s = norm(raw);
    const slots = extractSlots(raw);
    if (slots.deviceModel && (slots.estimateAmount !== null || slots.advancePaid !== null) && (slots.customerName || slots.issue)) return 'create';
    if (/^(haan|han|yes|confirm|save|save karo|theek hai|thik hai|sahi hai|ok|okay|हां|हाँ|सेव)/i.test(s)) return 'confirm';
    if (/^(cancel|nahi|nahin|no|mat save|radd|रद्द|नहीं)/i.test(s)) return 'reject';
    if (/(advance|deposit|paid|jama|estimate|cost|price|kharcha|model|date|day|delivery).*(?:tha|thi|kar|change|badal|instead)|(?:tha|thi|karo).*?(advance|estimate|model)/i.test(s)) return 'correct';
    if (/\b(?:kitna|kitne|how much|balance|baaki|baki|due|pending payment)\b/.test(s)) return 'balance';
    if (/(?:kaunse|kaun|which|list|dikhao|batao|show|find|search).*?(?:phones?|jobs?|ready|repair)|(?:friday|monday|tuesday|wednesday|thursday|saturday|sunday|kal|tomorrow).*?(?:ready|jobs?|phones?|kaun)/i.test(s)) return 'retrieve';
    if (/(?:ready ho|ready mark|ready kar|delivered|deliver(?:y)? mark|repair start|in repair|repair mein|pending mark)/i.test(s)) return 'status';
    return 'create';
  }
  function targetJob(raw, jobs, preferredId) {
    const q = norm(raw);
    const matching = jobs.filter(job => new RegExp('\\b'+job.customerName.toLowerCase().replace(/[^a-z\s]/g,'').trim().split(' ')[0]+'\\b','i').test(q));
    if (matching.length) return matching.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    const matchingDevice = jobs.filter(job => {
      const m = norm(job.deviceModel);
      const brand = m.split(' ')[0];
      return brand.length > 1 && new RegExp('\\b'+brand+'\\b','i').test(q);
    });
    if (matchingDevice.length === 1) return matchingDevice[0];
    return jobs.find(job => job.id === preferredId) || null;
  }
  function statusFrom(raw) {
    const s = norm(raw);
    if (/deliver(?:ed|y)?|de diya|handed over/i.test(s)) return 'Delivered';
    if (/in repair|repair start|repair mein|repair shuru/i.test(s)) return 'In Repair';
    if (/pending/i.test(s)) return 'Pending';
    if (/ready|tayyar|taiyar/i.test(s)) return 'Ready';
    return null;
  }
  function toMoney(value) { return '₹' + Number(value || 0).toLocaleString('en-IN'); }
  function jobSummary(job) {
    return `${job.customerName}, ${job.deviceModel}, ${job.issue} problem. Estimate ${toMoney(job.estimateAmount)}, advance ${toMoney(job.advancePaid)}, balance ${toMoney(balance(job))}, ${job.deliveryDate} ready. Confirm karein?`;
  }
  function parseFollowup(raw, slot) {
    const s = clean(raw);
    const extracted = extractSlots(s);
    if (extracted[slot] !== null && extracted[slot] !== undefined) return extracted[slot];
    if (slot === 'customerName') {
      const name = s.replace(/^(?:naam|customer|name|hai|is)\s*/i,'').replace(/\s+(?:hai|is)$/i,'').trim();
      return /^[\p{L}\p{M} ]{2,35}$/u.test(name) ? titleCase(name) : null;
    }
    if (slot === 'deviceModel') {
      const model = s.replace(/^(?:model|phone|device)\s*/i,'').replace(/\s+(?:hai|phone|mobile)$/i,'').trim();
      return model && /^[\p{L}\p{N} .+\-]{2,45}$/u.test(model) ? titleCase(model) : null;
    }
    if (slot === 'issue') {
      const issue = s.replace(/\s+(?:problem|issue|hai)$/i,'').trim();
      return issue.length >= 3 && issue.length <= 60 ? issue : null;
    }
    if (slot === 'estimateAmount' || slot === 'advancePaid') {
      const m = norm(s).match(/\b(\d+(?:\.\d{1,2})?)\b/);
      if (/\b(zero|no advance|nahi|none|शून्य)\b/i.test(s)) return 0;
      return m ? numberFrom(m[1]) : null;
    }
    return null;
  }
  function patchFrom(raw) {
    const out = extractSlots(raw);
    const s = norm(raw);
    const p = {};
    if (out.advancePaid !== null) p.advancePaid = out.advancePaid;
    if (out.estimateAmount !== null) p.estimateAmount = out.estimateAmount;
    if (/\b(model|phone)\b/.test(s) && out.deviceModel) p.deviceModel = out.deviceModel;
    if (/\b(day|delivery|date|ready)\b/.test(s) && out.deliveryDate) p.deliveryDate = out.deliveryDate;
    if (/\b(problem|issue)\b/.test(s) && out.issue) p.issue = out.issue;
    return p;
  }
  function searchJobs(raw,jobs) {
    const query = norm(raw);
    const day = getDate(query);
    const found = jobs.filter(job => {
      if (day && norm(job.deliveryDate) !== norm(day)) return false;
      const hasReady = /\bready\b/.test(query);
      if (hasReady && !day && job.status !== 'Ready') return false;
      const explicitName = jobs.some(candidate => {
        const first = norm(candidate.customerName).split(' ')[0];
        return first.length >= 3 && new RegExp('\\b' + first.replace(/[^a-z]/g,'') + '\\b','i').test(query);
      });
      if (explicitName) {
        const first = norm(job.customerName).split(' ')[0];
        if (!new RegExp('\\b' + first.replace(/[^a-z]/g,'') + '\\b','i').test(query)) return false;
      }
      return true;
    });
    return found;
  }
  return { normalizeText: norm, extractSlots, getDate, parseFollowup, patchFrom, classify, statusFrom, targetJob, missingSlot, prompt, balance, toMoney, jobSummary, searchJobs, required };
});
