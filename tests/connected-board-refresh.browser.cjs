const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const f=JSON.parse(fs.readFileSync(process.env.CREATE_QA_FIXTURE,'utf8'));
const accounts=JSON.parse(fs.readFileSync(process.env.DISPLAY_CREDENTIALS,'utf8')).accounts;
const origin='http://127.0.0.1:3136',out=process.env.DISPLAY_OUTPUT;
assert.equal(f.origin,origin);assert.equal(f.base_url,'http://127.0.0.1:8086/api');assert.ok(path.isAbsolute(out));fs.mkdirSync(out,{recursive:true});

// Test chỉ lưu tên một cột thuộc board fixture QA. GET chậm/lỗi và quyền bị thu hồi được mô phỏng tại trình duyệt.
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});let page,releaseRead;
const passed=[],errors=[],writes=[];let mode='normal',afterSave=false,startRead,slowGate,revoked=false;
try{
 page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(25000);page.on('pageerror',e=>errors.push(e.message));
 const columnId=f.columns[0].columnId,boardPath=`/api/backend/boards/${f.board_id}`,columnPath=`/api/backend/boards/columns/${columnId}`;
 await page.route('**/api/backend/**',async route=>{
  const r=route.request(),url=new URL(r.url()),p=url.pathname;
  if(r.method()==='GET'){
   if(p===boardPath&&afterSave){if(mode==='slow'){startRead?.();await slowGate;}if(mode==='error')return route.fulfill({status:503,json:{message:'QA lỗi đọc cấu hình sau lưu'}});}
   if(revoked&&p==='/api/backend/account/context'&&url.searchParams.get('projectId')===String(f.project_id)){
    const response=await route.fetch(),body=await response.json();body.systemAdmin=false;body.projectPermissions=body.projectPermissions.filter(p=>p!=='MANAGE_BOARD');return route.fulfill({response,json:body});
   }
   return route.continue();
  }
  if(/\/auth\/(login|refresh|logout)$/.test(p))return route.continue();
  writes.push({method:r.method(),path:p});
  if(r.method()==='PATCH'&&p===columnPath){const response=await route.fetch();assert.equal(response.status(),204);afterSave=true;return route.fulfill({response});}
  return route.fulfill({status:409,json:{message:'Only one isolated QA column may be saved'}});
 });
 const a=accounts.find(a=>a.alias==='pm');await page.goto(origin+'/app/sign-in');await page.getByLabel(/^Email/).fill(a.email);await page.getByLabel(/^Mật khẩu/).fill(a.password);await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForURL(origin+'/app/projects');
 await page.goto(origin+`/app/projects/${f.project_id}/board?boardId=${f.board_id}&sprintId=${f.active_id}`);await page.getByRole('button',{name:'Cấu hình board',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Cấu hình board',exact:true});
 const column=()=>dialog.locator('section[aria-label^="Cấu hình cột "]').first();
 const save=()=>column().getByRole('button',{name:'Lưu cột',exact:true}),name=()=>column().getByLabel(/^Tên cột/);
 await save().waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('[role=dialog] button')].some(b=>b.textContent==='Lưu cột'&&!b.disabled));
 // Quan sát cả cảnh báo thoáng qua trong quá trình lưu, không chỉ trạng thái sau khi GET kết thúc.
 await dialog.evaluate(e=>{window.__boardWarnings=[];window.__boardObserver=new MutationObserver(()=>{for(const a of e.querySelectorAll('[role=alert],[role=status]'))window.__boardWarnings.push(a.textContent);});window.__boardObserver.observe(e,{childList:true,subtree:true,characterData:true});});
 const oldStatuses=await page.evaluate(()=>fetch('/api/backend/issue-statuses').then(r=>r.json()));
 let readStarted=new Promise(resolve=>startRead=resolve);slowGate=new Promise(resolve=>releaseRead=resolve);mode='slow';await name().fill('QA cột tải chậm '+Date.now());const draft=await name().inputValue();
 await save().evaluate(b=>{b.click();b.click();});await readStarted;await page.waitForTimeout(250);
 assert.equal(writes.length,1);assert.equal(await dialog.locator('[role=alert],[role=status]').count(),0);assert.equal(await save().isDisabled(),true);assert.equal(await name().inputValue(),draft);assert.equal(await dialog.isVisible(),true);await page.screenshot({path:path.join(out,'slow-refetch-no-warning.png'),fullPage:true});
 // Nhiều query có thể cùng đọc board; giải phóng tất cả bằng đổi mode trước khi trả lời từng request đã giữ.
 mode='normal';releaseRead();await page.waitForFunction(()=>[...document.querySelectorAll('[role=dialog] button')].some(b=>b.textContent==='Lưu cột'&&!b.disabled));
 assert.equal(await name().inputValue(),draft);assert.deepEqual(await page.evaluate(()=>window.__boardWarnings),[]);passed.push('One PATCH on double click; slow successful refetch keeps draft/dialog and shows no false warning');
 mode='error';afterSave=false;await name().fill('QA cột đọc lỗi '+Date.now());const savedDraft=await name().inputValue();await save().click();
 const warning=dialog.getByRole('status').filter({hasText:'Chưa tải được cấu hình'});await warning.waitFor();assert.equal(writes.length,2);assert.equal(await save().isDisabled(),true);assert.equal(await name().inputValue(),savedDraft);assert.equal(await dialog.isVisible(),true);await page.screenshot({path:path.join(out,'actual-read-error.png'),fullPage:true});
 mode='normal';await warning.getByRole('button',{name:'Thử lại',exact:true}).click();await warning.waitFor({state:'hidden'});await page.waitForFunction(()=>[...document.querySelectorAll('[role=dialog] button')].some(b=>b.textContent==='Lưu cột'&&!b.disabled));assert.equal(writes.length,2);assert.equal(await name().inputValue(),savedDraft);passed.push('Real refetch failure warns and blocks writes; retry only GETs, retains draft and recovers without closing');
 await name().fill('Bản nháp giữ lại khi mất quyền');revoked=true;await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});window.dispatchEvent(new Event('visibilitychange'));delete document.visibilityState;});await warning.waitFor();assert.equal(await save().isDisabled(),true);assert.equal(await name().inputValue(),'Bản nháp giữ lại khi mất quyền');assert.equal(writes.length,2);passed.push('Revoked MANAGE_BOARD still blocks saving and retains draft');
 revoked=false;await warning.getByRole('button',{name:'Thử lại',exact:true}).click();await warning.waitFor({state:'hidden'});assert.equal(await name().inputValue(),'Bản nháp giữ lại khi mất quyền');
 const newStatuses=await page.evaluate(()=>fetch('/api/backend/issue-statuses').then(r=>r.json()));assert.deepEqual(newStatuses,oldStatuses);passed.push('Column names stay independent; status catalog is unchanged');
 await dialog.getByRole('button',{name:'Đóng',exact:true}).last().click();await dialog.waitFor({state:'hidden'});assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({passed,errors,writes,projectId:f.project_id,boardId:f.board_id},null,2));console.log('PASS '+passed.length+' board configuration refresh browser flows');
}catch(e){if(page)await page.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});throw e;}finally{releaseRead?.();await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
