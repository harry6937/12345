// Local rehearsal against a private, ignored snapshot of the real sheet.
const fs=require('node:fs'),assert=require('node:assert/strict'),{harness}=require('./backend-harness.cjs');
const source=JSON.parse(fs.readFileSync('artifacts/sheet-before-v2.json','utf8')).values;
const rows=source.map(r=>r.slice());for(const r of rows){for(const i of [0,5])if(typeof r[i]==='number')r[i]=new Date((r[i]-25569)*86400000-8*3600000);}
const h=harness({rows});const original=rows.map(r=>r.slice(0,6));const result=h.get();assert.equal(result.ok,true,JSON.stringify(result));assert.deepEqual(h.book.sheets.LeaveData.rows.map(r=>r.slice(0,6)),original);
assert.equal(new Set(result.records.map(r=>r.id)).size,result.records.length);
console.log(JSON.stringify({rehearsal:'passed',validRecords:result.records.length,originalColumnsUnchanged:true,backupCreated:!!h.book.sheets.LeaveData_backup_before_v2,firstDate:result.records.map(r=>r.date).sort()[0],lastDate:result.records.map(r=>r.date).sort().at(-1)}));
