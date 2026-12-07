const {selectOptionValue}=require('./select-option.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const f=JSON.parse(fs.readFileSync(process.env.CONFIG_CREDENTIALS,'utf8')),base=f.origin;
const output=process.env.CONFIG_OUTPUT||path.join(process.cwd(),'.next-account-build','configuration-evidence');fs.mkdirSync(output,{recursive:true});
const tag='E2ECFG '+Date.now().toString(36),passed=[],errors=[];
const check=name=>{passed.push(name);console.log('PASS '+name);};
const ok=r=>{assert.ok(r.status>=200&&r.status<300,'HTTP '+r.status);return r.data;};
async function api(page,route,method='GET',body){return page.evaluate(async({route,method,body})=>{const r=await fetch('/api/backend/'+route,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const t=await r.text();return {status:r.status,data:t?JSON.parse(t):null};},{route,method,body});}
async function login(page,user){await page.goto(base+'/app/sign-in');await page.getByLabel(/^Email/).fill(user.email);await page.getByLabel(/^Mật khẩu/).fill(user.password);await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForURL('**/app/projects');await page.getByRole('heading',{name:'Dự án',exact:true}).waitFor();}
async function eventually(fn){let last;for(let n=0;n<100;n++){try{return await fn();}catch(e){last=e;}await new Promise(r=>setTimeout(r,100));}throw last;}
async function focus(page){await page.evaluate(async()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});window.dispatchEvent(new Event('visibilitychange'));await new Promise(r=>setTimeout(r,30));Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});window.dispatchEvent(new Event('visibilitychange'));delete document.visibilityState;});}
const row=(page,name)=>page.getByRole('row').filter({has:page.getByRole('cell',{name,exact:true})});
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});let page;
try{
const context=await browser.newContext({viewport:{width:1440,height:1000}});page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));if(process.env.CONFIG_TRACE)page.on('request',r=>{if(r.url().includes('/api/backend/')&&r.method()!=='GET')console.log('SEND',r.method(),r.url().split('/api/backend/')[1]);});if(process.env.CONFIG_TRACE)page.on('response',r=>{if(r.url().includes('/issue-types')||r.url().includes('/auth/me'))console.log('TRACE',r.request().method(),r.status(),r.url().split('/api/backend/')[1]);});
await login(page,f.admin);
// Chuẩn bị lại đúng fixture của suite để có thể chạy lặp sau một lần test dừng giữa chừng.
for(const issue of ok(await api(page,'projects/'+f.projectId+'/issues/search?size=100')).items)if(issue.summary.startsWith('E2ECFG '))ok(await api(page,'issues/'+issue.issueId+'?expectedVersion='+issue.version,'DELETE'));
ok(await api(page,'issue-types/'+f.type.issueTypeId,'PUT',{typeName:f.type.typeName}));
await page.getByRole('link',{name:'Cấu hình hệ thống',exact:true}).click();await page.getByRole('heading',{name:'Loại công việc',exact:true}).waitFor();
await row(page,f.type.typeName).getByRole('button',{name:'Sửa',exact:true}).click();await page.getByLabel(/^Tên/).fill(tag+' Yêu cầu');await page.getByRole('button',{name:'Lưu',exact:true}).click();await row(page,tag+' Yêu cầu').waitFor();
await page.reload();await row(page,tag+' Yêu cầu').waitFor();check('catalog rename persists across reload using real DB');
await page.getByRole('button',{name:'Thêm loại công việc',exact:true}).click();await page.getByLabel(/^Tên/).fill(f.task.typeName);await page.getByRole('button',{name:'Lưu',exact:true}).click();await page.getByRole('dialog').getByRole('alert').waitFor();assert.equal(await page.getByLabel(/^Tên/).inputValue(),f.task.typeName);await page.getByRole('button',{name:'Hủy',exact:true}).click();check('duplicate type409 preserves draft without silent overwrite');
await page.getByRole('button',{name:'Thêm loại công việc',exact:true}).click();await page.getByLabel(/^Tên/).fill(tag+' Xóa');
let writes=0;const watch=r=>{if(r.method()==='POST'&&r.url().endsWith('/issue-types'))writes++;};page.on('request',watch);
await page.getByRole('button',{name:'Lưu',exact:true}).evaluate(b=>{b.click();b.click();});await row(page,tag+' Xóa').waitFor();page.off('request',watch);assert.equal(writes,1);
await row(page,tag+' Xóa').getByRole('button',{name:'Xóa',exact:true}).click();await page.getByRole('button',{name:'Xác nhận xóa',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});await row(page,tag+' Xóa').waitFor({state:'detached'});check('type create/delete works; double submit sends one write');

