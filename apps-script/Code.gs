/** M2 Leave API v2. Bound to the existing employee-leave spreadsheet. */
var M2_TZ = 'Asia/Yangon';
var M2_HEADERS = ['BookingID','Status','Note','CancelReason','UpdatedAt','Version','RequestID','LastRequestID'];

function m2Json_(data) { return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
function m2Fail_(code, message) { var e = new Error(message); e.code = code; throw e; }
function m2Today_(now) { return Utilities.formatDate(now || new Date(), M2_TZ, 'yyyy-MM-dd'); }
function m2ValidDate_(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && isFinite(Date.parse(s + 'T12:00:00Z')) && new Date(s + 'T12:00:00Z').toISOString().slice(0,10) === s; }
function m2Date_(value, tz) {
  if (Object.prototype.toString.call(value) === '[object Date]') return isFinite(value.getTime()) ? Utilities.formatDate(value, tz, 'yyyy-MM-dd') : '';
  var s = String(value || '').trim();
  return m2ValidDate_(s) ? s : '';
}
function m2Iso_(value) { if (!value) return ''; var d = new Date(value); return isFinite(d.getTime()) ? d.toISOString() : ''; }
function m2Text_(value, max) { var s = String(value == null ? '' : value).trim(); if (s.length > max) m2Fail_('INVALID', 'Text is too long.'); return s; }
// Plain text writes cannot become spreadsheet formulas.
function m2Cell_(value) { var s=String(value == null ? '' : value); return /^[=+@\-\t\r\n]/.test(s) ? "'" + s : s; }
function m2HeaderRow_(rows) {
  for(var i=0;i<Math.min(rows.length,5);i++) if(String(rows[i][0]).toLowerCase()==='date' && String(rows[i][1]).toLowerCase()==='empid') return i+1;
  m2Fail_('SCHEMA', 'The LeaveData headers could not be located.');
}
function m2Employees_(book) {
  var sheet = book.getSheetByName('Employees'); if(!sheet) m2Fail_('SCHEMA','Employees sheet is missing.');
  return sheet.getDataRange().getValues().slice(1).filter(function(r){return String(r[2]).trim()==='ON';}).map(function(r){return {empId:String(r[0]),name:String(r[1])};});
}
function m2Context_() {
  var book = SpreadsheetApp.getActive(), sheet = book.getSheetByName('LeaveData');
  if(!sheet) m2Fail_('SCHEMA','LeaveData sheet is missing.');
  var rows=sheet.getDataRange().getValues(), header=m2HeaderRow_(rows), tz=book.getSpreadsheetTimeZone();
  return {book:book,sheet:sheet,rows:rows,header:header,tz:tz};
}
// Called under the script lock. Adds columns only; retains dates, order, fines and original rows.
function m2Migrate_(ctx) {
  var existing=ctx.rows[ctx.header-1].slice(6,14);
  var hasSchema=M2_HEADERS.every(function(h,i){return existing[i]===h;});
  if(!hasSchema){
    var occupied=ctx.rows.some(function(r){return r.slice(6,14).some(function(v){return v!=='' && v!=null;});});
    if(occupied) m2Fail_('SCHEMA','Columns G:N already contain other data. Migration stopped.');
    var backupName='LeaveData_backup_before_v2';
    if(!ctx.book.getSheetByName(backupName))ctx.sheet.copyTo(ctx.book).setName(backupName);
    ctx.sheet.getRange(ctx.header,7,1,8).setValues([M2_HEADERS]);
  }
  var count=ctx.rows.length-ctx.header;
  if(count>0){
    var dirty=false;
    var extra=ctx.rows.slice(ctx.header).map(function(r){
      var a=[];for(var j=6;j<14;j++)a.push(r[j] == null ? '' : r[j]);
      if(m2Date_(r[0],ctx.tz)&&String(r[1]||'').trim()){
        if(!a[0]){a[0]=Utilities.getUuid();dirty=true;}
        if(!a[1]){a[1]='booked';dirty=true;}
        if(!a[5]){a[5]=1;dirty=true;}
      }
      return a;
    });
    if(dirty)ctx.sheet.getRange(ctx.header+1,7,count,8).setValues(extra);
  }
  SpreadsheetApp.flush();
  ctx.rows=ctx.sheet.getDataRange().getValues();
  return ctx;
}
function m2Records_(ctx) {
  return ctx.rows.slice(ctx.header).map(function(r,i){
    return {id:String(r[6]||''),date:m2Date_(r[0],ctx.tz),empId:String(r[1]||''),name:String(r[2]||''),reason:String(r[3]||'-'),fine:Number(r[4])||0,createdAt:m2Iso_(r[5]),status:String(r[7]||'booked'),note:String(r[8]||''),cancelReason:String(r[9]||''),updatedAt:m2Iso_(r[10]),version:Number(r[11])||1,requestId:String(r[12]||''),lastRequestId:String(r[13]||''),row:ctx.header+i+1};
  }).filter(function(r){return r.date && r.empId;});
}
function m2Public_(r) {var out={};['id','date','empId','name','reason','fine','createdAt','status','note','cancelReason','updatedAt','version'].forEach(function(k){out[k]=r[k];});return out;}
function m2Snapshot_(ctx) { return {ok:true,apiVersion:2,serverTime:new Date().toISOString(),timeZone:M2_TZ,employees:m2Employees_(ctx.book),records:m2Records_(ctx).map(m2Public_)}; }
function doGet(e) {
  var lock;
  try{
    var type=e && e.parameter && e.parameter.type || 'leaves';
    if(type==='employees')return m2Json_(m2Employees_(SpreadsheetApp.getActive()));
    if(type==='snapshot'){
      lock=LockService.getScriptLock();lock.waitLock(20000);
      return m2Json_(m2Snapshot_(m2Migrate_(m2Context_())));
    }
    // Old cached clients keep reading arrays. Cancelled rows are never exposed as active.
    if(type==='leaves')return m2Json_(m2Records_(m2Context_()).filter(function(r){return r.status!=='cancelled';}).map(function(r){return {date:r.date,empId:r.empId,name:r.name,reason:r.reason,fine:r.fine};}));
    return m2Json_({ok:false,code:'INVALID',message:'Unknown request.'});
  }catch(err){return m2Json_({ok:false,code:err.code||'SERVER',message:err.code?err.message:'Unable to load records. Please try again.'});}
  finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
function m2Dates_(from,to){
  if(!m2ValidDate_(from)||!m2ValidDate_(to)||to<from)m2Fail_('INVALID','Choose a valid date range.');
  var result=[];for(var d=new Date(from+'T12:00:00Z');d.toISOString().slice(0,10)<=to;d.setUTCDate(d.getUTCDate()+1)){
    result.push(d.toISOString().slice(0,10));if(result.length>31)m2Fail_('INVALID','Choose no more than 31 days at a time.');
  }return result;
}
function m2RequestId_(value){var id=String(value||'');if(!/^[a-zA-Z0-9_-]{16,100}$/.test(id))m2Fail_('INVALID','A valid request ID is required. Please refresh.');return id;}
function m2Create_(ctx, data, records, now, requestId) {
  // A lost response can be retried even after midnight without writing the batch twice.
  if(records.some(function(r){return r.requestId===requestId;}))return;
  var dates=m2Dates_(data.date,data.endDate||data.date);
  if(dates[0]<m2Today_(now))m2Fail_('LOCKED','Past dates are locked. Choose today or a future date.');
  if(!Array.isArray(data.empIds)||!data.empIds.length||data.empIds.length>100)m2Fail_('INVALID','Select at least one employee.');
  var ids=data.empIds.map(String);if(new Set(ids).size!==ids.length)m2Fail_('INVALID','An employee was selected more than once.');
  var employees=m2Employees_(ctx.book), chosen=ids.map(function(id){var emp=employees.find(function(e){return e.empId===id;});if(!emp)m2Fail_('INVALID','An employee is no longer active. Please refresh.');return emp;});
  var reason=m2Text_(data.reason||'Personal',100),note=m2Text_(data.note,500),newRows=[];
  dates.forEach(function(date){
    var active=records.filter(function(r){return r.date===date&&r.status!=='cancelled';});
    chosen.forEach(function(emp){if(active.some(function(r){return r.empId===emp.empId;}))m2Fail_('DUPLICATE',emp.name+' already has leave on '+date+'.');});
    var count=new Set(active.map(function(r){return r.empId;})).size;
    chosen.forEach(function(emp){var fine=count>=2?5000:0;count++;
      newRows.push([new Date(date+'T00:00:00Z'),emp.empId,m2Cell_(emp.name),m2Cell_(reason),fine,now,Utilities.getUuid(),'booked',m2Cell_(note),'',now,1,requestId,requestId]);
    });
  });
  var start=ctx.sheet.getLastRow()+1;
  if(start+newRows.length-1>ctx.sheet.getMaxRows())ctx.sheet.insertRowsAfter(ctx.sheet.getMaxRows(),start+newRows.length-1-ctx.sheet.getMaxRows());
  ctx.sheet.getRange(start,1,newRows.length,14).setValues(newRows);
}
function m2Change_(ctx,data,records,now,requestId){
  var record=records.find(function(r){return r.id===String(data.id||'');});
  if(!record)m2Fail_('NOT_FOUND','This record no longer exists. Please refresh.');
  if(record.lastRequestId===requestId)return;
  if(record.date<m2Today_(now))m2Fail_('LOCKED','This leave date has passed. The record is locked.');
  if(Number(data.version)!==record.version)m2Fail_('CONFLICT','This record changed on another device. Refresh and check its latest status.');
  var isCancel=data.action==='cancel', target=isCancel?'cancelled':'booked';
  if(record.status===target)m2Fail_('CONFLICT','This record is already '+target+'. Please refresh.');
  if(!isCancel&&records.some(function(r){return r.id!==record.id&&r.date===record.date&&r.empId===record.empId&&r.status!=='cancelled';}))m2Fail_('DUPLICATE','This employee already has another active booking on this date.');
  // Keep original fine and creation order; cancellation excludes this row from totals.
  var row=ctx.rows[record.row-1];
  ctx.sheet.getRange(record.row,8,1,7).setValues([[target,row[8]||'',isCancel?m2Cell_(m2Text_(data.cancelReason,500)):row[9]||'',now,record.version+1,record.requestId,requestId]]);
}
function doPost(e){
  var lock;
  try{
    var data=JSON.parse(e&&e.postData&&e.postData.contents||'{}');
    // Do not let an old client silently append a cancellation or bypass server-side rules.
    if(data.apiVersion!==2)m2Fail_('UPGRADE','Please reload the leave app before saving.');
    if(['create','cancel','restore'].indexOf(data.action)===-1)m2Fail_('INVALID','Unknown action.');
    var requestId=m2RequestId_(data.requestId);
    lock=LockService.getScriptLock();lock.waitLock(20000);
    var ctx=m2Migrate_(m2Context_()),records=m2Records_(ctx),now=new Date();
    if(data.action==='create')m2Create_(ctx,data,records,now,requestId);else m2Change_(ctx,data,records,now,requestId);
    SpreadsheetApp.flush();ctx.rows=ctx.sheet.getDataRange().getValues();
    return m2Json_(m2Snapshot_(ctx));
  }catch(err){return m2Json_({ok:false,code:err.code||'SERVER',message:err.code?err.message:'Unable to save. Please retry the same request.'});}
  finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
