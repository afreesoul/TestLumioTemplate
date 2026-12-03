import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CloudProgressService, createProgressService } from '../src/modules/progress/LumioService';
import type { ProgressSdk } from '../src/modules/progress/LumioService';
import type { LocalStore, ProgressData } from '../src/modules/common/GameModel';
import { gameConfig } from '../../../Config/game';

const empty = (): ProgressData => ({version:1,rescuedPlanets:[]});
const rescued = (): ProgressData => ({version:1,rescuedPlanets:[gameConfig.planet.id]});
function localStore(initial: string|null = null) {
  let value = initial;
  let writes = 0;
  const store: LocalStore = {getItem:() => value, setItem:(_key,next) => {value=next;writes++;}};
  return {store, value:()=>value,writes:()=>writes};
}
function cloud(initial: ProgressData|null = null, initialRevision = 7) {
  let value: unknown = initial;
  let revision = initialRevision;
  let reads = 0;
  let writes = 0;
  let disposals = 0;
  let readCode: string|null = null;
  let writeCode: string|null = null;
  let conflict = false;
  let written: unknown;
  const expected: (number|null)[] = [];
  const sdk: ProgressSdk = {dispose:()=>{disposals++;},session:{signedIn:true,capabilities:{save:'available'}},save:{
    async read() {
      reads++;
      if (readCode) return {ok:false,failure:{code:readCode,retryable:false,clientAction:'none'}};
      return {ok:true,value:value===null?null:{value:value as Parameters<ProgressSdk['save']['write']>[1],revision,updatedAt:0,writer:'player'}};
    },
    async write(_slot,next,options) {
      writes++; expected.push(options.expectedRevision); written=next;
      if (writeCode) return {ok:false,failure:{code:writeCode,retryable:false,clientAction:'none'}};
      if (conflict) { conflict=false; revision++; value=empty(); return {ok:true,value:{conflict:{value:{version:1,rescuedPlanets:[]},revision,updatedAt:0,writer:'player'}}}; }
      value=next; revision++; return {ok:true,value:{revision}};
    },
  }};
  return {sdk,reads:()=>reads,writes:()=>writes,disposals:()=>disposals,expected, written:()=>written,setReadCode:(code:string|null)=>{readCode=code;},setWriteCode:(code:string|null)=>{writeCode=code;},setConflict:()=>{conflict=true;},setValue:(next:unknown)=>{value=next;}};
}

