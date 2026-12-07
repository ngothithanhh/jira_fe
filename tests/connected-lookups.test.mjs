import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupRoute} from '../src/features/connected/lookups/contract.ts';
import {backendRoute} from '../src/features/connected/server.ts';

test('lookup GET whitelist and strict query bounds',()=>{
  assert.equal(lookupRoute('lookups/projects','GET',new URLSearchParams()),'');
  assert.equal(lookupRoute('projects/7/lookups/members','GET',new URLSearchParams('keyword=An&page=2&size=20&selectedId=91')),'?keyword=An&page=2&size=20&selectedId=91');
  assert.equal(lookupRoute('projects/7/lookups/sprints','POST',new URLSearchParams()),null);
  assert.equal(lookupRoute('projects/7/lookups/passwords','GET',new URLSearchParams()),null);
  for(const query of ['actorId=1','keyword=a&keyword=b','size=51','size=0','page=-1','page=100001','selectedId=2147483648','state=DELETED','keyword='+ 'x'.repeat(201)])
    assert.throws(()=>lookupRoute('projects/7/lookups/sprints','GET',new URLSearchParams(query)));
  assert.throws(()=>lookupRoute('projects/2147483648/lookups/members','GET',new URLSearchParams()));
});

test('BFF requires session, forwards only allowed lookup query and keeps response private',async()=>{
  const original=globalThis.fetch;let calls=0;
  globalThis.fetch=async(url,init)=>{calls++;assert.ok(url.endsWith('/projects/7/lookups/members?keyword=An&size=20&selectedId=91'));assert.equal(init.headers.Authorization,'Bearer protected-token');assert.equal(init.redirect,'error');return Response.json({items:[],page:0,size:20,totalItems:0,totalPages:0,selected:null});};
  try{
    const route='projects/7/lookups/members',path=route.split('/');
    assert.equal((await backendRoute(new Request('http://localhost/api/backend/'+route),path)).status,401);assert.equal(calls,0);
    const response=await backendRoute(new Request('http://localhost/api/backend/'+route+'?keyword=An&size=20&selectedId=91',{headers:{cookie:'jira_access=protected-token'}}),path);
    assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(calls,1);
    assert.equal((await backendRoute(new Request('http://localhost/api/backend/'+route+'?actorId=1',{headers:{cookie:'jira_access=protected-token'}}),path)).status,400);assert.equal(calls,1);
  }finally{globalThis.fetch=original;}
});
