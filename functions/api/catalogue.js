import { authReady } from '../../server/catalogue-auth.mjs';
import { catalogueJson, validPetRow, validSourceId } from '../../server/catalogue.mjs';

export async function onRequestGet({env}) {
  if (!env.CATALOGUE_DB) return catalogueJson({error: '도감 연결을 준비하고 있습니다.'}, 503);
  try {
    const {results} = await env.CATALOGUE_DB.prepare(
      'SELECT source_id, row_json FROM approved_pets ORDER BY source_id'
    ).all();
    const pets = results.map(pet => ({sourceId: pet.source_id, row: JSON.parse(pet.row_json)}))
      .filter(pet => validSourceId(pet.sourceId) && validPetRow(pet.row));
    return catalogueJson({pets, reviewEnabled: authReady(env)});
  } catch {
    return catalogueJson({error: '도감 정보를 불러오지 못했습니다.'}, 503);
  }
}
