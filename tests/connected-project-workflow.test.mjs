import test from 'node:test';
import assert from 'node:assert/strict';
import {configurationRoute,configurationBody} from '../src/features/connected/configuration/contract.ts';
import {issueRoute} from '../src/features/connected/issues/contract.ts';

test('workflow project giữ project/rule ID trên path và không nhận scope giả qua body/query',()=>{
 for(const [path,method,kind]of [['projects/12/workflows/rules','GET','read'],['projects/12/workflows/rules','POST','rule'],['projects/12/workflows/rules/37','DELETE','delete']]){
  const result=configurationRoute(path,method,new URLSearchParams());assert.equal(result.projectId,12);assert.equal(result.kind,kind);
  assert.throws(()=>configurationRoute(path,method,new URLSearchParams('projectId=99')));
 }
 for(const extra of [{projectId:99},{actorId:7},{role:'PROJECT_MANAGER'}])assert.throws(()=>configurationBody('rule',{fromStatusId:1,toStatusId:2,...extra}));
 assert.equal(configurationRoute('projects/12/workflows/rules/37','PUT',new URLSearchParams()),null);
 assert.throws(()=>configurationRoute('projects/2147483648/workflows/rules','GET',new URLSearchParams()));
});
test('allowed transitions bắt buộc scope; legacy thiếu project không được forward thành workflow mẫu',()=>{
 assert.equal(issueRoute('projects/12/workflows/allowed-transitions','GET',new URLSearchParams('currentStatusId=3')).kind,'read');
 assert.throws(()=>issueRoute('projects/12/workflows/allowed-transitions','GET',new URLSearchParams()));
 assert.throws(()=>issueRoute('projects/12/workflows/allowed-transitions','GET',new URLSearchParams('currentStatusId=3&projectId=99')));
 assert.throws(()=>issueRoute('workflows/allowed-transitions','GET',new URLSearchParams('currentStatusId=3')));
 assert.equal(issueRoute('workflows/allowed-transitions','GET',new URLSearchParams('currentStatusId=3&projectId=12')).kind,'read');
});
