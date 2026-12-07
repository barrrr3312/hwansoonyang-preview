import { unzipSync } from 'fflate';

const officialPets = 'https://www.hwansoo.top/bbs/board.php?bo_table=pets&wr_id=';
const actionsApi = 'https://api.github.com/repos/barrrr3312/hwansoonyang/actions/artifacts';
const maxArtifactBytes = 4 * 1024 * 1024;
const artifactFile = 'ranking-state.json';

export function catalogueJson(value, status = 200) {
  return Response.json(value, {status, headers: {'Cache-Control': 'no-store'}});
}

export function validSourceId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,14}$/.test(value);
}

export function validPetRow(row) {
  if (!Array.isArray(row) || row.length !== 17) return false;
  const [name] = row;
  const boundedInteger = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
  return typeof name === 'string' && !!name.trim() && name.length <= 110 &&
    row.slice(1, 5).every(n => boundedInteger(n, 99999)) &&
    row.slice(5, 10).every(n => Number.isFinite(n) && n >= 0 && n <= 100) &&
    row.slice(10, 14).every(n => boundedInteger(n, 10)) && row.slice(10, 14).some(n => n > 0) &&
    ['탑승가능', '탑승불가'].includes(row[14]) &&
    ['일반등급', '2등급', '1등급'].includes(row[15]) &&
    typeof row[16] === 'string' && !!row[16].trim() && row[16].length <= 220;
}

export function pendingCandidates(state, registeredIds) {
  if (!Number.isSafeInteger(state.patchId) || state.patchId < 1 ||
      (state.newPets !== undefined && !Array.isArray(state.newPets))) {
    throw Error('Invalid private catalogue state');
  }
  const candidates = new Map();
  for (const pet of state.newPets || []) {
    if (!validSourceId(pet?.sourceId) || pet.url !== officialPets + pet.sourceId ||
        registeredIds.has(pet.sourceId) || typeof pet.name !== 'string' ||
        !pet.name.trim() || pet.name.length > 110) continue;
    const valid = validPetRow(pet.row) && Number.isFinite(Date.parse(pet.checkedAt)) &&
      pet.row[0].replace(/\s+/g, '') === pet.name.replace(/\s+/g, '');
    candidates.set(pet.sourceId, {
      sourceId: pet.sourceId, name: pet.name, url: pet.url,
      row: valid ? pet.row : null, checkedAt: valid ? pet.checkedAt : null,
    });
  }
  return [...candidates.values()].sort((a, b) => Number(b.sourceId) - Number(a.sourceId));
}

export async function readCandidateState(token) {
  const headers = {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'HwansoonyangCatalogue',
  };
  const options = {headers, redirect: 'manual', signal: AbortSignal.timeout(10000)};
  const list = await fetch(actionsApi + '?name=catalogue-state&per_page=30', options);
  if (!list.ok) throw Error('Private catalogue state list unavailable');
  const {artifacts} = await list.json();
  const latest = artifacts.filter(item => !item.expired && item.workflow_run?.head_branch === 'main')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id)[0];
  if (!latest || !Number.isSafeInteger(latest.id) || latest.size_in_bytes > maxArtifactBytes) {
    throw Error('No current private catalogue state');
  }
  const location = await fetch(actionsApi + '/' + latest.id + '/zip', options);
  const target = new URL(location.headers.get('Location') || 'about:blank');
  if (location.status !== 302 || target.protocol !== 'https:' || target.username || target.password) {
    throw Error('Catalogue archive unavailable');
  }
  const download = await fetch(target, {redirect: 'error', signal: AbortSignal.timeout(10000)});
  if (!download.ok || Number(download.headers.get('Content-Length')) > maxArtifactBytes) {
    throw Error('Catalogue archive download failed');
  }
  const bytes = new Uint8Array(await download.arrayBuffer());
  if (bytes.length > maxArtifactBytes) throw Error('Catalogue archive exceeds size limit');
  const files = unzipSync(bytes, {filter: entry => entry.name === artifactFile && entry.originalSize <= maxArtifactBytes});
  if (!files[artifactFile]) throw Error('Catalogue archive is missing state');
  return JSON.parse(new TextDecoder().decode(files[artifactFile]));
}

