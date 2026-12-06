const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const https=require('node:https');
const fixture=JSON.parse(fs.readFileSync(process.env.DEPLOY_CREDENTIALS,'utf8'));
const seed=JSON.parse(fs.readFileSync(process.env.DEPLOY_SEED_STATE,'utf8'));
const origin=fixture.origin;assert.equal(origin,'https://scrum.vteach.site');
const resolveIp=process.env.DEPLOY_RESOLVE_IP;if(resolveIp)assert.equal(resolveIp,'163.61.73.78');
const output=process.env.DEPLOY_OUTPUT;fs.mkdirSync(output,{recursive:true});
const shop=seed.projects.find(p=>p.projectKey==='SHOP'),checks=[],errors=[];
const pass=label=>{checks.push(label);console.log('PASS '+label);};
// Tất cả lệnh test đi qua HTTPS/BFF thật; không truy cập trực tiếp DB hoặc BE private.
async function api(page,route,method='GET',body){return page.evaluate(async({route,method,body})=>{
 const r=await fetch('/api/backend/'+route,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const text=await r.text();return {status:r.status,data:text?JSON.parse(text):null};
},{route,method,body});}
const ok=r=>{assert.ok(r.status>=200&&r.status<300,'HTTP '+r.status);return r.data;};
async function login(page,name){const user=fixture.users.find(u=>u.userName===name);await page.goto(origin+'/app/sign-in');await page.getByLabel(/^Email/).fill(user.email);await page.getByLabel(/^Mật khẩu/).fill(fixture.password);await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForURL('**/app/projects');await page.getByRole('heading',{name:'Dự án',exact:true}).waitFor();}
// Khi test lỗi giữa chừng, chỉ xóa tài nguyên con và đúng issue mang tên test vừa tạo.
async function cleanup(page,issue){
 const current=ok(await api(page,'issues/'+issue.issueId));assert.equal(current.projectId,shop.projectId);assert.ok(current.summary.startsWith('DEPLOY CHECK '));
 for(const a of ok(await api(page,`issues/${issue.issueId}/attachments`)))ok(await api(page,`issues/${issue.issueId}/attachments/${a.attachmentId}`,'DELETE'));
 for(const c of ok(await api(page,`issues/${issue.issueId}/comments`)))ok(await api(page,`issues/${issue.issueId}/comments/${c.commentId}?expectedVersion=${c.version}`,'DELETE'));
 ok(await api(page,`issues/${issue.issueId}?expectedVersion=${current.version}`,'DELETE'));
}
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,args:resolveIp?['--host-resolver-rules=MAP scrum.vteach.site '+resolveIp]:[]});const context=await browser.newContext({viewport:{width:1440,height:1000}});let page=await context.newPage(),created;
page.on('pageerror',e=>errors.push(e.message));
try{
 await login(page,'admin');assert.equal(ok(await api(page,'projects/getList')).length,2);
 const cookies=await context.cookies(),sessionCookies=cookies.filter(c=>/^jira_(access|refresh)$/.test(c.name));assert.equal(sessionCookies.length,2);assert.ok(sessionCookies.every(c=>c.secure&&c.httpOnly));pass('real HTTPS login and Secure/HttpOnly cookies; two seeded projects');
 await page.screenshot({path:path.join(output,'projects.png'),fullPage:true});
 // DNS mới có thể còn negative cache local; chỉ ghim IP đích, vẫn kiểm TLS/SNI đúng domain.
 const rejected=await new Promise((resolve,reject)=>{const r=https.request({hostname:resolveIp||'scrum.vteach.site',servername:'scrum.vteach.site',method:'POST',path:'/api/backend/projects/create',headers:{Host:'scrum.vteach.site',Origin:'https://foreign.invalid',Cookie:cookies.map(c=>c.name+'='+c.value).join(';'),'Content-Type':'application/json'}},response=>{response.resume();response.on('end',()=>resolve(response.statusCode));});r.on('error',reject);r.end(JSON.stringify({projectName:'Rejected',projectKey:'REJECT'}));});
 assert.equal(rejected,403);pass('BFF rejects foreign Origin');
 // Proof ngẫu nhiên không thuộc challenge nào: chỉ kiểm đường IP, không tạo tài khoản hoặc gửi email.
 const ipContext=await browser.newContext();const ipPage=await ipContext.newPage();
 await ipContext.addCookies([{name:'jira_registration_active',value:'87654321-5678-1234-8765-123456789abc',domain:'scrum.vteach.site',path:'/api/backend/auth/registration',secure:true,httpOnly:true},
 {name:'jira_registration_active_87654321-5678-1234-8765-123456789abc',value:'x'.repeat(43),domain:'scrum.vteach.site',path:'/api/backend/auth/registration',secure:true,httpOnly:true}]);
 await ipPage.goto(origin+'/app/sign-in');const invalid=await ipPage.evaluate(async()=>{const r=await fetch('/api/backend/auth/registration/verify',{method:'POST',headers:{'Content-Type':'application/json','X-Forwarded-For':'203.0.113.10'},body:JSON.stringify({challengeId:'87654321-5678-1234-8765-123456789abc',code:'000000'})});return {status:r.status,body:await r.json()};});
 assert.equal(invalid.body.code,'INVALID_PROOF');await ipContext.close();pass('verification rejects random proof and exercises trusted client-IP chain without sending mail');
 await page.goto(origin+`/app/projects/${shop.projectId}/issues`);await page.getByRole('heading',{name:'Công việc',exact:true}).waitFor();
 const types=ok(await api(page,`projects/${shop.projectId}/issue-types`));assert.equal(types.length,3);
 await page.getByRole('button',{name:'Tạo công việc',exact:true}).click();const modal=page.getByRole('dialog',{name:'Tạo công việc',exact:true});
 const summary='DEPLOY CHECK '+Date.now();await modal.getByLabel(/^Tên công việc/).fill(summary);
 const saved=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/backend/issues'));
 await modal.getByRole('button',{name:'Tạo công việc',exact:true}).click();const response=await saved;assert.equal(response.status(),200);created=await response.json();assert.equal(created.summary,summary);await modal.waitFor({state:'hidden'});pass('create issue through deployed UI and PostgreSQL');
 const details=ok(await api(page,'issues/'+created.issueId));
 const comment=ok(await api(page,`issues/${created.issueId}/comments`,'POST',{commentText:'Kiểm tra sau triển khai HTTPS.'}));
 assert.ok(comment.commentId);assert.equal(ok(await api(page,`issues/${created.issueId}/comments`)).length,1);pass('comment write/read through deployed BFF');
 const upload=await page.evaluate(async id=>{const form=new FormData();form.append('file',new File(['Scrum deployment check\n'],'deploy-check.txt',{type:'text/plain'}));const r=await fetch(`/api/backend/issues/${id}/attachments`,{method:'POST',body:form});return {status:r.status,data:await r.json()};},created.issueId);
 const attachment=ok(upload);const content=await page.evaluate(async({id,attachment})=>{const r=await fetch(`/api/backend/issues/${id}/attachments/${attachment.attachmentId}/content`);return {status:r.status,text:await r.text()};},{id:created.issueId,attachment});
 assert.equal(content.status,200);assert.equal(content.text,'Scrum deployment check\n');ok(await api(page,`issues/${created.issueId}/attachments/${attachment.attachmentId}`,'DELETE'));pass('local PostgreSQL attachment upload/protected download/delete');
 ok(await api(page,`issues/${created.issueId}/comments/${comment.commentId}?expectedVersion=${comment.version}`,'DELETE'));
 const current=ok(await api(page,'issues/'+created.issueId));ok(await api(page,`issues/${created.issueId}?expectedVersion=${current.version}`,'DELETE'));created=null;pass('cleanup deletes only the temporary deployment issue');
 const board=ok(await api(page,'boards/'+shop.boardId));assert.equal(board.columns.length,4);assert.deepEqual(board.columns.map(c=>c.position),[0,1,2,3]);assert.ok(board.columns.every(c=>c.mappedStatusIds.length===1));
 await page.goto(origin+`/app/projects/${shop.projectId}/board`);await page.locator('article[aria-label^="Card "]').first().waitFor();await page.screenshot({path:path.join(output,'board.png'),fullPage:true});pass('four ordered mapped board columns and active sprint cards render');
 ok(await api(page,`sprints/${shop.activeSprintId}/reports/summary`));ok(await api(page,`sprints/${shop.activeSprintId}/reports/burndown`));assert.equal(ok(await api(page,`projects/${shop.projectId}/reports/velocity`)).length,1);pass('summary, event burndown and closed-sprint velocity use real snapshots');
 ok(await api(page,'admin/overview'));ok(await api(page,'admin/audit-logs'));ok(await api(page,`projects/${shop.projectId}/audit-logs`));ok(await api(page,'admin/role-permissions'));pass('admin overview, scoped/global audit and permission matrix API');
 const outsiderContext=await browser.newContext();const outsider=await outsiderContext.newPage();await login(outsider,'outsider');const visible=ok(await api(outsider,'projects/getList'));assert.equal(visible.length,1);assert.equal(visible[0].projectKey,'TEAM');assert.equal((await api(outsider,'projects/'+shop.projectId)).status,403);assert.equal((await api(outsider,'admin/overview')).status,403);await outsiderContext.close();pass('ordinary user cannot read another project or system administration');
 const developerContext=await browser.newContext();const developer=await developerContext.newPage();await login(developer,'dev');assert.ok(ok(await api(developer,'notifications/unread-count')).count>0);await developerContext.close();pass('developer receives real issue-assignment notifications');
 const refreshBefore=(await context.cookies()).find(c=>c.name==='jira_refresh')?.value;
 assert.equal((await api(page,'auth/refresh','POST',{})).status,200);
 const refreshAfter=(await context.cookies()).find(c=>c.name==='jira_refresh')?.value;
 assert.ok(refreshBefore&&refreshAfter&&refreshBefore!==refreshAfter,'Refresh cookie must rotate');
 ok(await api(page,'auth/me'));ok(await api(page,'auth/logout','POST',{}));assert.equal((await api(page,'auth/me')).status,401);pass('refresh rotation and logout work behind HTTPS proxy');
 assert.deepEqual(errors,[]);pass('no uncaught page errors');
 fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({origin,passed:checks,errors},null,2));
}catch(e){await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});console.error(e.message);process.exitCode=1;}
finally{
 if(created){try{await login(page,'admin');await cleanup(page,created);console.log('PASS cleaned temporary issue after failed assertion');}
 catch(e){fs.writeFileSync(path.join(output,'cleanup-pending.json'),JSON.stringify({issueId:created.issueId,projectId:shop.projectId}));console.error('Cleanup pending: '+e.message);process.exitCode=1;}}
 await browser.close();}})();
