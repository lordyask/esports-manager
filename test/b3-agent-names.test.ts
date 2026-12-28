import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {AGENTS} from '../src/abilities.ts';
import {agentName} from '../lib/agent-names.ts';
import {AGENT_ART} from '../lib/agent-art.ts';

test('agent identities: official names are displayed and internal ids are unchanged',()=>{
 assert.deepEqual([...AGENTS],['Estalo','Ímpeto','Farol','Pulso','Bruma','Prisma','Trava','Bastião']);
 assert.deepEqual(AGENTS.map(agentName),['Estalo','Zaya','Naeli','Ryker','Bruma','Prisma','Dagan','Rovan']);
});
test('agent identities: no screen prints a raw agent id and no old art file remains',()=>{
 for(const f of readdirSync('app/b3').filter(f=>f.endsWith('.tsx'))){
  const s=readFileSync(`app/b3/${f}`,'utf8');
  for(const raw of ['>{ag}<','>{g}<','>{x}</figcaption>','>{agent} {','>{s.agent}<','· {s.agent}','· {u.agent}','radio(x,','[g,g]'])assert.ok(!s.includes(raw),`${f}: ${raw}`);
 }
 for(const a of AGENTS)for(const k of ['card','keyart','preview'] as const){const src=AGENT_ART[a][k].src;assert.ok(existsSync('public'+src),src);assert.ok(!/impeto|farol|pulso|trava|bastiao/.test(src),src);}
});
