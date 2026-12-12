/* Separate PUBLIC signup project. Never put your LMS token or old monitor here. */
const SA_HEADERS_ = ['id','email','status','verifyHash','verifyExpires','createdAt','confirmedAt','lastRequest','requestDay','requestCount','unsubscribeNonce','consentVersion'];
const SA_CONSENT_ = 'shared-monitor-2026-10-v1';
const SA_PAGES_URL_ = 'https://lms.alert.oshadha.men/';
const SA_PAGES_ORIGIN_ = 'https://cit-24-01-0476-maker.github.io';
const SA_ALLOWED_ORIGINS_ = [SA_PAGES_ORIGIN_, 'https://sltc-lms-email-alert-system.vercel.app', 'https://lms.alert.oshadha.men'];

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.mode === 'bridge') return saBridge_(p);
  const t = HtmlService.createTemplateFromFile('Index');
  const boot = { action: /^(confirm|unsubscribe)$/.test(p.action || '') ? p.action : '',
    id: /^[a-f0-9-]{36}$/.test(p.id || '') ? p.id : '',
    token: /^[a-f0-9]{64}$/.test(p.token || '') ? p.token : '',
    challenge: saChallenge_(), siteKey: saProps_().getProperty('TURNSTILE_SITE_KEY') || '',
    contact: saProps_().getProperty('CONTACT_EMAIL') || 'Contact the student organiser',
    enabled: saProps_().getProperty('SIGNUPS_ENABLED') === 'true' };
  t.boot = Utilities.base64Encode(JSON.stringify(boot), Utilities.Charset.UTF_8);
  return t.evaluate().setTitle('SLTC LMS Alerts').addMetaTag('viewport','width=device-width, initial-scale=1');
}

// These are the only mutation functions exposed to google.script.run.
function requestSignup(input) {
  const generic = {ok:true, message:'If eligible, a confirmation email will arrive. Check Inbox and Spam. A link lasts 30 minutes. Please wait 10 minutes before retrying.'};
  try {
    input = input || {};
    if (saProps_().getProperty('SIGNUPS_ENABLED') !== 'true') return {ok:false,message:'Signups are temporarily paused.'};
    if (input.website || input.consent !== true || !saEmail_(input.email)) return generic;
    if (!saCheckChallenge_(input.challenge)) return generic;
    return saLocked_(function() {
      if (!saBudget_('attempts',300)) return generic;
      if (!saCaptcha_(input.captcha)) return generic;
      const sheet = saSheet_(), rows = saRows_(sheet), now = Date.now();
      const email = input.email.trim().toLowerCase();
      const found = rows.findIndex(r => r[1] === email);
      const old = found < 0 ? null : rows[found];
      if (old && (old[2] === 'confirmed' || now-Number(old[7]) < 600000 || (old[8] === saDay_() && Number(old[9]) >= 3))) return generic;
      if (!old && rows.length >= 1000) return generic;
      const active = rows.filter(r=>r[2]==='confirmed').length;
      if (active >= Number(saProps_().getProperty('MAX_SUBSCRIBERS') || 200)) return generic;
      if (MailApp.getRemainingDailyQuota() <= 40 || !saBudget_('verificationMail',20)) return generic;
      const id = old ? old[0] : Utilities.getUuid();
      const token = saHmac_('verify:'+id+':'+Utilities.getUuid());
      const row = [id,email,'pending',saHash_(token),now+1800000,old ? old[5] : now,'',now,saDay_(),
        old && old[8] === saDay_() ? Number(old[9])+1 : 1,Utilities.getUuid(),SA_CONSENT_];
      // Persist before sending: a failure may require waiting for the cooldown.
      sheet.getRange(found < 0 ? sheet.getLastRow()+1 : found+2,1,1,SA_HEADERS_.length).setValues([row]);
      SpreadsheetApp.flush();
      const url = SA_PAGES_URL_+'#action=confirm&id='+id+'&token='+token;
      MailApp.sendEmail({to:email,subject:'Confirm your SLTC LMS Alerts signup',name:'SLTC LMS Alerts',
        body:'You requested shared course calendar alerts. Open this link, then press Confirm subscription:\n'+url+'\nExpires in 30 minutes. If you did not request this, ignore it; you are not subscribed.',
        htmlBody:saConfirmHtml_(url)});
      return generic;
    });
  } catch (_) { return {ok:false,message:'Unable to process this now. Please try again later or contact the organiser.'}; }
}