await page.goto(base+'/app/admin/statuses');await page.getByRole('button',{name:'Thêm trạng thái',exact:true}).click();await page.getByLabel(/^Tên/).fill(tag+' Kiểm duyệt');await selectOptionValue(page.getByLabel(/^Nhóm trạng thái/),'IN_PROGRESS');await page.getByRole('button',{name:'Lưu',exact:true}).click();await row(page,tag+' Kiểm duyệt').waitFor();
let status=ok(await api(page,'issue-statuses')).find(s=>s.statusName===tag+' Kiểm duyệt');assert.equal(status.statusCategory,'IN_PROGRESS');
await row(page,status.statusName).getByRole('button',{name:'Sửa',exact:true}).click();assert.equal(await page.getByLabel(/^Nhóm trạng thái/).getAttribute('readonly'),'');await page.getByLabel(/^Tên/).fill(tag+' Duyệt');await page.getByRole('button',{name:'Lưu',exact:true}).click();await row(page,tag+' Duyệt').waitFor();
assert.equal((await api(page,'issue-statuses/'+status.statusId,'PUT',{statusName:'Invalid category',statusCategory:'DONE'})).status,409);status=ok(await api(page,'issue-statuses')).find(s=>s.statusId===status.statusId);assert.equal(status.statusName,tag+' Duyệt');assert.equal(status.statusCategory,'IN_PROGRESS');check('status create/rename works; category readonly and tampered PUT409 leaves row unchanged');

await page.goto(base+'/app/admin/workflows');await page.getByRole('button',{name:'Thêm quy tắc',exact:true}).click();await selectOptionValue(page.getByLabel(/^Từ trạng thái/),String(f.todo.statusId));await selectOptionValue(page.getByLabel(/^Sang trạng thái/),String(status.statusId));await page.getByRole('button',{name:'Lưu quy tắc',exact:true}).click();
const edge=()=>page.getByRole('row').filter({has:page.getByRole('cell',{name:'→ '+status.statusName,exact:true})});await edge().waitFor();
let rule=ok(await api(page,'workflows/rules')).find(r=>r.fromStatus.statusId===f.todo.statusId&&r.toStatus.statusId===status.statusId);assert.ok(rule);assert.equal((await api(page,'workflows/rules','POST',{fromStatusId:f.todo.statusId,toStatusId:status.statusId})).status,409);
await page.goto(base+'/app/admin/statuses');await row(page,status.statusName).getByRole('button',{name:'Xóa',exact:true}).click();await page.getByRole('button',{name:'Xác nhận xóa',exact:true}).click();await page.getByRole('dialog').getByRole('alert').waitFor();await page.getByRole('button',{name:'Hủy',exact:true}).click();check('workflow direction stored; duplicate edge409; referenced status deletion409');

