import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
test('both released boards verify link rules; StopWatch Lv.50 and Waveshare real-level 4-move protocols survive lossy rounds',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tamapoke-link-test-'));
 try{
  const check=spawnSync('python3',['-c',`import pathlib,zipfile,sys,json
root=pathlib.Path(sys.argv[1])
checks=[
 ('stopwatch', root/'device/link', ['link_core.h','battle_core.h','battle_data.h']),
 ('waveshare-175g', root/'device/waveshare/link', ['link_core.h','battle_core.h','battle_data.h','coop_link.h']),
]
for board, ref_dir, files in checks:
 p=root/'firmware'/board
 manifest=json.loads((p/'manifest.json').read_text())
 assert 'local-friendly-battle' in manifest['features']
 with zipfile.ZipFile(p/'source.zip') as z:
  for name in files:
   names=[n for n in z.namelist() if n.endswith('firmware/TamaPoke/'+name)]
   assert len(names)==1, f'{board} missing {name}'
   assert z.read(names[0])==(ref_dir/name).read_bytes(), f'{board} mismatch {name}'
`,root],{encoding:'utf8'});assert.equal(check.status,0,check.stderr);
  const bin=join(dir,'test');const compile=spawnSync('c++',['-std=c++17','-O1','-g','-fsanitize=address,undefined','-fno-omit-frame-pointer','-I'+join(root,'device/link'),join(root,'device/link/test_link.cpp'),'-o',bin],{encoding:'utf8',timeout:60000});assert.equal(compile.status,0,compile.stderr);
  const run=spawnSync(bin,[],{encoding:'utf8',timeout:60000});assert.equal(run.status,0,run.stdout+'\n'+run.stderr);assert.match(run.stdout,/160 complete lossy/);
  const wsBin=join(dir,'test_ws');const wsCompile=spawnSync('c++',['-std=c++17','-O1','-g','-fsanitize=address,undefined','-fno-omit-frame-pointer','-I'+join(root,'device/waveshare/link'),'-I'+join(root,'device/link'),join(root,'device/waveshare/link/test_link_moves.cpp'),'-o',wsBin],{encoding:'utf8',timeout:60000});assert.equal(wsCompile.status,0,wsCompile.stderr);
  const wsRun=spawnSync(wsBin,[],{encoding:'utf8',timeout:60000});assert.equal(wsRun.status,0,wsRun.stdout+'\n'+wsRun.stderr);assert.match(wsRun.stdout,/50 complete lossy/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