// Premium dark confirmation email. Inline styles only for email clients.
function saConfirmHtml_(url){
  const u=saEscape_(url),G='#D6B36B',N='#073D58';
  return '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"></head>'+
  '<body style="margin:0;padding:0;background:#05080B;">'+
  '<div style="display:none;max-height:0;overflow:hidden;opacity:0;">One click to start receiving shared SLTC LMS calendar alerts.</div>'+
  '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#05080B" style="background:#05080B;font-family:\'Segoe UI\',Helvetica,Arial,sans-serif;"><tr><td align="center" style="padding:28px 12px;">'+
  '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#0B1117;border:1px solid #1C2832;border-radius:20px;overflow:hidden;">'+
  '<tr><td style="height:4px;line-height:4px;font-size:0;background:'+G+';background-image:linear-gradient(90deg,'+N+',#2A8CBF,'+G+');">&nbsp;</td></tr>'+
  '<tr><td align="center" style="padding:40px 32px 10px;background:'+N+';background-image:radial-gradient(circle at 50% 0%,rgba(214,179,107,.30),transparent 60%),linear-gradient(180deg,'+N+',#0B1117);">'+
  '<div style="width:68px;height:68px;line-height:68px;border-radius:50%;border:2px solid '+G+';color:'+G+';font-size:30px;text-align:center;">&#9993;</div>'+
  '<div style="padding-top:18px;font-size:11px;letter-spacing:2.4px;color:'+G+';font-weight:bold;">SLTC LMS ALERTS</div>'+
  '<div style="padding-top:12px;font-size:30px;line-height:36px;font-weight:bold;color:#FFFFFF;letter-spacing:-.5px;">One last step.</div>'+
  '<div style="padding-top:12px;font-size:15px;line-height:24px;color:#C9D9E3;">Confirm your university email to start receiving<br>shared LMS calendar alerts.</div></td></tr>'+
  '<tr><td align="center" style="padding:28px 32px 8px;"><a href="'+u+'" style="display:inline-block;background:'+G+';color:'+N+';font-size:15px;font-weight:bold;text-decoration:none;padding:16px 34px;border-radius:12px;">Confirm my subscription &rarr;</a>'+
  '<div style="padding-top:14px;font-size:12px;color:#7F93A3;">&#9201; This link expires in <strong style="color:#D7E3EA;">30 minutes</strong> and works once.</div></td></tr>'+
  '<tr><td style="padding:24px 32px 8px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0F171E;border:1px solid #1E2C37;border-radius:14px;">'+
  '<tr><td style="padding:18px 20px 6px;font-size:11px;letter-spacing:1.4px;color:'+G+';font-weight:bold;">WHAT YOU WILL GET</td></tr>'+
  '<tr><td style="padding:6px 20px;font-size:13px;line-height:20px;color:#AFC0CC;"><span style="color:#4FD1A1;">&#10003;</span>&nbsp; New assignments and events from the shared calendar</td></tr>'+
  '<tr><td style="padding:6px 20px;font-size:13px;line-height:20px;color:#AFC0CC;"><span style="color:#4FD1A1;">&#10003;</span>&nbsp; Alerts when a deadline changes</td></tr>'+
  '<tr><td style="padding:6px 20px 18px;font-size:13px;line-height:20px;color:#AFC0CC;"><span style="color:#4FD1A1;">&#10003;</span>&nbsp; One-click unsubscribe in every email</td></tr></table></td></tr>'+
  '<tr><td style="padding:16px 32px 8px;font-size:12px;line-height:19px;color:#7F93A3;">Alerts come from a shared monitor, not your personalised LMS courses. If you did not request this, ignore this email &mdash; no subscription is active.</td></tr>'+
  '<tr><td style="padding:8px 32px 0;font-size:11px;line-height:17px;color:#5E7282;word-break:break-all;">Button not working? Open: <a href="'+u+'" style="color:#8CC6E4;">'+u+'</a></td></tr>'+
  '<tr><td align="center" style="padding:26px 22px 28px;border-top:1px solid #1C2832;margin-top:20px;"><div style="font-size:13px;font-weight:bold;color:'+G+';">SLTC LMS Alerts</div>'+
  '<div style="padding-top:6px;font-size:11px;line-height:17px;color:#6F8494;">Unofficial student community service &middot; not a university announcement.</div></td></tr>'+
  '</table></td></tr></table></body></html>';
}

