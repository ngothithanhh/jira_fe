import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';

// Các suite này chỉ nhận FE QA cổng3136. Mọi ghi nghiệp vụ đều bị route mock chặn trước BE.
// Đường dẫn tài khoản do người chạy cung cấp; không sao chép credential vào báo cáo hoặc repository.
if(!process.env.DISPLAY_CREDENTIALS||!process.env.DISPLAY_OUTPUT)throw Error('Cần DISPLAY_CREDENTIALS và DISPLAY_OUTPUT.');
const root=path.resolve(process.env.DISPLAY_OUTPUT),cases=['connected-display','connected-board-layout','connected-audit-ui','connected-reports-ui','connected-issues-ui','connected-polish','connected-audit-security','connected-ui-access'],results=[];
mkdirSync(root,{recursive:true});
for(const name of cases){
 const output=path.join(root,name),result=spawnSync(process.execPath,['tests/'+name+'.browser.cjs'],{stdio:'inherit',env:{...process.env,DISPLAY_OUTPUT:output}});
 if(result.error||result.status!==0){console.error(result.error?.message||'Suite thất bại: '+name);process.exitCode=result.status||1;break;}
 results.push({suite:name,...JSON.parse(readFileSync(path.join(output,'results.json'),'utf8'))});
}
writeFileSync(path.join(root,'summary.json'),JSON.stringify({completedSuites:results.length,totalSuites:cases.length,passedChecks:results.reduce((count,item)=>count+item.passed.length,0),results},null,2));
