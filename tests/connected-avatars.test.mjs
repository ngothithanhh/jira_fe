import test from 'node:test';
import assert from 'node:assert/strict';
import {avatarRoute,avatarFrom,readAvatarBody,AVATAR_PREFIX,MAX_AVATAR_BODY} from '../src/features/connected/avatars/contract.ts';
import {backendRoute} from '../src/features/connected/server.ts';

const origin='http://localhost:3130',image=AVATAR_PREFIX+'YWJj',json=value=>Response.json(value);
const request=(route,method='GET',body,headers={})=>new Request(origin+'/api/backend/'+route,{method,headers:{origin,cookie:'jira_access=qa-access','Content-Type':'application/json',...headers},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})});
test('avatar route only opens own PUT/DELETE and visible user GET with bounded IDs/query',()=>{
 assert.equal(avatarRoute('users/8/avatar','GET',new URLSearchParams('projectId=3')).suffix,'?projectId=3');
 for(const [path,method,query]of [['users/0/avatar','GET',''],['users/2147483648/avatar','GET',''],['users/8/avatar','GET','projectId=1&projectId=2'],['account/avatar','PUT','userId=2'],['account/avatar','DELETE',''],['account/avatar','DELETE','expectedVersion=-1'],['account/avatar','DELETE','expectedVersion=9007199254740992']])assert.throws(()=>avatarRoute(path,method,new URLSearchParams(query)));
 assert.equal(avatarRoute('users/8/avatar','PUT',new URLSearchParams()),null);
});
test('avatar DTO keeps null and version0, strips extra fields and rejects different user/version/URL',()=>{
 assert.deepEqual(avatarFrom({userId:8,avatarBase64:null,version:0,passwordHash:'hidden'},8),{userId:8,avatarBase64:null,version:0});
 for(const value of [{userId:9,avatarBase64:null,version:0},{userId:8,avatarBase64:'https://evil.example/x',version:0},{userId:8,avatarBase64:image,version:-1},{userId:'8',avatarBase64:null,version:0}])assert.throws(()=>avatarFrom(value,8));
});
test('avatar body preserves raw duplicate keys for BE strict parser, but rejects actor injection and bad types',async()=>{
 const raw='{"imageBase64":"'+image+'","expectedVersion":0,"expectedVersion":1}';assert.equal(await readAvatarBody(request('account/avatar','PUT',raw)),raw);
 for(const value of [{imageBase64:image,expectedVersion:0,userId:2},{imageBase64:image,expectedVersion:'0'},{imageBase64:'data:image/svg+xml;base64,PHN2Zz4=',expectedVersion:0}])await assert.rejects(()=>readAvatarBody(request('account/avatar','PUT',value)));
 await assert.rejects(()=>readAvatarBody(request('account/avatar','PUT','{}',{'Content-Type':'text/plain'})),e=>e.status===415);
});
test('avatar body counts actual bytes even when Content-Length lies',async()=>{
 await assert.rejects(()=>readAvatarBody(request('account/avatar','PUT',' '.repeat(MAX_AVATAR_BODY+1),{'Content-Length':'1'})),e=>e.status===413);
});
test('BFF avatar checks cookie/origin before upstream and forwards only actual avatar payload',async()=>{
 const original=globalThis.fetch;let calls=[];globalThis.fetch=async(url,init)=>{calls.push({url,init});return json({userId:8,avatarBase64:image,version:1,passwordHash:'not forwarded'});};
 try{
  assert.equal((await backendRoute(request('account/avatar','PUT',{imageBase64:image,expectedVersion:0},{origin:'https://evil.example'}),['account','avatar'])).status,403);assert.equal(calls.length,0);
  assert.equal((await backendRoute(request('account/avatar','PUT',{imageBase64:image,expectedVersion:0,userId:9}),['account','avatar'])).status,400);assert.equal(calls.length,0);
  const result=await backendRoute(request('account/avatar','PUT',{imageBase64:image,expectedVersion:0}),['account','avatar']);assert.equal(result.status,200);assert.deepEqual(await result.json(),{userId:8,avatarBase64:image,version:1});assert.equal(calls[0].init.headers.Authorization,'Bearer qa-access');assert.deepEqual(JSON.parse(calls[0].init.body),{imageBase64:image,expectedVersion:0});assert.match(result.headers.get('cache-control'),/no-store/);
 }finally{globalThis.fetch=original;}
});
test('BFF clear retains204, conflict does not retry or clear auth cookies, target mismatch returns502',async()=>{
 const original=globalThis.fetch;let calls=0;try{
  globalThis.fetch=async()=>{calls++;return new Response(null,{status:204});};assert.equal((await backendRoute(request('account/avatar?expectedVersion=2','DELETE'),['account','avatar'])).status,204);assert.equal(calls,1);
  globalThis.fetch=async()=>{calls++;return Response.json({message:'stale'},{status:409});};const stale=await backendRoute(request('account/avatar','PUT',{imageBase64:image,expectedVersion:0}),['account','avatar']);assert.equal(stale.status,409);assert.equal(stale.headers.has('set-cookie'),false);assert.equal(calls,2);
  globalThis.fetch=async()=>json({userId:9,avatarBase64:image,version:1});assert.equal((await backendRoute(request('users/8/avatar'),['users','8','avatar'])).status,502);
 }finally{globalThis.fetch=original;}
});

// Mô phỏng editor mới subscribe khi request từ editor cũ vẫn pending.
test('avatar lock notifies remounted editor of late ambiguous failure before pending is released',async()=>{
 const {avatarMutationState:state}=await import('../src/features/connected/avatars/mutation-state.ts');
 const actor=98765,other=98766;state.begin(actor);
 const snapshots=[];const unsubscribe=state.subscribe(()=>snapshots.push({pending:state.pending(actor),uncertain:state.uncertain(actor)}));
 assert.equal(state.pending(actor),true);state.markUncertain(actor);state.finish(actor);
 assert.deepEqual(snapshots,[{pending:true,uncertain:true},{pending:false,uncertain:true}]);
 assert.equal(state.uncertain(actor),true);assert.equal(state.uncertain(other),false);unsubscribe();
});