function confirmSubscription(id, token) {
  try { return saLocked_(function() {
    if (!saLinkInput_(id,token)) return saInvalid_();
    const s=saSheet_(), rows=saRows_(s), i=rows.findIndex(r=>r[0]===id);
    if(i<0) return saInvalid_();
    const r=rows[i];
    if(r[2]!=='pending' || Number(r[4])<Date.now() || !saEqual_(r[3],saHash_(token))) return saInvalid_();
    if(rows.filter(x=>x[2]==='confirmed').length >= Number(saProps_().getProperty('MAX_SUBSCRIBERS') || 200))
      return {ok:false,message:'The shared monitor has reached its subscriber limit. Please contact the organiser.'};
    r[2]='confirmed'; r[3]=''; r[4]=''; r[6]=Date.now();
    s.getRange(i+2,1,1,SA_HEADERS_.length).setValues([r]); SpreadsheetApp.flush();
    return {ok:true,message:'Subscribed! Future shared monitor alerts will arrive here. Every alert includes an unsubscribe link.'};
  }); } catch (_) { return {ok:false,message:'Please try again later.'}; }
}

function unsubscribe(id, token) {
  try { return saLocked_(function() {
    if(!saLinkInput_(id,token)) return saInvalid_();
    const s=saSheet_(), rows=saRows_(s), i=rows.findIndex(r=>r[0]===id);
    if(i<0) return {ok:true,message:'This subscription is already removed or the link is no longer valid.'};
    const r=rows[i];
    if(!saEqual_(saHmac_('unsubscribe:'+r[0]+':'+r[10]),token)) return saInvalid_();
    s.deleteRow(i+2); SpreadsheetApp.flush();
    return {ok:true,message:'Unsubscribed. Your subscriber record has been deleted. A message already being sent may still arrive.'};
  }); } catch (_) { return {ok:false,message:'Please try again later.'}; }
}

// Run from the Apps Script editor only; the trailing underscore blocks web RPC.
function setupSignup_() {
  return saLocked_(function() {
  const p=saProps_();
  if(!p.getProperty('SUBSCRIBERS_SHEET_ID')) {
    const created=SpreadsheetApp.create('SLTC LMS Alert Subscribers');
    p.setProperty('SUBSCRIBERS_SHEET_ID',created.getId());
  }
  if(!p.getProperty('SIGNING_SECRET')) p.setProperty('SIGNING_SECRET',Utilities.getUuid()+Utilities.getUuid()+Utilities.getUuid());
  if(!p.getProperty('SIGNUPS_ENABLED')) p.setProperty('SIGNUPS_ENABLED','false');
  const book=SpreadsheetApp.openById(p.getProperty('SUBSCRIBERS_SHEET_ID'));
  let s=book.getSheetByName('Subscribers');
  if(!s) {s=book.insertSheet('Subscribers'); s.appendRow(SA_HEADERS_); s.setFrozenRows(1);}
  saSheet_();
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='cleanupPending_'))
    ScriptApp.newTrigger('cleanupPending_').timeBased().everyDays(1).create();
  return {ok:true, spreadsheetId:p.getProperty('SUBSCRIBERS_SHEET_ID'),
    signupsEnabled:p.getProperty('SIGNUPS_ENABLED')==='true'};
  });
}

