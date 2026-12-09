import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const folder=mkdtempSync(join(tmpdir(),'odo-sync-test-'));
const executable=process.execPath;
const cli='node_modules/wrangler/bin/wrangler.js';
const storage=join(folder,'database');
const env={...process.env,WRANGLER_SEND_METRICS:'false',XDG_CONFIG_HOME:folder,WRANGLER_LOG_PATH:join(folder,'wrangler.log')};
const migration=spawnSync(executable,[cli,'d1','migrations','apply','odo-notifications','--local','--persist-to',storage],{env,stdio:'inherit'});
if (migration.status!==0) {
  rmSync(folder,{recursive:true,force:true});
  process.exit(migration.status ?? 1);
}
const worker=spawn(executable,[cli,'dev','--local','--ip','127.0.0.1','--port','4174','--persist-to',storage],{env,stdio:'inherit'});
process.on('SIGTERM',()=>worker.kill());
process.on('SIGINT',()=>worker.kill());
worker.on('exit',code=>{
  rmSync(folder,{recursive:true,force:true});
  process.exitCode=code ?? 0;
});
