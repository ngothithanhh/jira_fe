import test from 'node:test';import assert from 'node:assert/strict';
import {boardBody,boardRoute} from '../src/features/connected/board/contract.ts';
import {buildBoardView,placeBoardCard,toGlobalBoardPosition,allowedBoardTargets,emptyFilter} from '../src/features/connected/board/model.ts';
import {backendRoute} from '../src/features/connected/server.ts';
const col={columnId:10,columnName:'Todo',position:1,wipLimit:4,mappedStatusIds:[1,2]};
const card=(id,position,columnId=10)=>({issue:{issueId:id,projectId:1,issueKey:'P-'+id,summary:'Task '+id,statusId:1,assigneeId:null,issueTypeId:3},columnId,position,version:0});
const data={board:{boardId:7,projectId:1,columns:[col]},sprint:{sprintId:8,state:'ACTIVE'},sprintIssueIds:[2,4,9],cards:[card(1,0),card(2,1),card(3,2),card(4,3),card(5,4),card(9,0,null)]};

test('view uses sprint membership and full-project WIP; unmapped survives filters',()=>{
  const v=buildBoardView(data,emptyFilter);assert.deepEqual(v.columns[0].cards.map(c=>c.issue.issueId),[2,4]);assert.equal(v.columns[0].load,5);assert.equal(v.columns[0].full,true);assert.equal(v.unmapped[0].issue.issueId,9);
  const filtered=buildBoardView(data,{...emptyFilter,keyword:'P-4',assignee:'none',typeId:'3'});assert.equal(filtered.filtered,true);assert.equal(filtered.columns[0].shown.length,1);assert.equal(filtered.columns[0].load,5);
});
test('cards resolve the nearest Epic through parents even when the Epic is outside the sprint', () => {
  const epic = { ...card(1, 0).issue, issueTypeName: 'Epic', summary: 'Checkout' };
  const parent = { ...card(2, 1).issue, parentIssueId: 1 };
  const nested = { ...card(4, 3).issue, parentIssueId: 2 };
  const cycle = { ...card(9, 0, null).issue, parentIssueId: 9 };
  const view = buildBoardView({
    ...data,
    sprintIssueIds: [2, 4, 5, 9],
    cards: [{ ...card(1, 0), issue: epic }, { ...card(2, 1), issue: parent },
      { ...card(4, 3), issue: nested }, card(5, 4), { ...card(9, 0, null), issue: cycle }],
  }, { ...emptyFilter, keyword: 'P-4' });
  assert.equal(view.epics.get(2), epic);
  assert.equal(view.epics.get(4), epic);
  assert.equal(view.epics.has(5), false);
  assert.equal(view.epics.has(9), false);
  assert.deepEqual(view.columns[0].shown.map(({ issue }) => issue.issueId), [4]);
});
test('translate sprint index around hidden project cards after excluding dragged card',()=>{
  assert.equal(toGlobalBoardPosition(data,9,10,0),1);assert.equal(toGlobalBoardPosition(data,9,10,1),3);assert.equal(toGlobalBoardPosition(data,9,10,2),4);
  assert.equal(toGlobalBoardPosition(data,2,10,1),3);assert.equal(toGlobalBoardPosition(data,4,10,0),1);
  assert.equal(toGlobalBoardPosition({...data,sprintIssueIds:[9]},9,10,0),5);
  assert.throws(()=>toGlobalBoardPosition(data,9,10,3));assert.throws(()=>toGlobalBoardPosition(data,9,10,-1));
});
test('Epic stays available for labels and server positions but is hidden in columns and unmapped cards', () => {
  const epic = { ...card(1, 0).issue, issueTypeName: 'Epic' };
  const child = { ...card(2, 1).issue, parentIssueId: 1 };
  const unmappedEpic = { ...card(9, 0, null).issue, issueTypeName: 'EPIC' };
  const sprint = {
    ...data,
    cards: [{ ...card(1, 0), issue: epic }, { ...card(2, 1), issue: child }, card(4, 0, 20),
      { ...card(9, 0, null), issue: unmappedEpic }],
    sprintIssueIds: [1, 2, 4, 9],
  };
  const view = buildBoardView(sprint, emptyFilter);
  assert.deepEqual(view.columns[0].shown.map(({ issue }) => issue.issueId), [2]);
  assert.equal(view.columns[0].load, 2);
  assert.deepEqual(view.unmapped, []);
  assert.equal(view.epics.get(2), epic);
  assert.equal(toGlobalBoardPosition(sprint, 4, 10, 0), 1);
  assert.equal(toGlobalBoardPosition(sprint, 4, 10, 1), 2);
  assert.throws(() => toGlobalBoardPosition(sprint, 4, 10, 2), /Vị trí/);
});
test('optimistic placement keeps sprint drop order and leaves the server snapshot unchanged', () => {
  const target = { ...col, columnId: 20, position: 2 };
  const original = {
    ...data, board: { ...data.board, columns: [col, target] },
    cards: [card(2, 0), card(1, 0, 20), card(4, 1, 20), card(5, 2, 20), card(9, 3, 20)],
  };
  const move = { ...original.cards[0], columnId: 20, position: toGlobalBoardPosition(original, 2, 20, 1) };
  const moved = buildBoardView(placeBoardCard(original, move), emptyFilter);
  assert.deepEqual(moved.columns[0].shown, []);
  assert.deepEqual(moved.columns[1].shown.map((c) => c.issue.issueId), [4, 2, 9]);
  assert.deepEqual(moved.columns[1].all.map((c) => c.issue.issueId), [1, 4, 5, 2, 9]);
  assert.equal(moved.columns[1].load, 5);
  assert.equal(buildBoardView(original, emptyFilter).columns[0].shown[0].issue.issueId, 2);
});
test('target statuses intersect workflow and mapping; same-status reorder needs no transition',()=>{
  assert.deepEqual(allowedBoardTargets(card(2,1),col,[{statusId:2},{statusId:99}]),[1,2]);
  assert.deepEqual(allowedBoardTargets(card(2,1),{...col,mappedStatusIds:[3]},[{statusId:2}]),[]);
});
for(const [path,method,qs] of [
  ['boards/project/1','GET',''],['boards/7','GET',''],['boards/7/issues','GET',''],['sprints/8','GET',''],
  ['boards','POST',''],['boards/7','PATCH',''],['boards/7','DELETE',''],['boards/columns','POST',''],
  ['boards/columns/10','PATCH',''],['boards/columns/10','DELETE',''],['boards/columns/map-status','POST',''],
  ['boards/columns/map-status','DELETE','columnId=10&statusId=2'],['boards/7/issues/2/move','PUT',''],
])test('board whitelist '+method+' '+path,()=>assert.ok(boardRoute(path,method,new URLSearchParams(qs))));
test('invalid query/id/method are rejected before upstream',()=>{
  assert.equal(boardRoute('boards/7/unknown','POST',new URLSearchParams()),null);
  for(const [path,q] of [['boards/2147483648',''],['boards/7','actorId=1'],['boards/columns/map-status','columnId=10&statusId=2&statusId=3']])assert.throws(()=>boardRoute(path,path.includes('map-status')?'DELETE':'GET',new URLSearchParams(q)));
});
test('board payload strips actor/project changes and requires sprint scope for connected moves',()=>{
  assert.deepEqual(JSON.parse(boardBody('create',{projectId:1,boardName:' Board ',boardType:'KANBAN',actorId:99})),{projectId:1,boardName:'Board',boardType:'SCRUM'});
  const move={columnId:10,statusId:2,position:0,expectedVersion:0,sprintId:8};
  assert.deepEqual(JSON.parse(boardBody('move',{...move,actorId:99})),move);
  assert.throws(()=>boardBody('move',{...move,sprintId:undefined}));assert.throws(()=>boardBody('move',{...move,expectedVersion:-1}));
  assert.throws(()=>boardBody('edit-column',{columnName:'A',wipLimit:-1}));assert.throws(()=>boardBody('column',{boardId:7,columnName:' ',position:1}));
});
test('BFF sends Bearer/whitelisted move only after Origin; conflict retains cookies',async()=>{
  const original=globalThis.fetch;let calls=0;const origin='http://127.0.0.1:3130';
  globalThis.fetch=async(url,init)=>{calls++;assert.match(url,/boards\/7\/issues\/2\/move$/);assert.equal(init.headers.Authorization,'Bearer test');assert.deepEqual(JSON.parse(init.body),{columnId:10,statusId:2,position:0,sprintId:8,expectedVersion:0});return Response.json({sql:'private'},{status:409});};
  try{
    const init={method:'PUT',headers:{origin,cookie:'jira_access=test'},body:JSON.stringify({columnId:10,statusId:2,position:0,sprintId:8,expectedVersion:0,actorId:9})};
    const denied=await backendRoute(new Request(origin+'/api/backend/boards/7/issues/2/move',{...init,headers:{...init.headers,origin:'https://other.test'}}),['boards','7','issues','2','move']);assert.equal(denied.status,403);assert.equal(calls,0);
    const r=await backendRoute(new Request(origin+'/api/backend/boards/7/issues/2/move',init),['boards','7','issues','2','move']);assert.equal(r.status,409);assert.match((await r.json()).message,/WIP/);assert.equal(r.headers.has('set-cookie'),false);assert.equal(calls,1);
  }finally{globalThis.fetch=original;}
});

