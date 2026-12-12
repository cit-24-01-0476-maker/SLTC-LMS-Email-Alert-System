/**
 * SLTC LMS ALERT SYSTEM v2.1 — integrated from the supplied v2.0 script.
 * Keep this project PRIVATE. Replace the old monitor Code.gs with this file,
 * and add SubscriberBridge.gs. Do not keep two copies of the old functions.
 * Existing checkLms trigger and EVT_ fingerprints are preserved.
 */
const LMS_URL_KEY = 'LMS_ICAL_URL';
const EMAIL_KEY = 'ALERT_EMAIL';
const LMS_HOME = 'https://lms.sltc.ac.lk/my/';
const TIME_ZONE = 'Asia/Colombo';
const SLTC_LOGO_URL = 'https://lms.sltc.ac.lk/pluginfile.php/1/theme_moove/logo/1726633234/SLTC%20LOGO.png';

function hashText(text) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text));
}
function getField(block,name) {
  const match=block.match(new RegExp('^'+name+'(?:;[^:\\r\\n]*)?:(.*)$','m'));
  return match ? match[1].trim() : '';
}
function decodeIcs(text) {
  return String(text || '').replace(/\\n/gi,'\n').replace(/\\,/g,',').replace(/\\;/g,';').replace(/\\\\/g,'\\').trim();
}
function escapeHtml(text) {
  return String(text || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function getStartTimezone(block) {
  const match=block.match(/^DTSTART;[^\r\n:]*TZID=([^;:\r\n]+)/m);
  return match ? match[1] : TIME_ZONE;
}
function formatSriLankaTime(raw,sourceTimezone) {
  if(!raw)return 'Not specified';
  const m=raw.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if(!m)return raw;
  try {
    if(m[4]===undefined)return Utilities.formatDate(new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]),12)),TIME_ZONE,'EEE, dd MMM yyyy')+' (All-day event)';
    const date=m[7]==='Z'
      ? new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]),Number(m[6]||0)))
      : Utilities.parseDate(m[1]+m[2]+m[3]+'T'+m[4]+m[5]+(m[6]||'00'),sourceTimezone||TIME_ZONE,"yyyyMMdd'T'HHmmss");
    return Utilities.formatDate(date,TIME_ZONE,"EEE, dd MMM yyyy 'at' hh:mm a")+' (Sri Lanka Time)';
  } catch(_) {return raw;}
}
function safeEventUrl(url) {
  const value=decodeIcs(url);
  if(!/^https:\/\/lms\.sltc\.ac\.lk(?:\/|$)/i.test(value) || /[\s<>]/.test(value))return LMS_HOME;
  let decoded=value;for(let i=0;i<2;i++){try{decoded=decodeURIComponent(decoded);}catch(_){break;}}
  if(/calendar\/export|(?:authtoken|wstoken|access_token|sesskey|token)\s*[=:]/i.test(decoded))return LMS_HOME;
  return value;
}
function getCampusLogo() {
  try {
    const response=UrlFetchApp.fetch(SLTC_LOGO_URL,{muteHttpExceptions:true,followRedirects:true});
    if(response.getResponseCode()!==200)return null;
    const blob=response.getBlob();
    return /^image\/(png|jpeg|gif)$/i.test(blob.getContentType()) ? blob.setName('SLTC-Campus-Logo.png') : null;
  } catch(_) {return null;}
}