function cleanupPending_() {
  saLocked_(function(){const s=saSheet_(),rows=saRows_(s);
    for(let i=rows.length-1;i>=0;i--) if(rows[i][2]==='pending' && Date.now()-Number(rows[i][7])>86400000) s.deleteRow(i+2);
  });
}
function saProps_(){return PropertiesService.getScriptProperties();}
// Cross-origin transport for the GitHub-hosted UI. Only public student actions
// are exposed, with exact parent-origin and per-page channel checks in Bridge.
function saBridge_(p){
  if(SA_ALLOWED_ORIGINS_.indexOf(p.parentOrigin)<0 || !/^[a-f0-9]{64}$/.test(p.channel||''))
    return HtmlService.createHtmlOutput('Invalid signup connection.');
  const t=HtmlService.createTemplateFromFile('Bridge');
  const boot={parentOrigin:p.parentOrigin,channel:p.channel,challenge:saChallenge_(),
    siteKey:saProps_().getProperty('TURNSTILE_SITE_KEY')||'',
    contact:saProps_().getProperty('CONTACT_EMAIL')||'Reply to a confirmation email to contact the organiser.',
    enabled:saProps_().getProperty('SIGNUPS_ENABLED')==='true'};
  t.boot=Utilities.base64Encode(JSON.stringify(boot),Utilities.Charset.UTF_8);
  return t.evaluate().setTitle('SLTC secure email connection')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function saSheet_(){
  const s=SpreadsheetApp.openById(saProps_().getProperty('SUBSCRIBERS_SHEET_ID')).getSheetByName('Subscribers');
  if(!s || JSON.stringify(s.getRange(1,1,1,SA_HEADERS_.length).getValues()[0])!==JSON.stringify(SA_HEADERS_)) throw new Error('Schema mismatch');
  return s;
}
function saRows_(s){return s.getLastRow()<2 ? [] : s.getRange(2,1,s.getLastRow()-1,SA_HEADERS_.length).getValues();}
function saLocked_(f){const l=LockService.getScriptLock();l.waitLock(15000);try{return f();}finally{l.releaseLock();}}
function saEmail_(email){return typeof email==='string' && email.length<=180 && /^[a-z0-9][a-z0-9._+-]{0,63}@sltc\.ac\.lk$/i.test(email.trim());}
function saUrl_(){const u=saProps_().getProperty('WEB_APP_URL') || ScriptApp.getService().getUrl() || '';if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) throw new Error('Deploy the web app or configure WEB_APP_URL');return u;}
function saDay_(){return Utilities.formatDate(new Date(),'Asia/Colombo','yyyy-MM-dd');}
function saBudget_(kind,limit){
  const p=saProps_(), key='BUDGET_'+kind, raw=p.getProperty(key);
  const b=raw ? JSON.parse(raw) : {}; const n=b.day===saDay_() ? Number(b.count)||0 : 0;
  if(n>=limit) return false; p.setProperty(key,JSON.stringify({day:saDay_(),count:n+1}));return true;
}
function saHash_(s){return saHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8));}
function saHex_(bytes){return bytes.map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');}
function saHmac_(s){const k=saProps_().getProperty('SIGNING_SECRET');if(!k || k.length<64)throw new Error('Missing key');return saHex_(Utilities.computeHmacSha256Signature(s,k));}
function saEqual_(a,b){a=String(a);b=String(b);if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
function saChallenge_(){const payload=Date.now()+':'+Utilities.getUuid();return payload+':'+saHmac_('form:'+payload);}
function saCheckChallenge_(v){if(typeof v!=='string' || v.length>160)return false;const p=v.split(':');if(p.length!==3)return false;const age=Date.now()-Number(p[0]);return age>=1500 && age<3600000 && saEqual_(p[2],saHmac_('form:'+p[0]+':'+p[1]));}
function saCaptcha_(token){
  const p=saProps_(),site=p.getProperty('TURNSTILE_SITE_KEY'),secret=p.getProperty('TURNSTILE_SECRET_KEY');
  // Optional CAPTCHA; hard mail budgets and cooldowns still apply without it.
  if(!site && !secret)return true;
  if(!site || !secret || typeof token!=='string' || !token || token.length>2048)return false;
  const response=UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',
    {method:'post',payload:{secret:secret,response:token},muteHttpExceptions:true});
  const r=JSON.parse(response.getContentText());
  const host=p.getProperty('TURNSTILE_HOSTNAME');
  return r.success===true && r.action==='signup' && !!host && r.hostname===host;
}
function saLinkInput_(id,t){return typeof id==='string' && /^[a-f0-9-]{36}$/.test(id) && typeof t==='string' && /^[a-f0-9]{64}$/.test(t);}
function saInvalid_(){return {ok:false,message:'This link is invalid, expired, or already used. Request a new signup link if needed.'};}
function saEscape_(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
