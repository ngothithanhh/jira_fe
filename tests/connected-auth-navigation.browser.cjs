const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin=process.env.AUTH_NAV_ORIGIN||'http://127.0.0.1:3136',out=process.env.AUTH_NAV_OUTPUT;
assert.ok(['http://127.0.0.1:3136','https://scrum.vteach.site'].includes(origin));
assert.ok(out&&path.isAbsolute(out));fs.mkdirSync(out,{recursive:true});
const accounts=JSON.parse(fs.readFileSync(process.env.DISPLAY_CREDENTIALS,'utf8')).accounts;

// Chỉ đăng nhập và đọc dữ liệu; không đăng ký, gửi mail hoặc chấp nhận/từ chối lời mời thật.
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});const passed=[],errors=[],legacyRequests=[],blockedWrites=[];let currentPage;
async function newPage(){
 const context=await browser.newContext({viewport:{width:1366,height:900}}),page=await context.newPage();page.setDefaultTimeout(25000);currentPage=page;
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{const p=new URL(r.url()).pathname;if(p.startsWith('/api/')&&!p.startsWith('/api/backend/'))legacyRequests.push(p);});
 await page.route('**/api/backend/**',route=>{const r=route.request(),p=new URL(r.url()).pathname;if(['GET','HEAD'].includes(r.method())||/\/auth\/(login|refresh|logout)$/.test(p))return route.continue();blockedWrites.push({method:r.method(),path:p});return route.fulfill({status:409,json:{message:'Auth navigation verification is read-only'}});});
 return {context,page};
}
async function submit(page,alias,password){const a=accounts.find(a=>a.alias===alias);assert.ok(a);await page.getByLabel(/^Email/).fill(a.email);await page.getByLabel(/^Mật khẩu/).fill(password??a.password);await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();}
async function projects(page){await page.waitForURL(origin+'/app/projects');await page.getByRole('heading',{name:'Dự án',exact:true}).waitFor();}
try{
 // Ba cửa vào đăng nhập đều dùng cookie hiện tại và kết thúc ở danh sách dự án.
 for(const entry of ['/','/sign-in','/app/sign-in']){
  const {context,page}=await newPage();await page.goto(origin+entry);await page.waitForURL(url=>url.pathname==='/app/sign-in');await page.getByRole('heading',{name:'Đăng nhập',exact:true}).waitFor();assert.equal(await page.getByText('Chào mừng bạn trở lại!',{exact:true}).count(),0);
  if(entry==='/sign-in'){
   await page.evaluate(()=>{localStorage.setItem('token','legacy-session-marker');document.cookie='token=legacy-session-marker; path=/; SameSite=Lax';});
   if(origin.startsWith('http:')){await submit(page,'pm','invalid-password-for-navigation-test');await page.getByRole('alert').waitFor();assert.equal(new URL(page.url()).pathname,'/app/sign-in');passed.push('Invalid login stays on current form with inline error');}
  }
  await submit(page,'pm');await projects(page);assert.ok((await context.cookies()).some(c=>c.name==='jira_access'&&c.httpOnly));
  await page.goto(origin+'/');await projects(page);passed.push(entry+' -> current sign-in -> projects; authenticated root -> projects');
  if(entry==='/sign-in')await page.screenshot({path:path.join(out,'projects-after-login.png'),fullPage:true});await context.close();
 }
 // Đăng ký alias giữ đúng màn OTP, không gửi request tạo tài khoản trong bài kiểm tra.
 {const {context,page}=await newPage();await page.goto(origin+'/sign-up');await page.waitForURL(origin+'/app/sign-up');await page.getByRole('heading',{name:'Tạo tài khoản',exact:true}).waitFor();await page.getByText('Nhập mã 6 số gửi qua email để hoàn tất đăng ký.',{exact:true}).waitFor();passed.push('Legacy sign-up opens current OTP registration');await context.close();}
 // Query chỉ được chuyển tiếp dưới returnTo; form hiện tại từ chối URL ngoài origin và tham số trùng.
 for(const query of ['returnTo='+encodeURIComponent('https://example.invalid/redirect'),'returnTo='+encodeURIComponent('/app/account')+'&returnTo='+encodeURIComponent('https://example.invalid/redirect')]){
  const {context,page}=await newPage();await page.goto(origin+'/sign-in?'+query);await page.getByRole('heading',{name:'Đăng nhập',exact:true}).waitFor();await submit(page,'pm');await projects(page);passed.push('Unsafe or duplicate returnTo falls back to projects');await context.close();
 }
 // Dùng lời mời sẵn có của đúng người nhận; chỉ mở chi tiết sau đăng nhập, tuyệt đối không quyết định lời mời.
 {const {context,page}=await newPage();await page.goto(origin+'/app/sign-in');await submit(page,'outsider');await projects(page);
  const result=await page.evaluate(async()=>{const r=await fetch('/api/backend/account/project-invitations?offset=0');return {status:r.status,body:await r.json()};});assert.equal(result.status,200);assert.ok(result.body.items.length,'Recipient needs an existing invitation fixture');const target='/app/account/project-invitations/'+result.body.items[0].invitationId;
  await context.close();const next=await newPage();await next.page.goto(origin+'/sign-in?returnTo='+encodeURIComponent(target));assert.equal(new URL(next.page.url()).searchParams.get('returnTo'),target);await submit(next.page,'outsider');await next.page.waitForURL(origin+target);await next.page.getByRole('heading',{name:'Lời mời tham gia dự án',exact:true}).waitFor();await next.page.getByRole('link',{name:'Hộp thư lời mời',exact:true}).waitFor();await next.page.getByText(/^Vai trò /).waitFor();passed.push('Legacy sign-in preserves own invitation return path after login');await next.page.screenshot({path:path.join(out,'invitation-after-login.png'),fullPage:true});await next.context.close();}
 assert.deepEqual(errors,[]);assert.deepEqual(legacyRequests,[]);assert.deepEqual(blockedWrites,[]);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({origin,passed,pageErrors:errors,legacyRequests,businessWrites:blockedWrites.length},null,2));console.log('PASS '+passed.length+' auth navigation checks; no legacy API or business writes');
}catch(e){if(currentPage&&!currentPage.isClosed())await currentPage.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