test('本机空槽可加载，获救去重且新服务能读回，存档仅含救援字段', async()=>{
  const memory=localStore(); const service=createProgressService(memory.store);
  assert.deepEqual((await service.load()).data,empty());
  assert.equal((await service.rescue(gameConfig.planet.id)).status,'saved');
  await service.rescue(gameConfig.planet.id);
  assert.deepEqual(JSON.parse(memory.value()!),rescued());
  assert.deepEqual((await createProgressService(memory.store).load()).data,rescued());
});
test('本机损坏 JSON 和未知版本显式报错，胜利不得覆盖原档',async()=>{
  for(const raw of ['{bad',JSON.stringify({version:2,rescuedPlanets:[]}),JSON.stringify({version:1,rescuedPlanets:['unknown']})]) {
    const memory=localStore(raw); const service=createProgressService(memory.store);
    assert.equal((await service.load()).status,'error');
    assert.equal((await service.rescue(gameConfig.planet.id)).status,'error');
    assert.equal(memory.value(),raw); assert.equal(memory.writes(),0);
  }
});
test('本机存储读取/写入抛错时不伪成功，保留本次救援',async()=>{
  const readService=createProgressService({getItem:()=>{throw new Error('denied');},setItem:()=>{throw new Error('must not write');}});
  assert.equal((await readService.load()).code,'storage.read_failed');
  const writeService=createProgressService({getItem:()=>null,setItem:()=>{throw new Error('quota');}});
  const result=await writeService.rescue(gameConfig.planet.id);
  assert.equal(result.status,'error');assert.equal(result.code,'storage.write_failed'); assert.deepEqual(result.data,rescued());
});
test('非法星球拒绝保存，返回数据不能修改服务内部进度',async()=>{
  const memory=localStore();const service=createProgressService(memory.store);
  const ready=await service.load();ready.data.rescuedPlanets.push('bad');
  assert.equal((await service.rescue('bad')).code,'save.invalid_planet');assert.equal(memory.writes(),0);
  assert.deepEqual((await service.load()).data,empty());
});
test('云端空槽写 null revision，已有槽带读取到的 revision，成功后更新 revision',async()=>{
  const fresh=cloud();const service=new CloudProgressService(async()=>fresh.sdk);
  await service.rescue(gameConfig.planet.id);
  assert.deepEqual(fresh.expected,[null]);assert.deepEqual(fresh.written(),rescued());
  const existing=cloud(empty(),7);const second=new CloudProgressService(async()=>existing.sdk);
  await second.load();await second.rescue(gameConfig.planet.id);await second.rescue(gameConfig.planet.id);
  assert.equal(existing.expected[0],7);assert.ok(existing.expected.length===1 || existing.expected[1]===8);
});
test('云端游客继续游戏但不读写，权限未授权或未接通给出明确 code',async()=>{
  const guest=cloud();guest.sdk.session={signedIn:false,capabilities:{save:'available'}};
  const visitor=new CloudProgressService(async()=>guest.sdk);
  assert.equal((await visitor.load()).status,'guest');assert.equal((await visitor.rescue(gameConfig.planet.id)).status,'guest');
  assert.equal(guest.reads(),0);assert.equal(guest.writes(),0);
  for(const state of ['not_granted','not_wired'] as const) {
    const denied=cloud();denied.sdk.session={signedIn:true,capabilities:{save:state}};
    assert.equal((await new CloudProgressService(async()=>denied.sdk).load()).code,`platform.${state}`);
    assert.equal(denied.reads(),0);
  }
});
test('云端读失败、损坏格式和未知版本阻止写入',async()=>{
  const failed=cloud();failed.setReadCode('save.read_failed');const service=new CloudProgressService(async()=>failed.sdk);
  assert.equal((await service.load()).code,'save.read_failed');assert.equal((await service.rescue(gameConfig.planet.id)).status,'error');assert.equal(failed.writes(),0);
  for(const invalid of [{version:2,rescuedPlanets:[]},{version:1,rescuedPlanets:['other']},{version:1,rescuedPlanets:'bad'}]) {
    const corrupted=cloud();corrupted.setValue(invalid);const blocked=new CloudProgressService(async()=>corrupted.sdk);
    assert.equal((await blocked.load()).status,'error');assert.equal((await blocked.rescue(gameConfig.planet.id)).status,'error');assert.equal(corrupted.writes(),0);
  }
});
test('云端写失败和连接失败显示 code，不自动重试且保留本次救援',async()=>{
  const remote=cloud();remote.setWriteCode('save.quota_exceeded');const service=new CloudProgressService(async()=>remote.sdk);
  const result=await service.rescue(gameConfig.planet.id);assert.equal(result.code,'save.quota_exceeded');assert.equal(result.status,'error');assert.deepEqual(result.data,rescued());assert.equal(remote.writes(),1);
  let connections=0; const offline=new CloudProgressService(async()=>{connections++;throw new Error('platform.offline');});
  assert.equal((await offline.load()).code,'platform.offline');assert.equal(connections,1);
});
test('冲突重读云端，保留本次救援，玩家选本次进度后才按新 revision 写入',async()=>{
  const remote=cloud(empty(),7);remote.setConflict();const service=new CloudProgressService(async()=>remote.sdk);
  const result=await service.rescue(gameConfig.planet.id);
  assert.equal(result.status,'conflict');assert.deepEqual(result.data,rescued());assert.deepEqual(result.cloud,empty());assert.equal(remote.reads(),2);assert.equal(remote.writes(),1);
  assert.equal((await service.resolveConflict('local')).status,'saved');assert.deepEqual(remote.expected,[7,8]);assert.deepEqual(remote.written(),rescued());
});
test('玩家选云端才放弃本次未同步救援，不额外写入',async()=>{
  const remote=cloud(empty(),7);remote.setConflict();const service=new CloudProgressService(async()=>remote.sdk);
  await service.rescue(gameConfig.planet.id);const result=await service.resolveConflict('cloud');
  assert.equal(result.status,'ready');assert.deepEqual(result.data,empty());assert.equal(remote.writes(),1);
});
test('冲突重读失败保留本次救援且禁止未经新读取的覆盖',async()=>{
  const remote=cloud(empty(),7);remote.setConflict();
  const originalWrite=remote.sdk.save.write;
  remote.sdk.save.write=async(...args)=>{const result=await originalWrite(...args);remote.setReadCode('save.read_failed');return result;};
  const service=new CloudProgressService(async()=>remote.sdk);const result=await service.rescue(gameConfig.planet.id);
  assert.equal(result.status,'error');assert.deepEqual(result.data,rescued());
  assert.equal((await service.resolveConflict('local')).status,'error');assert.equal(remote.writes(),1);
});
test('并发救援按顺序使用新 revision，不并行覆盖',async()=>{
  const remote=cloud(empty(),10);const service=new CloudProgressService(async()=>remote.sdk);
  const results=await Promise.all([service.rescue(gameConfig.planet.id),service.rescue(gameConfig.planet.id)]);
  assert.ok(results.every(result=>result.status==='saved'));
  assert.equal(remote.expected[0],10);assert.ok(remote.expected.length===1 || remote.expected[1]===11);
});
test('云端有效救援记录正常读取，返回副本且去重',async()=>{
  const remote=cloud({version:1,rescuedPlanets:[gameConfig.planet.id,gameConfig.planet.id]},4);
  const service=new CloudProgressService(async()=>remote.sdk);const ready=await service.load();
  assert.equal(ready.status,'ready');assert.deepEqual(ready.data,rescued());
  ready.data.rescuedPlanets.length=0;assert.deepEqual((await service.load()).data,rescued());assert.equal(remote.writes(),0);
});
test('冲突解决时再次发生冲突也要重新读取并再次等玩家选择',async()=>{
  const remote=cloud(empty(),7);remote.setConflict();const service=new CloudProgressService(async()=>remote.sdk);
  await service.rescue(gameConfig.planet.id);remote.setConflict();
  const second=await service.resolveConflict('local');
  assert.equal(second.status,'conflict');assert.deepEqual(second.data,rescued());assert.equal(remote.reads(),3);assert.deepEqual(remote.expected,[7,8]);
  assert.equal((await service.resolveConflict('local')).status,'saved');assert.deepEqual(remote.expected,[7,8,9]);
});
test('加载后云端权限失效时不写入，并保留本次救援',async()=>{
  const remote=cloud(empty(),7);const service=new CloudProgressService(async()=>remote.sdk);await service.load();
  remote.sdk.session={signedIn:true,capabilities:{save:'not_granted'}};
  const failed=await service.rescue(gameConfig.planet.id);assert.equal(failed.code,'platform.not_granted');assert.deepEqual(failed.data,rescued());assert.equal(remote.writes(),0);
});
test('卸载已连接的云服务时仅释放一次，之后不得继续写入',async()=>{
  const remote=cloud();const service=new CloudProgressService(async()=>remote.sdk);await service.load();
  service.dispose();service.dispose();assert.equal(remote.disposals(),1);
  assert.equal((await service.rescue(gameConfig.planet.id)).code,'platform.disposed');assert.equal(remote.writes(),0);
});
test('连接尚未完成时卸载，迟到的 SDK 也释放且不再读档',async()=>{
  const remote=cloud();let finish!: (sdk:ProgressSdk)=>void;
  const connection=new Promise<ProgressSdk>(resolve=>{finish=resolve;});
  const service=new CloudProgressService(()=>connection);const pending=service.load();
  await Promise.resolve();service.dispose();finish(remote.sdk);
  assert.equal((await pending).code,'platform.disposed');assert.equal(remote.disposals(),1);assert.equal(remote.reads(),0);
});
