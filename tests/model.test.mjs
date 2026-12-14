import test from 'node:test';
import assert from 'node:assert/strict';
import {hostname,indexRows,isCalendarDate,linkedNumber,search} from '../web/model.mjs';
const data={fields:['legal','operating','website','number','status'],rows:[
  ['Café Finance','Cash cafés','https://www.cafe.example/ca/, https://alias.example','M12345678','Registered'],
  ['Café Finance','Previous label','','M12345678','Revoked'],
  ['Red Other','Cafe','cafe.example.evil.test','C100000005','Registered']
]};
const all=indexRows(data);
test('names rank exact first, include legal and operating names, retain duplicate numbers',()=>{
 assert.equal(search(all,'cafe','name')[0].operating,'Cafe');
 assert.equal(search(all,'M12345678').length,2);
 assert.equal(search(all,'M12345678','auto','Revoked').length,1);
 assert.equal(search(all,'Cash cafés').length,1);
});
test('website matches a complete source hostname, including aliases',()=>{
 assert.equal(search(all,'www.cafe.example/ca')[0].legal,'Café Finance');
 assert.equal(search(all,'cafe.example','website').length,1);
 assert.equal(search(all,'alias.example').length,1);
 assert.equal(search(all,'scam.cafe.example').length,0);
 assert.equal(hostname('https://cafe.example@evil.test'),'');
 assert.equal(hostname('javascript:alert(1)'),'');
});
test('links accept an exact registration and invalid calendar dates remain distinguishable',()=>{
 assert.equal(linkedNumber('#msb=m12345678'),'M12345678');
 assert.equal(linkedNumber('#msb=not-an-id'),'');
 assert.equal(isCalendarDate('2028-02-29'),true);
 assert.equal(isCalendarDate('2029-04-31'),false);
});
test('for identical names the registered entry comes first and older numbers remain searchable',()=>{
 const rows=[{...all[0],number:'M10000000',status:'Ceased'}, {...all[0],number:'N300000000'}];
 assert.deepEqual(search(rows,'Café Finance').map(r=>r.number),['N300000000','M10000000']);
 assert.equal(search(rows,'M10000000')[0].status,'Ceased');
});
test('both registers share name searches but keep distinct statuses, identifiers and source links',async()=>{
 const {linkedAccount,bankURL}=await import('../web/model.mjs');
 const id='251b221d-5b98-ef11-8a68-000d3a84a24c';
 const rows=indexRows({...data,bank:[{number:id,legal:'Café Finance',alternate:'Autre nom',operating:'Example',status:'In Review'}]});
 assert.equal(search(rows,'Cafe Finance').length,3);
 assert.equal(search(rows,'autre nom','name','In Review','bank').length,1);
 assert.equal(search(rows,'Example','website','','bank').length,0);
 assert.equal(search(rows,'','auto','Registered','bank').length,0);
 assert.equal(linkedAccount('#psp='+id),id);
 assert.equal(linkedAccount('#psp=bad'),'');
 assert.match(bankURL(rows.at(-1)),/list-of-applicants\/psp-applicant-details\/\?account_id=/);
 assert.match(bankURL({...rows.at(-1),status:'Revoked'}),/refused-or-revoked-registrations/);
});

import {matchReason,statusEvidence,linkedComparison,comparisonLink} from '../web/model.mjs';
test('candidate explanation uses the matching public field, not the typed value',()=>{
 assert.equal(matchReason(all[0],'CAFE finance'),'Legal name · exact · Café Finance');
 assert.equal(matchReason(all[0],'cash'),'Operating name · starts with search · Cash cafés');
 assert.equal(matchReason(all[0],'m12345678'),'Exact MSB number');
 assert.equal(matchReason(all[0],'https://www.cafe.example/private?contact=person'),'Submitted hostname · cafe.example');
 const bank={authority:'bank',legal:'Example',alternate:'cafe.example',number:'123',status:'Refused'};
 assert.equal(matchReason(bank,'cafe.example'),'Other legal name · exact · cafe.example');
 const info=statusEvidence(bank,{bank:{checked_at:'2025-12-19T11:22:33+00:00'}});
 assert.equal(info.checked,'2025-12-19');
 assert.match(info.event,/No event date/);
 assert.match(info.identifier,/Bank of Canada record ID/);
});
test('dated comparison keeps two distinct public IDs and rejects malformed data',()=>{
 const pair=[{id:'M12345678',checked:'2025-06-01'}, {id:'251b221d-5b98-ef11-8a68-000d3a84a24c',checked:'2026-01-23'}];
 const link=comparisonLink(pair);
 assert.deepEqual(linkedComparison(link),pair);
 assert.equal(linkedComparison(link.replace('06-01','02-30')),null);
 assert.equal(linkedComparison(link.replace('M12345678','M12345678%26bad')),null);
 assert.equal(comparisonLink([pair[0],pair[0]]),'');
 assert.equal(comparisonLink([pair[0]]),'');
 assert.equal(linkedComparison('#compare=bad'),null);
});
