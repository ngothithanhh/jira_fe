import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {QueryClient} from '@tanstack/react-query';

/** Chạy write hook production; giả transport đang chờ khóa để kiểm guard trước dispatch, không phải test DB đồng thời. */
async function memberHarness(changed){
 const client=new QueryClient(),memberKey=['connected','members',8,3,'list'],projectKey=['connected','project',8,3];
 client.setQueryData(memberKey,[{userId:9,roleId:4}]);client.setQueryData(projectKey,{context:{systemAdmin:false,projectPermissions:['ADD_MEMBER']}});
 let release;const wait=new Promise(resolve=>release=resolve),writes=[],states=[];
 class ConnectedError extends Error{constructor(status,message){super(message);this.status=status;}}
 const dependencies={react:{useRef:value=>({current:value}),useState:value=>{const index=states.length;states.push(value);return [value,next=>states[index]=next];}},'@tanstack/react-query':{useQueryClient:()=>client},'../projects/queries':{projectKeys:{detail:()=>projectKey,list:()=>['connected','projects',8]},useProjectMutationScope:()=>()=>()=>true},'../client':{ConnectedError,connectedMutation:async(path,actor,init,guard)=>{await wait;if(!guard())throw new ConnectedError(409,'Snapshot đã thay đổi');writes.push({path,actor,body:JSON.parse(init.body)});},completeConnectedMutation:async(_actor,_guard,callback)=>{callback();return true;}}};
 const source=ts.transpileModule(fs.readFileSync(new URL('../src/features/connected/members/queries.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};new Function('require','module','exports',source)(name=>{assert.ok(name in dependencies,name);return dependencies[name];},module,module.exports);
 let done=0;const hook=module.exports.useMemberWrite(8,3),pending=hook.submit({kind:'role',userId:9,roleId:6,expectedRoleId:4},()=>done++);
 if(changed)client.setQueryData(memberKey,[{userId:9,roleId:5}]);release();await pending;client.clear();return {writes,states,done};
}
test('role thay đổi trong cache khi chờ khóa thì không gửi PUT từ draft cũ',async()=>{
 const result=await memberHarness(true);assert.equal(result.writes.length,0);assert.equal(result.done,0);assert.match(result.states[1],/Snapshot/);
});
test('role snapshot còn đúng thì PUT chỉ gửi roleId đích, không gửi expectedRoleId nội bộ FE',async()=>{
 const result=await memberHarness(false);assert.deepEqual(result.writes,[{path:'projects/3/members/9/role',actor:8,body:{roleId:6}}]);assert.equal(result.done,1);
});
