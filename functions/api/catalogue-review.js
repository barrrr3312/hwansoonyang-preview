import { authReady, catalogueEditor } from '../../server/catalogue-auth.mjs';
import staticIds from '../../server/static-pet-ids.json' with {type: 'json'};
import {
  catalogueJson, pendingCandidates, readCandidateState, validSourceId,
} from '../../server/catalogue.mjs';

const registeredStaticIds = new Set(staticIds);

export async function onRequest({env, request}) {
  if (!authReady(env)) return catalogueJson({error: '도감 등록 권한 설정을 준비하고 있습니다.'}, 503);
  try {
    const editor = await catalogueEditor(request, env.CATALOGUE_DB);
    if (!editor) return catalogueJson({error: '도감 등록 권한이 있는 계정으로 로그인해 주세요.'}, 401);
    if (!['GET', 'POST'].includes(request.method)) return catalogueJson({error: '지원하지 않는 요청입니다.'}, 405);
    if (request.method === 'GET') {
      const [state, ids] = await Promise.all([
        readCandidateState(env.CATALOGUE_GITHUB_READ_TOKEN),
        env.CATALOGUE_DB.prepare('SELECT source_id FROM approved_pets').all(),
      ]);
      return catalogueJson({
        patchId: state.patchId,
        pets: pendingCandidates(state, new Set([...registeredStaticIds, ...ids.results.map(pet => pet.source_id)])),
      });
    }

    if (request.headers.get('Origin') !== new URL(request.url).origin ||
        request.headers.get('Content-Type') !== 'application/json') {
      return catalogueJson({error: '등록 화면에서 다시 시도해 주세요.'}, 403);
    }
    let input;
    try {input = await request.json();} catch {return catalogueJson({error: '등록 요청을 확인해 주세요.'}, 400);}
    if (!validSourceId(input?.sourceId) || typeof input.checkedAt !== 'string') {
      return catalogueJson({error: '등록할 페트를 확인해 주세요.'}, 400);
    }
    const id = input.sourceId;
    if (registeredStaticIds.has(id) || await env.CATALOGUE_DB.prepare(
      'SELECT source_id FROM approved_pets WHERE source_id = ?'
    ).bind(id).first()) {
      return catalogueJson({registered: true, alreadyRegistered: true});
    }
    const state = await readCandidateState(env.CATALOGUE_GITHUB_READ_TOKEN);
    const pet = pendingCandidates(state, registeredStaticIds).find(item => item.sourceId === id);
    if (!pet?.row || pet.checkedAt !== input.checkedAt) {
      return catalogueJson({error: '수집 정보가 바뀌었습니다. 목록을 새로고침해 주세요.'}, 409);
    }
    const result = await env.CATALOGUE_DB.prepare(
      'INSERT INTO approved_pets (source_id, row_json, approved_at, approved_by) VALUES (?, ?, ?, ?) ON CONFLICT(source_id) DO NOTHING'
    ).bind(id, JSON.stringify(pet.row), new Date().toISOString(), editor).run();
    return catalogueJson({registered: true, alreadyRegistered: result.meta.changes === 0});
  } catch (error) {
    console.error('Catalogue review failed', error.message);
    return catalogueJson({error: '등록 대기 자료에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'}, 503);
  }
}
