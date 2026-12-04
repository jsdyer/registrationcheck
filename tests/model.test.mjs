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
