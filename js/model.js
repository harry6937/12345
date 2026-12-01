(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeaveModel=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const ZONE='Asia/Yangon';
  function today(now=new Date()){const p=new Intl.DateTimeFormat('en-GB',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);return ['year','month','day'].map(k=>p.find(v=>v.type===k).value).join('-');}
  function validDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;}
  function dateLabel(s,options={weekday:'short',month:'short',day:'numeric',year:'numeric'}){return new Intl.DateTimeFormat('en-GB',{...options,timeZone:'UTC'}).format(new Date(s+'T12:00:00Z'));}
  function shiftMonth(month,step){const [y,m]=month.split('-').map(Number);return new Date(Date.UTC(y,m-1+step,1)).toISOString().slice(0,7);}
  function monthCells(month){const [y,m]=month.split('-').map(Number),first=new Date(Date.UTC(y,m-1,1)).getUTCDay(),total=new Date(Date.UTC(y,m,0)).getUTCDate();const cells=Array(first).fill(null);for(let d=1;d<=total;d++)cells.push(`${month}-${String(d).padStart(2,'0')}`);while(cells.length%7)cells.push(null);return cells;}
  function cancelled(r){return r.status==='cancelled';}
  function locked(r,day){return r.date<day;}
  function status(r,day){return cancelled(r)?'Cancelled':locked(r,day)?'Locked':'Booked';}
  function activeCount(records,date){return new Set(records.filter(r=>r.date===date&&!cancelled(r)).map(r=>r.empId||r.name)).size;}
  function dot(records,date){const n=activeCount(records,date);return n>2?'red':n?'green':'';}
  function effectiveFine(r){return cancelled(r)?0:Number(r.fine)||0;}
  function range(from,to){if(!validDate(from)||!validDate(to)||to<from)throw Error('Choose a valid date range.');const days=[];for(let d=new Date(from+'T12:00:00Z');d.toISOString().slice(0,10)<=to;d.setUTCDate(d.getUTCDate()+1)){days.push(d.toISOString().slice(0,10));if(days.length>31)throw Error('Choose no more than 31 days at a time.');}return days;}
  function summary(records,month,day){const list=records.filter(r=>r.date.startsWith(month)),by=new Map();let actual=0,booked=0,cancelledDays=0,fine=0,forecastFine=0;for(const r of list){const key=r.empId||r.name;if(!by.has(key))by.set(key,{name:r.name,actual:0,booked:0,cancelled:0,fine:0,forecastFine:0});const a=by.get(key);if(cancelled(r)){cancelledDays++;a.cancelled++;}else if(locked(r,day)){actual++;a.actual++;fine+=effectiveFine(r);a.fine+=effectiveFine(r);}else{booked++;a.booked++;forecastFine+=effectiveFine(r);a.forecastFine+=effectiveFine(r);}}return {actual,booked,cancelled:cancelledDays,fine,forecastFine,people:[...by.values()].sort((a,b)=>a.name.localeCompare(b.name))};}
  function csvCell(value){let s=String(value??'');if(/^[=+@\-\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
  function csv(records,day){return '\uFEFF'+[['Date','Employee','Employee ID','Reason','Note','Status','Locked','Fine (MMK)','Cancellation reason'],...records.map(r=>[r.date,r.name,r.empId,r.reason,r.note,status(r,day),locked(r,day)?'Yes':'No',effectiveFine(r),r.cancelReason])].map(row=>row.map(csvCell).join(',')).join('\r\n');}
  return {ZONE,today,validDate,dateLabel,shiftMonth,monthCells,cancelled,locked,status,activeCount,dot,effectiveFine,range,summary,csv};
});
