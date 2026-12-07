import test from 'node:test';
import assert from 'node:assert/strict';
import {issueRoute,issueBody} from '../src/features/connected/issues/contract.ts';
import {backendRoute} from '../src/features/connected/server.ts';
import {sprintMoveDraft,sprintMoveAvailable,isSprintMoveUncertain,markSprintMoveUncertain} from '../src/features/backlog/sprint-move.ts';
import {planningFixture} from '../src/features/backlog/fixtures.ts';

test('uncertain move latch survives consumers and stays isolated by actor/project',()=>{
  assert.equal(isSprintMoveUncertain('qa-user:project-a'),false);
  markSprintMoveUncertain('qa-user:project-a');
  assert.equal(isSprintMoveUncertain('qa-user:project-a'),true);
  assert.equal(isSprintMoveUncertain('other-user:project-a'),false);
  assert.equal(isSprintMoveUncertain('qa-user:project-b'),false);
});

test('atomic move contract requires explicit nullable source/target and rejects extra fields',()=>{
  const path='projects/10/issues/5/sprint-move';
  assert.equal(issueRoute(path,'POST',new URLSearchParams()).kind,'sprint-move');
  assert.equal(issueRoute(path,'GET',new URLSearchParams()),null);
  assert.throws(()=>issueRoute(path,'POST',new URLSearchParams('actorId=1')));
  assert.equal(issueBody('sprint-move',{sourceSprintId:null,targetSprintId:22}),'{"sourceSprintId":null,"targetSprintId":22}');
  for(const value of [{targetSprintId:2},{sourceSprintId:null},{sourceSprintId:2,targetSprintId:2},{sourceSprintId:0,targetSprintId:2},{sourceSprintId:1,targetSprintId:null,actorId:4}])
    assert.throws(()=>issueBody('sprint-move',value));
});
test('BFF checks Origin/session, forwards a single atomic POST and empty204',async()=>{
  const original=globalThis.fetch;let sent=0;const route='projects/10/issues/5/sprint-move',origin='http://localhost:3136';
  globalThis.fetch=async(url,init)=>{sent++;assert.ok(url.endsWith('/'+route));assert.equal(init.method,'POST');assert.equal(init.headers.Authorization,'Bearer test-token');assert.deepEqual(JSON.parse(init.body),{sourceSprintId:12,targetSprintId:22});return new Response(null,{status:204});};
  const request=(headers,body)=>new Request(origin+'/api/backend/'+route,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  try{
    assert.equal((await backendRoute(request({origin:'https://foreign.invalid'},{sourceSprintId:12,targetSprintId:22}),route.split('/'))).status,403);
    assert.equal((await backendRoute(request({origin},{sourceSprintId:12,targetSprintId:22}),route.split('/'))).status,401);assert.equal(sent,0);
    const response=await backendRoute(request({origin,cookie:'jira_access=test-token'},{sourceSprintId:12,targetSprintId:22}),route.split('/'));
    assert.equal(response.status,204);assert.equal(await response.text(),'');assert.equal(sent,1);
  }finally{globalThis.fetch=original;}
});
test('confirmation preserves displayed identity and becomes unavailable when source/name changes',()=>{
  const data=structuredClone(planningFixture),from=data.sprints[0],target=data.sprints[1],item=from.issues[0];
  const draft=sprintMoveDraft(data,item.id,from.id,target.id);
  assert.equal(draft.issueKey,item.key);assert.equal(draft.fromName,from.name);assert.equal(sprintMoveAvailable(data,draft),true);
  from.issues=from.issues.filter(i=>i.id!==item.id);data.backlog.push(item);
  assert.equal(sprintMoveAvailable(data,draft),false);assert.equal(draft.fromName,from.name);
});
