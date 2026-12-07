(() => {
  const list = document.getElementById('catalogue-candidates');
  const status = document.getElementById('catalogue-status');
  const login = document.getElementById('catalogue-login');
  const reload = document.getElementById('catalogue-reload');
  const toast = document.getElementById('catalogue-toast');
  const loginResult = new URLSearchParams(location.search).get('login');
  const attributes = ['지', '수', '화', '풍'];
  let approving = false;
  let toastTimer;

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function flash(text) {
    clearTimeout(toastTimer);
    toast.textContent = text;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 2000);
  }

  async function api(options) {
    const response = await fetch('./api/catalogue-review', {cache: 'no-store', ...options});
    const data = await response.json();
    if (!response.ok) {
      throw Object.assign(Error(data.error), {status: response.status});
    }
    return data;
  }

  async function approve(pet, card, button) {
    if (approving || !confirm(pet.name + '을(를) 공개 도감에 등록할까요?')) return;
    approving = true;
    button.disabled = true;
    reload.disabled = true;
    status.textContent = '도감에 등록하고 있습니다.';
    try {
      const result = await api({
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({sourceId: pet.sourceId, checkedAt: pet.checkedAt}),
      });
      if (!result.registered) throw Error('등록 여부를 확인하지 못했습니다.');
      card.remove();
      status.textContent = list.childElementCount
        ? '등록 대기 ' + list.childElementCount + '종'
        : '등록을 기다리는 신규 페트가 없습니다.';
      flash(result.alreadyRegistered ? '이미 등록된 페트입니다.' : '도감 등록 완료');
    } catch (error) {
      showError(error);
    } finally {
      button.disabled = false;
      reload.disabled = false;
      approving = false;
    }
  }

  function cardFor(pet) {
    const card = element('section', '');
    card.append(element('h2', pet.name));
    const actions = element('div', '');
    actions.className = 'actions';
    const source = element('a', '공식 상세 확인 ↗');
    source.href = 'https://www.hwansoo.top/bbs/board.php?bo_table=pets&wr_id=' + encodeURIComponent(pet.sourceId);
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    actions.append(source);
    if (pet.row) {
      const row = pet.row;
      const details = element('dl', '');
      const growth = row.slice(5, 9).map(value => value.toFixed(3)).join(' / ');
      const types = attributes.flatMap((attribute, index) => row[10 + index] ? [attribute + ' ' + row[10 + index]] : []);
      for (const [label, value] of [
        ['속성', types.join(' · ')],
        ['초기치 (공 / 방 / 순 / 체)', row.slice(1, 5).join(' / ')],
        ['성장률 (공 / 방 / 순 / 체)', growth],
        ['획득처', row[16]],
        ['탑승 · 판매등급', row.slice(14, 16).join(' · ')],
      ]) details.append(element('dt', label), element('dd', value));
      card.append(details);
      const button = element('button', '도감에 등록');
      button.type = 'button';
      button.className = 'primary';
      button.addEventListener('click', () => approve(pet, card, button));
      actions.prepend(button);
    } else {
      card.append(element('p', '공식 자료를 다시 확인 중입니다.'));
    }
    card.append(actions);
    return card;
  }

  function showError(error) {
    if (error.status === 401) {
      login.hidden = false;
      list.replaceChildren();
      status.textContent = loginResult === 'denied' ? '도감 등록 권한이 있는 GitHub 계정으로 로그인해 주세요.'
        : loginResult === 'failed' ? '로그인을 완료하지 못했습니다. 다시 시도해 주세요.'
          : error.message;
    } else {
      status.textContent = error.status ? error.message : '자료에 연결하지 못했습니다. 다시 시도해 주세요.';
    }
  }

  async function load() {
    status.textContent = '수집 자료를 불러오고 있습니다.';
    reload.disabled = true;
    login.hidden = true;
    try {
      const {pets} = await api();
      list.replaceChildren(...pets.map(cardFor));
      status.textContent = pets.length ? '등록 대기 ' + pets.length + '종' : '등록을 기다리는 신규 페트가 없습니다.';
    } catch (error) {
      showError(error);
    } finally {
      reload.disabled = false;
      reload.hidden = false;
    }
  }

  reload.addEventListener('click', load);
  load();
})();
