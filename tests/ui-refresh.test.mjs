import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarTime,chartDomain,dailyEvents} from '../src/features/connected/reports/chart-model.ts';
import {filtersFromUrl} from '../src/features/connected/issues/model.ts';
import {sequentialIssueChanges,beginBulk,finishBulk,isBulkLocked} from '../src/features/connected/issues/bulk-model.ts';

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

const items=[1,2,3].map(id=>({issueId:id,projectId:8,version:4,issueKey:'SHOP-'+id}));
test('bulk dừng lỗi thứ hai, không gửi dòng thứ ba và không thử lại ghi đã xác nhận',async()=>{
 const writes=[],progress=[];
 await assert.rejects(()=>sequentialIssueChanges(items,8,()=>true,async id=>items[id-1],async i=>{writes.push(i.issueId);if(i.issueId===2)throw Error('403');},n=>progress.push(n)),/403/);
 assert.deepEqual(writes,[1,2]);assert.deepEqual(progress,[1]);
});
test('bulk snapshot đổi version, lệch project/ID hoặc mất quyền trước ghi đều dừng',async()=>{
 for(const change of [{version:5},{projectId:9},{issueId:100}]){
  const writes=[];await assert.rejects(()=>sequentialIssueChanges(items,8,()=>true,async id=>({...items[id-1],...change}),async i=>writes.push(i),()=>{}),/đã thay đổi/);assert.equal(writes.length,0);
 }
 let allowed=true,writes=0;await assert.rejects(()=>sequentialIssueChanges(items,8,()=>allowed,async id=>{allowed=false;return items[id-1];},async()=>writes++,()=>{}),/quyền/);assert.equal(writes,0);
});
test('bulk từ chối selection trùng hoặc không có version trước khi gọi API',async()=>{
 let reads=0;for(const selected of [[items[0],items[0]],[{...items[0],version:null}]])await assert.rejects(()=>sequentialIssueChanges(selected,8,()=>true,async()=>{reads++;return items[0];},async()=>{},()=>{}));assert.equal(reads,0);
});
test('bulk giữ khóa chưa rõ kết quả theo actor/project qua vòng đời modal, không khóa project khác',()=>{
 const scope='test-actor:8';assert.equal(beginBulk(scope),true);assert.equal(beginBulk(scope),false);finishBulk(scope,true);finishBulk(scope);assert.equal(isBulkLocked(scope),true);assert.equal(beginBulk(scope),false);assert.equal(beginBulk('other-actor:8'),true);finishBulk('other-actor:8');assert.equal(isBulkLocked('other-actor:8'),false);
});
