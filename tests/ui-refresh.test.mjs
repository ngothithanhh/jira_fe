import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarTime,chartDomain,dailyEvents} from '../src/features/connected/reports/chart-model.ts';
import {filtersFromUrl} from '../src/features/connected/issues/model.ts';

test('chart giữ giờ lịch BE, trục đủ sprint và điểm thật không bị kéo đến tương lai',()=>{
 const rows=[{recordedAt:'2026-12-06T09:00:00',remainingPoints:20},{recordedAt:'2026-12-06T17:00:00',remainingPoints:15},{recordedAt:'2026-12-07T10:00:00',remainingPoints:12}];
 const domain=chartDomain({plannedStart:'2026-12-01T09:00:00',plannedEnd:'2026-12-14T17:00:00',finishedAt:null,points:rows});
 assert.equal(domain.start,Date.UTC(2026,11,1,9));assert.equal(domain.end,Date.UTC(2026,11,14,17));
 assert.deepEqual(dailyEvents([...rows].reverse()).map(e=>e.remainingPoints),[15,12]);assert.equal(rows.length,3);
 assert.ok(calendarTime(dailyEvents(rows).at(-1).recordedAt)<domain.end);
});
test('chart thiếu ngày hoặc chỉ một quan sát vẫn có miền hữu hạn, bao trùm việc đóng trễ',()=>{
 assert.deepEqual(chartDomain({points:[],plannedStart:null,plannedEnd:null,finishedAt:null}),{start:0,end:86400000});
 const day='2026-12-01T00:00:00',one=chartDomain({points:[{recordedAt:day}],plannedStart:null,plannedEnd:null,finishedAt:null});assert.equal(one.end-one.start,86400000);
 const late=chartDomain({points:[],plannedStart:day,plannedEnd:'2026-12-03',finishedAt:'2026-12-05T17:00:00'});assert.equal(late.end,calendarTime('2026-12-05T17:00:00'));
});
test('link việc của tôi chỉ nhận ID dương trong miền int, bỏ tham số thừa',()=>{
 assert.equal(filtersFromUrl(new URLSearchParams('assigneeId=18')).assignee,'18');
 for(const raw of ['0','-1','abc','2147483648'])assert.equal(filtersFromUrl(new URLSearchParams({assigneeId:raw})).assignee,'');
 assert.equal(filtersFromUrl(new URLSearchParams('projectId=99&size=100000')).size,20);
});