test('column order accepts only the full-snapshot wire shape and unique contiguous positions', () => {
  const order = [{ columnId: 12, position: 1 }, { columnId: 9, position: 0 }];
  assert.equal(boardRoute('boards/7/columns/order', 'PUT', new URLSearchParams()).kind, 'column-order');
  assert.equal(boardRoute('boards/7/columns/order', 'PATCH', new URLSearchParams()), null);
  assert.throws(() => boardRoute('boards/7/columns/order', 'PUT', new URLSearchParams('projectId=3')));
  assert.deepEqual(JSON.parse(boardBody('column-order', order)), order);
  for (const invalid of [[], {}, [null], [{ columnId: '9', position: 0 }], [{ columnId: 9, position: -1 }],
    [{ columnId: 9, position: 0, wipLimit: 10 }], [order[0], { ...order[1], position: 1 }],
    [order[0], { ...order[1], columnId: 12 }], [order[0], { ...order[1], position: 2 }]]) {
    assert.throws(() => boardBody('column-order', invalid));
  }
});

test('BFF only forwards a valid column-order token and preserves empty 200 and 409', async (t) => {
  const origin = 'http://127.0.0.1:3138';
  const path = ['boards', '7', 'columns', 'order'];
  const token = 'a'.repeat(64);
  let status = 200;
  const upstream = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.ok(url.endsWith('/boards/7/columns/order'));
    assert.equal(init.headers.Authorization, 'Bearer test');
    assert.equal(init.headers['X-Expected-Column-Order'], token);
    assert.deepEqual(JSON.parse(init.body), [{ columnId: 12, position: 0 }]);
    return new Response(null, { status });
  });
  const call = (headers) => backendRoute(new Request(origin + '/api/backend/' + path.join('/'), {
    method: 'PUT', headers: { Origin: origin, Cookie: 'jira_access=test', ...headers },
    body: '[{"columnId":12,"position":0}]',
  }), path);
  assert.equal((await call({})).status, 400);
  assert.equal((await call({ 'X-Expected-Column-Order': token, Origin: 'https://elsewhere.invalid' })).status, 403);
  assert.equal((await call({ 'X-Expected-Column-Order': token + ', ' + token })).status, 400);
  const success = await call({ 'X-Expected-Column-Order': token });
  assert.equal(success.status, 200);
  assert.equal(await success.text(), '');
  status = 409;
  assert.equal((await call({ 'X-Expected-Column-Order': token })).status, 409);
  assert.equal(upstream.mock.callCount(), 2);
});
