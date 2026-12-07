import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

// Unit/contract test tự mock transport và dùng origin riêng từng file.
// Không để APP_ORIGIN của server QA/VPS khiến kiểm CSRF giả lập nhận 403 ngoài kịch bản.
const env={...process.env};delete env.APP_ORIGIN;
const files=readdirSync('tests').filter(name=>name.endsWith('.test.mjs')).sort().map(name=>'tests/'+name);
const result=spawnSync(process.execPath,['--experimental-strip-types','--test',...files],{stdio:'inherit',env});
if(result.error){console.error(result.error.message);process.exitCode=1;}else process.exitCode=result.status??1;