await login(page,f.pm);await page.goto(base+'/app/projects/'+f.projectId+'/settings');
await page.getByRole('tab',{name:'Thông tin',exact:true}).waitFor();assert.equal(await page.getByRole('tab',{name:'Loại công việc',exact:true}).count(),0);
const shared=ok(await api(page,'projects/'+f.projectId+'/issue-types'));assert.ok(shared.some(t=>t.issueTypeId===f.type.issueTypeId));assert.equal(shared.find(t=>t.default||t.isDefault).issueTypeId,f.task.issueTypeId);
await page.goto(base+'/app/projects/'+f.projectId+'/issues');await page.getByRole('button',{name:'Tạo công việc',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Tạo công việc',exact:true});
await eventually(async()=>assert.equal(await dialog.locator('select[data-select-field-mirror]').first().inputValue(),String(f.task.issueTypeId)));
await selectOptionValue(dialog.getByLabel(/^Loại công việc/),String(f.type.issueTypeId));await dialog.getByLabel(/^Tên công việc/).fill(tag+' Tính năng');await dialog.getByRole('button',{name:'Tạo công việc',exact:true}).click();await dialog.waitFor({state:'detached'});
const issue=ok(await api(page,'projects/'+f.projectId+'/issues/search?size=100')).items.find(i=>i.summary===tag+' Tính năng');assert.equal(issue.issueTypeId,f.type.issueTypeId);check('Task is default; another global type creates an issue without assignment');
await page.goto(base+'/app/projects/'+f.projectId+'/settings');
await page.getByRole('tab',{name:'Quy tắc trạng thái',exact:true}).click();await page.getByRole('button',{name:'Thêm quy tắc',exact:true}).waitFor();
ok(await api(page,'projects/'+f.projectId+'/workflows/rules','POST',{fromStatusId:f.todo.statusId,toStatusId:status.statusId}));await page.reload();await page.getByRole('tab',{name:'Quy tắc trạng thái',exact:true}).click();await edge().waitFor();check('PM still manages project workflow independently');
assert.ok(ok(await api(page,'projects/'+f.projectId+'/workflows/allowed-transitions?currentStatusId='+f.todo.statusId)).some(s=>s.statusId===status.statusId));
ok(await api(page,'issues/'+issue.issueId+'/status?statusId='+status.statusId,'PUT'));
await login(page,f.admin);await page.goto(base+'/app/admin/workflows');await edge().getByRole('button',{name:'Xóa',exact:true}).click();await page.getByRole('button',{name:'Xác nhận xóa',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});await edge().waitFor({state:'detached'});
assert.ok(ok(await api(page,'projects/'+f.projectId+'/workflows/allowed-transitions?currentStatusId='+f.todo.statusId)).some(s=>s.statusId===status.statusId));
await login(page,f.pm);await page.goto(base+'/app/projects/'+f.projectId+'/settings');await page.getByRole('tab',{name:'Quy tắc trạng thái',exact:true}).click();await edge().getByRole('button',{name:'Xóa',exact:true}).click();await page.getByRole('button',{name:'Xác nhận xóa',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});
assert.ok(!ok(await api(page,'projects/'+f.projectId+'/workflows/allowed-transitions?currentStatusId='+f.todo.statusId)).some(s=>s.statusId===status.statusId));assert.equal(ok(await api(page,'issues/'+issue.issueId)).statusId,status.statusId);await login(page,f.admin);
assert.equal((await api(page,'issue-statuses/'+status.statusId,'DELETE')).status,409);check('removing rule changes allowed transitions without moving existing issue; history/status references remain protected');

await page.goto(base+'/app/admin/issue-types');await page.getByRole('button',{name:'Thêm loại công việc',exact:true}).click();await page.getByLabel(/^Tên/).fill(tag+' Draft giữ');
await page.route('**/api/backend/account/context',r=>r.fulfill({status:503,contentType:'application/json',body:'{"message":"Gate test unavailable"}'}));await focus(page);
await page.getByRole('dialog').getByRole('alert').filter({hasText:'Gate test unavailable'}).waitFor();assert.equal(await page.getByLabel(/^Tên/).inputValue(),tag+' Draft giữ');assert.equal(await page.getByRole('button',{name:'Lưu',exact:true}).isDisabled(),true);
await page.unrouteAll({behavior:'wait'});await page.getByRole('dialog').getByRole('button',{name:'Thử lại',exact:true}).click();await eventually(async()=>assert.equal(await page.getByRole('button',{name:'Lưu',exact:true}).isDisabled(),false));await page.getByRole('button',{name:'Hủy',exact:true}).click();check('admin gate503 preserves draft and blocks write; retry inside modal recovers');

await page.getByRole('button',{name:'Thêm loại công việc',exact:true}).click();await page.getByLabel(/^Tên/).fill(tag+' Kết quả cần xác nhận');
await page.route('**/api/backend/issue-types',async route=>{if(route.request().method()!=='POST')return route.continue();const response=await route.fetch();assert.equal(response.status(),200);await route.abort('failed');},{times:1});
await page.getByRole('button',{name:'Lưu',exact:true}).click();await page.getByRole('dialog').getByText('Chưa xác nhận được kết quả. Tải lại trang trước khi thao tác tiếp.',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Lưu',exact:true}).isDisabled(),true);await page.unrouteAll({behavior:'wait'});await page.reload();await row(page,tag+' Kết quả cần xác nhận').waitFor();check('committed write with lost response is not replayed and stays locked until reload');

await page.getByRole('button',{name:'Thêm loại công việc',exact:true}).click();await page.getByLabel(/^Tên/).fill(tag+' Không gửi tài khoản khác');
await page.evaluate(()=>{window.configHeld=new Promise(resolve=>{navigator.locks.request('jira-connected-session',()=>new Promise(release=>{window.configRelease=release;resolve();}));});return window.configHeld;});
let queued=0;const queuedWatch=r=>{if(r.method()==='POST'&&r.url().endsWith('/issue-types'))queued++;};page.on('request',queuedWatch);await page.getByRole('button',{name:'Lưu',exact:true}).click();
assert.equal((await context.request.post(base+'/api/backend/auth/login',{headers:{Origin:base},data:{email:f.pm.email,password:f.pm.password}})).status(),200);await page.evaluate(()=>window.configRelease());await page.getByRole('dialog').getByRole('alert').waitFor();assert.equal(queued,0);page.off('request',queuedWatch);await page.reload();await page.getByText('Chỉ quản trị viên hệ thống được cấu hình danh mục',{exact:true}).waitFor();check('queued configuration write cannot use replacement-account cookie');

await login(page,f.admin);await page.goto(base+'/app/admin/issue-types');await row(page,tag+' Yêu cầu').getByRole('button',{name:'Sửa',exact:true}).click();await page.getByLabel(/^Tên/).fill(tag+' Response cũ');
let release,committed;const hold=new Promise(r=>release=r),saved=new Promise(r=>committed=r);await page.route('**/api/backend/issue-types/'+f.type.issueTypeId,async route=>{const response=await route.fetch();committed(response.status());await hold;await route.fulfill({response});},{times:1});
await page.getByRole('button',{name:'Lưu',exact:true}).click();assert.equal(await saved,200);assert.equal((await context.request.post(base+'/api/backend/auth/login',{headers:{Origin:base},data:{email:f.pm.email,password:f.pm.password}})).status(),200);release();await page.getByRole('dialog').getByRole('alert').waitFor();await page.unrouteAll({behavior:'wait'});await page.reload();await page.getByText('Chỉ quản trị viên hệ thống được cấu hình danh mục',{exact:true}).waitFor();check('late committed response never completes UI under replacement account');

await login(page,f.viewer);await page.goto(base+'/app/projects/'+f.projectId+'/settings');await page.getByRole('tab',{name:'Thông tin',exact:true}).waitFor();assert.equal(await page.getByRole('tab',{name:'Loại công việc',exact:true}).count(),0);assert.ok(ok(await api(page,'projects/'+f.projectId+'/issue-types')).some(t=>t.issueTypeId===f.type.issueTypeId));check('VIEW_PROJECT member sees shared catalog and no project type settings');
await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(output,'project-types-mobile.png'),fullPage:true});
await login(page,f.admin);await page.goto(base+'/app/admin/workflows');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(output,'workflow-mobile.png'),fullPage:true});check('configuration tables fit mobile viewport');

// Giữ fixture demo riêng; không còn lưu mặc định theo project.
ok(await api(page,'issue-types/'+f.type.issueTypeId,'PUT',{typeName:f.type.typeName}));
ok(await api(page,'workflows/rules','POST',{fromStatusId:f.todo.statusId,toStatusId:status.statusId}));
const scratch=ok(await api(page,'issue-types')).find(t=>t.typeName===tag+' Kết quả cần xác nhận');if(scratch)ok(await api(page,'issue-types/'+scratch.issueTypeId,'DELETE'));
await page.setViewportSize({width:1440,height:1000});await page.goto(base+'/app/admin/statuses');await page.screenshot({path:path.join(output,'statuses-desktop.png'),fullPage:true});
assert.deepEqual(errors,[]);fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({passed,errors,projectId:f.projectId,issueId:issue.issueId,statusId:status.statusId},null,2));await context.close();
}catch(e){if(page)await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
