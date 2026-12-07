(() => {
  if (location.hostname.endsWith('.github.io')) return;

  const catalogue = pets;
  let reviewEnabled = false;
  function showReviewLink() {
    if (reviewEnabled) {
      app.insertAdjacentHTML('beforeend', '<p><a class="catalogue-review-link" href="./catalogue-review.html">신규 페트 등록 대기</a></p>');
    }
  }
  pets = function () {
    catalogue();
    showReviewLink();
  };

  if (new URLSearchParams(location.search).get('screen') === 'catalogue' && activeScreen.page !== 'pets') go('pets');

  fetch('./api/catalogue', {cache: 'no-store', credentials: 'omit'})
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (!Array.isArray(data?.pets)) return;
      reviewEnabled = data.reviewEnabled === true;
      const knownIds = new Set([...petSources_050.values()].map(pet => pet.sourceId));
      for (const {sourceId, row} of data.pets) {
        if (!normalizeSourceId(sourceId) || knownIds.has(sourceId) || !Array.isArray(row) || row.length !== 17) continue;
        knownIds.add(sourceId);
        petSources_050.set(row, {sourceId});
        PETS.push(row);
        cataloguePets_050.push(row);
        cataloguePetSet_050.add(row);
      }
      if (activeScreen.page === 'pets' && !activeScreen.overlay && $('petlist')) {
        const index = activeScreen.petIndex;
        if (index !== undefined && PETS[index]) detail(index);
        else {
          petCards();
          showReviewLink();
        }
      } else if (data.pets.length && activeScreen.page === 'home') {
        home();
      }
    }).catch(() => {});
})();