// Premium dark navy/gold alert template (v3). Inline styles only for email clients.
function buildEmailHtml(events, preview, hasLogo) {
  const NAVY='#073D58', GOLD='#D6B36B';
  const logoHtml = hasLogo
    ? `<img src="cid:sltcLogo" width="64" height="64" alt="SLTC Campus Logo" style="display:block;width:64px;height:64px;border-radius:50%;border:2px solid ${GOLD};box-shadow:0 0 0 6px rgba(214,179,107,.12);">`
    : `<div style="width:64px;height:64px;line-height:64px;border-radius:50%;border:2px solid ${GOLD};text-align:center;font-size:16px;font-weight:bold;color:${GOLD};">SLTC</div>`;
  const count = events.length;
  const heading = preview ? 'Your alerts, redesigned.' : (count === 1 ? 'Something new on your LMS.' : count + ' updates on your LMS.');
  const intro = preview
    ? 'This is a design preview. Real alerts arrive in exactly this format when the shared calendar changes.'
    : 'The shared SLTC LMS calendar just changed. Here is what you need to know.';
  const eventCards = events.map(event => {
    const updated = event.status === 'UPDATED';
    const badgeText = updated ? 'DEADLINE / EVENT UPDATED' : preview ? 'SAMPLE EVENT' : 'NEW EVENT';
    const accent = updated ? '#F2B84B' : '#4FD1A1';
    const badgeBg = updated ? 'rgba(242,184,75,.14)' : 'rgba(79,209,161,.14)';
    const details = event.description
      ? `<tr><td style="padding:16px 0 0;font-size:13px;line-height:21px;color:#AFC0CC;">${escapeHtml(event.description)}</td></tr>` : '';
    return `<tr><td style="padding:0 28px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:separate;background:#111A22;border:1px solid #22313D;border-left:4px solid ${accent};border-radius:14px;">
<tr><td style="padding:22px 22px 20px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">
<tr><td><span style="display:inline-block;padding:6px 11px;border-radius:20px;background:${badgeBg};color:${accent};font-size:10px;font-weight:bold;letter-spacing:1.2px;">&#9679;&nbsp; ${badgeText}</span></td></tr>
<tr><td style="padding:14px 0 0;font-size:19px;line-height:26px;font-weight:bold;color:#F3F7FA;">${escapeHtml(event.title)}</td></tr>
<tr><td style="padding:14px 0 0;">
<table role="presentation" cellspacing="0" cellpadding="0" style="background:#0B1218;border:1px solid #1E2C37;border-radius:10px;"><tr>
<td style="padding:11px 14px;font-size:18px;line-height:18px;">&#128197;</td>
<td style="padding:11px 16px 11px 0;"><div style="font-size:10px;letter-spacing:1px;color:#7F93A3;">DUE / SCHEDULED</div><div style="font-size:13px;font-weight:bold;color:${GOLD};padding-top:3px;">${escapeHtml(event.when)}</div></td>
</tr></table></td></tr>
${details}
<tr><td style="padding:18px 0 0;"><a href="${escapeHtml(event.url)}" style="display:inline-block;background:${GOLD};color:${NAVY};font-size:13px;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:9px;">Open in LMS &rarr;</a></td></tr>
</table></td></tr></table></td></tr>`;
  }).join('');
  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"><title>SLTC LMS Alert</title></head>
<body style="margin:0;padding:0;background:#05080B;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(count+' LMS calendar '+(count===1?'update':'updates')+': '+events.map(e=>e.title).join(' · ').slice(0,140))}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#05080B" style="background:#05080B;font-family:'Segoe UI',Helvetica,Arial,sans-serif;">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#0B1117;border:1px solid #1C2832;border-radius:20px;overflow:hidden;">
<tr><td style="height:4px;line-height:4px;font-size:0;background:${GOLD};background-image:linear-gradient(90deg,${NAVY},#2A8CBF,${GOLD});">&nbsp;</td></tr>
<tr><td style="padding:30px 28px 26px;background:${NAVY};background-image:radial-gradient(circle at 85% 0%,rgba(214,179,107,.28),transparent 55%),linear-gradient(160deg,${NAVY},#041E2C);">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td width="76" valign="middle">${logoHtml}</td>
<td valign="middle" style="padding-left:14px;"><div style="font-size:11px;letter-spacing:2.4px;color:${GOLD};font-weight:bold;">SLTC LMS ALERTS</div><div style="font-size:13px;color:#B9CFDC;padding-top:4px;">Sri Lanka Technology Campus</div></td>
<td align="right" valign="middle"><span style="display:inline-block;padding:6px 10px;border:1px solid rgba(214,179,107,.45);border-radius:20px;color:${GOLD};font-size:10px;font-weight:bold;letter-spacing:1px;">${preview ? 'PREVIEW' : 'LIVE'}</span></td>
</tr></table>
<div style="font-size:28px;line-height:34px;font-weight:bold;color:#FFFFFF;padding-top:26px;letter-spacing:-.5px;">${heading}</div>
<div style="font-size:14px;line-height:22px;color:#C9D9E3;padding-top:10px;">${intro}</div>
</td></tr>
<tr><td style="height:24px;line-height:24px;font-size:0;">&nbsp;</td></tr>
${eventCards}
<tr><td style="padding:6px 28px 26px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0F171E;border:1px dashed #263642;border-radius:12px;"><tr>
<td style="padding:15px 18px;font-size:12px;line-height:19px;color:#8EA3B2;"><strong style="color:#D7E3EA;">&#9201; Automatic monitoring</strong><br>The shared calendar is checked about every 15 minutes, day and night.</td>
</tr></table></td></tr>
<tr><td align="center" style="padding:24px 22px 28px;border-top:1px solid #1C2832;">
<div style="font-size:13px;font-weight:bold;color:${GOLD};letter-spacing:.5px;">SLTC LMS Alert Monitor</div>
<div style="padding-top:8px;font-size:11px;line-height:18px;color:#6F8494;">Unofficial student community notification &middot; not a university announcement.<br>Always verify details on the SLTC LMS.</div>
<div style="padding-top:14px;"><a href="${LMS_HOME}" style="color:#8CC6E4;font-size:12px;font-weight:bold;text-decoration:none;">Visit SLTC LMS &rarr;</a></div>
</td></tr>
</table></td></tr></table>
</body>
</html>`;
}

function renderStyledMessage_(events,preview,hasLogo) {
  const subject=preview ? 'SLTC LMS | Premium Email Design Preview' : 'SLTC LMS | '+events.length+' New/Updated Calendar Event(s)';
  const body=(preview ? 'EMAIL DESIGN PREVIEW\n\n' : 'SLTC LMS Calendar Update\n\n')+
    events.map(event=>'['+event.status+'] '+event.title+'\nDate: '+event.when+'\n'+(event.description||'')+'\nOpen: '+event.url).join('\n\n----------------\n\n')+
    '\n\nPersonal LMS calendar notification.\nAlways confirm details on the SLTC LMS.';
  const htmlBody=buildEmailHtml(events,preview,hasLogo);
  sbNoSecret_(body);sbNoSecret_(htmlBody);
  return {subject:subject,body:body,htmlBody:htmlBody};
}
function sendStyledEmail(events,preview) {
  const email=PropertiesService.getScriptProperties().getProperty(EMAIL_KEY);
  if(!email)throw new Error('ALERT_EMAIL is not configured');
  const logo=getCampusLogo();
  const message=renderStyledMessage_(events,preview,Boolean(logo));
  message.to=email;message.name='SLTC LMS Alert Monitor';
  if(logo)message.inlineImages={sltcLogo:logo};
  try {MailApp.sendEmail(message);}catch(_){throw new Error('Owner notification failed; check sender quota and ALERT_EMAIL privately.');}
}

// Commit subscriber revisions independently of the owner's direct notification.
// Split large digests to respect Sheets' per-cell storage limit.
function enqueueStyledSubscriberChanges_(changes,store) {
  let batch=[];
  function commit(){
    if(!batch.length)return;
    const key='digest:'+hashText(JSON.stringify(batch.map(x=>[x.key,x.fingerprint]).sort((a,b)=>a[0].localeCompare(b[0]))));
    sbEnqueueUnlocked_(key,renderStyledMessage_(batch.map(x=>x.event),false,true));
    for(const item of batch)store.setProperty('SUB_'+item.key,item.fingerprint);
    batch=[];
  }
  for(const item of changes){
    const candidate=renderStyledMessage_(batch.concat([item]).map(x=>x.event),false,true);
    if(candidate.htmlBody.length>45000 || candidate.body.length>45000){
      commit();
      const single=renderStyledMessage_([item.event],false,true);
      if(single.htmlBody.length>45000 || single.body.length>45000)throw new Error('One event exceeds delivery size limit');
    }
    batch.push(item);
  }
  commit();
}

function checkLms() {
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))return;
  const store=PropertiesService.getScriptProperties();
  let subscribersEnabled=store.getProperty('SUBSCRIBER_ALERTS_ENABLED')==='true';
  let controlReady=false;
  try {
    if(store.getProperty('SUBSCRIBERS_SHEET_ID')){
      mcSetup_();const schedules=mcEnsureTriggers_();mcCommands_();controlReady=true;
      subscribersEnabled=store.getProperty('SUBSCRIBER_ALERTS_ENABLED')==='true';
      mcSafeHealth_({lastCheck:Date.now(),workerSeen:Date.now(),...schedules,status:'checking',ownerEmail:store.getProperty(EMAIL_KEY)||'',mailRemaining:MailApp.getRemainingDailyQuota()});
    }
    const url=store.getProperty(LMS_URL_KEY), email=store.getProperty(EMAIL_KEY);
    const ownerEnabled=store.getProperty('OWNER_ALERTS_ENABLED')!=='false';
    if(!url || (ownerEnabled && !email))throw new Error('Configure LMS_ICAL_URL and ALERT_EMAIL privately.');
    const fetched=mcFetch_(url);
    if(!fetched.ok){const error=new Error(fetched.message);error.monitorCode=fetched.code;throw error;}
    const ics=fetched.ics;
    if(controlReady)mcSafeHealth_({calendarStatus:'ok',calendarTestedAt:Date.now(),calendarHost:'lms.sltc.ac.lk'});
    const blocks=ics.replace(/\r?\n[ \t]/g,'').match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g)||[];
    const initialized=store.getProperty('LMS_INITIALIZED')==='yes';
    const updates=[],alerts=[],subscriberChanges=[];
    for(const block of blocks){
      const uid=getField(block,'UID'),rawTitle=getField(block,'SUMMARY');if(!uid||!rawTitle)continue;
      const start=getField(block,'DTSTART'),end=getField(block,'DTEND');
      // EXACT legacy hash inputs/keys: upgrading does not replay the calendar.
      const legacyTitle=rawTitle.replace(/\\n/gi,' ').replace(/\\,/g,',');
      const key='EVT_'+hashText(uid),fingerprint=hashText(JSON.stringify([legacyTitle,start,end]));
      const previous=store.getProperty(key);if(previous===fingerprint)continue;
      const event={status:previous?'UPDATED':'NEW',title:decodeIcs(rawTitle).replace(/\s+/g,' '),
        when:formatSriLankaTime(start,getStartTimezone(block)),
        description:decodeIcs(getField(block,'DESCRIPTION')).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,280),
        url:safeEventUrl(getField(block,'URL'))};
      if(initialized){
        alerts.push(event);
        if(subscribersEnabled && store.getProperty('SUB_'+key)!==fingerprint)
          subscriberChanges.push({key:key,fingerprint:fingerprint,event:event});
      }
      updates.push({key:key,fingerprint:fingerprint});
    }
    if(initialized && alerts.length){
      if(subscribersEnabled){
        enqueueStyledSubscriberChanges_(subscriberChanges,store);
      }
      if(ownerEnabled)sendStyledEmail(alerts,false);
    }
    // Store only after durable queue insertion / original owner send succeeds.
    for(const item of updates)store.setProperty(item.key,item.fingerprint);
    store.setProperty('LMS_INITIALIZED','yes');
    store.setProperty('MONITOR_FAILURES','0');
    if(controlReady){mcSafeHealth_({lastSuccess:Date.now(),status:'healthy',lastError:'',lastErrorCode:'',consecutiveFailures:0,eventCount:blocks.length,changedEvents:alerts.length});mcFinishCommands_(true,'Calendar check completed. Eligible alerts were queued.');}
    console.log('LMS check complete. Events: '+blocks.length+' | New/updated: '+alerts.length);
  } catch(error){
    const failures=Number(store.getProperty('MONITOR_FAILURES')||0)+1;store.setProperty('MONITOR_FAILURES',String(failures));
    if(controlReady){const failure=mcFailure_(error);const patch={lastFailure:Date.now(),status:'attention',lastError:failure.message,lastErrorCode:failure.code,consecutiveFailures:failures};if(error.monitorCode)patch.calendarStatus=error.monitorCode;mcSafeHealth_(patch);mcFinishCommands_(false,failure.message);}
    throw error;
  } finally {
    try {
      // Exactly one drain per run, including unchanged/failed calendar fetches.
      // The existing monitor lock is already held; do not acquire it again.
      if(subscribersEnabled){const delivered=sbDrainUnlocked_();if(controlReady)mcSafeHealth_({mailRemaining:MailApp.getRemainingDailyQuota(),lastBatchSent:delivered.sent||0,queueSendFailures:delivered.failed||0});}
    } finally {lock.releaseLock();}
  }
}

function setupAlerts() {
  checkLms();
  const existing=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='checkLms');
  if(!existing.length)ScriptApp.newTrigger('checkLms').timeBased().everyMinutes(15).create();
  // Existing triggers are left unchanged; no repeated activation email.
}
function sendPreviewEmail() {
  const tomorrow=new Date(Date.now()+86400000);
  sendStyledEmail([{status:'NEW',title:'Sample Assignment - Project Report Submission',
    when:Utilities.formatDate(tomorrow,TIME_ZONE,"EEE, dd MMM yyyy 'at' hh:mm a")+' (Sri Lanka Time)',
    description:'This is a design preview only. No real assignment was detected. Your actual alerts will appear in this format.',url:LMS_HOME}],true);
  // Owner only: previews are never enqueued for subscribers.
}
